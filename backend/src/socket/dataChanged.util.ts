import type { Server } from 'socket.io'

// Tách khỏi socket/index để service gọi được cả khi test giả lập socket/index
let server: Server | null = null

export const userRoom = (userId: string) => `user:${userId}`

// Tên nhóm dữ liệu vừa đổi (đoạn đầu của route: alerts, work-orders…); màn đang mở tự tải lại
export interface WsDataChanged { resources: string[] }

export function attachDataChanged(io: Server): void {
  server = io
}

// Gom 300 ms: một thao tác ghi nhiều bảng hay một job đóng nhiều cảnh báo chỉ thành một sự kiện
const DATA_CHANGED_BATCH_MS = 300
const changedForAll = new Set<string>()
const changedForUser = new Map<string, Set<string>>()
let flushTimer: ReturnType<typeof setTimeout> | null = null

function flushDataChanged(): void {
  flushTimer = null
  if (changedForAll.size > 0) server?.emit('DATA_CHANGED', { resources: [...changedForAll] })
  changedForUser.forEach((resources, userId) => server?.to(userRoom(userId)).emit('DATA_CHANGED', { resources: [...resources] }))
  changedForAll.clear()
  changedForUser.clear()
}

// Không kèm id hay dữ liệu: client tải lại qua API, nơi quyền vẫn được kiểm; userId = chỉ các tab của người đó
export function emitDataChanged(resource: string, userId?: string): void {
  if (!server) return
  if (userId) {
    const resources = changedForUser.get(userId) ?? new Set<string>()
    resources.add(resource)
    changedForUser.set(userId, resources)
  } else {
    changedForAll.add(resource)
  }
  if (!flushTimer) {
    flushTimer = setTimeout(flushDataChanged, DATA_CHANGED_BATCH_MS)
    flushTimer.unref?.()
  }
}
