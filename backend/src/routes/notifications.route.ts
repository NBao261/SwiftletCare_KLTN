import { Router } from 'express'
import { body, param, query } from 'express-validator'
import * as notificationController from '@/controllers/notifications.controller'
import { authenticate } from '@/middlewares/auth.middleware'
import { validate } from '@/middlewares/validate.middleware'
import { LIMITS } from '@/utils/inputRules.util'

const router = Router()
router.use(authenticate)

router.get('/', query('unread').optional().isString().isIn(['true', 'false']), validate, notificationController.list)
// Xoá đã đọc tách riêng khỏi xoá đã chọn: client gửi thiếu ids thì bị 422, không lỡ xoá hết
router.delete('/',
  body('ids').isArray({ min: 1, max: LIMITS.notificationIdsPerDelete }), body('ids.*').isString().isMongoId(),
  validate, notificationController.deleteSelected)
// Trước '/:id/read'
router.delete('/read', notificationController.deleteAllRead)
router.put('/read-all', notificationController.markAllRead)
router.put('/:id/read', param('id').isMongoId(), validate, notificationController.markRead)
router.post('/push-tokens', body('token').isString().bail().trim().notEmpty().isLength({ max: LIMITS.pushToken }), body('platform').isIn(['android', 'ios']), validate, notificationController.registerPushToken)
router.delete('/push-tokens', body('token').isString().bail().trim().notEmpty().isLength({ max: LIMITS.pushToken }), validate, notificationController.removePushToken)

export default router
