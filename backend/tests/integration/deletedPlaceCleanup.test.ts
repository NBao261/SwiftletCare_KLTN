import { Types } from 'mongoose'
import { Alert } from '@/models/alert.model'
import { AuditLog } from '@/models/auditLog.model'
import { SensorNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import { Notification } from '@/models/notification.model'
import { ParameterReview } from '@/models/parameterReview.model'
import { User } from '@/models/user.model'
import { WorkOrder } from '@/models/workOrder.model'
import { listAlerts } from '@/services/alert.service'
import { getExpertQueue } from '@/services/expertQueue.service'
import { deleteHouse, deleteZone, softDeleteFarm } from '@/services/farm.service'
import { createInAppNotification } from '@/services/notification.service'
import { listWorkOrders } from '@/services/workOrder.service'
import { migrateDeletedPlaceNotifications } from '@/scripts/migrate-deleted-place-notifications.script'
import { seedOwnerFarm as seed, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/socket', () => ({
  emitTelemetryUpdate: jest.fn(), emitRelayUpdate: jest.fn(), emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn(),
  emitDeviceStatusChange: jest.fn(), emitBirdCountUpdate: jest.fn(), emitNotificationNew: jest.fn(), disconnectUser: jest.fn(),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

useTestDb()

// Trang trại có 2 nhà, mỗi nhà 1 Zone, một Kỹ thuật viên; thiết bị đã gỡ để xoá được
async function farmWithTwoHouses() {
  const ctx = await seed()
  await SensorNode.updateOne({ _id: ctx.node._id }, { decommissioned_at: new Date() })
  const tech = await User.create({ email: `t-${ctx.farm._id}@test.vn`, password_hash: 'password123', full_name: 'T', role: 'FARM_TECHNICIAN' })
  await Farm.updateOne({ _id: ctx.farm._id }, { $push: { members: { user_id: tech._id, role: 'FARM_TECHNICIAN' } } })
  const houseA = await House.findById(ctx.zone.house_id).orFail()
  const houseB = await House.create({ farm_id: ctx.farm._id, name: 'H2' })
  const zoneB = await Zone.create({ house_id: houseB._id, name: 'Z2' })

  // Một cảnh báo và một phiếu công việc ở mỗi nhà
  const place = (house: { _id: unknown }, zone: { _id: unknown }) => ({ farm_id: ctx.farm._id, house_id: house._id, zone_id: zone._id })
  const alert = (house: { _id: unknown }, zone: { _id: unknown }) => Alert.create({
    ...place(house, zone), type: 'SENSOR_FAULT', severity: 'MEDIUM', title: 'Lỗi cảm biến', message: 'x',
  })
  const order = (house: { _id: unknown }, zone: { _id: unknown }) => WorkOrder.create({
    ...place(house, zone), origin: 'MANUAL', title: 'Sửa cảm biến', kind: 'REPAIR', assignee_id: tech._id,
  })
  const [alertA, alertB, orderA, orderB] = await Promise.all([alert(houseA, ctx.zone), alert(houseB, zoneB), order(houseA, ctx.zone), order(houseB, zoneB)])

  const owner = String(ctx.owner._id)
  const techId = String(tech._id)
  await createInAppNotification(techId, { title: 'Phiếu mới A', body: 'x', ref: { kind: 'work_order', id: String(orderA._id) } })
  await createInAppNotification(techId, { title: 'Phiếu mới B', body: 'x', ref: { kind: 'work_order', id: String(orderB._id) } })
  await createInAppNotification(owner, { title: 'Cảnh báo A', body: 'x', ref: { kind: 'alert', id: String(alertA._id) } })
  await createInAppNotification(owner, { title: 'Cảnh báo B', body: 'x', ref: { kind: 'alert', id: String(alertB._id) } })
  await createInAppNotification(owner, { title: 'Bù thời tiết A', body: 'x', ref: { kind: 'weather_rules', id: String(houseA._id) } })
  // Thông báo không có ref, gắn nơi nó nói tới (nhắc bảo trì)
  await createInAppNotification(owner, { title: 'Nhắc bảo trì A', body: 'x', scope: { farm_id: ctx.farm._id, house_id: houseA._id } })
  await createInAppNotification(owner, { title: 'Thiết bị A', body: 'x', ref: { kind: 'device_action', id: String(ctx.node._id) } })
  // Thông báo tài khoản: không thuộc nơi nào
  await createInAppNotification(owner, { title: 'Đổi mật khẩu', body: 'x' })
  return { ...ctx, tech, houseA, houseB, zoneB, alertA, alertB, orderA, orderB }
}

// Chỉ thông báo của người dùng trong test này: cơ sở dữ liệu dùng chung giữa các test
const titles = async (...users: Array<{ _id: unknown }>) =>
  (await Notification.find({ user_id: { $in: users.map(u => u._id) } }).lean()).map(n => n.title).sort()

describe('xoá nhà, Zone, trang trại thì việc liên quan không còn hiện (FARM-FR-002)', () => {
  it('xoá nhà: thông báo của nhà đó biến khỏi hộp thông báo của mọi người, nhà kia giữ nguyên', async () => {
    const ctx = await farmWithTwoHouses()

    await deleteHouse(String(ctx.houseA._id), ctx.user)

    expect(await titles(ctx.owner, ctx.tech)).toEqual(['Cảnh báo B', 'Phiếu mới B', 'Đổi mật khẩu'].sort())
    // Lần huỷ phiếu lúc xoá cũng gửi thông báo cho Kỹ thuật viên: đã dọn theo
    expect(await Notification.countDocuments({ user_id: ctx.tech._id })).toBe(1)
  })

  it('xoá nhà: danh sách cảnh báo và phiếu công việc của Chủ nhà yến không còn mục của nhà đó', async () => {
    const ctx = await farmWithTwoHouses()
    await deleteHouse(String(ctx.houseA._id), ctx.user)

    const alerts = await listAlerts(ctx.user, {})
    expect(alerts.records.map(a => String(a._id))).toEqual([String(ctx.alertB._id)])
    const orders = await listWorkOrders(ctx.user, {})
    expect(orders.records.map(o => String(o._id))).toEqual([String(ctx.orderB._id)])
    // Lọc theo nhà còn lại vẫn chạy cùng bộ lọc đã xoá
    expect((await listWorkOrders(ctx.user, { houseId: String(ctx.houseB._id) })).total).toBe(1)
  })

  it('xoá Zone: chỉ thông báo của Zone đó và thiết bị của nó', async () => {
    const ctx = await farmWithTwoHouses()

    await deleteZone(String(ctx.zone._id), ctx.user)

    const left = await titles(ctx.owner, ctx.tech)
    expect(left).not.toContain('Cảnh báo A')
    expect(left).not.toContain('Phiếu mới A')
    expect(left).not.toContain('Thiết bị A')
    // Phần của cả nhà A (nhà còn) và nhà B giữ nguyên
    expect(left).toEqual(expect.arrayContaining(['Bù thời tiết A', 'Nhắc bảo trì A', 'Cảnh báo B', 'Phiếu mới B', 'Đổi mật khẩu']))
  })

  it('xoá trang trại: mọi thông báo của trang trại mất, kể cả quyết định của chuyên gia; trang trại khác giữ nguyên', async () => {
    const ctx = await farmWithTwoHouses()
    const other = await seed()
    const otherAlert = await Alert.create({ farm_id: other.farm._id, zone_id: other.zone._id, type: 'SENSOR_FAULT', severity: 'MEDIUM', title: 't', message: 'x' })
    await createInAppNotification(String(other.owner._id), { title: 'Trại khác', body: 'x', ref: { kind: 'alert', id: String(otherAlert._id) } })
    const audit = await AuditLog.create({ user_id: new Types.ObjectId(), action: 'ALERT_VERDICT', target_type: 'alert', farm_id: ctx.farm._id })
    await createInAppNotification(String(ctx.owner._id), { title: 'Chuyên gia kết luận', body: 'x', ref: { kind: 'expert_decision', id: String(audit._id) } })

    await softDeleteFarm((await Farm.findById(ctx.farm._id).orFail()), ctx.user)

    expect(await titles(ctx.owner, ctx.tech, other.owner)).toEqual(['Trại khác', 'Đổi mật khẩu'].sort())
  })

  it('migrate dọn thông báo của nhà đã xoá trước khi có việc dọn, chạy lại không xoá thêm', async () => {
    const ctx = await farmWithTwoHouses()
    // Nhà xoá bằng bản cũ: chỉ đánh dấu, thông báo còn
    await House.updateOne({ _id: ctx.houseA._id }, { is_deleted: true, deleted_at: new Date() })
    await Zone.updateOne({ _id: ctx.zone._id }, { is_deleted: true, deleted_at: new Date() })

    expect(await migrateDeletedPlaceNotifications()).toBeGreaterThanOrEqual(5)
    expect(await titles(ctx.owner, ctx.tech)).toEqual(['Cảnh báo B', 'Phiếu mới B', 'Đổi mật khẩu'].sort())
    expect(await migrateDeletedPlaceNotifications()).toBe(0)
  })

  it('hàng chờ chuyên gia không còn mục duyệt tham số của Zone đã xoá', async () => {
    const ctx = await farmWithTwoHouses()
    const review = (zoneId: unknown, houseId: unknown) => ParameterReview.create({
      target_id: zoneId, zone_id: zoneId, house_id: houseId, farm_id: ctx.farm._id, group: 'thresholds',
      old_values: {}, new_values: {}, changed_by: ctx.owner._id,
    })
    await review(ctx.zone._id, ctx.houseA._id)
    await review(ctx.zoneB._id, ctx.houseB._id)

    await deleteZone(String(ctx.zone._id), ctx.user)

    const queue = await getExpertQueue(ctx.user, String(ctx.farm._id))
    expect(queue.groups.find(group => group.kind === 'parameter_review')?.total).toBe(1)
  })
})
