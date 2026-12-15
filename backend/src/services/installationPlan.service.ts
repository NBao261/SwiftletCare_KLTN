import { Types } from 'mongoose'
import { CameraNode, IN_SERVICE, SensorNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import {
  InstallationPlan, OPEN_PLAN_STATUSES, type IInstallationPlan, type InstallationPlanStatus, type PlanProblem,
} from '@/models/installationPlan.model'
import { ProvisionedDevice, type ProvisionedDeviceKind } from '@/models/provisionedDevice.model'
import { WorkOrder } from '@/models/workOrder.model'
import { logAction } from '@/services/auditLog.service'
import { findRecipients, notifyAdmins, notifyUser } from '@/services/notification.service'
import { isInService, isReservedElsewhere } from '@/services/provisionedDevice.service'
import {
  openInstallationWorkOrder, photoUrls, requestInstallationReplacement, resumeInstallationWorkOrder, storePhotos, withStoredPhotos,
  type UploadedPhoto,
} from '@/services/workOrder.service'
import { AppError, BadRequestError, ConflictError, NotFoundError } from '@/utils/appError.util'
import {
  activeHouseTechnicianIds, assertHouseAccess, excludeDeletedPlaces, listAccessibleFarmIds, listAssignedHouseIds,
} from '@/utils/farmAccess.util'
import { paginate } from '@/utils/helpers.util'
import logger from '@/utils/logger.util'
import type { CurrentUser } from '@/types'

// Mỗi Zone một Bộ điều khiển
export const MAX_CONTROLLERS_PER_ZONE = 1
// Một hoặc hai lối ra vào mỗi nhà
export const MAX_AI_NODES_PER_HOUSE = 2
export const MAX_EXTRA_CHECKLIST = 10
export const EXTRA_CHECKLIST_ITEM_MAX = 200
export const PLAN_NOTE_MAX = 1000

const KIND_LABEL: Record<ProvisionedDeviceKind, string> = { SENSOR: 'Bộ điều khiển', CAMERA: 'Camera đếm chim' }
const unprocessable = (message: string) => new AppError(422, 'VALIDATION_ERROR', message)

export interface PlanInput {
  zones: Array<{ zoneId: string; controllers: number }>
  cameras: number
  note?: string
  extraChecklist?: string[]
  skipChecklist?: Partial<Record<ProvisionedDeviceKind, number[]>>
}

// Zone đã có Bộ điều khiển đang chạy thì không lắp thêm
async function assertZonesFree(zoneIds: unknown[]): Promise<void> {
  if (zoneIds.length === 0) return
  const taken = await SensorNode.distinct('zone_id', { zone_id: { $in: zoneIds }, ...IN_SERVICE })
  if (taken.length === 0) return
  const names = (await Zone.find({ _id: { $in: taken } }).select('name').lean()).map(z => z.name)
  throw ConflictError(`Mỗi Zone chỉ lắp một Bộ điều khiển. Zone đã có Bộ điều khiển: ${names.join(', ')}`, 'ZONE_HAS_CONTROLLER')
}

async function planLines(houseId: Types.ObjectId, input: PlanInput) {
  const ids = input.zones.map(z => z.zoneId)
  if (new Set(ids).size !== ids.length) throw unprocessable('Mỗi Zone chỉ ghi một lần')
  const zones = await Zone.find({ _id: { $in: ids }, house_id: houseId }).select('_id').lean()
  if (zones.length !== ids.length) throw unprocessable('Có Zone không thuộc nhà này')
  for (const z of input.zones) {
    if (!Number.isInteger(z.controllers) || z.controllers < 0 || z.controllers > MAX_CONTROLLERS_PER_ZONE) {
      throw unprocessable(`Mỗi Zone có 0 đến ${MAX_CONTROLLERS_PER_ZONE} Bộ điều khiển`)
    }
  }
  await assertZonesFree(input.zones.filter(z => z.controllers > 0).map(z => z.zoneId))
  if (!Number.isInteger(input.cameras) || input.cameras < 0 || input.cameras > MAX_AI_NODES_PER_HOUSE) {
    throw unprocessable(`Mỗi nhà có 0 đến ${MAX_AI_NODES_PER_HOUSE} Camera đếm chim`)
  }
  const devices = [
    ...input.zones.flatMap(z => Array.from({ length: z.controllers }, () => ({ kind: 'SENSOR' as const, zone_id: z.zoneId }))),
    ...Array.from({ length: input.cameras }, () => ({ kind: 'CAMERA' as const })),
  ]
  if (devices.length === 0) throw unprocessable('Kế hoạch cần ít nhất một thiết bị')
  return {
    devices, note: input.note?.trim() || undefined,
    extra_checklist: (input.extraChecklist ?? []).map(item => item.trim()).filter(Boolean),
    skip_checklist: { SENSOR: input.skipChecklist?.SENSOR ?? [], CAMERA: input.skipChecklist?.CAMERA ?? [] },
  }
}

async function loadPlan(id: string, user: CurrentUser) {
  const plan = await InstallationPlan.findById(id)
  // Quản trị viên chỉ thấy kế hoạch đã gửi, như ở danh sách
  if (!plan || (user.role === 'ADMIN' && plan.status === 'DRAFT')) throw NotFoundError('Không tìm thấy kế hoạch lắp đặt')
  // Quản trị viên xem cấu trúc và thiết bị của mọi trang trại, không thấy dữ liệu vận hành
  const { house, farm } = await assertHouseAccess(String(plan.house_id), user, user.role === 'ADMIN' ? 'device' : 'farm')
  return { plan, house, farm }
}

function assertStatus(plan: IInstallationPlan, allowed: InstallationPlanStatus[], action: string) {
  if (!allowed.includes(plan.status)) throw ConflictError(`Kế hoạch lắp đặt đang ở trạng thái ${PLAN_STATUS_LABEL[plan.status]}, không ${action} được`)
}

const PLAN_STATUS_LABEL: Record<InstallationPlanStatus, string> = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Chờ cấp thiết bị', ALLOCATED: 'Đã cấp thiết bị', INSTALLING: 'Đang lắp', COMMISSIONED: 'Đã vận hành', CANCELLED: 'Đã huỷ',
}

async function notifyHouse(plan: IInstallationPlan, withTechnicians: boolean, title: string, body: string): Promise<void> {
  try {
    const recipients = new Set((await findRecipients(String(plan.farm_id))).map(u => String(u._id)))
    if (withTechnicians) {
      const [house, farm] = await Promise.all([House.findById(plan.house_id), Farm.findById(plan.farm_id).select('members')])
      if (house && farm) for (const id of await activeHouseTechnicianIds(house, farm)) recipients.add(id)
    }
    const message = { title, body, ref: { kind: 'installation_plan' as const, id: String(plan._id) }, scope: { farm_id: plan.farm_id, house_id: plan.house_id } }
    await Promise.all([...recipients].map(id => notifyUser(id, message)))
  } catch (err) {
    logger.warn('Báo về kế hoạch lắp đặt thất bại', { err, planId: String(plan._id) })
  }
}

async function audit(user: CurrentUser, action: string, plan: IInstallationPlan, details: Record<string, unknown> = {}) {
  await logAction(user._id, action, 'installation_plan', String(plan._id), { house_id: String(plan.house_id), ...details },
    { farmId: String(plan.farm_id) })
}

export async function createPlan(user: CurrentUser, houseId: string, input: PlanInput) {
  const { house, farm } = await assertHouseAccess(houseId, user)
  const fields = await planLines(house._id, input)
  let plan: IInstallationPlan
  try {
    plan = await InstallationPlan.create({ farm_id: farm._id, house_id: house._id, created_by: user._id, ...fields })
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw ConflictError('Nhà này đã có một kế hoạch lắp đặt chưa xong')
    throw err
  }
  await audit(user, 'INSTALLATION_PLAN_CREATED', plan, { devices: plan.devices.length })
  return presentPlan(plan)
}

export async function updatePlan(id: string, user: CurrentUser, input: PlanInput) {
  const { plan } = await loadPlan(id, user)
  assertStatus(plan, ['DRAFT'], 'sửa')
  const { note, ...fields } = await planLines(plan.house_id, input)
  // Mongoose bỏ khoá undefined khỏi $set: ghi chú đã xoá phải $unset, không thì bản nháp giữ ghi chú cũ
  const update = note ? { $set: { ...fields, note } } : { $set: fields, $unset: { note: 1 } }
  const updated = await InstallationPlan.findOneAndUpdate({ _id: plan._id, status: 'DRAFT' }, update, { new: true })
  if (!updated) throw ConflictError('Kế hoạch lắp đặt vừa được người khác cập nhật, hãy tải lại')
  return presentPlan(updated)
}

async function move(plan: IInstallationPlan, from: InstallationPlanStatus[], set: Record<string, unknown>, unset: string[] = []) {
  const updated = await InstallationPlan.findOneAndUpdate(
    { _id: plan._id, status: { $in: from } },
    { $set: set, ...(unset.length > 0 && { $unset: Object.fromEntries(unset.map(key => [key, 1])) }) },
    { new: true },
  )
  if (!updated) throw ConflictError('Kế hoạch lắp đặt vừa được người khác cập nhật, hãy tải lại')
  return updated
}

export async function submitPlan(id: string, user: CurrentUser) {
  const { plan, house } = await loadPlan(id, user)
  assertStatus(plan, ['DRAFT'], 'gửi')
  // Bản nháp có thể cũ hơn lần đăng ký thiết bị bằng hai lần quét, hoặc lập khi một Zone còn nhận nhiều Bộ điều khiển
  const sensorZones = plan.devices.filter(d => d.kind === 'SENSOR').map(d => String(d.zone_id))
  if (new Set(sensorZones).size < sensorZones.length) {
    throw unprocessable(`Mỗi Zone có 0 đến ${MAX_CONTROLLERS_PER_ZONE} Bộ điều khiển: sửa lại kế hoạch rồi gửi`)
  }
  await assertZonesFree(plan.devices.filter(d => d.kind === 'SENSOR').map(d => d.zone_id))
  const updated = await move(plan, ['DRAFT'], { status: 'SUBMITTED', submitted_at: new Date() }, ['return_reason'])
  await audit(user, 'INSTALLATION_PLAN_SUBMITTED', updated)
  await notifyAdmins({
    title: `Kế hoạch lắp đặt mới: nhà "${house.name}"`,
    body: `${updated.devices.filter(d => d.kind === 'SENSOR').length} Bộ điều khiển, ${updated.devices.filter(d => d.kind === 'CAMERA').length} Camera đếm chim cần cấp từ kho.`,
    ref: { kind: 'installation_plan', id: String(updated._id) },
    scope: { farm_id: updated.farm_id, house_id: updated.house_id },
  })
  return presentPlan(updated)
}

// Thiết bị đã cấp tự về kho: giữ chỗ chỉ tính trên kế hoạch còn mở
export async function cancelPlan(id: string, user: CurrentUser, reason: string) {
  const { plan } = await loadPlan(id, user)
  assertStatus(plan, ['DRAFT', 'SUBMITTED', 'ALLOCATED'], 'huỷ')
  const updated = await move(plan, ['DRAFT', 'SUBMITTED', 'ALLOCATED'], { status: 'CANCELLED', cancel_reason: reason, cancelled_at: new Date() })
  await audit(user, 'INSTALLATION_PLAN_CANCELLED', updated, { reason })
  return presentPlan(updated)
}

export async function returnPlan(id: string, user: CurrentUser, reason: string) {
  const { plan, house } = await loadPlan(id, user)
  assertStatus(plan, ['SUBMITTED'], 'trả lại')
  const updated = await move(plan, ['SUBMITTED'], { status: 'DRAFT', return_reason: reason })
  await audit(user, 'INSTALLATION_PLAN_RETURNED', updated, { reason })
  await notifyHouse(updated, false, `Kế hoạch lắp đặt nhà "${house.name}" bị trả lại`, reason)
  return presentPlan(updated)
}

// Thiết bị đã cấp cho một kế hoạch đang mở hay một phiếu chờ thiết bị thì không cấp nơi khác
async function assertAllocatable(entryId: string, kind: ProvisionedDeviceKind, lineId: Types.ObjectId) {
  const entry = await ProvisionedDevice.findById(entryId)
  if (!entry) throw NotFoundError('Không tìm thấy thiết bị trong kho')
  if (entry.kind !== kind) throw ConflictError(`${entry.device_id}: cần một ${KIND_LABEL[kind]}, thiết bị này khác loại`)
  if (entry.revoked_at) throw ConflictError(`${entry.device_id} đã bị thu hồi`)
  if (await isInService(entry)) throw ConflictError(`${entry.device_id} đang được dùng ở một nhà yến`)
  if (await isReservedElsewhere(entry._id, { lineId })) throw ConflictError(`${entry.device_id} đã được cấp hay bị báo ở nơi khác`)
  return entry
}

export async function allocatePlan(id: string, user: CurrentUser, items: Array<{ index: number; provisionedDeviceId: string }>) {
  const { plan, house } = await loadPlan(id, user)
  assertStatus(plan, ['SUBMITTED', 'ALLOCATED', 'INSTALLING'], 'cấp thiết bị')
  const chosen = items.map(item => item.provisionedDeviceId)
  if (new Set(chosen).size !== chosen.length) throw ConflictError('Một thiết bị chỉ cấp cho một dòng của kế hoạch')
  const set: Record<string, unknown> = {}
  for (const item of items) {
    const line = plan.devices[item.index]
    if (!line) throw unprocessable(`Thiết bị số ${item.index + 1} không có trong kế hoạch`)
    if (line.received_at || line.node_id) throw ConflictError(`Thiết bị số ${item.index + 1} đã nhận, không cấp lại được`)
    const entry = await assertAllocatable(item.provisionedDeviceId, line.kind, line._id)
    set[`devices.${item.index}.provisioned_device_id`] = entry._id
  }
  let updated = await move(plan, [plan.status], set)
  const complete = updated.devices.every(d => d.provisioned_device_id)
  if (complete && updated.status === 'SUBMITTED') updated = await move(updated, ['SUBMITTED'], { status: 'ALLOCATED', allocated_at: new Date() })
  await audit(user, 'INSTALLATION_PLAN_ALLOCATED', updated, { items: items.length })
  if (complete) {
    await notifyHouse(updated, true, `Đã cấp đủ thiết bị cho nhà "${house.name}"`,
      'Khi hàng đến, mở kế hoạch lắp đặt và xác nhận đã nhận từng thiết bị; mỗi thiết bị nhận được mở một phiếu lắp đặt.')
  }
  return presentPlan(updated)
}

// Quét lại nhãn đã nhận không đổi gì
export async function receiveDevice(id: string, user: CurrentUser, deviceId: string) {
  const { plan } = await loadPlan(id, user)
  assertStatus(plan, ['ALLOCATED', 'INSTALLING'], 'nhận thiết bị')
  const entry = await ProvisionedDevice.findOne({ device_id: deviceId.trim() }).select('_id device_id').lean()
  const same = (d: IInstallationPlan['devices'][number]) => !!entry && String(d.provisioned_device_id) === String(entry._id)
  // Máy đã lắp, gỡ rồi được cấp lại cho dòng khác: nhận vào dòng chưa lắp; quét lại máy đã lắp thì vẫn là dòng cũ
  const pending = plan.devices.findIndex(d => same(d) && !d.node_id)
  const index = pending >= 0 ? pending : plan.devices.findIndex(same)
  if (index < 0) throw ConflictError(`Nhãn ${deviceId.trim()} không thuộc kế hoạch này`, 'DEVICE_NOT_IN_PLAN')
  const line = plan.devices[index]
  if (line.received_at && line.work_order_id) return presentPlan(plan)

  // Đã nhận mà chưa có phiếu (lần mở phiếu trước lỗi): quét lại thì mở phiếu
  let updated: IInstallationPlan | null = plan
  if (!line.received_at) {
    // $elemMatch theo _id: so null với `devices.<số>.x` khớp cả khi phần tử đã có giá trị
    updated = await InstallationPlan.findOneAndUpdate(
      { _id: plan._id, status: { $in: ['ALLOCATED', 'INSTALLING'] }, devices: { $elemMatch: { _id: line._id, received_at: null } } },
      { $set: { 'devices.$.received_at': new Date(), status: 'INSTALLING' } },
      { new: true },
    )
    if (!updated) return presentPlan((await InstallationPlan.findById(plan._id))!)
  }
  const wo = line.work_order_id ? await WorkOrder.findById(line.work_order_id).select('status is_open').lean() : null
  if (wo?.status === 'WAITING_PARTS') {
    await resumeInstallationWorkOrder(wo._id, user, entry!.device_id)
  } else if (!wo?.is_open) {
    // Giữ chỗ id phiếu bằng cập nhật có điều kiện: hai lần quét cùng lúc chỉ mở một phiếu
    const woId = new Types.ObjectId()
    const claimed = await InstallationPlan.updateOne(
      { _id: plan._id, devices: { $elemMatch: { _id: line._id, work_order_id: line.work_order_id ?? null } } },
      { $set: { 'devices.$.work_order_id': woId } },
    )
    if (claimed.modifiedCount === 1) {
      await openInstallationWorkOrder(updated, updated.devices[index], entry!.device_id, user, woId).catch(async (err: unknown) => {
        await InstallationPlan.updateOne({ _id: plan._id, devices: { $elemMatch: { _id: line._id, work_order_id: woId } } },
          line.work_order_id ? { $set: { 'devices.$.work_order_id': line.work_order_id } } : { $unset: { 'devices.$.work_order_id': 1 } })
        throw err
      })
    }
  }
  await audit(user, 'INSTALLATION_DEVICE_RECEIVED', updated, { device_id: entry!.device_id })
  return presentPlan((await InstallationPlan.findById(plan._id))!)
}

export async function reportProblem(
  id: string, user: CurrentUser, input: { index: number; problem: PlanProblem; note?: string }, photo?: UploadedPhoto,
) {
  const { plan } = await loadPlan(id, user)
  assertStatus(plan, ['ALLOCATED', 'INSTALLING'], 'báo thiết bị thiếu hay hỏng')
  const line = plan.devices[input.index]
  if (!line) throw unprocessable(`Thiết bị số ${input.index + 1} không có trong kế hoạch`)
  if (input.problem === 'DEFECTIVE' && !photo) throw unprocessable('Báo thiết bị hỏng cần một ảnh')
  const [photoKey] = photo ? await storePhotos([photo], `installation-plans/${plan._id}`) : []
  await withStoredPhotos([photoKey], () => requestInstallationReplacement(plan._id, line._id, user, {
    kind: input.problem, note: input.note?.trim() || undefined, photo: photoKey,
  }))
  await audit(user, 'INSTALLATION_DEVICE_REPORTED', plan, { index: input.index, problem: input.problem })
  return presentPlan((await InstallationPlan.findById(plan._id))!)
}

// Thiết bị đã cấp cho kế hoạch mở của nhà khác thì không đăng ký được
export async function assertNotReservedElsewhere(deviceId: string, houseId: unknown): Promise<void> {
  const entry = await ProvisionedDevice.findOne({ device_id: deviceId }).select('_id').lean()
  if (!entry) return
  // Dòng đã lắp thôi giữ máy (như planReservedFilter): máy gỡ rồi cấp cho nhà khác thì đăng ký được ở đó
  const plan = await InstallationPlan.findOne({
    status: { $in: OPEN_PLAN_STATUSES }, devices: { $elemMatch: { provisioned_device_id: entry._id, node_id: null } },
  }).select('house_id').lean()
  if (plan && String(plan.house_id) !== String(houseId)) {
    throw ConflictError('Thiết bị này đã được cấp cho kế hoạch lắp đặt của một nhà khác', 'DEVICE_RESERVED')
  }
}

// Sau khi đăng ký: gắn thiết bị vào dòng kế hoạch và phiếu lắp đặt; lắp vào Zone khác dự kiến thì dời dòng và báo Chủ nhà yến.
// Không throw: đăng ký đã xong
export async function attachRegisteredDevice(
  deviceId: string, node: { _id: Types.ObjectId }, place: { zoneId?: unknown },
): Promise<void> {
  try {
    const entry = await ProvisionedDevice.findOne({ device_id: deviceId }).select('_id').lean()
    if (!entry) return
    // Chỉ dòng chưa lắp: dòng cũ của máy đã gỡ giữ nguyên thiết bị đã lắp ở đó
    const plan = await InstallationPlan.findOne({
      status: { $in: OPEN_PLAN_STATUSES }, devices: { $elemMatch: { provisioned_device_id: entry._id, node_id: null } },
    })
    const line = plan?.devices.find(d => String(d.provisioned_device_id) === String(entry._id) && !d.node_id)
    if (!plan || !line) return
    const zoneId = place.zoneId ? new Types.ObjectId(String(place.zoneId)) : undefined
    const moved = !!zoneId && String(line.zone_id) !== String(zoneId)
    await InstallationPlan.updateOne(
      { _id: plan._id, 'devices._id': line._id },
      { $set: { 'devices.$.node_id': node._id, ...(zoneId && { 'devices.$.zone_id': zoneId }) } },
    )
    if (line.work_order_id) {
      await WorkOrder.updateOne({ _id: line.work_order_id }, { $set: { node_id: node._id, ...(zoneId && { zone_id: zoneId }) } })
    }
    if (moved) {
      const [from, to] = await Promise.all([Zone.findById(line.zone_id).select('name').lean(), Zone.findById(zoneId).select('name').lean()])
      await notifyHouse(plan, false, `Thiết bị ${deviceId} được lắp vào Zone khác kế hoạch`,
        `Dự kiến Zone "${from?.name ?? ''}", đã đăng ký vào Zone "${to?.name ?? ''}". Kế hoạch đã cập nhật theo.`)
    }
  } catch (err) {
    logger.error('Gắn thiết bị vừa đăng ký vào kế hoạch lắp đặt thất bại', { err, deviceId })
  }
}

type LineState = 'PLANNED' | 'ALLOCATED' | 'RECEIVED' | 'REPLACEMENT_REQUESTED' | 'INSTALLED' | 'COMMISSIONED'

function lineState(line: IInstallationPlan['devices'][number]): LineState {
  if (line.commissioned_at) return 'COMMISSIONED'
  if (line.node_id) return 'INSTALLED'
  if (line.received_at) return 'RECEIVED'
  if (line.provisioned_device_id) return 'ALLOCATED'
  return line.replacement_requested_at ? 'REPLACEMENT_REQUESTED' : 'PLANNED'
}

// Chỉ cấu trúc, thiết bị và tiến độ: không số đo, không cảnh báo môi trường
async function presentPlan(plan: IInstallationPlan) {
  const lines = plan.devices
  const [farm, house, zones, entries, orders, sensors, cameras] = await Promise.all([
    Farm.findById(plan.farm_id).select('name').lean(),
    House.findById(plan.house_id).select('name').lean(),
    Zone.find({ _id: { $in: lines.map(d => d.zone_id).filter(Boolean) } }).select('name').lean(),
    ProvisionedDevice.find({ _id: { $in: lines.flatMap(d => [d.provisioned_device_id, d.problem?.provisioned_device_id]).filter(Boolean) } }).select('device_id').lean(),
    WorkOrder.find({ _id: { $in: lines.map(d => d.work_order_id).filter(Boolean) } }).select('status photos checklist commission_check').lean(),
    SensorNode.find({ _id: { $in: lines.map(d => d.node_id).filter(Boolean) } }).select('device_id status last_heartbeat decommissioned_at').lean(),
    CameraNode.find({ _id: { $in: lines.map(d => d.node_id).filter(Boolean) } }).select('device_id status last_heartbeat decommissioned_at').lean(),
  ])
  const zoneName = new Map(zones.map(z => [String(z._id), z.name]))
  const deviceId = new Map(entries.map(e => [String(e._id), e.device_id]))
  const order = new Map(orders.map(o => [String(o._id), o]))
  const node = new Map([...sensors, ...cameras].map(n => [String(n._id), n]))
  // Ảnh thiết bị hỏng: Quản trị viên xem để quyết định cấp thiết bị thay
  const photoKeys = lines.map(line => line.problem?.photo).filter((key): key is string => !!key)
  const problemPhoto = new Map((await photoUrls(photoKeys)).map((url, i) => [photoKeys[i], url]))
  return {
    _id: plan._id, farm_id: plan.farm_id, farm_name: farm?.name ?? null, house_id: plan.house_id, house_name: house?.name ?? null,
    status: plan.status, note: plan.note ?? null, return_reason: plan.return_reason ?? null, cancel_reason: plan.cancel_reason ?? null,
    extra_checklist: plan.extra_checklist,
    skip_checklist: { SENSOR: plan.skip_checklist?.SENSOR ?? [], CAMERA: plan.skip_checklist?.CAMERA ?? [] },
    created_at: plan.created_at, submitted_at: plan.submitted_at ?? null,
    allocated_at: plan.allocated_at ?? null, commissioned_at: plan.commissioned_at ?? null,
    devices: lines.map((line, index) => {
      const wo = line.work_order_id ? order.get(String(line.work_order_id)) : undefined
      const registered = line.node_id ? node.get(String(line.node_id)) : undefined
      return {
        index, _id: line._id, kind: line.kind, state: lineState(line),
        zone_id: line.zone_id ?? null, zone_name: line.zone_id ? zoneName.get(String(line.zone_id)) ?? null : null,
        provisioned_device_id: line.provisioned_device_id ?? null,
        device_id: line.provisioned_device_id ? deviceId.get(String(line.provisioned_device_id)) ?? null : null,
        received_at: line.received_at ?? null,
        work_order: wo ? {
          _id: wo._id, status: wo.status,
          photos: wo.photos.length + wo.checklist.filter(item => item.photo).length,
          missing: wo.commission_check?.missing ?? [],
        } : null,
        node: registered ? {
          _id: registered._id, device_id: registered.device_id, status: registered.status, first_seen: registered.last_heartbeat ?? null,
          decommissioned_at: registered.decommissioned_at ?? null,
        } : null,
        problem: line.problem ? {
          kind: line.problem.kind, note: line.problem.note ?? null, at: line.problem.at,
          photo_url: line.problem.photo ? problemPhoto.get(line.problem.photo) ?? null : null,
          device_id: line.problem.provisioned_device_id ? deviceId.get(String(line.problem.provisioned_device_id)) ?? null : null,
        } : null,
        replacement_requested_at: line.replacement_requested_at ?? null,
        commissioned_at: line.commissioned_at ?? null,
      }
    }),
  }
}

export async function getPlan(id: string, user: CurrentUser) {
  return presentPlan((await loadPlan(id, user)).plan)
}

export async function listPlans(user: CurrentUser, query: { houseId?: string; status?: InstallationPlanStatus; page?: string | number; limit?: string | number }) {
  const filter: Record<string, unknown> = {}
  if (query.houseId) {
    filter.house_id = (await assertHouseAccess(query.houseId, user, user.role === 'ADMIN' ? 'device' : 'farm')).house._id
  } else if (user.role === 'FARM_TECHNICIAN') {
    filter.house_id = { $in: await listAssignedHouseIds(user) }
  } else {
    const farmIds = await listAccessibleFarmIds(user, user.role === 'ADMIN' ? 'device' : 'farm')
    filter.farm_id = { $in: farmIds }
    const live = await excludeDeletedPlaces(farmIds)
    if (live) Object.assign(filter, live)
  }
  // Quản trị viên chỉ thấy kế hoạch đã gửi
  if (query.status) filter.status = query.status
  else if (user.role === 'ADMIN') filter.status = { $ne: 'DRAFT' }
  if (user.role === 'ADMIN' && query.status === 'DRAFT') throw BadRequestError('Kế hoạch nháp chưa gửi tới Quản trị viên')
  const { page, skip, limit } = paginate(query.page, query.limit)
  const [plans, total] = await Promise.all([
    InstallationPlan.find(filter).sort({ updated_at: -1 }).skip(skip).limit(limit),
    InstallationPlan.countDocuments(filter),
  ])
  return { records: await Promise.all(plans.map(presentPlan)), total, page, limit }
}
