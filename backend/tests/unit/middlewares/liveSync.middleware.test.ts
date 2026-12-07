import { EventEmitter } from 'events'
import type { NextFunction, Request, Response } from 'express'
import { changedResource, liveSync } from '@/middlewares/liveSync.middleware'
import { emitDataChanged } from '@/socket/dataChanged.util'

jest.mock('@/socket/dataChanged.util', () => ({ emitDataChanged: jest.fn() }))

function run(method: string, path: string, statusCode: number, userId?: string) {
  const res = Object.assign(new EventEmitter(), { statusCode }) as unknown as Response
  const req = { method, path, user: userId ? { _id: userId } : undefined } as unknown as Request
  const next = jest.fn() as NextFunction
  liveSync(req, res, next)
  ;(res as unknown as EventEmitter).emit('finish')
  return next
}

describe('changedResource', () => {
  it('lấy đoạn đầu của route ghi', () => {
    expect(changedResource('POST', '/work-orders/abc/start')).toBe('work-orders')
    expect(changedResource('PUT', '/farms/houses/h1/roster')).toBe('farms')
  })
  it('bỏ yêu cầu đọc và route của máy', () => {
    expect(changedResource('GET', '/alerts')).toBeNull()
    expect(changedResource('POST', '/internal/mqtt-auth')).toBeNull()
    expect(changedResource('POST', '/agent/enroll')).toBeNull()
  })
})

describe('liveSync', () => {
  beforeEach(() => jest.clearAllMocks())

  it('ghi thành công thì báo mọi người', () => {
    const next = run('PUT', '/alerts/a1/acknowledge', 200, 'u1')
    expect(next).toHaveBeenCalled()
    expect(emitDataChanged).toHaveBeenCalledWith('alerts', undefined)
  })
  it('hộp thông báo chỉ báo chính người đó', () => {
    run('PUT', '/notifications/read-all', 200, 'u1')
    expect(emitDataChanged).toHaveBeenCalledWith('notifications', 'u1')
  })
  it('lỗi hoặc chưa đăng nhập thì không báo', () => {
    run('PUT', '/alerts/a1/acknowledge', 403, 'u1')
    run('POST', '/auth/login', 200)
    expect(emitDataChanged).not.toHaveBeenCalled()
  })
})
