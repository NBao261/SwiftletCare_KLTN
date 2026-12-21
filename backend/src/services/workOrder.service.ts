import { randomUUID } from 'crypto'
import { Types } from 'mongoose'
import { Alert, IAlert, OPEN_ALERT_STATUSES } from '@/models/alert.model'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import { Telemetry } from '@/models/telemetry.model'
import { User } from '@/models/user.model'
import {
  ChecklistItem, DeviceLeftKind, IWorkOrder, OPEN_WORK_ORDER_STATUSES, SiteCause, VisitOutcome, WorkOrder, WorkOrderHistoryEntry,
  WorkOrderOrigin, WorkOrderStatus,
} from '@/models/workOrder.model'
import { CameraNode, SensorNode } from '@/models/device.model'
import { ProvisionedDevice } from '@/models/provisionedDevice.model'
import { InstallationPlan, type IInstallationPlan, type PlanProblem } from '@/models/installationPlan.model'
import { ParameterReview } from '@/models/parameterReview.model'
import { findAlertHouse, ESCALATION_MS } from '@/services/alertRouting.service'
import { logAction } from '@/services/auditLog.service'
import { findRecipients, notifyAdmins, notifyUser } from '@/services/notification.service'
import { proposeParameterChange, type ParameterProposal } from '@/services/parameterReview.service'
import { isInService, isReservedElsewhere, revokeProvisionedDevice } from '@/services/provisionedDevice.service'
import { recordMaintenance } from '@/services/maintenanceRecord.service'
import { presignedGetUrl, putObject, removeObject } from '@/config/minio.config'
import { AppError, BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '@/utils/appError.util'
import {
  activeHouseTechnicianIds, activeTechnicianOnDuty, assertFarmAccess, assertHouseAccess, assertNodeHouseAccess, listAccessibleFarmIds,
  excludeDeletedPlaces, listAssignedHouseIds,
} from '@/utils/farmAccess.util'
import { paginate } from '@/utils/helpers.util'
import logger from '@/utils/logger.util'
import type { AlertType, CurrentUser, Thresholds } from '@/types'
import { THRESHOLD_KEYS, assertValidThresholds } from '@/utils/thresholds.util'
import {
  BIRD_COUNT_TUNING_KEYS, DETECTION_TUNING_KEYS, assertValidBirdCountTuning, assertValidDetectionTuning, resolveBirdCountTuning,
  resolveDetectionTuning,
} from '@/utils/detectionTuning.util'
import { WORK_ORDER_STATUS_LABEL } from '@/utils/displayLabel.util'

export const RECOVERY_VERIFY_MIN = 10
export const RECOVERY_VERIFY_MS = RECOVERY_VERIFY_MIN * 60_000
export const WORK_ORDER_OFFLINE_DELAY_MIN = 30
// Vi phạm ngưỡng mà điều khiển tự động chưa kéo về trong 1 giờ thì cần người tới nhà
export const BREACH_VISIT_MIN = 60

// Cũng là các loại phải có nguyên nhân khi đóng
export const AUTO_WORK_ORDER_TYPES: AlertType[] = [
  'MISTING_INEFFECTIVE', 'ACTUATOR_FAULT', 'SENSOR_FAULT', 'RS485_BUS_FAILURE', 'SPEAKER_FAILURE',
]
const OUTAGE_TYPES: AlertType[] = ['NODE_OFFLINE', 'EDGE_AI_DEGRADED']

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024
export const MAX_WORK_ORDER_PHOTOS = 5
// Bảo trì phải có ảnh làm bằng chứng: ảnh của phiếu hoặc của một mục checklist
export const MIN_PREVENTIVE_PHOTOS = 1
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export interface UploadedPhoto { buffer: Buffer; mimetype: string; size: number }

// Ảnh sai → 400 trước khi lưu ảnh nào
export async function storePhotos(files: UploadedPhoto[], prefix: string): Promise<string[]> {
  for (const file of files) {
    if (!PHOTO_TYPES[file.mimetype]) throw BadRequestError('Ảnh phải là JPEG, PNG hoặc WebP')
    if (file.size > MAX_PHOTO_BYTES) throw BadRequestError('Mỗi ảnh tối đa 5 MB')
  }
  // Khoá ngẫu nhiên: 2 request cùng mili giây không ghi đè nhau
  return Promise.all(files.map(async file => {
    const key = `${prefix}/${randomUUID()}.${PHOTO_TYPES[file.mimetype]}`
    await putObject(key, file.buffer, file.mimetype)
    return key
  }))
}

export const photoUrls = (keys: string[] | undefined): Promise<string[]> => Promise.all((keys ?? []).map(k => presignedGetUrl(k)))

// Ảnh đã lưu mà lần ghi bị từ chối (409) thì xoá, kẻo nằm lại kho không bản ghi nào trỏ tới. Xoá lỗi chỉ ghi log
export async function discardPhotos(keys: Array<string | undefined>): Promise<void> {
  await Promise.all(keys.filter((key): key is string => !!key).map(key => removeObject(key).catch((err: Error) =>
    logger.warn('Không xoá được ảnh của lần ghi bị từ chối', { key, err: err.message }))))
}

// Chạy lần ghi; lỗi thì xoá ảnh vừa lưu rồi ném lại
export async function withStoredPhotos<T>(keys: Array<string | undefined>, write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (err) {
    await discardPhotos(keys)
    throw err
  }
}

async function ownerIdsOf(farmId: unknown): Promise<string[]> {
  return (await findRecipients(String(farmId))).map(u => String(u._id))
}

// Nhà không có thợ thì Farm Owner
async function handlerIds(wo: IWorkOrder): Promise<string[]> {
  return wo.assignee_id ? [String(wo.assignee_id)] : ownerIdsOf(wo.farm_id)
}

async function notifyAll(userIds: string[], wo: IWorkOrder, title: string, body: string): Promise<void> {
  await Promise.all(userIds.map(id => notifyUser(id, { title, body, ref: { kind: 'work_order', id: String(wo._id) } })))
}

// Nhắc phiếu bảo trì chưa làm: người đang giữ phiếu, thêm Farm Owner khi kế hoạch đã quá hạn
export async function remindPreventiveWorkOrder(wo: IWorkOrder, alsoOwners: boolean, title: string, body: string): Promise<void> {
  const recipients = new Set(await handlerIds(wo))
  if (alsoOwners) for (const id of await ownerIdsOf(wo.farm_id)) recipients.add(id)
  await notifyAll([...recipients], wo, title, body)
}

function historyEntry(from: WorkOrderStatus | undefined, to: WorkOrderStatus, by?: string, note?: string) {
  return { from, to, by: by as never, note, at: new Date() }
}

// Gọi trước khi lưu việc gỡ, thay, dời: lỗi ở đây thì thiết bị chưa đổi gì. Cảnh báo đóng theo việc đó không được job kiểm
// coi là đã phục hồi. Trạng thái phiếu giữ nguyên; một lệnh ghi cho mọi phiếu. Phiếu phòng ngừa đóng theo checklist nên không đụng
export async function markDeviceLeft(nodeId: unknown, kind: DeviceLeftKind, user: CurrentUser, note: string): Promise<IWorkOrder[]> {
  const ids = await WorkOrder.find({ node_id: nodeId, is_open: true, kind: 'REPAIR' }).distinct('_id')
  if (ids.length === 0) return []
  const at = new Date()
  await WorkOrder.updateMany({ _id: { $in: ids }, is_open: true }, [{
    $set: {
      device_left: { $literal: { kind, at } },
      history: { $concatArrays: ['$history', [{ from: '$status', to: '$status', by: new Types.ObjectId(user._id), note: { $literal: note }, at }]] },
    },
  }])
  return WorkOrder.find({ _id: { $in: ids }, 'device_left.at': at })
}

// Gọi sau khi thao tác thiết bị đã xong. Thông báo hỏng không được làm hỏng việc gỡ, thay, dời
export async function notifyDeviceLeft(orders: IWorkOrder[], kind: DeviceLeftKind, user: CurrentUser, note: string): Promise<void> {
  for (const wo of orders) {
    try {
      const recipients = new Set([...await handlerIds(wo), ...await ownerIdsOf(wo.farm_id)])
      recipients.delete(user._id)
      await notifyAll([...recipients], wo, `Thiết bị của phiếu công việc đã ${DEVICE_LEFT_LABEL[kind]}: ${wo.title}`,
        `${asSentence(note)} Phiếu không còn tự kiểm phục hồi bằng dữ liệu: chủ nhà yến kiểm tại nhà yến rồi duyệt, hoặc huỷ phiếu nếu không cần sửa nữa.`)
    } catch (err) {
      logger.warn('Báo việc thiết bị rời chỗ cho phiếu công việc thất bại', { workOrderId: String(wo._id), err })
    }
  }
}

// Lý do người dùng gõ có thể đã có dấu chấm
const asSentence = (text: string) => `${text.trim().replace(/[.\s]+$/, '')}.`

const DEVICE_LEFT_LABEL: Record<DeviceLeftKind, string> = { REMOVED: 'bị gỡ', REPLACED: 'được thay', MOVED: 'được dời' }

// Có điều kiện: 2 thao tác đồng thời không cùng qua được; sai trạng thái → 409
async function transition(
  wo: IWorkOrder, from: WorkOrderStatus[], to: WorkOrderStatus, set: Record<string, unknown>, by?: string, note?: string,
): Promise<IWorkOrder> {
  if (!from.includes(wo.status)) throw ConflictError(`Phiếu công việc đang ở trạng thái ${WORK_ORDER_STATUS_LABEL[wo.status]}, không chuyển sang ${WORK_ORDER_STATUS_LABEL[to]} được`)
  const updated = await WorkOrder.findOneAndUpdate(
    { _id: wo._id, status: wo.status },
    {
      $set: { ...set, status: to, is_open: OPEN_WORK_ORDER_STATUSES.includes(to) },
      $push: { history: historyEntry(wo.status, to, by, note) },
    },
    { new: true },
  )
  if (!updated) throw ConflictError('Phiếu công việc vừa được người khác cập nhật. Tải lại để xem bản mới')
  return updated
}

async function findOpenForIncident(
  houseId: unknown, alert: Pick<IAlert, 'type' | 'node_id' | 'details'>,
): Promise<IWorkOrder | null> {
  const open = await WorkOrder.find({ house_id: houseId, alert_type: alert.type, node_id: alert.node_id ?? null, is_open: true })
  // Bơm và quạt cùng controller là hai sự cố
  const load = alert.type === 'ACTUATOR_FAULT' ? alert.details?.load : undefined
  if (typeof load !== 'string') return open[0] ?? null
  const sameLoad = new Set((await Alert.find({ _id: { $in: open.map(w => w.alert_id) }, 'details.load': load })
    .select('_id').lean()).map(a => String(a._id)))
  return open.find(w => sameLoad.has(String(w.alert_id))) ?? null
}

// Thử lại 1 lần; vẫn đổi liên tục thì gắn không điều kiện, không mở Work Order thứ hai
async function attachToOpenIncident(houseId: unknown, alert: IAlert): Promise<IWorkOrder | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const existing = await findOpenForIncident(houseId, alert)
    if (!existing) return null
    const linked = await relinkRecurringIncident(existing, alert)
    if (linked) return linked
  }
  const existing = await findOpenForIncident(houseId, alert)
  if (!existing) return null
  logger.warn('Work Order đổi trạng thái liên tục khi gắn cảnh báo mới; gắn không điều kiện', {
    workOrderId: String(existing._id), alertId: String(alert._id),
  })
  await WorkOrder.updateOne({ _id: existing._id }, { $set: { alert_id: alert._id } })
  existing.alert_id = alert._id
  return existing
}

// Đang chờ kiểm hay chờ duyệt thì sự cố quay lại → IN_PROGRESS
export async function openWorkOrderForAlert(
  alert: IAlert, origin: Exclude<WorkOrderOrigin, 'MANUAL'>, openedBy?: string,
): Promise<IWorkOrder | null> {
  const house = await findAlertHouse(alert)
  if (!house) return null
  const linked = await attachToOpenIncident(house._id, alert)
  if (linked) return linked

  const farm = await Farm.findById(house.farm_id).select('members')
  if (!farm) return null
  const assignee = await activeTechnicianOnDuty(house, farm)
  try {
    const wo = await WorkOrder.create({
      farm_id: house.farm_id, house_id: house._id, zone_id: alert.zone_id, node_id: alert.node_id,
      alert_id: alert._id, alert_type: alert.type, origin, kind: 'REPAIR',
      title: `Sửa chữa: ${alert.title}`, description: alert.message,
      assignee_id: assignee ?? undefined, ...(assignee && { assigned_at: new Date() }), opened_by: openedBy,
      history: [historyEntry(undefined, 'OPEN', openedBy)],
    })
    await notifyAll(await handlerIds(wo), wo, `Phiếu công việc mới: ${alert.title}`, alert.message)
    return wo
  } catch (err) {
    // Unique index một phần chặn lần mở thứ hai
    if ((err as { code?: number }).code === 11000) return WorkOrder.findOne({ alert_id: alert._id, is_open: true })
    throw err
  }
}

const DONE_STATUSES: WorkOrderStatus[] = ['VERIFYING', 'AWAITING_APPROVAL']

async function backToInProgress(wo: IWorkOrder, set: Record<string, unknown>, title: string): Promise<IWorkOrder> {
  const reopened = await transition(wo, DONE_STATUSES, 'IN_PROGRESS', { ...set, done_at: null, verified_at: null },
    undefined, 'Sự cố còn hoặc quay lại sau khi báo xong (BR-41)')
  // Farm Owner đã nhận "chờ duyệt" cũng được báo, kẻo duyệt rồi gặp 409
  const recipients = new Set(await handlerIds(reopened))
  if (wo.status === 'AWAITING_APPROVAL') for (const id of await ownerIdsOf(wo.farm_id)) recipients.add(id)
  await notifyAll([...recipients], reopened, `Sự cố quay lại: ${title}`,
    'Dữ liệu chưa phục hồi sau khi báo xong. Phiếu công việc trở lại "Đang làm".')
  return reopened
}

// Kể cả lúc chờ duyệt, để không đóng nhầm cảnh báo còn chạy. null khi vừa đổi trạng thái
async function relinkRecurringIncident(wo: IWorkOrder, alert: IAlert): Promise<IWorkOrder | null> {
  if (String(wo.alert_id) === String(alert._id)) return wo
  try {
    if (DONE_STATUSES.includes(wo.status)) return await backToInProgress(wo, { alert_id: alert._id }, alert.title)
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 409) return null
    throw err
  }
  return WorkOrder.findOneAndUpdate({ _id: wo._id, status: wo.status }, { $set: { alert_id: alert._id } }, { new: true })
}

// Lỗi chỉ ghi log, không chặn ghi cảnh báo
export async function handleNewAlert(alert: IAlert): Promise<void> {
  try {
    if (AUTO_WORK_ORDER_TYPES.includes(alert.type)) {
      await openWorkOrderForAlert(alert, 'ALERT')
      return
    }
    const house = await findAlertHouse(alert)
    if (house) await attachToOpenIncident(house._id, alert)
  } catch (err) {
    logger.error('Mở/gắn Work Order cho cảnh báo mới thất bại', { alertId: String(alert._id), err })
  }
}

// Cảnh báo đã từng có Work Order (kể cả đã huỷ) thì thôi
export async function openWorkOrdersForOutages(now = new Date()): Promise<number> {
  const alerts = await Alert.find({
    type: { $in: OUTAGE_TYPES },
    status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
    created_at: { $lte: new Date(now.getTime() - WORK_ORDER_OFFLINE_DELAY_MIN * 60_000) },
  })
  if (alerts.length === 0) return 0
  const handled = new Set((await WorkOrder.distinct('alert_id', { alert_id: { $in: alerts.map(a => a._id) } })).map(String))
  let opened = 0
  for (const alert of alerts.filter(a => !handled.has(String(a._id)))) {
    if (await openWorkOrderForAlert(alert, 'OUTAGE')) opened++
  }
  return opened
}

// Zone đang có relay chỉnh tay thì điều khiển tự động không chạy: không gọi người vì vi phạm đó
export async function openWorkOrdersForLongBreaches(now = new Date()): Promise<number> {
  const alerts = await Alert.find({
    type: 'THRESHOLD_BREACH',
    status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
    created_at: { $lte: new Date(now.getTime() - BREACH_VISIT_MIN * 60_000) },
  })
  if (alerts.length === 0) return 0
  const [handled, manualZones] = await Promise.all([
    WorkOrder.distinct('alert_id', { alert_id: { $in: alerts.map(a => a._id) } }),
    SensorNode.distinct('zone_id', { zone_id: { $in: alerts.map(a => a.zone_id) }, control_mode: 'MANUAL' }),
  ])
  const skip = new Set([...handled, ...manualZones].map(String))
  let opened = 0
  for (const alert of alerts.filter(a => !skip.has(String(a._id)) && !skip.has(String(a.zone_id)))) {
    if (await openWorkOrderForAlert(alert, 'ALERT')) opened++
  }
  return opened
}

export interface PreventiveWorkOrderInput {
  plan: { _id: Types.ObjectId; farm_id: Types.ObjectId; house_id: Types.ObjectId; checklist_template: string[] }
  title: string
  description: string
  alertId?: Types.ObjectId
  zoneId?: Types.ObjectId
  nodeId?: Types.ObjectId
}

// Không gán alert_type để cảnh báo của kế hoạch khác không bị gộp vào
export async function openPreventiveWorkOrder(input: PreventiveWorkOrderInput): Promise<IWorkOrder | null> {
  const [house, farm] = await Promise.all([House.findById(input.plan.house_id), Farm.findById(input.plan.farm_id).select('members')])
  if (!house || !farm) return null
  const assignee = await activeTechnicianOnDuty(house, farm)
  try {
    const wo = await WorkOrder.create({
      farm_id: house.farm_id, house_id: house._id, zone_id: input.zoneId, node_id: input.nodeId, alert_id: input.alertId,
      kind: 'PREVENTIVE', origin: 'PLAN', plan_id: input.plan._id, title: input.title, description: input.description,
      checklist: input.plan.checklist_template.map(item => ({ item })),
      assignee_id: assignee ?? undefined, history: [historyEntry(undefined, 'OPEN')],
    })
    await notifyAll(await handlerIds(wo), wo, `Đến hạn bảo trì: ${input.title}`, input.description)
    return wo
  } catch (err) {
    // Unique index một phần
    if ((err as { code?: number }).code === 11000) return WorkOrder.findOne({ alert_id: input.alertId, is_open: true })
    throw err
  }
}

// cũng là đường chấp nhận khuyến nghị
export async function createManualWorkOrder(
  user: CurrentUser,
  input: { house_id: string; title: string; description?: string; alert_id?: string; recommendation_id?: string },
): Promise<IWorkOrder> {
  const { house, farm } = await assertHouseAccess(input.house_id, user)
  let alert: IAlert | null = null
  if (input.alert_id) {
    alert = await Alert.findById(input.alert_id)
    if (!alert) throw NotFoundError('Không tìm thấy cảnh báo')
    const alertHouse = await findAlertHouse(alert)
    if (!alertHouse || String(alertHouse._id) !== String(house._id)) throw BadRequestError('Cảnh báo không thuộc nhà này')
    if (await WorkOrder.exists({ alert_id: alert._id, is_open: true })) throw ConflictError('Cảnh báo này đã có phiếu công việc chưa đóng')
  }
  const assignee = await activeTechnicianOnDuty(house, farm)
  let wo: IWorkOrder
  try {
    wo = await WorkOrder.create({
      farm_id: farm._id, house_id: house._id, origin: input.recommendation_id ? 'RECOMMENDATION' : 'MANUAL', kind: 'REPAIR',
      ...(input.recommendation_id && { recommendation_id: input.recommendation_id }),
      title: input.title.trim(), description: input.description?.trim() || undefined,
      ...(alert && { alert_id: alert._id, alert_type: alert.type, zone_id: alert.zone_id, node_id: alert.node_id }),
      assignee_id: assignee ?? undefined, ...(assignee && { assigned_at: new Date() }), opened_by: user._id,
      history: [historyEntry(undefined, 'OPEN', user._id)],
    })
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw ConflictError('Cảnh báo này đã có phiếu công việc chưa đóng')
    throw err
  }
  await logAction(user._id, 'WORK_ORDER_OPENED', 'work_order', String(wo._id), {
    house_id: String(house._id), alert_id: input.alert_id, recommendation_id: input.recommendation_id, assignee_id: assignee ?? undefined,
  }, { farmId: String(farm._id) })
  if (assignee) await notifyAll([assignee], wo, `Phiếu công việc mới: ${wo.title}`, wo.description ?? '')
  return presentWorkOrder(wo, true)
}

async function findWorkOrderWithAccess(id: string, user: CurrentUser): Promise<IWorkOrder> {
  const wo = await WorkOrder.findById(id)
  if (!wo) throw NotFoundError('Không tìm thấy phiếu công việc')
  if (user.role === 'FARM_TECHNICIAN') await assertHouseAccess(String(wo.house_id), user)
  else await assertFarmAccess(String(wo.farm_id), user)
  return wo
}

// Tên người thao tác đi kèm phiếu: Kỹ thuật viên không đọc được danh sách thành viên trang trại để tra tên
async function actorNames(wo: IWorkOrder): Promise<Map<string, string>> {
  const ids = new Set<string>()
  for (const entry of [...wo.history, ...(wo.checklist ?? [])]) if (entry.by) ids.add(String(entry.by))
  if (ids.size === 0) return new Map()
  const users = await User.find({ _id: { $in: [...ids] } }).select('full_name').lean()
  return new Map(users.map(u => [String(u._id), u.full_name]))
}

export async function presentWorkOrder(wo: IWorkOrder, withPhotos: boolean) {
  const [names] = await Promise.all([
    actorNames(wo),
    wo.populate([{ path: 'assignee_id', select: 'full_name' }, { path: 'opened_by', select: 'full_name' }]),
  ])
  const nameOf = (by?: Types.ObjectId) => (by && names.get(String(by))) ?? null
  const { assignee_id: assignee, opened_by: openedBy, photos, checklist, history, replacement, ...rest } = wo.toObject()
  // Mã trên nhãn của thiết bị được cấp, để màn hiện trước khi quét nhận
  const allocated = replacement?.provisioned_device_id
    ? await ProvisionedDevice.findById(replacement.provisioned_device_id).select('device_id').lean()
    : null
  return {
    ...rest,
    replacement: replacement ? { ...replacement, device_id: allocated?.device_id ?? null } : null,
    assignee: assignee ?? null,
    opened_by: openedBy ?? null,
    history: (history ?? []).map((entry: WorkOrderHistoryEntry) => ({ ...entry, by_name: nameOf(entry.by) })),
    checklist: await Promise.all((checklist ?? []).map(async ({ photo, ...item }: ChecklistItem) => ({
      ...item, by_name: nameOf(item.by), photo_url: withPhotos && photo ? await presignedGetUrl(photo) : null,
    }))),
    ...(withPhotos && { photo_urls: await photoUrls(photos) }),
  }
}

export interface ListWorkOrdersQuery {
  farmId?: string
  houseId?: string
  // Phiếu của một thiết bị: bộ điều khiển hoặc camera
  nodeId?: string
  alertId?: string
  assigneeId?: string
  status?: WorkOrderStatus
  open?: boolean
  page?: number
  limit?: number
}

export async function listWorkOrders(user: CurrentUser, query: ListWorkOrdersQuery) {
  const filter: Record<string, unknown> = {}
  if (user.role === 'FARM_TECHNICIAN') {
    filter.house_id = { $in: await listAssignedHouseIds(user) }
    if (query.farmId) filter.farm_id = query.farmId
  } else {
    const farmIds = await listAccessibleFarmIds(user)
    if (query.farmId && !farmIds.some(id => String(id) === query.farmId)) throw ForbiddenError('Không có quyền trên farm này')
    filter.farm_id = query.farmId ?? { $in: farmIds }
    // Phiếu của nhà, Zone đã xoá (đã huỷ khi xoá) không còn mở được nên không hiện
    const live = await excludeDeletedPlaces(farmIds)
    if (live) filter.$and = [live]
  }
  // Nhà không được giao: 403 như các route theo nhà khác, không phải danh sách rỗng
  if (query.houseId) {
    filter.$and = [...((filter.$and as unknown[] | undefined) ?? []), { house_id: (await assertHouseAccess(query.houseId, user)).house._id }]
  }
  if (query.nodeId) {
    // Nhà của thiết bị không được giao: 403; thiết bị không có: 404
    await assertNodeHouseAccess(query.nodeId, user)
    filter.node_id = query.nodeId
  }
  if (query.alertId) filter.alert_id = query.alertId
  if (query.assigneeId) filter.assignee_id = query.assigneeId === 'me' ? user._id : query.assigneeId
  if (query.status) filter.status = query.status
  if (query.open !== undefined) filter.is_open = query.open

  const { page, skip, limit } = paginate(query.page, query.limit)
  const [records, total] = await Promise.all([
    WorkOrder.find(filter).sort({ opened_at: -1 }).skip(skip).limit(limit),
    WorkOrder.countDocuments(filter),
  ])
  return { records: await Promise.all(records.map(r => presentWorkOrder(r, false))), total, page, limit }
}

export async function getWorkOrder(id: string, user: CurrentUser) {
  return presentWorkOrder(await findWorkOrderWithAccess(id, user), true)
}

interface TakeOver { set: Record<string, unknown>; note?: string; previousId?: string }

// Kỹ thuật viên làm phiếu của người khác, hay phiếu chưa giao ai, thì thành người nhận: thông báo sau đó tới đúng người đang làm.
// Farm Owner tự làm thì người nhận giữ nguyên
async function takeOverBy(wo: IWorkOrder, user: CurrentUser): Promise<TakeOver> {
  if (user.role !== 'FARM_TECHNICIAN' || (wo.assignee_id && String(wo.assignee_id) === user._id)) return { set: {} }
  const set = { assignee_id: user._id, assigned_at: new Date() }
  if (!wo.assignee_id) return { set, note: 'Nhận phiếu chưa giao ai' }
  const previous = await User.findById(wo.assignee_id).select('full_name').lean()
  return { set, note: `Nhận làm thay ${previous?.full_name ?? 'người được giao trước'}`, previousId: String(wo.assignee_id) }
}

async function afterTakeOver(wo: IWorkOrder, user: CurrentUser, claim: TakeOver): Promise<void> {
  if (!claim.note) return
  await audit(user, 'WORK_ORDER_REASSIGNED', wo, { from: claim.previousId ?? null, to: user._id, taken_over: true })
  if (claim.previousId) {
    const me = await User.findById(user._id).select('full_name').lean()
    await notifyAll([claim.previousId], wo, `Phiếu công việc đã có người nhận làm: ${wo.title}`,
      `${me?.full_name ?? 'Một kỹ thuật viên khác'} đã nhận làm phiếu này thay bạn.`)
  }
}

export async function startWorkOrder(id: string, user: CurrentUser) {
  const wo = await findWorkOrderWithAccess(id, user)
  const claim = await takeOverBy(wo, user)
  const updated = await transition(wo, ['OPEN'], 'IN_PROGRESS', { started_at: new Date(), ...claim.set }, user._id, claim.note)
  await afterTakeOver(updated, user, claim)
  return presentWorkOrder(updated, true)
}

// Phiếu phòng ngừa: mục DEFECT mở đúng một Work Order sửa chữa. Phiếu lắp đặt: mục DEFECT xin thiết bị thay và phiếu chờ thiết bị.
// Ghi lại chỉ thay kết quả
export async function updateChecklistItem(
  id: string, user: CurrentUser, input: { item_index: number; result: 'OK' | 'DEFECT'; note?: string }, photo?: UploadedPhoto,
) {
  const wo = await findWorkOrderWithAccess(id, user)
  if (wo.kind === 'REPAIR' || wo.status !== 'IN_PROGRESS') {
    throw ConflictError('Chỉ ghi checklist của phiếu bảo trì hoặc lắp đặt đang làm')
  }
  const installation = wo.kind === 'INSTALLATION'
  // Kiểm trước khi ghi: bước xin thiết bị thay lỗi thì không để lại mục DEFECT
  if (installation && input.result === 'DEFECT') {
    const plan = await InstallationPlan.findById(wo.installation_plan_id).select('devices')
    assertReplaceable(wo.installation_line_id ? plan?.devices.id(wo.installation_line_id) ?? undefined : undefined)
  }
  const current = wo.checklist[input.item_index]
  if (!current) throw BadRequestError('Mục checklist không tồn tại')

  const prefix = `checklist.${input.item_index}`
  let repairId = current.repair_work_order_id
  if (input.result === 'DEFECT' && !repairId && !installation) {
    // Giữ chỗ id bằng cập nhật có điều kiện: bấm đúp chỉ tạo được một lần
    const claimedId = new Types.ObjectId()
    const claimed = await WorkOrder.findOneAndUpdate(
      // $not $type chứ không null: với mảng, null còn khớp khi phần tử khác thiếu trường
      { _id: wo._id, status: 'IN_PROGRESS', [`${prefix}.repair_work_order_id`]: { $not: { $type: 'objectId' } } },
      { $set: { [`${prefix}.repair_work_order_id`]: claimedId } },
      { new: true },
    )
    if (claimed) {
      try {
        const repair = await WorkOrder.create({
          _id: claimedId,
          farm_id: wo.farm_id, house_id: wo.house_id, zone_id: wo.zone_id, node_id: wo.node_id,
          kind: 'REPAIR', origin: 'CHECKLIST', title: `Sửa chữa: ${current.item}`,
          description: input.note?.trim() || `Kiểm tra theo checklist "${wo.title}" thấy hỏng`,
          assignee_id: wo.assignee_id, opened_by: user._id, history: [historyEntry(undefined, 'OPEN', user._id)],
        })
        await notifyAll(await handlerIds(repair), repair, `Phiếu công việc mới: ${repair.title}`, repair.description ?? '')
      } catch (err) {
        // Tạo lỗi thì trả chỗ giữ
        await WorkOrder.updateOne({ _id: wo._id, [`${prefix}.repair_work_order_id`]: claimedId },
          { $unset: { [`${prefix}.repair_work_order_id`]: 1 } })
        throw err
      }
      repairId = claimedId
    } else {
      // Lần ghi khác vừa giữ chỗ
      repairId = (await WorkOrder.findById(wo._id).select('checklist').lean())?.checklist[input.item_index]?.repair_work_order_id
    }
  }
  const note = input.note?.trim()
  // Lưu ảnh ngay trước lần ghi dùng nó: lỗi ở các bước trên không để lại ảnh
  const [photoKey] = photo ? await storePhotos([photo], `work-orders/${wo._id}/checklist`) : []
  const updated = await withStoredPhotos([photoKey], async () => {
    const result = await WorkOrder.findOneAndUpdate(
      { _id: wo._id, status: 'IN_PROGRESS' },
      {
        $set: {
          [`${prefix}.result`]: input.result,
          [`${prefix}.by`]: user._id,
          [`${prefix}.at`]: new Date(),
          ...(note && { [`${prefix}.note`]: note }),
          ...(photoKey && { [`${prefix}.photo`]: photoKey }),
          ...(repairId && { [`${prefix}.repair_work_order_id`]: repairId }),
        },
        // Mongoose bỏ qua key undefined trong $set
        ...(!note && { $unset: { [`${prefix}.note`]: 1 } }),
      },
      { new: true },
    )
    if (!result) throw ConflictError('Phiếu công việc vừa được người khác cập nhật. Tải lại để xem bản mới')
    return result
  })
  if (installation && input.result === 'DEFECT' && updated.installation_plan_id && updated.installation_line_id) {
    const held = await requestInstallationReplacement(updated.installation_plan_id, updated.installation_line_id, user, {
      kind: 'DEFECTIVE', note: [current.item, note].filter(Boolean).join(': '), photo: photoKey,
    })
    return presentWorkOrder(held ?? updated, true)
  }
  return presentWorkOrder(updated, true)
}

export interface CompleteWorkOrderInput {
  outcome?: VisitOutcome
  cause?: SiteCause
  work_note?: string
  measured_value?: number
  proposed?: Record<string, unknown>
  part?: string
  replaced_on_site?: boolean
  tried_note?: string
}

// Loại cảnh báo có tham số chỉnh được; loại khác không kết luận báo động giả được
const FALSE_ALERT_GROUP: Partial<Record<AlertType, ParameterProposal['group']>> = {
  THRESHOLD_BREACH: 'thresholds', NOISE_ANOMALY: 'detection', LOW_RETURN_RATE: 'return_rate_drop',
}

const unprocessable = (message: string) => new AppError(422, 'VALIDATION_ERROR', message)

// Kiểm số đề xuất trên bộ giá trị đang chạy, để người quyết định không gặp đề xuất áp không được
async function falseAlertProposal(wo: IWorkOrder, input: CompleteWorkOrderInput, user: CurrentUser): Promise<ParameterProposal> {
  const group = wo.alert_type && FALSE_ALERT_GROUP[wo.alert_type]
  if (!group) throw unprocessable('Chỉ kết luận báo động giả cho cảnh báo vượt ngưỡng hoặc cảnh báo suy luận có tham số chỉnh được')
  if (input.measured_value === undefined || !Number.isFinite(input.measured_value)) throw unprocessable('Cần ghi số đo tại chỗ')
  const keys: readonly string[] = group === 'thresholds' ? THRESHOLD_KEYS : group === 'detection' ? DETECTION_TUNING_KEYS : BIRD_COUNT_TUNING_KEYS
  const entries = Object.entries(input.proposed ?? {})
  if (entries.length === 0) throw unprocessable('Cần đề xuất giá trị mới cho tham số của cảnh báo')
  const proposed: Record<string, number> = {}
  for (const [key, value] of entries) {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    if (!keys.includes(key) || typeof n !== 'number' || !Number.isFinite(n)) throw BadRequestError(`Giá trị đề xuất không hợp lệ: ${key}`)
    proposed[key] = n
  }

  const [house, farm] = await Promise.all([House.findById(wo.house_id), Farm.findById(wo.farm_id).select('members')])
  if (!house || !farm) throw NotFoundError('Không tìm thấy nhà của phiếu công việc')
  const base = { farm, group, house, proposed, source: user.role === 'FARM_OWNER' ? 'OWNER' : 'TECHNICIAN', workOrderId: wo._id, alertId: wo.alert_id } as const
  if (group === 'return_rate_drop') {
    const current = resolveBirdCountTuning(house.bird_count_tuning)
    assertValidBirdCountTuning({ ...current, ...proposed })
    return { ...base, current }
  }
  const zone = wo.zone_id ? await Zone.findById(wo.zone_id) : null
  if (!zone) throw unprocessable('Phiếu công việc không gắn Zone nên không đề xuất được')
  if (group === 'thresholds') {
    const current = zone.toObject().thresholds as Thresholds
    assertValidThresholds({ ...current, ...proposed })
    return { ...base, zone, current }
  }
  const current = resolveDetectionTuning(zone.detection_tuning)
  assertValidDetectionTuning({ ...current, ...proposed })
  return { ...base, zone, current }
}

// Nơi và thiết bị hỏng, không mang chữ của cảnh báo môi trường: Quản trị viên chỉ thấy thiết bị
async function replacementPlace(wo: IWorkOrder): Promise<string> {
  const [house, sensor, camera] = await Promise.all([
    House.findById(wo.house_id).select('name').lean(),
    SensorNode.findById(wo.node_id).select('device_id').lean(),
    CameraNode.findById(wo.node_id).select('device_id').lean(),
  ])
  return `Nhà "${house?.name ?? ''}", thiết bị ${(sensor ?? camera)?.device_id ?? ''}`
}

async function replacementKind(wo: IWorkOrder): Promise<'SENSOR' | 'CAMERA'> {
  if (wo.node_id && await SensorNode.exists({ _id: wo.node_id })) return 'SENSOR'
  if (wo.node_id && await CameraNode.exists({ _id: wo.node_id })) return 'CAMERA'
  throw unprocessable('Phiếu công việc không gắn thiết bị nên không yêu cầu thiết bị thay được. Thay tại chỗ hoặc ghi chưa xử lý được')
}

// Phiếu sửa chữa kết thúc lần tới nhà bằng một kết cục; không gửi thì là đã sửa như trước. Phiếu phòng ngừa đóng theo checklist
export async function completeWorkOrder(id: string, user: CurrentUser, input: CompleteWorkOrderInput, files: UploadedPhoto[] = []) {
  const wo = await findWorkOrderWithAccess(id, user)
  if (wo.status !== 'IN_PROGRESS') throw ConflictError(`Phiếu công việc đang ở trạng thái ${WORK_ORDER_STATUS_LABEL[wo.status]}, chưa báo xong được`)
  // Phiếu bảo trì và lắp đặt báo xong bằng checklist
  const preventive = wo.kind !== 'REPAIR'
  const installation = wo.kind === 'INSTALLATION'
  if (preventive && input.outcome) throw unprocessable('Phiếu bảo trì hay lắp đặt báo xong bằng checklist, không ghi kết cục')
  if (installation && !wo.node_id) throw unprocessable('Thiết lập thiết bị trước khi báo xong lắp đặt')
  const outcome: VisitOutcome | undefined = preventive ? undefined : input.outcome ?? 'FIXED'
  const fixes = outcome === 'FIXED' || (outcome === 'DEVICE_DAMAGED' && input.replaced_on_site === true)
  if (fixes && !input.cause && wo.alert_type && AUTO_WORK_ORDER_TYPES.includes(wo.alert_type)) {
    throw unprocessable('Cần ghi nguyên nhân tìm thấy tại chỗ')
  }
  if ((outcome === 'FALSE_ALERT' || outcome === 'DEVICE_DAMAGED') && files.length === 0) throw unprocessable('Cần chụp ít nhất một ảnh tại chỗ')
  if (outcome === 'DEVICE_DAMAGED' && (!input.part?.trim() || input.replaced_on_site === undefined)) {
    throw unprocessable('Cần ghi bộ phận hỏng và đã thay tại chỗ hay chưa')
  }
  if (outcome === 'NOT_RESOLVED' && !input.tried_note?.trim()) throw unprocessable('Cần ghi những gì đã thử')
  if (preventive && wo.checklist.some(i => !i.result)) {
    throw unprocessable('Cần ghi kết quả mọi mục checklist trước khi báo xong')
  }
  const checklistPhotos = wo.checklist.filter(item => item.photo).length
  if (preventive && wo.photos.length + files.length + checklistPhotos < MIN_PREVENTIVE_PHOTOS) {
    throw unprocessable('Cần chụp ít nhất một ảnh bằng chứng trước khi báo xong')
  }
  // tối đa 5 ảnh cả Work Order, gồm ảnh các lần trước
  if (wo.photos.length + files.length > MAX_WORK_ORDER_PHOTOS) {
    throw BadRequestError(`Mỗi phiếu công việc tối đa ${MAX_WORK_ORDER_PHOTOS} ảnh (đã có ${wo.photos.length})`)
  }
  const proposal = outcome === 'FALSE_ALERT' ? await falseAlertProposal(wo, input, user) : undefined
  const waitsForPart = outcome === 'DEVICE_DAMAGED' && !fixes
  const kind = waitsForPart ? await replacementKind(wo) : undefined
  // Một thiết bị một yêu cầu thiết bị thay đang mở: hai phiếu của cùng thiết bị không xin hai thiết bị
  if (kind && await WorkOrder.exists({ node_id: wo.node_id, status: 'WAITING_PARTS', _id: { $ne: wo._id } })) {
    throw ConflictError('Thiết bị này đã có một phiếu công việc đang chờ thiết bị thay')
  }

  const photos = await storePhotos(files, `work-orders/${wo._id}`)
  const now = new Date()
  const claim = await takeOverBy(wo, user)
  const record = {
    work_note: input.work_note?.trim() || undefined, photos: [...wo.photos, ...photos], ...claim.set,
    ...(outcome && { outcome }),
    ...(outcome === 'DEVICE_DAMAGED' && { damage: { part: input.part?.trim(), replaced_on_site: fixes } }),
  }
  if (outcome === 'NOT_RESOLVED') {
    const triedNote = input.tried_note?.trim()
    const updated = await withStoredPhotos(photos, async () => {
      const result = await WorkOrder.findOneAndUpdate(
        { _id: wo._id, status: 'IN_PROGRESS' },
        { $set: { ...record, tried_note: triedNote }, $push: { history: historyEntry('IN_PROGRESS', 'IN_PROGRESS', user._id, `Chưa xử lý được: ${triedNote}`) } },
        { new: true },
      )
      if (!result) throw ConflictError('Phiếu công việc vừa được người khác cập nhật. Tải lại để xem bản mới')
      return result
    })
    await afterTakeOver(updated, user, claim)
    await notifyAll(await ownerIdsOf(updated.farm_id), updated, `Phiếu công việc chưa xử lý được: ${updated.title}`,
      `${asSentence(triedNote ?? '')} Phiếu vẫn đang làm: chủ nhà yến quyết định cách xử lý tiếp.`)
    return presentWorkOrder(updated, true)
  }

  // Phiếu lắp đặt chờ kiểm vận hành bằng dữ liệu của chính thiết bị
  const to: WorkOrderStatus = waitsForPart ? 'WAITING_PARTS'
    : installation ? 'VERIFYING'
      : outcome === 'FALSE_ALERT' || !wo.alert_id || preventive ? 'AWAITING_APPROVAL' : 'VERIFYING'
  const note = outcome === 'FALSE_ALERT' ? 'Báo động giả, chưa kiểm bằng dữ liệu'
    : waitsForPart ? `Thiết bị hỏng (${input.part?.trim()}), chờ thiết bị thay từ kho` : 'Báo xong'
  // Nhận làm thay ghi kèm
  const historyNote = claim.note ? `${note}, ${claim.note.charAt(0).toLowerCase()}${claim.note.slice(1)}` : note === 'Báo xong' ? undefined : note
  let updated = await withStoredPhotos(photos, () => transition(wo, ['IN_PROGRESS'], to, {
    ...record,
    ...(fixes || preventive ? { cause: input.cause } : {}),
    ...(to !== 'WAITING_PARTS' && { done_at: now }),
    ...(to === 'AWAITING_APPROVAL' && outcome !== 'FALSE_ALERT' && { verified_at: now }),
    ...(proposal && { false_alert: { measured_value: input.measured_value, proposed: proposal.proposed } }),
    ...(kind && { replacement: { kind, requested_at: now } }),
  }, user._id, historyNote))
  await afterTakeOver(updated, user, claim)
  if (wo.alert_id && input.cause && (fixes || preventive)) {
    await Alert.updateOne({ _id: wo.alert_id }, {
      $set: { site_cause: { cause: input.cause, photos, by: user._id, at: now } },
    })
  }
  if (proposal) {
    let review: Awaited<ReturnType<typeof proposeParameterChange>>
    try {
      review = await proposeParameterChange(proposal, user)
    } catch (err) {
      // Không có đề xuất thì phiếu không được chờ duyệt: trả về đang làm để thợ báo lại
      await WorkOrder.updateOne(
        { _id: updated._id, status: 'AWAITING_APPROVAL' },
        { $set: { status: 'IN_PROGRESS' }, $unset: { outcome: 1, false_alert: 1, done_at: 1 },
          $push: { history: historyEntry('AWAITING_APPROVAL', 'IN_PROGRESS', undefined, 'Chưa gửi được đề xuất, báo lại') } },
      ).catch((revertErr: Error) => logger.error('Trả phiếu về đang làm thất bại', { err: revertErr, workOrderId: String(wo._id) }))
      throw err
    }
    updated = await WorkOrder.findByIdAndUpdate(updated._id, { $set: { 'false_alert.review_id': review._id } }, { new: true }) ?? updated
    await notifyAll(await ownerIdsOf(updated.farm_id), updated, `Phiếu công việc chờ duyệt: ${updated.title}`,
      'Lần tới nhà kết luận báo động giả và đã gửi đề xuất sửa tham số. Chủ nhà yến kiểm tại nhà yến rồi duyệt để đóng phiếu.')
  } else if (to === 'AWAITING_APPROVAL') {
    await notifyOwnersAwaitingApproval(updated)
  }
  if (kind) {
    await notifyAdmins({
      title: `Cần cấp thiết bị thay: ${kind === 'SENSOR' ? 'Bộ điều khiển' : 'Camera đếm chim'}`,
      body: `${await replacementPlace(updated)}: ${kind === 'SENSOR' ? 'Bộ điều khiển' : 'Camera đếm chim'} hỏng (${input.part?.trim()}). Cấp một thiết bị cùng loại từ kho.`,
      ref: { kind: 'work_order', id: String(updated._id) },
      scope: { farm_id: updated.farm_id, house_id: updated.house_id },
    })
  }
  return presentWorkOrder(updated, true)
}

async function notifyOwnersAwaitingApproval(wo: IWorkOrder, unverified = false): Promise<void> {
  await notifyAll(await ownerIdsOf(wo.farm_id), wo, `Phiếu công việc chờ duyệt: ${wo.title}`, unverified
    ? 'Đã làm xong. Chưa có dữ liệu để kiểm phục hồi, chủ nhà yến kiểm tại nhà yến rồi duyệt để đóng phiếu.'
    : 'Đã làm xong và dữ liệu đã phục hồi. Chủ nhà yến duyệt để đóng phiếu.')
}

async function audit(user: CurrentUser, action: string, wo: IWorkOrder, metadata: Record<string, unknown> = {}) {
  await logAction(user._id, action, 'work_order', String(wo._id), { house_id: String(wo.house_id), ...metadata },
    { farmId: String(wo.farm_id) })
}

// MTTR tính tới lúc này
export async function approveWorkOrder(id: string, user: CurrentUser) {
  const wo = await findWorkOrderWithAccess(id, user)
  const now = new Date()
  const preventive = wo.kind === 'PREVENTIVE'
  const falseAlert = wo.outcome === 'FALSE_ALERT'
  const updated = await transition(wo, ['AWAITING_APPROVAL'], 'CLOSED', {
    closed_at: now, result: wo.kind !== 'REPAIR' ? 'DONE' : falseAlert ? 'FALSE_ALERT' : 'REPAIRED',
  }, user._id)
  if (wo.alert_id) {
    const closingNote = preventive ? 'Đã bảo trì, chủ nhà yến đã duyệt phiếu bảo trì'
      : falseAlert ? 'Báo động giả, chủ nhà yến đã duyệt phiếu công việc' : 'Đã sửa, chủ nhà yến đã duyệt phiếu công việc'
    // Ghi chú người xác nhận đã viết thì giữ
    await Alert.updateOne({ _id: wo.alert_id, status: { $in: OPEN_ALERT_STATUSES } }, [{
      $set: {
        status: 'RESOLVED',
        resolved_at: now,
        acknowledgement_note: {
          $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$acknowledgement_note', ''] } }, 0] }, '$acknowledgement_note', { $literal: closingNote }],
        },
      },
    }])
  }
  if (preventive) await recordMaintenance(updated, user._id, now)
  if (wo.kind === 'INSTALLATION') await commissionInstallationLine(updated, now)
  await audit(user, 'WORK_ORDER_APPROVED', updated)
  return presentWorkOrder(updated, true)
}

export async function reopenWorkOrder(id: string, user: CurrentUser, note: string) {
  const wo = await findWorkOrderWithAccess(id, user)
  const falseAlertReview = wo.outcome === 'FALSE_ALERT' ? wo.false_alert?.review_id : undefined
  const updated = await transition(wo, ['AWAITING_APPROVAL'], 'IN_PROGRESS', {
    verified_at: null, done_at: null, ...(falseAlertReview && { outcome: null, false_alert: null }),
  }, user._id, note)
  // Cảnh báo hoá ra là thật: rút đề xuất nới tham số của lần báo động giả, trừ khi phiếu khác đã gộp vào
  if (falseAlertReview) {
    await ParameterReview.updateOne(
      { _id: falseAlertReview, status: 'PROPOSED', work_order_id: wo._id },
      { status: 'REJECTED', note: `Phiếu công việc bị mở lại: ${note}`, reviewed_by: user._id, reviewed_at: new Date() },
    )
  }
  await audit(user, 'WORK_ORDER_REOPENED', updated, { note })
  await notifyAll(await handlerIds(updated), updated, `Phiếu công việc bị mở lại: ${updated.title}`, note)
  return presentWorkOrder(updated, true)
}

export async function cancelWorkOrder(id: string, user: CurrentUser, reason: string) {
  const wo = await findWorkOrderWithAccess(id, user)
  // huỷ phiếu phòng ngừa thì lượt kiểm sau lại mở phiếu mới; không cần thì xoá kế hoạch
  if (wo.kind === 'PREVENTIVE') {
    throw ConflictError('Phiếu bảo trì không huỷ riêng được. Không cần bảo trì nữa thì xoá kế hoạch bảo trì')
  }
  if (wo.kind === 'INSTALLATION') throw ConflictError('Phiếu lắp đặt không huỷ riêng được; báo thiết bị hỏng hoặc huỷ kế hoạch lắp đặt')
  // VERIFYING huỷ được: lối ra khi không bao giờ phục hồi theo cách đo được
  const updated = await transition(wo, ['OPEN', 'IN_PROGRESS', 'WAITING_PARTS', 'VERIFYING'], 'CANCELLED', { closed_at: new Date(), cancel_reason: reason }, user._id, reason)
  await audit(user, 'WORK_ORDER_CANCELLED', updated, { reason })
  return presentWorkOrder(updated, true)
}

// Không có WAITING_PARTS: thợ đã thấy thiết bị hỏng tại chỗ, cảnh báo bị bác không làm thiết bị hết hỏng
const VERDICT_CANCELLABLE: WorkOrderStatus[] = ['OPEN', 'IN_PROGRESS', 'VERIFYING']

// Cảnh báo bị bác bỏ: phiếu do chính lần "cần tới nhà" mở và chưa làm xong thì huỷ. Phiếu khác (thợ thấy hỏng tại chỗ,
// chủ nhà mở tay, đã làm xong chờ duyệt) có thể vẫn cần làm: ghi vào diễn biến, báo người giữ phiếu và chủ nhà yến quyết
export async function handleAlertRejected(alertId: unknown, user: CurrentUser, note: string): Promise<{ cancelled: number; noted: number }> {
  const result = { cancelled: 0, noted: 0 }
  const open = await WorkOrder.find({ alert_id: alertId, is_open: true, kind: 'REPAIR' })
  for (const wo of open) {
    const recipients = new Set(await handlerIds(wo))
    if (wo.origin === 'EXPERT' && VERDICT_CANCELLABLE.includes(wo.status)) {
      const reason = `Cảnh báo đã bị bác bỏ: ${note}`
      try {
        const updated = await transition(wo, VERDICT_CANCELLABLE, 'CANCELLED', { closed_at: new Date(), cancel_reason: reason }, user._id, reason)
        await audit(user, 'WORK_ORDER_CANCELLED', updated, { reason, alert_rejected: true })
        recipients.delete(user._id)
        await notifyAll([...recipients], updated, `Phiếu công việc đã huỷ: ${updated.title}`, reason)
        result.cancelled++
        continue
      } catch (err) {
        // Vừa đổi trạng thái (409): ghi chú như phiếu không huỷ được
        if (!(err instanceof AppError && err.statusCode === 409)) throw err
      }
    }
    const updated = await WorkOrder.findOneAndUpdate(
      { _id: wo._id, is_open: true },
      { $push: { history: historyEntry(wo.status, wo.status, user._id, `Cảnh báo của phiếu đã bị bác bỏ: ${note}`) } },
      { new: true },
    )
    if (!updated) continue
    for (const id of await ownerIdsOf(updated.farm_id)) recipients.add(id)
    recipients.delete(user._id)
    await notifyAll([...recipients], updated, `Cảnh báo của phiếu công việc đã bị bác bỏ: ${updated.title}`,
      `${asSentence(note)} Phiếu vẫn mở: chủ nhà yến quyết định làm tiếp hay huỷ phiếu.`)
    result.noted++
  }
  return result
}

// Vừa đổi trạng thái giữa lúc đọc và huỷ thì đọc lại
export async function cancelWorkOrdersOfPlace(
  place: { house_id: Types.ObjectId } | { zone_id: Types.ObjectId }, user: CurrentUser, reason: string,
): Promise<number> {
  const pending = await WorkOrder.find({ ...place, is_open: true })
  let cancelled = 0
  for (const found of pending) {
    let updated: IWorkOrder | null = null
    for (let attempt = 0; attempt < 2 && !updated; attempt++) {
      const wo = attempt === 0 ? found : await WorkOrder.findById(found._id)
      if (!wo?.is_open) break
      try {
        updated = await transition(wo, OPEN_WORK_ORDER_STATUSES, 'CANCELLED', { closed_at: new Date(), cancel_reason: reason }, user._id, reason)
      } catch (err) {
        if (!(err instanceof AppError) || attempt === 1) throw err
      }
    }
    if (!updated) continue
    await audit(user, 'WORK_ORDER_CANCELLED', updated, { reason })
    if (updated.assignee_id) {
      await notifyAll([String(updated.assignee_id)], updated, `Phiếu công việc đã huỷ: ${updated.title}`, reason)
    }
    cancelled++
  }
  return cancelled
}

// AWAITING_APPROVAL vẫn chờ duyệt như một lần ghi bảo trì
export async function cancelPlanWorkOrders(planId: Types.ObjectId, user: CurrentUser, reason: string): Promise<number> {
  const pending = await WorkOrder.find({ plan_id: planId, status: { $in: ['OPEN', 'IN_PROGRESS'] } })
  let cancelled = 0
  for (const wo of pending) {
    try {
      const updated = await transition(wo, ['OPEN', 'IN_PROGRESS'], 'CANCELLED', { closed_at: new Date(), cancel_reason: reason }, user._id, reason)
      await audit(user, 'WORK_ORDER_CANCELLED', updated, { reason })
      cancelled++
    } catch (err) {
      // Vừa có người đổi trạng thái (409)
      if (!(err instanceof AppError)) throw err
    }
  }
  return cancelled
}

export async function reassignWorkOrder(id: string, user: CurrentUser, assigneeId: string) {
  const wo = await findWorkOrderWithAccess(id, user)
  if (wo.status !== 'OPEN' && wo.status !== 'IN_PROGRESS' && wo.status !== 'WAITING_PARTS') {
    throw ConflictError(`Phiếu công việc đang ở trạng thái ${WORK_ORDER_STATUS_LABEL[wo.status]}, không giao lại được`)
  }
  const house = await House.findById(wo.house_id)
  const farm = await Farm.findById(wo.farm_id).select('members')
  if (!house || !farm || !(await activeHouseTechnicianIds(house, farm)).includes(assigneeId)) {
    throw BadRequestError('Người nhận phải là kỹ thuật viên đang được giao nhà này')
  }
  // Không đặt lại escalated_at: chỉ báo trễ 1 lần mỗi Work Order
  const updated = await WorkOrder.findOneAndUpdate(
    { _id: wo._id, status: wo.status },
    {
      $set: { assignee_id: assigneeId, assigned_at: new Date() },
      $push: { history: historyEntry(wo.status, wo.status, user._id, 'Giao lại') },
    },
    { new: true },
  )
  if (!updated) throw ConflictError('Phiếu công việc vừa được người khác cập nhật. Tải lại để xem bản mới')
  await audit(user, 'WORK_ORDER_REASSIGNED', updated, { from: wo.assignee_id ? String(wo.assignee_id) : null, to: assigneeId })
  await notifyAll([assigneeId], updated, `Phiếu công việc được giao cho bạn: ${updated.title}`, updated.description ?? '')
  return presentWorkOrder(updated, true)
}

// Firmware chỉ gửi khi sự cố xuất hiện: thấy lại sau "done" là quay lại. MISTING_INEFFECTIVE gửi lại nên dựa vào độ ẩm
const RERAISED_ON_RECURRENCE: AlertType[] = ['SENSOR_FAULT', 'RS485_BUS_FAILURE']
// Chưa có dữ liệu cho thấy phục hồi: chờ duyệt kèm ghi chú, Farm Owner kiểm tại chỗ
const UNVERIFIABLE_RECOVERY: AlertType[] = ['ACTUATOR_FAULT', 'SPEAKER_FAILURE', 'UNEXPECTED_RESTART']
// Cảm biến đọc lỗi thì telemetry bỏ trống trường đó
const RS485_FIELDS = ['temperature', 'humidity', 'light_lux', 'nh3_ppm', 'co2_ppm', 'sound_db'] as const

const SENSOR_ALERT_TYPES: AlertType[] = ['SENSOR_FAULT', 'RS485_BUS_FAILURE']

type VerifiedAlert = Pick<IAlert, 'type' | 'status' | 'resolved_at' | 'last_seen_at' | 'node_id' | 'zone_id'>

// null = chưa đóng. THRESHOLD_BREACH tự đóng sau 5 phút nên tính từ last_seen_at
function resolvedSince(alert: VerifiedAlert): Date | null {
  if (alert.status !== 'RESOLVED' || !alert.resolved_at) return null
  return alert.type === 'THRESHOLD_BREACH' ? alert.last_seen_at ?? alert.resolved_at : alert.resolved_at
}

// Không có telemetry thì chưa kết luận (mất kết nối là việc của NODE_OFFLINE)
async function telemetryStaysRecovered(nodeId: unknown, from: Date, isBad: Record<string, unknown>): Promise<boolean> {
  const [lastBad, latest] = await Promise.all([
    Telemetry.findOne({ node_id: nodeId, timestamp: { $gte: from }, ...isBad }).sort({ timestamp: -1 }).select('timestamp').lean(),
    Telemetry.findOne({ node_id: nodeId, timestamp: { $gte: from } }).sort({ timestamp: -1 }).select('timestamp').lean(),
  ])
  if (!latest) return false
  const recoveredFrom = lastBad ? lastBad.timestamp : from
  return latest.timestamp.getTime() - recoveredFrom.getTime() >= RECOVERY_VERIFY_MS
}

// Mọi cảm biến RS485 đã có số đo liền RECOVERY_VERIFY_MS kể từ `from`: dùng cho phiếu công việc và tự đóng cảnh báo
export function sensorReadingsRecovered(nodeId: unknown, from: Date): Promise<boolean> {
  return telemetryStaysRecovered(nodeId, from, { $or: RS485_FIELDS.map(field => ({ [field]: { $exists: false } })) })
}

async function verificationOf(
  wo: IWorkOrder, alert: VerifiedAlert, now: Date,
): Promise<'RECOVERED' | 'RECURRED' | 'UNVERIFIABLE' | null> {
  const doneAt = wo.done_at
  if (!doneAt) return null
  if (RERAISED_ON_RECURRENCE.includes(alert.type) && alert.status !== 'RESOLVED' && alert.last_seen_at && alert.last_seen_at > doneAt) {
    return 'RECURRED'
  }
  // Cảnh báo đóng vì thiết bị rời chỗ, số đo sau đó cũng không còn của chỗ hỏng
  if (wo.device_left || UNVERIFIABLE_RECOVERY.includes(alert.type)) return 'UNVERIFIABLE'
  // Cảnh báo cảm biến đóng ở mẫu đầu tiên có lại số đo, nên phiếu tự kiểm 10 phút số đo liền
  if (SENSOR_ALERT_TYPES.includes(alert.type)) {
    if (!alert.node_id) return null
    return await sensorReadingsRecovered(alert.node_id, doneAt) ? 'RECOVERED' : null
  }
  const elapsedSince = (from: Date) => now.getTime() - from.getTime() >= RECOVERY_VERIFY_MS
  const since = resolvedSince(alert)
  if (since) return elapsedSince(since > doneAt ? since : doneAt) ? 'RECOVERED' : null

  switch (alert.type) {
    case 'MISTING_INEFFECTIVE': {
      const zone = alert.zone_id ? await Zone.findById(alert.zone_id).select('thresholds').lean() : null
      const humidityMin = zone?.thresholds?.humidity_min
      if (!alert.node_id || humidityMin === undefined) return null
      const dry = { $or: [{ humidity: { $lt: humidityMin } }, { humidity: { $exists: false } }] }
      return await telemetryStaysRecovered(alert.node_id, doneAt, dry) ? 'RECOVERED' : null
    }
    default:
      return null
  }
}

// Mở tay hay chuyên gia mở trên cảnh báo đã đóng từ trước thì vẫn chờ người làm. Thiết bị rời chỗ thì chủ nhà yến quyết
async function selfRecovered(wo: IWorkOrder, alert: VerifiedAlert, now: Date): Promise<boolean> {
  if (wo.device_left) return false
  const since = resolvedSince(alert)
  if (!since || since <= wo.opened_at) return false
  if (SENSOR_ALERT_TYPES.includes(alert.type)) return !!alert.node_id && sensorReadingsRecovered(alert.node_id, since)
  return now.getTime() - since.getTime() >= RECOVERY_VERIFY_MS
}

export async function verifyWorkOrders(now = new Date()): Promise<{ verified: number; selfRecovered: number; escalated: number }> {
  const result = { verified: 0, selfRecovered: 0, escalated: 0 }
  const pending = await WorkOrder.find({ status: { $in: ['OPEN', 'VERIFYING'] }, alert_id: { $exists: true }, kind: { $ne: 'PREVENTIVE' } })
  const alerts = new Map((await Alert.find({ _id: { $in: pending.map(w => w.alert_id) } })
    .select('type status resolved_at last_seen_at node_id zone_id title').lean()).map(a => [String(a._id), a]))

  for (const wo of pending) {
    const alert = alerts.get(String(wo.alert_id))
    if (!alert) continue
    try {
      if (wo.status === 'VERIFYING') {
        const outcome = await verificationOf(wo, alert, now)
        if (outcome === 'RECURRED') {
          await backToInProgress(wo, {}, alert.title)
        } else if (outcome === 'RECOVERED') {
          const updated = await transition(wo, ['VERIFYING'], 'AWAITING_APPROVAL', { verified_at: now }, undefined,
            `Dữ liệu giữ phục hồi ${RECOVERY_VERIFY_MIN} phút (BR-41)`)
          await notifyOwnersAwaitingApproval(updated)
          result.verified++
        } else if (outcome === 'UNVERIFIABLE') {
          const updated = await transition(wo, ['VERIFYING'], 'AWAITING_APPROVAL', { verified_at: now }, undefined, wo.device_left
            ? 'Thiết bị đã rời chỗ nên không kiểm phục hồi bằng dữ liệu được: chủ nhà yến kiểm tại nhà yến khi duyệt'
            : 'Chưa có dữ liệu để kiểm phục hồi: chủ nhà yến kiểm tại nhà yến khi duyệt')
          await notifyOwnersAwaitingApproval(updated, true)
          result.verified++
        }
      } else if (await selfRecovered(wo, alert, now)) {
        await transition(wo, ['OPEN'], 'CLOSED', { closed_at: now, result: 'SELF_RECOVERED' }, undefined,
          'Cảnh báo tự phục hồi trước khi bắt đầu làm (OPS-FR-003)')
        result.selfRecovered++
      }
    } catch (err) {
      // 409: lượt sau xét lại. Lỗi khác chỉ ghi log để không dừng cả lượt
      if (!(err instanceof AppError && err.statusCode === 409)) {
        logger.error('Kiểm phục hồi Work Order thất bại', { workOrderId: String(wo._id), err })
      }
    }
  }

  // Work Order cũ chưa có assigned_at thì tính từ lúc mở
  const cutoff = new Date(now.getTime() - ESCALATION_MS)
  const stale = await WorkOrder.find({
    status: 'OPEN', assignee_id: { $exists: true }, escalated_at: null, kind: 'REPAIR',
    $or: [{ assigned_at: { $lte: cutoff } }, { assigned_at: { $exists: false }, opened_at: { $lte: cutoff } }],
  })
  for (const wo of stale) {
    try {
      const { modifiedCount } = await WorkOrder.updateOne({ _id: wo._id, status: 'OPEN', escalated_at: null }, { $set: { escalated_at: now } })
      if (modifiedCount === 0) continue
      await notifyAll(await ownerIdsOf(wo.farm_id), wo, `Phiếu công việc chưa ai bắt đầu: ${wo.title}`,
        `Đã quá ${ESCALATION_MS / 60_000} phút từ lúc giao mà kỹ thuật viên chưa bắt đầu. Có thể giao lại cho người khác.`)
      result.escalated++
    } catch (err) {
      logger.error('Báo Work Order chưa ai bắt đầu thất bại', { workOrderId: String(wo._id), err })
    }
  }
  return result
}

export async function releaseTechnicianWorkOrders(
  technicianId: string, scope: { farmId?: unknown; houseId?: unknown }, by: string,
): Promise<number> {
  const orders = await WorkOrder.find({
    assignee_id: technicianId, is_open: true,
    ...(scope.farmId !== undefined && { farm_id: scope.farmId }), ...(scope.houseId !== undefined && { house_id: scope.houseId }),
  })
  for (const wo of orders) {
    const updated = await WorkOrder.findOneAndUpdate(
      { _id: wo._id, assignee_id: technicianId },
      {
        $unset: { assignee_id: 1, assigned_at: 1 },
        $push: { history: historyEntry(wo.status, wo.status, by, 'Kỹ thuật viên được giao đã rời nhà: chuyển cho chủ nhà yến') },
      },
      { new: true },
    )
    if (updated) {
      await notifyAll(await ownerIdsOf(updated.farm_id), updated, `Phiếu công việc chuyển cho bạn: ${updated.title}`,
        'Kỹ thuật viên được giao không còn ở nhà này. Giao lại cho người khác hoặc tự xử lý.')
    }
  }
  return orders.length
}

const KIND_LABEL = { SENSOR: 'Bộ điều khiển', CAMERA: 'Camera đếm chim' } as const

// Quản trị viên chỉ thấy nơi và loại thiết bị cần thay, không thấy dữ liệu vận hành
export async function listReplacementRequests(query: { status?: 'OPEN' | 'ALLOCATED'; page?: string | number; limit?: string | number }) {
  // Phiếu lắp đặt chờ thiết bị thì Quản trị viên cấp ở kế hoạch lắp đặt
  const filter = {
    status: 'WAITING_PARTS', replacement: { $exists: true },
    ...(query.status === 'OPEN' && { 'replacement.allocated_at': null }),
    ...(query.status === 'ALLOCATED' && { 'replacement.allocated_at': { $ne: null } }),
  }
  const { page, skip, limit } = paginate(query.page, query.limit)
  const [orders, total] = await Promise.all([
    WorkOrder.find(filter).sort({ 'replacement.requested_at': 1 }).skip(skip).limit(limit).lean(),
    WorkOrder.countDocuments(filter),
  ])
  const nodeIds = orders.map(o => o.node_id).filter(Boolean)
  const [farms, houses, sensors, cameras, stock] = await Promise.all([
    Farm.find({ _id: { $in: orders.map(o => o.farm_id) } }).select('name').lean(),
    House.find({ _id: { $in: orders.map(o => o.house_id) } }).select('name').lean(),
    SensorNode.find({ _id: { $in: nodeIds } }).select('device_id').lean(),
    CameraNode.find({ _id: { $in: nodeIds } }).select('device_id').lean(),
    ProvisionedDevice.find({ _id: { $in: orders.map(o => o.replacement?.provisioned_device_id).filter(Boolean) } }).select('device_id').lean(),
  ])
  const name = new Map([...farms, ...houses].map(d => [String(d._id), d.name]))
  const deviceId = new Map([...sensors, ...cameras, ...stock].map(d => [String(d._id), d.device_id]))
  const records = orders.map(o => ({
    work_order_id: o._id,
    farm_name: name.get(String(o.farm_id)) ?? null,
    house_name: name.get(String(o.house_id)) ?? null,
    kind: o.replacement?.kind,
    damaged_device_id: deviceId.get(String(o.node_id)) ?? null,
    damaged_part: o.damage?.part ?? null,
    requested_at: o.replacement?.requested_at,
    allocated_device_id: deviceId.get(String(o.replacement?.provisioned_device_id)) ?? null,
    allocated_at: o.replacement?.allocated_at ?? null,
  }))
  return { records, total, page, limit }
}

// Cấp lại trước khi nhận thì thay thiết bị đã cấp
export async function allocateReplacement(user: CurrentUser, workOrderId: string, provisionedDeviceId: string) {
  const wo = await WorkOrder.findById(workOrderId)
  if (!wo) throw NotFoundError('Không tìm thấy phiếu công việc')
  if (wo.status !== 'WAITING_PARTS' || !wo.replacement) throw ConflictError('Phiếu công việc không chờ thiết bị thay')
  const device = await ProvisionedDevice.findById(provisionedDeviceId)
  if (!device) throw NotFoundError('Không tìm thấy thiết bị trong kho')
  if (device.kind !== wo.replacement.kind) throw ConflictError(`Cần một ${KIND_LABEL[wo.replacement.kind]}, thiết bị này khác loại`)
  if (device.revoked_at) throw ConflictError('Thiết bị này đã bị thu hồi')
  if (await isInService(device)) throw ConflictError('Thiết bị này đang được dùng ở một nhà yến')
  if (await isReservedElsewhere(device._id, { workOrderId: wo._id })) {
    throw ConflictError('Thiết bị này đã được cấp cho một phiếu công việc hay kế hoạch lắp đặt khác')
  }
  const now = new Date()
  // Index unique của thiết bị đang cấp chặn hai lần cấp cùng lúc mà kiểm ở trên không thấy
  const updated = await WorkOrder.findOneAndUpdate(
    { _id: wo._id, status: 'WAITING_PARTS' },
    {
      $set: { 'replacement.provisioned_device_id': device._id, 'replacement.allocated_at': now, 'replacement.allocated_by': user._id },
      $push: { history: historyEntry('WAITING_PARTS', 'WAITING_PARTS', user._id, `Quản trị viên cấp thiết bị thay ${device.device_id}`) },
    },
    { new: true },
  ).catch((err: { code?: number }) => {
    if (err.code === 11000) throw ConflictError('Thiết bị này đã được cấp cho một phiếu công việc khác')
    throw err
  })
  if (!updated) throw ConflictError('Phiếu công việc vừa được người khác cập nhật. Tải lại để xem bản mới')
  await audit(user, 'REPLACEMENT_ALLOCATED', updated, { provisioned_device_id: String(device._id), device_id: device.device_id })
  const recipients = new Set([...await handlerIds(updated), ...await ownerIdsOf(updated.farm_id)])
  await notifyAll([...recipients], updated, `Đã cấp thiết bị thay: ${updated.title}`,
    `${KIND_LABEL[device.kind]} ${device.device_id} đã được cấp. Khi nhận được, xác nhận trong phiếu để tiếp tục.`)
  return { work_order_id: updated._id, allocated_device_id: device.device_id, allocated_at: now }
}

// Quét nhãn: phải đúng thiết bị đã cấp, rồi thay bằng luồng thay thiết bị và báo xong như thường
export async function receiveReplacement(id: string, user: CurrentUser, deviceId: string) {
  const wo = await findWorkOrderWithAccess(id, user)
  if (wo.status !== 'WAITING_PARTS') throw ConflictError('Phiếu công việc không chờ thiết bị thay')
  const allocated = wo.replacement?.provisioned_device_id && await ProvisionedDevice.findById(wo.replacement.provisioned_device_id).select('device_id revoked_at').lean()
  if (!allocated) throw ConflictError('Quản trị viên chưa cấp thiết bị thay cho phiếu này')
  if (allocated.revoked_at) throw ConflictError('Thiết bị được cấp đã bị thu hồi, chờ Quản trị viên cấp thiết bị khác')
  if (allocated.device_id !== deviceId.trim()) throw ConflictError(`Nhãn quét được không phải thiết bị đã cấp (${allocated.device_id})`, 'WRONG_REPLACEMENT_DEVICE')
  const updated = await transition(wo, ['WAITING_PARTS'], 'IN_PROGRESS', { 'replacement.received_at': new Date() }, user._id,
    `Đã nhận thiết bị thay ${allocated.device_id}`)
  await audit(user, 'REPLACEMENT_RECEIVED', updated, { device_id: allocated.device_id })
  return presentWorkOrder(updated, true)
}

const DEVICE_KIND_LABEL = { SENSOR: 'Bộ điều khiển', CAMERA: 'Camera đếm chim' } as const
// Chữ do nhóm viết; một kỹ thuật viên đọc trước khi phát hành
export const INSTALLATION_CHECKLIST = {
  SENSOR: ['Ảnh vị trí lắp Bộ điều khiển', 'Ảnh dây và nguồn', 'Mọi cảm biến đã nối và có số đo', 'Nhãn thiết bị còn đọc được'],
  CAMERA: ['Ảnh vị trí Camera đếm chim', 'Camera thấy rõ lỗ ra vào', 'Nhãn thiết bị còn đọc được'],
} as const

type PlanLine = IInstallationPlan['devices'][number]

// Đúng những mục kế hoạch chọn: mặc định của loại máy trừ mục bỏ chọn, thêm mục riêng, không lặp
export function installationChecklist(
  kind: PlanLine['kind'], plan: Pick<IInstallationPlan, 'extra_checklist' | 'skip_checklist'>,
): string[] {
  const skipped = plan.skip_checklist?.[kind] ?? []
  return [...new Set([...INSTALLATION_CHECKLIST[kind].filter((_, i) => !skipped.includes(i)), ...plan.extra_checklist])]
}

// Thiết bị vừa nhận mở phiếu lắp đặt giao kỹ thuật viên đang trực của nhà (không có thì Chủ nhà yến)
export async function openInstallationWorkOrder(
  plan: IInstallationPlan, line: PlanLine, deviceId: string, user: CurrentUser, id = new Types.ObjectId(),
): Promise<IWorkOrder> {
  const [house, farm, zone] = await Promise.all([
    House.findById(plan.house_id), Farm.findById(plan.farm_id).select('members'),
    line.zone_id ? Zone.findById(line.zone_id).select('name').lean() : null,
  ])
  if (!house || !farm) throw NotFoundError('Không tìm thấy nhà của kế hoạch lắp đặt')
  const assignee = await activeTechnicianOnDuty(house, farm)
  const place = zone ? `Zone "${zone.name}"` : `nhà "${house.name}"`
  const wo = await WorkOrder.create({
    // Thiết bị đã đăng ký trước khi quét nhận: phiếu mang sẵn thiết bị đó
    _id: id, farm_id: plan.farm_id, house_id: plan.house_id, zone_id: line.zone_id, node_id: line.node_id, kind: 'INSTALLATION', origin: 'INSTALLATION',
    installation_plan_id: plan._id, installation_line_id: line._id,
    title: `Lắp đặt: ${DEVICE_KIND_LABEL[line.kind]} ${deviceId}`,
    description: `Lắp ${DEVICE_KIND_LABEL[line.kind]} ${deviceId} vào ${place} rồi thiết lập thiết bị.`,
    checklist: installationChecklist(line.kind, plan).map(item => ({ item })),
    assignee_id: assignee ?? undefined, ...(assignee && { assigned_at: new Date() }), opened_by: user._id,
    history: [historyEntry(undefined, 'OPEN', user._id)],
  })
  // Phiếu đã có: báo lỗi mà ném ra thì bên gọi trả chỗ giữ id, quét lại sẽ mở phiếu thứ hai
  try {
    await notifyAll(await handlerIds(wo), wo, `Phiếu lắp đặt mới: ${wo.title}`, wo.description ?? '')
  } catch (err) {
    logger.warn('Báo phiếu lắp đặt mới thất bại', { err, workOrderId: String(wo._id) })
  }
  return wo
}

// Nhận thiết bị thay của một dòng kế hoạch: phiếu lắp đặt đang chờ thiết bị làm tiếp
export async function resumeInstallationWorkOrder(workOrderId: unknown, user: CurrentUser, deviceId: string): Promise<void> {
  const wo = await WorkOrder.findById(workOrderId)
  if (!wo || wo.status !== 'WAITING_PARTS') return
  await transition(wo, ['WAITING_PARTS'], 'IN_PROGRESS', {}, user._id, `Đã nhận thiết bị thay ${deviceId}`)
}

function assertReplaceable(line: PlanLine | undefined): void {
  if (!line) throw NotFoundError('Không tìm thấy thiết bị trong kế hoạch lắp đặt')
  if (!line.provisioned_device_id) throw ConflictError('Thiết bị này đang chờ Quản trị viên cấp')
  if (line.node_id) throw ConflictError('Thiết bị đã đăng ký: dùng luồng thay thiết bị')
}

// Thiết bị thiếu hay hỏng: bỏ thiết bị khỏi dòng (hỏng thì thu hồi khỏi kho), xin thiết bị khác, phiếu lắp đặt chờ thiết bị
export async function requestInstallationReplacement(
  planId: unknown, lineId: unknown, user: CurrentUser, problem: { kind: PlanProblem; note?: string; photo?: string },
): Promise<IWorkOrder | null> {
  const plan = await InstallationPlan.findById(planId)
  const line = plan?.devices.id(lineId as Types.ObjectId)
  if (!plan || !line) throw NotFoundError('Không tìm thấy thiết bị trong kế hoạch lắp đặt')
  assertReplaceable(line)
  const now = new Date()
  const updated = await InstallationPlan.findOneAndUpdate(
    { _id: plan._id, devices: { $elemMatch: { _id: line._id, provisioned_device_id: line.provisioned_device_id } } },
    {
      $set: {
        'devices.$.problem': { ...problem, provisioned_device_id: line.provisioned_device_id, at: now },
        'devices.$.replacement_requested_at': now,
      },
      $unset: { 'devices.$.provisioned_device_id': 1, 'devices.$.received_at': 1 },
    },
    { new: true },
  )
  if (!updated) throw ConflictError('Kế hoạch lắp đặt vừa được người khác cập nhật, hãy tải lại')
  const house = await House.findById(plan.house_id).select('name').lean()
  // Thiết bị hỏng không quay lại kho: thu hồi luôn, kẻo lại được cấp cho nhà khác hay chính dòng này.
  // Thu hồi sau khi gỡ khỏi dòng (thiết bị còn trong kế hoạch mở thì không thu hồi được); lỗi thì vẫn báo Quản trị viên
  let notRevoked = false
  if (problem.kind === 'DEFECTIVE' && line.provisioned_device_id) {
    const reason = `Hỏng khi nhận ở nhà "${house?.name ?? ''}"${problem.note ? `: ${problem.note}` : ''}`
    try {
      await revokeProvisionedDevice(String(user._id), String(line.provisioned_device_id), reason)
    } catch (err) {
      notRevoked = true
      logger.warn('Thu hồi thiết bị hỏng khi nhận thất bại', { err, provisionedDeviceId: String(line.provisioned_device_id) })
    }
  }
  await notifyAdmins({
    title: `Cần cấp thiết bị thay cho kế hoạch lắp đặt: ${DEVICE_KIND_LABEL[line.kind]}`,
    body: `Nhà "${house?.name ?? ''}": thiết bị ${problem.kind === 'MISSING' ? 'không có trong hàng nhận' : 'hỏng khi nhận'}. Cấp một thiết bị cùng loại từ kho.`
      + (notRevoked ? ' Thiết bị hỏng chưa thu hồi được, thu hồi nó trong Kho thiết bị.' : ''),
    ref: { kind: 'installation_plan', id: String(plan._id) },
    scope: { farm_id: plan.farm_id, house_id: plan.house_id },
  })
  const wo = line.work_order_id ? await WorkOrder.findById(line.work_order_id) : null
  if (!wo || !['OPEN', 'IN_PROGRESS'].includes(wo.status)) return wo
  return transition(wo, ['OPEN', 'IN_PROGRESS'], 'WAITING_PARTS', {}, user._id, 'Thiết bị hỏng, chờ thiết bị thay từ kho')
}

// Duyệt phiếu lắp đặt là đưa thiết bị vào vận hành; thiết bị cuối thì cả kế hoạch
async function commissionInstallationLine(wo: IWorkOrder, now: Date): Promise<void> {
  const plan = await InstallationPlan.findOneAndUpdate(
    { _id: wo.installation_plan_id, 'devices._id': wo.installation_line_id },
    { $set: { 'devices.$.commissioned_at': now } },
    { new: true },
  )
  if (plan) await settleInstallationPlan(plan, now)
}

const DEVICE_GONE_REASON = 'Thiết bị đã gỡ khỏi nhà'
const PLAN_EMPTIED_REASON = 'Mọi thiết bị trong kế hoạch đã gỡ khỏi nhà'

// Đóng kế hoạch khi mọi thiết bị còn trong nhà đã vận hành. Thiết bị đã gỡ hay dời sang nhà khác không bao giờ chạy đủ dữ liệu ở đây:
// chờ nó thì kế hoạch không đóng được và nhà không lập được kế hoạch mới
async function settleInstallationPlan(plan: IInstallationPlan, now: Date): Promise<boolean> {
  if (plan.status !== 'INSTALLING') return false
  const ids = { $in: plan.devices.flatMap(d => d.node_id ?? []) }
  const zoneIds = await Zone.find({ house_id: plan.house_id }).distinct('_id')
  const removed = new Set((await Promise.all([
    SensorNode.find({ _id: ids, $or: [{ decommissioned_at: { $ne: null } }, { zone_id: { $nin: zoneIds } }] }).distinct('_id'),
    CameraNode.find({ _id: ids, $or: [{ decommissioned_at: { $ne: null } }, { house_id: { $ne: plan.house_id } }] }).distinct('_id'),
  ])).flat().map(String))
  const rest = plan.devices.filter(d => !removed.has(String(d.node_id)))
  if (rest.some(d => !d.commissioned_at)) return false
  // Đóng phiếu trước: lỗi giữa chừng thì lượt sau còn làm lại được
  const removedLines = plan.devices.filter(d => removed.has(String(d.node_id))).map(d => d._id)
  for (const wo of await WorkOrder.find({ installation_plan_id: plan._id, installation_line_id: { $in: removedLines }, is_open: true })) {
    const updated = await transition(wo, OPEN_WORK_ORDER_STATUSES, 'CANCELLED', { closed_at: now, cancel_reason: DEVICE_GONE_REASON },
      undefined, DEVICE_GONE_REASON)
    if (updated.assignee_id) {
      await notifyAll([String(updated.assignee_id)], updated, `Phiếu công việc đã huỷ: ${updated.title}`, DEVICE_GONE_REASON)
    }
  }
  const commissioned = rest.length > 0
  const done = await InstallationPlan.findOneAndUpdate(
    { _id: plan._id, status: 'INSTALLING' },
    { $set: commissioned ? { status: 'COMMISSIONED', commissioned_at: now } : { status: 'CANCELLED', cancelled_at: now, cancel_reason: PLAN_EMPTIED_REASON } },
    { new: true },
  )
  if (!done) return false
  const house = await House.findById(plan.house_id).select('name').lean()
  const message = commissioned
    ? { title: `Nhà "${house?.name ?? ''}" đã vào vận hành`, body: 'Mọi thiết bị còn lắp trong kế hoạch đã chạy đủ dữ liệu và được duyệt.' }
    : { title: `Kế hoạch lắp đặt nhà "${house?.name ?? ''}" đã đóng`, body: `${PLAN_EMPTIED_REASON}. Có thể lập kế hoạch mới.` }
  const target = { ref: { kind: 'installation_plan' as const, id: String(plan._id) }, scope: { farm_id: plan.farm_id, house_id: plan.house_id } }
  await Promise.all((await ownerIdsOf(plan.farm_id)).map(id => notifyUser(id, { ...message, ...target })))
  await notifyAdmins({ ...message, ...target })
  return true
}

export async function closeSettledInstallationPlans(now = new Date()): Promise<number> {
  let closed = 0
  for (const plan of await InstallationPlan.find({ status: 'INSTALLING' })) {
    try {
      if (await settleInstallationPlan(plan, now)) closed++
    } catch (err) {
      if (!(err instanceof AppError && err.statusCode === 409)) logger.error('Đóng kế hoạch lắp đặt thất bại', { planId: String(plan._id), err })
    }
  }
  return closed
}

const READING_LABEL: Record<typeof RS485_FIELDS[number], string> = {
  temperature: 'nhiệt độ', humidity: 'độ ẩm', light_lux: 'ánh sáng', nh3_ppm: 'NH3', co2_ppm: 'CO2', sound_db: 'âm thanh',
}

// Điều kiện vận hành còn thiếu; rỗng là đạt
async function commissionMissing(wo: IWorkOrder, now: Date): Promise<string[]> {
  const sensor = wo.node_id ? await SensorNode.findById(wo.node_id).select('status config_sync').lean() : null
  if (sensor) {
    const missing: string[] = []
    if (sensor.status !== 'ONLINE') missing.push('Bộ điều khiển chưa online')
    if (sensor.config_sync !== 'APPLIED') missing.push('Bộ điều khiển chưa chạy cấu hình của Zone')
    const latest = await Telemetry.findOne({ node_id: wo.node_id }).sort({ timestamp: -1 }).lean()
    const absent = RS485_FIELDS.filter(field => latest?.[field] === undefined)
    if (absent.length > 0) missing.push(`Thiếu số đo: ${absent.map(field => READING_LABEL[field]).join(', ')}`)
    else if (!(await sensorReadingsRecovered(wo.node_id, wo.done_at ?? now))) missing.push(`Chưa đủ ${RECOVERY_VERIFY_MIN} phút có mọi số đo`)
    return missing
  }
  const camera = wo.node_id ? await CameraNode.findById(wo.node_id).select('status camera_status camera_status_at fps').lean() : null
  if (!camera) return ['Chưa đăng ký thiết bị']
  const missing: string[] = []
  if (camera.status !== 'ONLINE') missing.push('Camera đếm chim chưa online')
  if (camera.camera_status !== 'OK' || !(camera.fps && camera.fps > 0)) missing.push('Camera chưa báo hình ảnh tốt')
  else if (!camera.camera_status_at || now.getTime() - camera.camera_status_at.getTime() < RECOVERY_VERIFY_MS) {
    missing.push(`Chưa đủ ${RECOVERY_VERIFY_MIN} phút camera báo tốt`)
  }
  return missing
}

export async function verifyInstallationWorkOrders(now = new Date()): Promise<number> {
  let ready = 0
  for (const wo of await WorkOrder.find({ kind: 'INSTALLATION', status: 'VERIFYING' })) {
    try {
      const missing = await commissionMissing(wo, now)
      if (missing.length > 0) {
        await WorkOrder.updateOne({ _id: wo._id, status: 'VERIFYING' }, { $set: { commission_check: { checked_at: now, missing } } })
        continue
      }
      const updated = await transition(wo, ['VERIFYING'], 'AWAITING_APPROVAL', { verified_at: now, commission_check: { checked_at: now, missing: [] } },
        undefined, `Thiết bị chạy đủ dữ liệu ${RECOVERY_VERIFY_MIN} phút`)
      await notifyAll(await ownerIdsOf(updated.farm_id), updated, `Thiết bị chờ duyệt vận hành: ${updated.title}`,
        'Thiết bị đã online, chạy cấu hình của Zone và gửi đủ dữ liệu. Chủ nhà yến duyệt để đưa vào vận hành.')
      ready++
    } catch (err) {
      if (!(err instanceof AppError && err.statusCode === 409)) logger.error('Kiểm vận hành phiếu lắp đặt thất bại', { workOrderId: String(wo._id), err })
    }
  }
  return ready
}
