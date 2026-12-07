import type { NextFunction, Request, Response } from 'express'
import { emitDataChanged } from '@/socket/dataChanged.util'

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
// Gọi từ thiết bị, MediaMTX hay EMQX: không phải thao tác của người dùng
const MACHINE_ROUTES = new Set(['internal', 'agent', 'firmware', 'health'])
// Hộp thông báo là của riêng từng người
const PERSONAL_ROUTES = new Set(['notifications'])

// Nhóm dữ liệu một yêu cầu ghi đã đổi, null khi không cần báo ai
export function changedResource(method: string, path: string): string | null {
  if (!WRITE_METHODS.has(method)) return null
  const resource = path.split('/')[1] ?? ''
  if (!resource || MACHINE_ROUTES.has(resource)) return null
  return resource
}

// Ghi thành công thì báo mọi màn đang mở tải lại, để mọi vai trò thấy ngay mà không phải F5
export function liveSync(req: Request, res: Response, next: NextFunction): void {
  const resource = changedResource(req.method, req.path)
  if (resource) {
    res.on('finish', () => {
      // Đăng nhập, làm mới token, quên mật khẩu chưa có người dùng: không đổi dữ liệu ai đang xem
      const userId = (req.user as Request['user'] | undefined)?._id
      if (res.statusCode >= 400 || !userId) return
      emitDataChanged(resource, PERSONAL_ROUTES.has(resource) ? userId : undefined)
    })
  }
  next()
}
