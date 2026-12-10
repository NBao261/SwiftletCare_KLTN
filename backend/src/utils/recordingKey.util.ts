import { isLocalStorage } from '@/config/minio.config'
import { vnDateOf } from '@/utils/countingSchedule.util'

export interface StoredSegment { key: string; start: number; end: number }

// Giữ 15 ngày kể cả hôm nay (BR-36); kho có thể còn đoạn cũ hơn (tải lại làm vòng đời của kho tính lại từ đầu) nhưng không liệt kê
export const RECORDING_RETENTION_DAYS = 15

export function withinRetention(day: string): boolean {
  return day >= vnDateOf(new Date(Date.now() - (RECORDING_RETENTION_DAYS - 1) * 86_400_000))
}

// Mốc gỡ camera còn trong số ngày giữ: trước mốc này thì camera đã gỡ không còn bản ghi để xem lại
export const removedWithinRetention = () => new Date(Date.now() - RECORDING_RETENTION_DAYS * 86_400_000)

// Kho file: recordings/cam-<mã>/<ngày giờ VN>/<ms bắt đầu>-<ms kết thúc>.mp4. Thư mục theo ngày để danh sách
// một ngày chỉ liệt kê một tiền tố; giờ trong tên vì liệt kê không trả metadata
export const RECORDINGS_PREFIX = 'recordings'

export const recordingDayPrefix = (streamPath: string, day: string) => `${RECORDINGS_PREFIX}/${streamPath}/${day}/`

export const recordingKey = (streamPath: string, segment: { start: number; end: number }) =>
  `${recordingDayPrefix(streamPath, vnDateOf(new Date(segment.start)))}${segment.start}-${segment.end}.mp4`

const KEY_TIMES = /\/(\d+)-(\d+)\.mp4$/

export function parseRecordingKey(key: string): StoredSegment | null {
  const match = KEY_TIMES.exec(key)
  if (!match) return null
  const [start, end] = [Number(match[1]), Number(match[2])]
  return end > start ? { key, start, end } : null
}

// Ổ local phát file qua /files không đăng nhập, không hết hạn, và key bản ghi đoán được: chỉ dùng khi dev
export const recordingStorageAllowed = () => !(isLocalStorage() && process.env.NODE_ENV === 'production')
