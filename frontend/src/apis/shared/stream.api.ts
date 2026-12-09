import api from '@/lib/axios'
import type { ApiResponse } from '@/types'

// Token xem live stream: video không qua backend, trình duyệt mở WebRTC (WHEP) tới MediaMTX ở đường `path`
export interface StreamToken {
  path: string
  token: string
  expires_in: number
}

export type RecordedSessionName = 'MORNING_EXIT' | 'EVENING_ENTRY'

// Một đoạn 10 phút trên kho file, url ký hết hạn sau 1 giờ
export interface RecordedSegment { start: string; end: string; url: string }

// Một phiên của ngày theo lịch đếm của nhà; spans là các khoảng có hình, chỗ trống là lúc nút AI mất kết nối
export interface RecordedSession {
  session: RecordedSessionName
  start: string
  end: string
  spans: Array<{ start: string; end: string }>
  segments: RecordedSegment[]
}

export interface SessionRecordings {
  date: string
  sessions: RecordedSession[]
}

// token 60 giây xem luồng trực tiếp của 1 camera
export const streamApi = {
  token: (cameraNodeId: string) =>
    api.get<ApiResponse<StreamToken>>(`/devices/camera-nodes/${cameraNodeId}/stream-token`),
  // Link khách (không đăng nhập, cho người hướng dẫn): `code` lấy từ `npm run guest-link`
  guestToken: async (code: string): Promise<StreamToken> =>
    (await api.get<ApiResponse<StreamToken>>(`/public/live/${encodeURIComponent(code)}`)).data.data,
  recordings: (cameraNodeId: string, date: string) =>
    api.get<ApiResponse<SessionRecordings>>(`/devices/camera-nodes/${cameraNodeId}/recordings`, { params: { date } }),
}
