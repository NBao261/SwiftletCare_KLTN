import crypto from 'crypto'
import jwt from 'jsonwebtoken'
import { Types } from 'mongoose'
import { CameraNode, IN_SERVICE, originalDeviceId } from '@/models/device.model'
import { listKeys, presignedGetUrl } from '@/config/minio.config'
import { House } from '@/models/houseZone.model'
import { verifyBrokerCredential } from '@/services/provisionedDevice.service'
import { scheduleOn, vnDateOf, windowInterval, windowsOn } from '@/utils/countingSchedule.util'
import { assertHouseAccess } from '@/utils/farmAccess.util'
import { parseRecordingKey, recordingDayPrefix, recordingStorageAllowed, withinRetention, type StoredSegment } from '@/utils/recordingKey.util'
import {
  BadRequestError, NotFoundError, ServiceUnavailableError, UnauthorizedError,
} from '@/utils/appError.util'
import type { CurrentUser } from '@/types'

// Video không đi qua backend. cam-<id>: đã vẽ khung, xem bằng token; cam-<id>-raw: chỉ pipeline đọc

// Ngắn để lộ ra cũng hết hạn nhanh
export const STREAM_TOKEN_TTL_SEC = 60
const RAW_SUFFIX = '-raw'
const STREAM_PATH = /^cam-[A-Za-z0-9_-]+$/

// Để trống = chưa dựng máy chủ video
function env(name: 'STREAM_TOKEN_SECRET' | 'STREAM_AUTH_KEY' | 'STREAM_PUBLISH_SECRET'): string | undefined {
  return process.env[name] || undefined
}

// Hằng thời gian: không lộ khóa qua thời gian phản hồi
function safeEqual(a: unknown, b: string | undefined): boolean {
  if (typeof a !== 'string' || !b) return false
  const h = (s: string) => crypto.createHash('sha256').update(s).digest()
  return crypto.timingSafeEqual(h(a), h(b))
}

// Quyền trước cấu hình: người không có quyền luôn nhận 403, không phải 503
// removed: camera đã gỡ trong số ngày giữ bản ghi vẫn xem lại được (BR-36); xem trực tiếp thì không
async function viewableCamera(cameraNodeId: string, user: CurrentUser, removed = false) {
  const node = await CameraNode.findOne({ _id: cameraNodeId, ...(removed ? {} : IN_SERVICE) })
    .select('device_id house_id registered_at decommissioned_at').lean()
  if (!node || (node.decommissioned_at && !withinRetention(vnDateOf(node.decommissioned_at)))) throw NotFoundError('Không tìm thấy camera')
  await assertHouseAccess(String(node.house_id), user)
  const secret = env('STREAM_TOKEN_SECRET')
  if (!secret) throw ServiceUnavailableError('Máy chủ video chưa được cấu hình')

  // Đường stream theo device_id gốc: device_id đăng ký lại ở chỗ khác thì bản cũ mang hậu tố retired
  return { node, path: streamPathOf(originalDeviceId(node.device_id)), secret }
}

function streamPathOf(deviceId: string): string {
  const path = `cam-${deviceId}`
  // "x-raw" trùng tên hình gốc của camera "x"
  if (!STREAM_PATH.test(path) || path.endsWith(RAW_SUFFIX)) {
    throw BadRequestError('device_id của camera không dùng được làm tên stream (chỉ chữ, số, "-", "_", không kết thúc bằng "-raw")')
  }
  return path
}

// guest: token của link khách, chỉ xem trực tiếp (action read), không xem lại bản ghi (playback)
const signViewerToken = (path: string, secret: string, guest = false) =>
  jwt.sign(guest ? { path, guest: true } : { path }, secret, { expiresIn: STREAM_TOKEN_TTL_SEC })

// Cùng token cho live stream và xem lại bản ghi của camera đó
export async function issueStreamToken(cameraNodeId: string, user: CurrentUser) {
  const { path, secret } = await viewableCamera(cameraNodeId, user)
  return { path, token: signViewerToken(path, secret), expires_in: STREAM_TOKEN_TTL_SEC }
}

// Link khách cho người hướng dẫn xem không cần đăng nhập: `<id camera>.<HMAC của id, khoá STREAM_TOKEN_SECRET>`.
// Không hết hạn; thu hồi bằng cách đổi STREAM_TOKEN_SECRET (mọi link khách cũ hỏng, token 60 giây tự hết)
const guestSignature = (cameraNodeId: string, secret: string) =>
  crypto.createHmac('sha256', secret).update(`guest:${cameraNodeId}`).digest('base64url')

export function guestCode(cameraNodeId: string): string {
  const secret = env('STREAM_TOKEN_SECRET')
  if (!secret) throw ServiceUnavailableError('Máy chủ video chưa được cấu hình')
  return `${cameraNodeId}.${guestSignature(cameraNodeId, secret)}`
}

// Sai mã, camera đã gỡ hay không có: cùng một 404, không lộ camera nào tồn tại
export async function issueGuestStreamToken(code: string) {
  const secret = env('STREAM_TOKEN_SECRET')
  if (!secret) throw ServiceUnavailableError('Máy chủ video chưa được cấu hình')
  const [cameraNodeId, signature, ...extra] = code.split('.')
  if (extra.length || !Types.ObjectId.isValid(cameraNodeId) || !safeEqual(signature, guestSignature(cameraNodeId, secret))) {
    throw NotFoundError('Không tìm thấy camera')
  }
  const node = await CameraNode.findOne({ _id: cameraNodeId, ...IN_SERVICE }).select('device_id').lean()
  if (!node) throw NotFoundError('Không tìm thấy camera')
  const path = streamPathOf(node.device_id)
  return { path, token: signViewerToken(path, secret, true), expires_in: STREAM_TOKEN_TTL_SEC }
}

export interface TimeSpanIso { start: string; end: string }

// Đoạn có hình cắt theo khung; chỗ trống giữa các đoạn là lúc nút AI không đẩy hình
export function clipSpans(spans: Array<{ start: number; end: number }>, start: number, end: number): TimeSpanIso[] {
  return spans
    .map(span => ({ start: Math.max(span.start, start), end: Math.min(span.end, end) }))
    .filter(span => span.end > span.start)
    .sort((a, b) => a.start - b.start)
    .map(span => ({ start: new Date(span.start).toISOString(), end: new Date(span.end).toISOString() }))
}

const PLAYBACK_TIMEOUT_MS = 5000

// /list của playback server MediaMTX: [{ start, duration (giây) }], các đoạn liền nhau gộp một khoảng. 404 = không có
// đoạn nào trong khoảng, 400 = camera chưa ghi lần nào (chưa có thư mục); tham số do backend tự dựng nên 400 không do người dùng.
// Chỉ job chuyển bản ghi lên kho gọi, để biết giờ kết thúc thật của đoạn
export async function recordedSpans(path: string, from: Date, to: Date) {
  const baseUrl = process.env.MEDIAMTX_PLAYBACK_URL
  const secret = env('STREAM_TOKEN_SECRET')
  if (!baseUrl || !secret) throw ServiceUnavailableError('Máy chủ video chưa được cấu hình')
  const query = new URLSearchParams({
    path, start: from.toISOString(), end: to.toISOString(), token: signViewerToken(path, secret),
  })
  let response: Response
  try {
    response = await fetch(`${baseUrl.replace(/\/$/, '')}/list?${query}`, { signal: AbortSignal.timeout(PLAYBACK_TIMEOUT_MS) })
  } catch {
    throw ServiceUnavailableError('Máy chủ video không phản hồi')
  }
  if (response.status === 404 || response.status === 400) return []
  if (!response.ok) throw ServiceUnavailableError('Máy chủ video không phản hồi')
  const body: unknown = await response.json()
  if (!Array.isArray(body)) return []
  return body.flatMap((item: unknown) => {
    const { start, duration } = (item ?? {}) as { start?: unknown; duration?: unknown }
    const startMs = typeof start === 'string' ? Date.parse(start) : NaN
    if (!Number.isFinite(startMs) || typeof duration !== 'number' || duration <= 0) return []
    return [{ start: startMs, end: startMs + duration * 1000 }]
  })
}

export const RECORDED_SESSIONS = ['MORNING_EXIT', 'EVENING_ENTRY'] as const
// Link ký của một đoạn; hết hạn giữa chừng thì trang tải lại danh sách
export const RECORDING_URL_TTL_SEC = 3600

async function storedSegments(path: string, day: string): Promise<StoredSegment[]> {
  if (!recordingStorageAllowed()) throw ServiceUnavailableError('Kho bản ghi chưa được cấu hình')
  try {
    const keys = await listKeys(recordingDayPrefix(path, day))
    return keys.flatMap(key => parseRecordingKey(key) ?? []).sort((a, b) => a.start - b.start)
  } catch {
    throw ServiceUnavailableError('Kho bản ghi không phản hồi')
  }
}

// Các phiên của một ngày (giờ VN) theo lịch đếm của nhà, mỗi phiên kèm khoảng có hình và các đoạn đã lên kho
// (link ký để trình duyệt tải thẳng từ kho, không qua VPS)
export async function listRecordings(cameraNodeId: string, date: string | undefined, user: CurrentUser) {
  const { node, path } = await viewableCamera(cameraNodeId, user, true)
  const day = date ?? vnDateOf(new Date())
  const house = await House.findById(node.house_id).select('counting_schedule_history').lean()
  const windows = windowsOn(scheduleOn(house?.counting_schedule_history, day), day)
  const intervals = [windowInterval(day, windows.morning), windowInterval(day, windows.evening)]
  // Chỉ đoạn trong thời gian camera này lắp ở nhà: cùng device_id gỡ rồi lắp nhà khác thì mỗi nhà chỉ thấy phần của mình
  const from = node.registered_at.getTime()
  const until = node.decommissioned_at?.getTime() ?? Infinity
  const stored = withinRetention(day)
    ? (await storedSegments(path, day)).filter(segment => segment.end > from && segment.start < until)
    : []
  const sessions = await Promise.all(RECORDED_SESSIONS.map(async (session, index) => {
    const [start, end] = [intervals[index].start.getTime(), intervals[index].end.getTime()]
    const inSession = stored.filter(segment => segment.start < end && segment.end > start)
    return {
      session,
      start: intervals[index].start.toISOString(),
      end: intervals[index].end.toISOString(),
      spans: clipSpans(inSession, start, end),
      segments: await Promise.all(inSession.map(async segment => ({
        start: new Date(segment.start).toISOString(),
        end: new Date(segment.end).toISOString(),
        url: await presignedGetUrl(segment.key, RECORDING_URL_TTL_SEC),
      }))),
    }
  }))
  return { date: day, sessions }
}

export interface MediaMtxAuthRequest {
  action?: string
  path?: string
  user?: string
  password?: string
  token?: string
  query?: string
}

function viewerTokens(body: MediaMtxAuthRequest): string[] {
  const fromQuery = new URLSearchParams(body.query ?? '').get('token')
  return [body.token, fromQuery, body.password].filter((t): t is string => !!t)
}

// Nút AI đăng nhập bằng mã thiết bị và mật khẩu broker của chính nó: chỉ đẩy lên cam-<mã>, cam-<mã>-raw và đọc cam-<mã>-raw.
// Lộ một máy chỉ lộ hình của camera đó, thu hồi mục kho là ngắt luôn hình
async function isOwnCameraNode(body: MediaMtxAuthRequest, path: string): Promise<boolean> {
  const deviceId = body.user
  if (!deviceId || !body.password || (path !== `cam-${deviceId}` && path !== `cam-${deviceId}${RAW_SUFFIX}`)) return false
  if (!(await verifyBrokerCredential(deviceId, body.password))) return false
  return !!(await CameraNode.exists({ device_id: deviceId, ...IN_SERVICE }))
}

// MediaMTX coi mọi mã khác 2xx là từ chối
export async function authorizeStream(key: unknown, body: MediaMtxAuthRequest): Promise<void> {
  if (!safeEqual(key, env('STREAM_AUTH_KEY'))) throw UnauthorizedError('Sai khóa')

  const path = body.path ?? ''
  if (!STREAM_PATH.test(path)) throw UnauthorizedError('Không được phép')
  // STREAM_PUBLISH_SECRET dùng chung: giữ tới khi mọi nút AI đã cài lại bằng mã cài đặt
  const isService = safeEqual(body.password, env('STREAM_PUBLISH_SECRET'))
  const isOwnNode = !isService && await isOwnCameraNode(body, path)
  if (isOwnNode && (body.action === 'publish' || (body.action === 'read' && path.endsWith(RAW_SUFFIX)))) return

  if (body.action === 'publish' && isService) return
  if (body.action === 'read' || body.action === 'playback') {
    if (isService && body.action === 'read') return
    const secret = env('STREAM_TOKEN_SECRET')
    if (secret && !path.endsWith(RAW_SUFFIX)) {
      for (const token of viewerTokens(body)) {
        try {
          const payload = jwt.verify(token, secret) as { path?: string; guest?: boolean }
          if (payload.path === path && !(payload.guest && body.action === 'playback')) return
        } catch { /* hết hạn hoặc sai chữ ký: thử cách truyền token khác */ }
      }
    }
  }
  // 401 để client RTSP gửi lại kèm mật khẩu
  throw UnauthorizedError('Không được phép')
}
