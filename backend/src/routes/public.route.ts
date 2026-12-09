import { Router } from 'express'
import { param } from 'express-validator'
import * as streamController from '@/controllers/stream.controller'
import { validate } from '@/middlewares/validate.middleware'

// Không cần đăng nhập: mỗi route tự kiểm mã trong đường dẫn
const router = Router()

router.get('/live/:code', param('code').isString().isLength({ max: 100 }), validate, streamController.getGuestStreamToken)

export default router
