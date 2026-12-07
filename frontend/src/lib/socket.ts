import { io, Socket } from 'socket.io-client'
import { useAuthStore } from '@/stores/authStore'
import type { TelemetryUpdateEvent, RelayUpdateEvent, AlertNewEvent, DeviceStatusChangeEvent, AppNotification, BirdCountUpdateEvent, DataChangedEvent } from '@/types'

// Dev: '' = same-origin qua proxy của Vite. Production: VITE_WS_URL trỏ thẳng backend
const SOCKET_URL = import.meta.env.VITE_WS_URL || ''

let socket: Socket | null = null
const joinedZones = new Map<string, number>()
const joinedHouses = new Map<string, number>()

// Lazy-tạo 1 socket duy nhất cho cả app: connect/disconnect do useSocket() hook quản lý
export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      // Dạng hàm: gọi lại trước mỗi lần connect nên luôn lấy access token mới nhất
      auth: (cb) => cb({ token: useAuthStore.getState().accessToken }),
      transports: ['websocket'],
      autoConnect: false,
    })
    socket.on('connect', () => {
      joinedZones.forEach((_count, zoneId) => socket?.emit('JOIN_ZONE', { zoneId }))
      joinedHouses.forEach((_count, houseId) => socket?.emit('JOIN_HOUSE', { houseId }))
    })
  }
  return socket
}

export function joinZone(zoneId: string) {
  const count = joinedZones.get(zoneId) ?? 0
  joinedZones.set(zoneId, count + 1)
  if (count === 0) getSocket().emit('JOIN_ZONE', { zoneId })
}

export function leaveZone(zoneId: string) {
  const count = joinedZones.get(zoneId) ?? 0
  if (count <= 1) {
    joinedZones.delete(zoneId)
    getSocket().emit('LEAVE_ZONE', { zoneId })
    return
  }
  joinedZones.set(zoneId, count - 1)
}

// Room house:<houseId>: trạng thái camera, số đếm chim và cảnh báo của cả nhà yến
export function joinHouse(houseId: string) {
  const count = joinedHouses.get(houseId) ?? 0
  joinedHouses.set(houseId, count + 1)
  if (count === 0) getSocket().emit('JOIN_HOUSE', { houseId })
}

export function leaveHouse(houseId: string) {
  const count = joinedHouses.get(houseId) ?? 0
  if (count <= 1) {
    joinedHouses.delete(houseId)
    getSocket().emit('LEAVE_HOUSE', { houseId })
    return
  }
  joinedHouses.set(houseId, count - 1)
}

export function onTelemetryUpdate(cb: (data: TelemetryUpdateEvent) => void) {
  getSocket().on('TELEMETRY_UPDATE', cb)
  return () => getSocket().off('TELEMETRY_UPDATE', cb)
}

export function onRelayUpdate(cb: (data: RelayUpdateEvent) => void) {
  getSocket().on('RELAY_UPDATE', cb)
  return () => getSocket().off('RELAY_UPDATE', cb)
}


export function onAlertNew(cb: (data: AlertNewEvent) => void) {
  getSocket().on('ALERT_NEW', cb)
  return () => getSocket().off('ALERT_NEW', cb)
}

// thông báo trong ứng dụng mới của người đang đăng nhập (room user:<id>)
export function onNotificationNew(cb: (data: AppNotification) => void) {
  getSocket().on('NOTIFICATION_NEW', cb)
  return () => getSocket().off('NOTIFICATION_NEW', cb)
}

// Số đếm của cả nhà yến mỗi lần nút AI gửi tin phiên (room house:<houseId>)
export function onBirdCountUpdate(cb: (data: BirdCountUpdateEvent) => void) {
  getSocket().on('BIRD_COUNT_UPDATE', cb)
  return () => getSocket().off('BIRD_COUNT_UPDATE', cb)
}

// Dữ liệu chung vừa đổi ở đâu đó (thao tác của ai đó, job nền, thiết bị): màn đang mở tải lại
export function onDataChanged(cb: (data: DataChangedEvent) => void) {
  getSocket().on('DATA_CHANGED', cb)
  return () => getSocket().off('DATA_CHANGED', cb)
}

export function onDeviceStatusChange(cb: (data: DeviceStatusChangeEvent) => void) {
  getSocket().on('DEVICE_STATUS_CHANGE', cb)
  return () => getSocket().off('DEVICE_STATUS_CHANGE', cb)
}
