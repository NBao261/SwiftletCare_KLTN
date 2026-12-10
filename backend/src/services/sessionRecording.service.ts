import { promises as fs } from 'fs'
import path from 'path'
import { putFile } from '@/config/minio.config'
import { CameraNode, IN_SERVICE } from '@/models/device.model'
import { House } from '@/models/houseZone.model'
import { recordedSpans } from '@/services/stream.service'
import {
  addDays, scheduleOn, vnDateOf, windowInterval, windowsOn, type ScheduleVersion,
} from '@/utils/countingSchedule.util'
import logger from '@/utils/logger.util'
import { remuxForBrowser } from '@/utils/mp4Faststart.util'
import { recordingKey, recordingStorageAllowed, removedWithinRetention } from '@/utils/recordingKey.util'

// MediaMTX ghi cả ngày theo đoạn 10 phút trên VPS; đoạn chồng lên khung giờ đếm được chuyển sang kho file
// (luật vòng đời của bucket xoá sau số ngày giữ), đoạn khác bị xoá. Đoạn chưa chuyển được (kho lỗi) nằm lại
// trên ổ, nên vẫn giữ ổ còn chỗ cho database và bản sao lưu
export const RECORDING_MIN_FREE_BYTES = 10 * 1024 ** 3
// Đoạn 10 phút chỉ cắt ở khung hình khoá (2 giây một lần): nới thêm một phút khi đoán giờ kết thúc
const SEGMENT_MAX_MS = 11 * 60_000
// MediaMTX ghi thêm vào đoạn đang mở mỗi giây: đoạn mới nhất không được ghi thêm suốt 1 phút là nút AI đã ngừng đẩy
// hình, đoạn đó đã đóng và không chờ tới lúc có đoạn mới (có khi hôm sau)
export const SEGMENT_IDLE_MS = 60_000

// Tên file %Y-%m-%d_%H-%M-%S-%f theo giờ UTC của container MediaMTX
const SEGMENT_NAME = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})-(\d{6})\.mp4$/

export function segmentStart(fileName: string): number | null {
  const match = SEGMENT_NAME.exec(fileName)
  if (!match) return null
  const [year, month, day, hour, minute, second, micro] = match.slice(1).map(Number)
  return Date.UTC(year, month - 1, day, hour, minute, second, Math.floor(micro / 1000))
}

export interface Segment { file: string; start: number; end: number }

// Đoạn đã ghi xong của một camera, cũ trước; đoạn mới nhất đang được ghi nên không bao giờ đụng tới
export function closedSegments(dir: string, fileNames: string[]): Segment[] {
  const starts = fileNames
    .map(name => ({ file: path.join(dir, name), start: segmentStart(name) }))
    .filter((item): item is { file: string; start: number } => item.start !== null)
    .sort((a, b) => a.start - b.start)
  return starts.slice(0, -1).map((item, index) => ({
    ...item, end: Math.min(starts[index + 1].start, item.start + SEGMENT_MAX_MS),
  }))
}

// Đoạn ngay trước lúc nút AI mất kết nối ngắn hơn 10 phút: giờ kết thúc thật lấy từ /list của MediaMTX
// (các đoạn liền nhau gộp thành một khoảng), để chỗ trống trên thanh thời gian đúng
export function trueEnd(segment: Segment, spans: Array<{ start: number; end: number }>): number {
  const span = spans.find(item => item.start <= segment.start + 1000 && segment.start < item.end)
  return span ? Math.min(segment.end, span.end) : segment.end
}

// Khung giờ đếm không vắt qua nửa đêm: xét ngày (giờ VN) của đầu và cuối đoạn
export function overlapsSessionWindow(segment: { start: number; end: number }, history: ScheduleVersion[] | undefined): boolean {
  const firstDay = vnDateOf(new Date(segment.start))
  const days = [firstDay, addDays(firstDay, 1)].filter(day => day <= vnDateOf(new Date(segment.end)))
  return days.some(day => {
    const windows = windowsOn(scheduleOn(history, day), day)
    return [windows.morning, windows.evening].some(window => {
      const { start, end } = windowInterval(day, window)
      return segment.start < end.getTime() && segment.end > start.getTime()
    })
  })
}

async function freeBytes(dir: string): Promise<number> {
  const stats = await fs.statfs(dir)
  return stats.bavail * stats.bsize
}

async function removeFile(file: string): Promise<number> {
  try {
    const { size } = await fs.stat(file)
    await fs.unlink(file)
    return size
  } catch {
    // MediaMTX vừa tự xoá đoạn quá hạn
    return 0
  }
}

interface CameraRecording { history: ScheduleVersion[] | undefined; removedAt?: Date }

// Lịch đếm của nhà chứa từng camera; camera không còn nhà thì không có, đoạn của nó chờ MediaMTX xoá.
// Camera gỡ trong số ngày giữ vẫn tính: đoạn ghi trước lúc gỡ còn chờ trên ổ vẫn được chuyển lên kho để xem lại
async function scheduleByCamera(deviceIds: string[]): Promise<Map<string, CameraRecording>> {
  const cameras = await CameraNode.find({
    device_id: { $in: deviceIds }, $or: [IN_SERVICE, { decommissioned_at: { $gte: removedWithinRetention() } }],
  }).select('device_id house_id decommissioned_at').lean()
  const houses = await House.find({ _id: { $in: cameras.map(camera => camera.house_id) } }).select('counting_schedule_history').lean()
  const historyByHouse = new Map(houses.map(house => [String(house._id), house.counting_schedule_history]))
  const result = new Map<string, CameraRecording>()
  for (const camera of cameras) {
    if (!historyByHouse.has(String(camera.house_id))) continue
    result.set(camera.device_id, { history: historyByHouse.get(String(camera.house_id)), removedAt: camera.decommissioned_at })
  }
  return result
}

// Giữ đoạn chồng lên khung giờ đếm; camera đã gỡ thì chỉ đoạn bắt đầu trước lúc gỡ (nút AI chưa tắt vẫn có thể đẩy tiếp)
const keepSegment = (segment: Segment, camera: CameraRecording) =>
  overlapsSessionWindow(segment, camera.history) && (!camera.removedAt || segment.start < camera.removedAt.getTime())

// Đoạn mới nhất của một camera (đang ghi, hoặc đoạn cuối khi nút AI đã ngừng)
export function latestSegment(dir: string, fileNames: string[]): Segment | null {
  const latest = fileNames
    .map(name => ({ file: path.join(dir, name), start: segmentStart(name) }))
    .filter((item): item is { file: string; start: number } => item.start !== null)
    .sort((a, b) => b.start - a.start)[0]
  return latest ? { ...latest, end: latest.start + SEGMENT_MAX_MS } : null
}

// Chuyển lên kho rồi mới xoá trên ổ; lỗi thì để lại, lần chạy sau thử tiếp
async function archiveSegments(
  streamPath: string, closed: Segment[], latest: Segment | null,
): Promise<{ archived: number; uploadFailed: boolean }> {
  const first = closed[0] ?? latest
  if (!first) return { archived: 0, uploadFailed: false }
  let spans: Array<{ start: number; end: number }>
  try {
    // Hỏi tới hiện tại chỉ khi cần biết đoạn mới nhất còn được ghi thêm không
    const to = latest ? Math.max(Date.now(), latest.end) : closed.at(-1)!.end
    spans = await recordedSpans(streamPath, new Date(first.start), new Date(to))
  } catch (err) {
    logger.warn('Recording spans unavailable, upload postponed', { streamPath, err })
    return { archived: 0, uploadFailed: false }
  }
  const segments = [...closed]
  const latestSpan = latest && spans.find(item => item.start <= latest.start + 1000 && latest.start < item.end)
  if (latest && latestSpan && latestSpan.end < Date.now() - SEGMENT_IDLE_MS) segments.push({ ...latest, end: latestSpan.end })
  let archived = 0
  for (const segment of segments) {
    // Không đóng gói lại được (thiếu ffmpeg, file hỏng) thì vẫn tải bản gốc: phát được từ đầu đoạn, tua chậm
    const playable = await remuxForBrowser(segment.file).catch((err: unknown) => {
      logger.warn('Recording remux failed, uploading the recorded file', { file: segment.file, err })
      return null
    })
    try {
      await putFile(recordingKey(streamPath, { start: segment.start, end: trueEnd(segment, spans) }), playable ?? segment.file, 'video/mp4')
    } catch (err) {
      logger.warn('Recording upload failed, kept on disk', { file: segment.file, err })
      return { archived, uploadFailed: true }
    } finally {
      if (playable) await fs.rm(playable, { force: true })
    }
    await removeFile(segment.file)
    archived++
  }
  return { archived, uploadFailed: false }
}

export async function archiveRecordings(root: string, minFreeBytes = RECORDING_MIN_FREE_BYTES) {
  const entries = await fs.readdir(root, { withFileTypes: true })
  const cameraDirs = entries.filter(entry => entry.isDirectory() && entry.name.startsWith('cam-')).map(entry => entry.name)
  const schedules = await scheduleByCamera(cameraDirs.map(name => name.slice('cam-'.length)))

  let outsideWindows = 0
  let archived = 0
  // Kho lỗi một lần thì các camera sau chờ lượt tới: khỏi đóng gói lại 160 MB mỗi camera rồi bỏ
  let storageReady = recordingStorageAllowed()
  if (!storageReady) logger.warn('Recordings kept on disk: STORAGE_DRIVER=local would serve them without sign-in')
  for (const name of cameraDirs) {
    const camera = schedules.get(name.slice('cam-'.length))
    if (!camera) continue
    const fileNames = await fs.readdir(path.join(root, name))
    const toArchive: Segment[] = []
    for (const segment of closedSegments(path.join(root, name), fileNames)) {
      if (keepSegment(segment, camera)) {
        toArchive.push(segment)
      } else {
        await removeFile(segment.file)
        outsideWindows++
      }
    }
    const latest = latestSegment(path.join(root, name), fileNames)
    const latestInWindow = latest && keepSegment(latest, camera) ? latest : null
    if (storageReady) {
      const result = await archiveSegments(name, toArchive, latestInWindow)
      archived += result.archived
      if (result.uploadFailed) storageReady = false
    }
  }

  // Kho lỗi lâu và ổ sắp đầy: bỏ đoạn cũ nhất còn trên ổ của mọi camera, trừ đoạn đang ghi
  let lowDisk = 0
  let free = await freeBytes(root)
  if (free >= minFreeBytes) return { archived, outsideWindows, lowDisk }
  const left: Segment[] = []
  for (const name of cameraDirs) left.push(...closedSegments(path.join(root, name), await fs.readdir(path.join(root, name))))
  left.sort((a, b) => a.start - b.start)
  for (const segment of left) {
    if (free >= minFreeBytes) break
    free += await removeFile(segment.file)
    lowDisk++
  }
  return { archived, outsideWindows, lowDisk }
}
