import { Request, Response } from 'express'
import rateLimit, { type Options } from 'express-rate-limit'
import logger from '@/utils/logger.util'
import { loggablePath } from '@/utils/requestLog.util'

// Chỉ chặn dò mật khẩu và spam thư, đếm theo IP. API đã đăng nhập không giới hạn: web tải lại nhiều thứ một lúc mỗi khi
// dữ liệu đổi, giới hạn theo tài khoản làm người dùng bị chặn giữa chừng

const MINUTE_MS = 60_000

const envNumber = (key: string, fallback: number): number => {
  const value = Number(process.env[key])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

function handleLimitReached(req: Request, res: Response, _next: unknown, options: Options): void {
  const resetTime = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit?.resetTime
  const retryAfterSec = resetTime
    ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
    : Math.ceil(options.windowMs / 1000)
  res.setHeader('Retry-After', String(retryAfterSec))
  logger.warn('Rate limit reached', { path: loggablePath(req), method: req.method })
  res.status(options.statusCode).json({
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: `Thao tác quá nhanh. Thử lại sau ${retryAfterSec} giây`,
      details: { retryAfterSec },
    },
  })
}

const common = { standardHeaders: true, legacyHeaders: true, handler: handleLimitReached } as const

const authWindowMs = envNumber('AUTH_RATE_LIMIT_WINDOW_MS', 15 * MINUTE_MS)
const authLimit = envNumber('AUTH_RATE_LIMIT_MAX', 10)

// Chỉ đếm lần sai: người nhập đúng không bị trừ suất
export const loginLimiter = rateLimit({
  ...common,
  windowMs: authWindowMs,
  limit: authLimit,
  skipSuccessfulRequests: true,
})

// Đếm mọi lần: mỗi lần là 1 email
export const passwordResetLimiter = rateLimit({
  ...common,
  windowMs: authWindowMs,
  limit: authLimit,
})
