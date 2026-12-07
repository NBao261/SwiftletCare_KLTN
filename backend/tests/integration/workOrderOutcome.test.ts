import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import adminRoutes from '@/routes/admin.route'
import expertActivityRoutes from '@/routes/expertActivity.route'
import workOrderRoutes from '@/routes/workOrders.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { requestContext } from '@/middlewares/requestContext.middleware'
import { Alert } from '@/models/alert.model'
import { SensorNode } from '@/models/device.model'
import { House, Zone } from '@/models/houseZone.model'
import { Notification } from '@/models/notification.model'
import { ParameterReview } from '@/models/parameterReview.model'
import { ProvisionedDevice } from '@/models/provisionedDevice.model'
import { User } from '@/models/user.model'
import { WorkOrder } from '@/models/workOrder.model'
import { createAlert } from '@/services/alert.service'
import { notifyUser } from '@/services/notification.service'
import * as parameterReviewService from '@/services/parameterReview.service'
import { openWorkOrdersForLongBreaches } from '@/services/workOrder.service'
import type { AlertType, Role } from '@/types'
import { seedOwnerFarm, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/socket', () => ({ emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn(), emitNotificationNew: jest.fn() }))
jest.mock('@/config/minio.config', () => ({
  putObject: jest.fn().mockResolvedValue(undefined),
  presignedGetUrl: jest.fn(async (key: string) => `http://minio.test/${key}`),
}))
jest.mock('@/services/notification.service', () => ({
  ...jest.requireActual('@/services/notification.service'),
  dispatchAlertNotification: jest.fn().mockResolvedValue(undefined),
  notifyUser: jest.fn().mockResolvedValue(undefined),
}))
jest.mock('@/services/deviceConfig.service', () => ({
  ...jest.requireActual('@/services/deviceConfig.service'),
  publishZoneConfig: jest.fn().mockResolvedValue(undefined),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
// Audit ghi vai người làm từ requestContext: lịch sử chuyên gia lọc theo vai
app.use(requestContext)
app.use('/work-orders', workOrderRoutes)
app.use('/admin', adminRoutes)
app.use('/expert-activity', expertActivityRoutes)
app.use(errorHandler)

useTestDb()
afterEach(() => Promise.all([ParameterReview.deleteMany({}), ProvisionedDevice.deleteMany({})]))

let seq = 0
async function account(role: Role) {
  seq++
  const user = await User.create({ email: `out${seq}@test.vn`, password_hash: 'password123', full_name: `${role}${seq}`, role })
  return { user, token: jwt.sign({ sub: String(user._id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' }) }
}
const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', `Bearer ${token}`),
  post: (path: string, body: object = {}) => request(app).post(path).set('Authorization', `Bearer ${token}`).send(body),
  put: (path: string, body: object = {}) => request(app).put(path).set('Authorization', `Bearer ${token}`).send(body),
  upload: (path: string) => request(app).post(path).set('Authorization', `Bearer ${token}`),
})
const photo = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
const jpg = { filename: 'a.jpg', contentType: 'image/jpeg' }
const ago = (min: number) => new Date(Date.now() - min * 60_000)

// Nhà H có thợ T, nhà H2 có thợ X; có chuyên gia khi withExpert
async function seed(withExpert = true) {
  const ctx = await seedOwnerFarm()
  const house = (await House.findOne({ farm_id: ctx.farm._id }))!
  const house2 = await House.create({ farm_id: ctx.farm._id, name: 'H2' })
  const [tech, other, expert, admin] = [
    await account('FARM_TECHNICIAN'), await account('FARM_TECHNICIAN'), await account('DOMAIN_EXPERT'), await account('ADMIN'),
  ]
  for (const t of [tech, other]) ctx.farm.members.push({ user_id: t.user._id, role: 'FARM_TECHNICIAN' } as never)
  if (withExpert) ctx.farm.members.push({ user_id: expert.user._id, role: 'DOMAIN_EXPERT' } as never)
  await ctx.farm.save()
  house.technicians = [{ user_id: tech.user._id, primary: true }] as never
  await house.save()
  house2.technicians = [{ user_id: other.user._id, primary: true }] as never
  await house2.save()
  const raise = (type: AlertType) => createAlert({
    farmId: String(ctx.farm._id), zoneId: String(ctx.zone._id), nodeId: String(ctx.node._id),
    type, title: `${type} tại Z`, message: 'chi tiết',
  })
  // Phiếu của cảnh báo, thợ T đã bắt đầu
  const startedOrder = async (type: AlertType) => {
    const alert = (await raise(type))!
    if (type === 'THRESHOLD_BREACH') {
      await Alert.updateOne({ _id: alert._id }, { $set: { created_at: ago(61) } })
      await openWorkOrdersForLongBreaches()
    }
    const wo = (await WorkOrder.findOne({ alert_id: alert._id }))!
    await as(tech.token).post(`/work-orders/${wo._id}/start`).expect(200)
    return wo
  }
  return {
    ...ctx, house, tech, other, expert, admin, raise, startedOrder,
    owner$: as(ctx.token), tech$: as(tech.token), other$: as(other.token), expert$: as(expert.token), admin$: as(admin.token),
  }
}

describe('vi phạm ngưỡng kéo dài mở phiếu công việc', () => {
  it('quá 60 phút mở 1 phiếu, chạy lại không mở thêm; 59 phút không mở', async () => {
    const { raise } = await seed()
    const alert = (await raise('THRESHOLD_BREACH'))!
    await Alert.updateOne({ _id: alert._id }, { $set: { created_at: ago(59) } })
    expect(await openWorkOrdersForLongBreaches()).toBe(0)
    await Alert.updateOne({ _id: alert._id }, { $set: { created_at: ago(61) } })
    expect(await openWorkOrdersForLongBreaches()).toBe(1)
    expect(await openWorkOrdersForLongBreaches()).toBe(0)
    expect(await WorkOrder.findOne({ alert_id: alert._id }).lean()).toMatchObject({ status: 'OPEN', alert_type: 'THRESHOLD_BREACH' })
  })

  it('Zone đang chỉnh relay bằng tay thì không mở', async () => {
    const { node, raise } = await seed()
    await SensorNode.updateOne({ _id: node._id }, { $set: { control_mode: 'MANUAL' } })
    const alert = (await raise('THRESHOLD_BREACH'))!
    await Alert.updateOne({ _id: alert._id }, { $set: { created_at: ago(90) } })
    expect(await openWorkOrdersForLongBreaches()).toBe(0)
  })
})

describe('kết cục của lần tới nhà', () => {
  it('không gửi kết cục là đã sửa: sang kiểm dữ liệu như trước', async () => {
    const { tech$, startedOrder } = await seed()
    const wo = await startedOrder('SENSOR_FAULT')
    const res = await tech$.post(`/work-orders/${wo._id}/done`, { cause: 'SENSOR' }).expect(200)
    expect(res.body.data).toMatchObject({ status: 'VERIFYING', outcome: 'FIXED' })
  })

  it('báo động giả: chờ duyệt chưa kiểm, mở đề xuất không đổi ngưỡng; chuyên gia áp thì ngưỡng đổi và có lịch sử', async () => {
    const { farm, zone, owner, tech$, owner$, expert$, startedOrder } = await seed()
    const wo = await startedOrder('THRESHOLD_BREACH')
    const done = () => tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'FALSE_ALERT')

    await done().field('measured_value', '30.5').field('proposed[temp_max]', '33.5').expect(422)
    await done().field('proposed[temp_max]', '33.5').attach('photos', photo, jpg).expect(422)
    await done().field('measured_value', '30.5').attach('photos', photo, jpg).expect(422)
    await done().field('measured_value', '30.5').field('proposed[noise_margin_db]', '20').attach('photos', photo, jpg).expect(400)
    const res = await done().field('measured_value', '30.5').field('proposed[temp_max]', '33.5').attach('photos', photo, jpg).expect(200)
    expect(res.body.data).toMatchObject({ status: 'AWAITING_APPROVAL', outcome: 'FALSE_ALERT', false_alert: { measured_value: 30.5, proposed: { temp_max: 33.5 } } })
    expect(res.body.data.verified_at).toBeFalsy()

    const review = (await ParameterReview.findOne({ work_order_id: wo._id }).lean())!
    expect(review).toMatchObject({ kind: 'PROPOSAL', status: 'PROPOSED', group: 'thresholds', source: 'TECHNICIAN', new_values: { temp_max: 33.5 } })
    expect(String(res.body.data.false_alert.review_id)).toBe(String(review._id))
    expect((await Zone.findById(zone._id).lean())!.thresholds.temp_max).toBe(31)

    const list = await expert$.get(`/expert-activity/reviews?farmId=${farm._id}&kind=PROPOSAL`).expect(200)
    expect(list.body.data).toHaveLength(1)

    await owner$.put(`/expert-activity/reviews/${review._id}/apply`).expect(403)
    await expert$.put(`/expert-activity/reviews/${review._id}/accept`).expect(409)
    await expert$.put(`/expert-activity/reviews/${review._id}/apply`, { values: { temp_max: 33 } }).expect(200)
    const after = (await Zone.findById(zone._id).lean())!
    expect(after.thresholds.temp_max).toBe(33)
    expect(after.threshold_history.at(-1)).toMatchObject({ source: 'PROPOSAL', new_values: { temp_max: 33 } })
    expect(await ParameterReview.findById(review._id).lean()).toMatchObject({ status: 'ACCEPTED', new_values: { temp_max: 33 } })
    expect(notifyUser).toHaveBeenCalledWith(String(owner._id), expect.objectContaining({ title: expect.stringContaining('chờ duyệt') }))
    await expert$.put(`/expert-activity/reviews/${review._id}/apply`).expect(409)
    // Một quyết định một dòng lịch sử: dòng áp đề xuất, không có dòng sửa ngưỡng của chính lần áp
    const history = await expert$.get(`/expert-activity?farmId=${farm._id}`).expect(200)
    expect(history.body.data.map((row: { action: string }) => row.action)).toEqual(['PROPOSAL_ACCEPTED'])
    expect(await Notification.exists({ user_id: owner._id, title: /áp đề xuất sửa/ })).toBeTruthy()

    const approved = await owner$.post(`/work-orders/${wo._id}/approve`).expect(200)
    expect(approved.body.data).toMatchObject({ status: 'CLOSED', result: 'FALSE_ALERT' })
  })

  it('trang trại không có chuyên gia: Chủ nhà yến bác đề xuất, phải ghi lý do', async () => {
    const { farm, tech$, owner$, startedOrder } = await seed(false)
    const wo = await startedOrder('THRESHOLD_BREACH')
    await tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'FALSE_ALERT').field('measured_value', '30')
      .field('proposed[temp_max]', '32').attach('photos', photo, jpg).expect(200)
    const review = (await ParameterReview.findOne({ work_order_id: wo._id }).lean())!
    await tech$.put(`/expert-activity/reviews/${review._id}/reject`, { note: 'x' }).expect(403)
    await owner$.put(`/expert-activity/reviews/${review._id}/reject`).expect(422)
    await owner$.put(`/expert-activity/reviews/${review._id}/reject`, { note: 'Ngưỡng đúng, cảm biến cần lau' }).expect(200)
    expect(await ParameterReview.findById(review._id).lean()).toMatchObject({ status: 'REJECTED', note: 'Ngưỡng đúng, cảm biến cần lau' })
    const history = await owner$.get(`/expert-activity?farmId=${farm._id}&type=PARAMETER_PROPOSAL_REJECTED`).expect(200)
    expect(history.body.data).toEqual([expect.objectContaining({ actor_role: 'FARM_OWNER' })])
  })

  it('trang trại không có chuyên gia: Chủ nhà yến áp đề xuất tham số phát hiện, lịch sử có một dòng', async () => {
    const { farm, zone, node, house, tech, tech$, owner$, raise } = await seed(false)
    const alert = (await raise('NOISE_ANOMALY'))!
    const wo = await WorkOrder.create({
      farm_id: farm._id, house_id: house._id, zone_id: zone._id, node_id: node._id, alert_id: alert._id, alert_type: 'NOISE_ANOMALY',
      kind: 'REPAIR', origin: 'EXPERT', title: 'Kiểm tiếng ồn', status: 'IN_PROGRESS', assignee_id: tech.user._id,
    })
    await tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'FALSE_ALERT').field('measured_value', '55')
      .field('proposed[noise_margin_db]', '20').attach('photos', photo, jpg).expect(200)
    const review = (await ParameterReview.findOne({ work_order_id: wo._id }).lean())!
    expect(review).toMatchObject({ group: 'detection', status: 'PROPOSED' })
    await owner$.put(`/expert-activity/reviews/${review._id}/apply`).expect(200)
    expect((await Zone.findById(zone._id).lean())!.detection_tuning).toMatchObject({ noise_margin_db: 20 })
    const history = await owner$.get(`/expert-activity?farmId=${farm._id}`).expect(200)
    expect(history.body.data.map((row: { action: string }) => row.action)).toEqual(['PROPOSAL_ACCEPTED'])
  })

  it('mở lại phiếu báo động giả: rút đề xuất, xoá kết cục; báo xong lại là đã sửa', async () => {
    const { tech$, owner$, expert$, startedOrder } = await seed()
    const wo = await startedOrder('THRESHOLD_BREACH')
    await tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'FALSE_ALERT').field('measured_value', '30')
      .field('proposed[temp_max]', '32').attach('photos', photo, jpg).expect(200)
    const review = (await ParameterReview.findOne({ work_order_id: wo._id }).lean())!
    const reopened = await owner$.post(`/work-orders/${wo._id}/reopen`, { note: 'Nhà yến nóng thật' }).expect(200)
    expect(reopened.body.data).toMatchObject({ status: 'IN_PROGRESS', outcome: null, false_alert: null })
    expect(await ParameterReview.findById(review._id).lean()).toMatchObject({ status: 'REJECTED', note: 'Phiếu công việc bị mở lại: Nhà yến nóng thật' })
    await expert$.put(`/expert-activity/reviews/${review._id}/apply`).expect(409)
    const done = await tech$.post(`/work-orders/${wo._id}/done`, {}).expect(200)
    expect(done.body.data.outcome).toBe('FIXED')
  })

  it('báo động giả trên cảnh báo không có tham số chỉnh được → 422', async () => {
    const { tech$, startedOrder } = await seed()
    const wo = await startedOrder('SENSOR_FAULT')
    await tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'FALSE_ALERT').field('measured_value', '30')
      .field('proposed[temp_max]', '32').attach('photos', photo, jpg).expect(422)
  })

  it('báo động giả theo loại: dự báo vượt ngưỡng đề xuất ngưỡng, tỷ lệ chim về giảm đề xuất mức giảm, bất thường cảm biến → 422', async () => {
    const { farm, zone, node, house, tech, tech$ } = await seed()
    const order = async (type: AlertType, withZone: boolean) => {
      const alert = await Alert.create({
        farm_id: farm._id, house_id: house._id, ...(withZone && { zone_id: zone._id, node_id: node._id }),
        type, severity: 'LOW', title: type, message: 'x', status: 'ACTIVE',
      })
      return WorkOrder.create({
        farm_id: farm._id, house_id: house._id, ...(withZone && { zone_id: zone._id, node_id: node._id }), alert_id: alert._id,
        alert_type: type, kind: 'REPAIR', origin: 'EXPERT', title: type, status: 'IN_PROGRESS', assignee_id: tech.user._id,
      })
    }
    const falseAlert = (id: unknown, key: string, value: string) => tech$.upload(`/work-orders/${id}/done`).field('outcome', 'FALSE_ALERT')
      .field('measured_value', '30').field(`proposed[${key}]`, value).attach('photos', photo, jpg)

    const forecast = await order('FORECAST_BREACH', true)
    await falseAlert(forecast._id, 'temp_max', '32').expect(200)
    expect(await ParameterReview.findOne({ work_order_id: forecast._id }).lean()).toMatchObject({ group: 'thresholds', new_values: { temp_max: 32 } })

    const returnRate = await order('LOW_RETURN_RATE', false)
    await falseAlert(returnRate._id, 'temp_max', '32').expect(400)
    await falseAlert(returnRate._id, 'return_rate_drop_pct', '30').expect(200)
    expect(await ParameterReview.findOne({ work_order_id: returnRate._id }).lean())
      .toMatchObject({ group: 'return_rate_drop', new_values: { return_rate_drop_pct: 30 } })

    const anomaly = await order('SENSOR_ANOMALY', true)
    await falseAlert(anomaly._id, 'temp_max', '32').expect(422)
  })

  it('gửi đề xuất lỗi: phiếu trả về đang làm, không giữ kết cục, thợ báo lại được', async () => {
    const { tech$, startedOrder } = await seed()
    const wo = await startedOrder('THRESHOLD_BREACH')
    const spy = jest.spyOn(parameterReviewService, 'proposeParameterChange').mockRejectedValueOnce(new Error('Mongo mất kết nối'))
    const done = () => tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'FALSE_ALERT').field('measured_value', '30')
      .field('proposed[temp_max]', '32').attach('photos', photo, jpg)
    await done().expect(500)
    const after = (await WorkOrder.findById(wo._id).lean())!
    expect(after).toMatchObject({ status: 'IN_PROGRESS' })
    expect(after.outcome).toBeUndefined()
    expect(after.false_alert).toBeUndefined()
    expect(after.history.at(-1)).toMatchObject({ to: 'IN_PROGRESS', note: 'Chưa gửi được đề xuất, báo lại' })
    spy.mockRestore()
    await done().expect(200)
  })

  it('một máy kho chỉ cấp cho một phiếu đang mở, kể cả hai lần cấp cùng lúc', async () => {
    const { farm, house, admin$ } = await seed()
    const waiting = () => WorkOrder.create({
      farm_id: farm._id, house_id: house._id, kind: 'REPAIR', origin: 'MANUAL', title: 'Thay Bộ điều khiển',
      status: 'WAITING_PARTS', replacement: { kind: 'SENSOR', requested_at: new Date() },
    })
    const [a, b] = [await waiting(), await waiting()]
    const spare = await ProvisionedDevice.create({ device_id: 'ESP-SPARE-3', kind: 'SENSOR', secret_key_hash: 'x' })
    const statuses = await Promise.all([a, b].map(wo =>
      admin$.post(`/admin/replacement-requests/${wo._id}/allocate`, { provisionedDeviceId: String(spare._id) }).then(r => r.status)))
    expect(statuses.sort()).toEqual([200, 409])
    // Chặn ở tầng dữ liệu, không chỉ ở bước kiểm trước
    await expect(WorkOrder.updateMany({ _id: { $in: [a._id, b._id] } }, { $set: { 'replacement.provisioned_device_id': spare._id } }))
      .rejects.toMatchObject({ code: 11000 })
  })

  it('thiết bị hỏng: chờ máy thay; Quản trị viên cấp đúng loại, máy rảnh; nhận đúng nhãn thì về đang làm', async () => {
    const { node, tech$, admin$, startedOrder } = await seed()
    const wo = await startedOrder('SENSOR_FAULT')
    const done = () => tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'DEVICE_DAMAGED')
    await done().field('replaced_on_site', 'false').attach('photos', photo, jpg).expect(422)
    await done().field('part', 'Cảm biến SHT30').field('replaced_on_site', 'false').expect(422)
    const res = await done().field('part', 'Cảm biến SHT30').field('replaced_on_site', 'false').attach('photos', photo, jpg).expect(200)
    expect(res.body.data).toMatchObject({ status: 'WAITING_PARTS', damage: { part: 'Cảm biến SHT30', replaced_on_site: false }, replacement: { kind: 'SENSOR' } })

    const list = await admin$.get('/admin/replacement-requests?status=OPEN').expect(200)
    expect(list.body.data).toEqual([expect.objectContaining({ kind: 'SENSOR', damaged_device_id: node.device_id, house_name: 'H' })])
    await tech$.get('/admin/replacement-requests').expect(403)

    const [camera, inUse, spare] = await ProvisionedDevice.create([
      { device_id: 'CAM-1', kind: 'CAMERA', secret_key_hash: 'x' },
      { device_id: node.device_id, kind: 'SENSOR', secret_key_hash: 'x' },
      { device_id: 'ESP-SPARE', kind: 'SENSOR', secret_key_hash: 'x' },
    ])
    const allocate = (id: unknown) => admin$.post(`/admin/replacement-requests/${wo._id}/allocate`, { provisionedDeviceId: String(id) })
    await allocate(camera._id).expect(409)
    await allocate(inUse._id).expect(409)
    await tech$.post(`/work-orders/${wo._id}/replacement/receive`, { deviceId: 'ESP-SPARE' }).expect(409)
    await allocate(spare._id).expect(200)
    expect((await admin$.get('/admin/replacement-requests?status=ALLOCATED').expect(200)).body.data[0].allocated_device_id).toBe('ESP-SPARE')
    expect((await tech$.get(`/work-orders/${wo._id}`).expect(200)).body.data.replacement.device_id).toBe('ESP-SPARE')

    const wrong = await tech$.post(`/work-orders/${wo._id}/replacement/receive`, { deviceId: 'CAM-1' }).expect(409)
    expect(wrong.body.error.code).toBe('WRONG_REPLACEMENT_DEVICE')
    const received = await tech$.post(`/work-orders/${wo._id}/replacement/receive`, { deviceId: 'ESP-SPARE' }).expect(200)
    expect(received.body.data.status).toBe('IN_PROGRESS')
    expect(received.body.data.replacement.received_at).toBeTruthy()
    await tech$.post(`/work-orders/${wo._id}/done`, { cause: 'SENSOR' }).expect(200)
  })

  it('một thiết bị một yêu cầu máy thay; máy cấp rồi bị thu hồi thì không nhận được; thợ nhà khác → 403; huỷ được khi chờ máy', async () => {
    const { tech$, other$, owner$, admin$, startedOrder } = await seed()
    const damaged = (id: unknown) => tech$.upload(`/work-orders/${id}/done`).field('outcome', 'DEVICE_DAMAGED')
      .field('part', 'Bo mạch').field('replaced_on_site', 'false').attach('photos', photo, jpg)
    const first = await startedOrder('SENSOR_FAULT')
    const second = await startedOrder('RS485_BUS_FAILURE')
    await damaged(first._id).expect(200)
    await damaged(second._id).expect(409)

    const spare = await ProvisionedDevice.create({ device_id: 'ESP-SPARE-2', kind: 'SENSOR', secret_key_hash: 'x' })
    await admin$.post(`/admin/replacement-requests/${first._id}/allocate`, { provisionedDeviceId: String(spare._id) }).expect(200)
    await admin$.put(`/admin/provisioned-devices/${spare._id}/revoke`, { reason: 'Lỗi' }).expect(409)
    await other$.post(`/work-orders/${first._id}/replacement/receive`, { deviceId: 'ESP-SPARE-2' }).expect(403)
    await ProvisionedDevice.updateOne({ _id: spare._id }, { $set: { revoked_at: new Date() } })
    await tech$.post(`/work-orders/${first._id}/replacement/receive`, { deviceId: 'ESP-SPARE-2' }).expect(409)

    const cancelled = await owner$.post(`/work-orders/${first._id}/cancel`, { reason: 'Đổi cả Bộ điều khiển' }).expect(200)
    expect(cancelled.body.data.status).toBe('CANCELLED')
    await damaged(second._id).expect(200)
  })

  it('thiết bị hỏng đã thay tại chỗ: sang kiểm dữ liệu', async () => {
    const { tech$, startedOrder } = await seed()
    const wo = await startedOrder('SENSOR_FAULT')
    const res = await tech$.upload(`/work-orders/${wo._id}/done`).field('outcome', 'DEVICE_DAMAGED').field('cause', 'SENSOR')
      .field('part', 'Cảm biến').field('replaced_on_site', 'true').attach('photos', photo, jpg).expect(200)
    expect(res.body.data.status).toBe('VERIFYING')
  })

  it('chưa xử lý được: phải ghi đã thử gì, giữ đang làm, báo Chủ nhà yến ngay', async () => {
    const { owner, tech$, startedOrder } = await seed()
    const wo = await startedOrder('SENSOR_FAULT')
    await tech$.post(`/work-orders/${wo._id}/done`, { outcome: 'NOT_RESOLVED' }).expect(422)
    const res = await tech$.post(`/work-orders/${wo._id}/done`, { outcome: 'NOT_RESOLVED', tried_note: 'Đã thay dây RS485' }).expect(200)
    expect(res.body.data).toMatchObject({ status: 'IN_PROGRESS', outcome: 'NOT_RESOLVED', tried_note: 'Đã thay dây RS485' })
    expect(notifyUser).toHaveBeenCalledWith(String(owner._id), expect.objectContaining({ title: expect.stringContaining('chưa xử lý được') }))
  })

  it('thợ nhà khác → 403; chuyên gia → 403', async () => {
    const { other$, expert$, startedOrder } = await seed()
    const wo = await startedOrder('SENSOR_FAULT')
    await other$.post(`/work-orders/${wo._id}/done`, { outcome: 'NOT_RESOLVED', tried_note: 'x' }).expect(403)
    await expert$.post(`/work-orders/${wo._id}/done`, { outcome: 'NOT_RESOLVED', tried_note: 'x' }).expect(403)
  })
})
