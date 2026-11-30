import { Request, Response, NextFunction } from 'express'
import { validationResult } from 'express-validator'
import { AppError } from '@/utils/appError.util'

// Giá trị của trường bí mật không trả về client và không vào log lỗi
const SECRET_FIELD = /password|secret|token/i

export function validate(req: Request, res: Response, next: NextFunction): void {
  const errors = validationResult(req)
  if (!errors.isEmpty()) {
    const details = errors.array().map(error => (error.type === 'field' && SECRET_FIELD.test(error.path) ? { ...error, value: undefined } : error))
    next(new AppError(422, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ', details))
    return
  }
  next()
}
