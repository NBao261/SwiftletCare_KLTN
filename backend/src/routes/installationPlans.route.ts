import { Router } from 'express'
import { body, param, query } from 'express-validator'
import multer from 'multer'
import * as installationPlanController from '@/controllers/installationPlans.controller'
import { authenticate, requireRole } from '@/middlewares/auth.middleware'
import { validate } from '@/middlewares/validate.middleware'
import { INSTALLATION_PLAN_STATUSES, PLAN_PROBLEMS } from '@/models/installationPlan.model'
import { MAX_PHOTO_BYTES } from '@/services/workOrder.service'
import {
  EXTRA_CHECKLIST_ITEM_MAX, MAX_AI_NODES_PER_HOUSE, MAX_CONTROLLERS_PER_ZONE, MAX_EXTRA_CHECKLIST, PLAN_NOTE_MAX,
} from '@/services/installationPlan.service'

const router = Router()
router.use(authenticate)

const idParam = param('id').isMongoId()
const photoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } })
// Service kiểm nhà của Kỹ thuật viên; chuyên gia không tham gia lắp đặt
const READERS = ['FARM_OWNER', 'FARM_TECHNICIAN', 'ADMIN'] as const
const RECEIVERS = ['FARM_OWNER', 'FARM_TECHNICIAN'] as const

const planBody = [
  body('zones').isArray({ max: 50 }),
  body('zones.*.zone_id').isString().isMongoId(),
  body('zones.*.controllers').isInt({ min: 0, max: MAX_CONTROLLERS_PER_ZONE }).toInt(),
  body('cameras').isInt({ min: 0, max: MAX_AI_NODES_PER_HOUSE }).toInt(),
  body('note').optional().isString().isLength({ max: PLAN_NOTE_MAX }),
  body('extra_checklist').optional().isArray({ max: MAX_EXTRA_CHECKLIST }),
  body('extra_checklist.*').isString().trim().notEmpty().isLength({ max: EXTRA_CHECKLIST_ITEM_MAX }),
  body(['skip_checklist.SENSOR', 'skip_checklist.CAMERA']).optional().isArray({ max: 10 }),
  body(['skip_checklist.SENSOR.*', 'skip_checklist.CAMERA.*']).isInt({ min: 0, max: 9 }).toInt(),
]
const reason = body('reason').isString().trim().notEmpty().isLength({ max: 1000 })

router.get('/',
  requireRole(...READERS),
  query('houseId').optional().isString().isMongoId(),
  query('status').optional().isString().isIn(INSTALLATION_PLAN_STATUSES),
  validate, installationPlanController.list)
router.post('/', requireRole('FARM_OWNER'), body('house_id').isString().isMongoId(), ...planBody, validate, installationPlanController.create)
router.get('/:id', requireRole(...READERS), idParam, validate, installationPlanController.getOne)
router.put('/:id', requireRole('FARM_OWNER'), idParam, ...planBody, validate, installationPlanController.update)
router.post('/:id/submit', requireRole('FARM_OWNER'), idParam, validate, installationPlanController.submit)
router.post('/:id/cancel', requireRole('FARM_OWNER'), idParam, reason, validate, installationPlanController.cancel)
router.post('/:id/return', requireRole('ADMIN'), idParam, reason, validate, installationPlanController.returnPlan)
router.post('/:id/allocate',
  requireRole('ADMIN'), idParam,
  body('items').isArray({ min: 1, max: 100 }),
  body('items.*.index').isInt({ min: 0 }).toInt(),
  body('items.*.provisioned_device_id').isString().isMongoId(),
  validate, installationPlanController.allocate)
router.post('/:id/receive', requireRole(...RECEIVERS), idParam,
  body('deviceId').isString().trim().notEmpty().isLength({ max: 40 }),
  validate, installationPlanController.receive)
router.post('/:id/report',
  requireRole(...RECEIVERS),
  photoUpload.single('photo'),
  idParam,
  body('index').isInt({ min: 0 }).toInt(),
  body('problem').isString().isIn(PLAN_PROBLEMS),
  body('note').optional().isString().isLength({ max: 1000 }),
  validate, installationPlanController.report)

export default router
