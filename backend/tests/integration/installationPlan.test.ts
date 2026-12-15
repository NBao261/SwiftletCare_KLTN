import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import adminRoutes from '@/routes/admin.route'
import deviceRoutes from '@/routes/devices.route'
import installationPlanRoutes from '@/routes/installationPlans.route'
import workOrderRoutes from '@/routes/workOrders.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { CameraNode, SensorNode } from '@/models/device.model'
import { House, Zone } from '@/models/houseZone.model'
import { InstallationPlan } from '@/models/installationPlan.model'
import { ProvisionedDevice } from '@/models/provisionedDevice.model'
import { Telemetry } from '@/models/telemetry.model'
import { User } from '@/models/user.model'
import { WorkOrder } from '@/models/workOrder.model'
import { notifyAdmins, notifyUser } from '@/services/notification.service'
import * as provisionedDeviceService from '@/services/provisionedDevice.service'
import { createProvisionedDevice } from '@/services/provisionedDevice.service'
import { installationChecklist, closeSettledInstallationPlans, verifyInstallationWorkOrders } from '@/services/workOrder.service'
import type { Role } from '@/types'
import { seedOwnerFarm, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/socket', () => ({ emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn(), emitNotificationNew: jest.fn() }))
jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/config/minio.config', () => ({
  putObject: jest.fn().mockResolvedValue(undefined),
  removeObject: jest.fn().mockResolvedValue(undefined),
  presignedGetUrl: jest.fn(async (key: string) => `http://minio.test/${key}`),
}))
jest.mock('@/services/notification.service', () => ({
  ...jest.requireActual('@/services/notification.service'),
  notifyUser: jest.fn().mockResolvedValue(undefined),
  notifyAdmins: jest.fn().mockResolvedValue(undefined),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/installation-plans', installationPlanRoutes)
app.use('/work-orders', workOrderRoutes)
app.use('/devices', deviceRoutes)
app.use('/admin', adminRoutes)
app.use(errorHandler)

useTestDb()
afterEach(() => Promise.all([InstallationPlan.deleteMany({}), ProvisionedDevice.deleteMany({}), CameraNode.deleteMany({})]))

let seq = 0
async function account(role: Role) {
  seq++
  const user = await User.create({ email: `ins${seq}@test.vn`, password_hash: 'password123', full_name: `${role}${seq}`, role })
  return { user, token: jwt.sign({ sub: String(user._id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' }) }
}
const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', `Bearer ${token}`),
  post: (path: string, body: object = {}) => request(app).post(path).set('Authorization', `Bearer ${token}`).send(body),
  upload: (path: string) => request(app).post(path).set('Authorization', `Bearer ${token}`),
  putForm: (path: string) => request(app).put(path).set('Authorization', `Bearer ${token}`),
})
const photo = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
const jpg = { filename: 'a.jpg', contentType: 'image/jpeg' }
const MIN = 60_000

// Nhà H (Zone Z, Z2) có thợ T; nhà H2 (Zone Y) có thợ X
async function seed() {
  const ctx = await seedOwnerFarm()
  // Nhà H chưa lắp gì: mỗi Zone chỉ một Bộ điều khiển
  await SensorNode.deleteOne({ _id: ctx.node._id })
  const house = (await House.findOne({ farm_id: ctx.farm._id }))!
  const zone2 = await Zone.create({ house_id: house._id, name: 'Z2' })
  const house2 = await House.create({ farm_id: ctx.farm._id, name: 'H2' })
  const zoneY = await Zone.create({ house_id: house2._id, name: 'Y' })
  const [tech, other, expert, admin] = [
    await account('FARM_TECHNICIAN'), await account('FARM_TECHNICIAN'), await account('DOMAIN_EXPERT'), await account('ADMIN'),
  ]
  for (const t of [tech, other]) ctx.farm.members.push({ user_id: t.user._id, role: 'FARM_TECHNICIAN' } as never)
  ctx.farm.members.push({ user_id: expert.user._id, role: 'DOMAIN_EXPERT' } as never)
  await ctx.farm.save()
  house.technicians = [{ user_id: tech.user._id, primary: true }] as never
  await house.save()
  house2.technicians = [{ user_id: other.user._id, primary: true }] as never
  await house2.save()
  const keys: Record<string, string> = {}
  for (const [id, kind] of [['ctl-a', 'SENSOR'], ['ctl-b', 'SENSOR'], ['ctl-c', 'SENSOR'], ['cam-a', 'CAMERA'], ['cam-b', 'CAMERA']] as const) {
    keys[id] = (await createProvisionedDevice(String(admin.user._id), { device_id: id, kind })).secret_key
  }
  const stock = async (id: string) => String((await ProvisionedDevice.findOne({ device_id: id }).lean())!._id)
  return {
    ...ctx, house, zone2, house2, zoneY, keys, stock,
    owner$: as(ctx.token), tech$: as(tech.token), other$: as(other.token), expert$: as(expert.token), admin$: as(admin.token),
  }
}

type Ctx = Awaited<ReturnType<typeof seed>>

// Kế hoạch đã gửi: Z và Z2 mỗi Zone 1 Bộ điều khiển, 1 Camera đếm chim
async function submittedPlan(ctx: Ctx) {
  const created = await ctx.owner$.post('/installation-plans', {
    house_id: String(ctx.house._id), cameras: 1,
    zones: [{ zone_id: String(ctx.zone._id), controllers: 1 }, { zone_id: String(ctx.zone2._id), controllers: 1 }],
    extra_checklist: ['Đã dán tem bảo hành'],
  }).expect(201)
  const id = created.body.data._id as string
  await ctx.owner$.post(`/installation-plans/${id}/submit`).expect(200)
  return id
}

async function allocatedPlanFrom(ctx: Ctx, id: string) {
  const res = await ctx.admin$.post(`/installation-plans/${id}/allocate`, {
    items: [
      { index: 0, provisioned_device_id: await ctx.stock('ctl-a') },
      { index: 1, provisioned_device_id: await ctx.stock('ctl-b') },
      { index: 2, provisioned_device_id: await ctx.stock('cam-a') },
    ],
  }).expect(200)
  expect(res.body.data.status).toBe('ALLOCATED')
}

async function allocatedPlan(ctx: Ctx) {
  const id = await submittedPlan(ctx)
  await allocatedPlanFrom(ctx, id)
  return id
}

const workOrderOf = async (planId: string, index: number) =>
  (await WorkOrder.findById((await InstallationPlan.findById(planId).lean())!.devices[index].work_order_id))!

// Ghi mọi mục checklist OK (mục đầu kèm ảnh) rồi báo xong
async function finishChecklist(ctx: Ctx, woId: string, status = 200) {
  const wo = (await WorkOrder.findById(woId).lean())!
  for (let i = 0; i < wo.checklist.length; i++) {
    const req = ctx.tech$.putForm(`/work-orders/${woId}/checklist`).field('item_index', String(i)).field('result', 'OK')
    await (i === 0 ? req.attach('photo', photo, jpg) : req).expect(200)
  }
  return ctx.tech$.post(`/work-orders/${woId}/done`).expect(status)
}

async function sensorRunsFor(nodeId: unknown, zoneId: unknown, from: Date, minutes: number) {
  const full = { temperature: 29, humidity: 80, light_lux: 1, nh3_ppm: 2, co2_ppm: 600, sound_db: 40 }
  await SensorNode.updateOne({ _id: nodeId }, { $set: { status: 'ONLINE', config_sync: 'APPLIED' } })
  await Telemetry.create([0, minutes].map(m => ({ node_id: nodeId, zone_id: zoneId, timestamp: new Date(from.getTime() + m * MIN + 1000), ...full })))
}

describe('kế hoạch lắp đặt', () => {
  it('thông báo gửi Quản trị viên trỏ tới kế hoạch để bấm vào mở đúng kế hoạch', async () => {
    const ctx = await seed()
    const id = await submittedPlan(ctx)
    expect(notifyAdmins).toHaveBeenCalledWith(expect.objectContaining({ ref: { kind: 'installation_plan', id } }))
  })

  it('đi hết luồng: lập, gửi, cấp, nhận, đăng ký, kiểm vận hành, duyệt tới khi nhà vào vận hành', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    // Thông báo đã cấp đủ bấm mở được kế hoạch, không bảo quét nhãn (web nhận máy bằng nút)
    expect(notifyUser).toHaveBeenCalledWith(String(ctx.owner._id), expect.objectContaining({
      title: expect.stringContaining('Đã cấp đủ'), body: expect.not.stringContaining('Quét'), ref: { kind: 'installation_plan', id },
    }))

    // Nhận máy: nhãn lạ bị từ chối, quét lại không mở thêm phiếu
    expect((await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ghost' }).expect(409)).body.error.code).toBe('DEVICE_NOT_IN_PLAN')
    const received = await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    expect(received.body.data.status).toBe('INSTALLING')
    expect(received.body.data.devices[0]).toMatchObject({ state: 'RECEIVED', device_id: 'ctl-a', work_order: { status: 'OPEN' } })
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    expect(await WorkOrder.countDocuments({ installation_plan_id: id })).toBe(1)
    const woA = await workOrderOf(id, 0)
    expect(woA.checklist.map(i => i.item)).toContain('Đã dán tem bảo hành')

    // Báo xong trước khi đăng ký thì bị chặn
    await ctx.tech$.post(`/work-orders/${woA._id}/start`).expect(200)
    await finishChecklist(ctx, String(woA._id), 422)

    // Lắp vào Z2 thay vì Z: dòng kế hoạch dời theo
    const reg = await ctx.tech$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zone2._id), secret_key: ctx.keys['ctl-a'],
    }).expect(201)
    const plan = (await ctx.owner$.get(`/installation-plans/${id}`).expect(200)).body.data
    expect(plan.devices[0]).toMatchObject({ state: 'INSTALLED', zone_name: 'Z2', node: { device_id: 'ctl-a' } })

    // Không ảnh: 422; có ảnh ở checklist: sang kiểm vận hành
    const doneAt = new Date()
    const done = await ctx.tech$.post(`/work-orders/${woA._id}/done`).expect(200)
    expect(done.body.data.status).toBe('VERIFYING')
    const nodeA = reg.body.data._id as string

    // Thiếu CO2: vẫn chờ, có lý do
    await SensorNode.updateOne({ _id: nodeA }, { $set: { status: 'ONLINE', config_sync: 'APPLIED' } })
    await Telemetry.create({ node_id: nodeA, zone_id: ctx.zone2._id, timestamp: new Date(doneAt.getTime() + 1000), temperature: 29, humidity: 80, light_lux: 1, nh3_ppm: 2, sound_db: 40 })
    expect(await verifyInstallationWorkOrders(new Date(doneAt.getTime() + 12 * MIN))).toBe(0)
    expect((await WorkOrder.findById(woA._id).lean())!.commission_check!.missing.join()).toContain('CO2')

    await Telemetry.deleteMany({ node_id: nodeA })
    await sensorRunsFor(nodeA, ctx.zone2._id, doneAt, 11)
    expect(await verifyInstallationWorkOrders(new Date(doneAt.getTime() + 12 * MIN))).toBe(1)
    await ctx.owner$.post(`/work-orders/${woA._id}/approve`).expect(200)
    expect((await InstallationPlan.findById(id).lean())!.devices[0].commissioned_at).toBeTruthy()

    // Máy thiếu: Quản trị viên cấp máy khác, máy cũ tự về kho
    await ctx.tech$.upload(`/installation-plans/${id}/report`).field('index', '1').field('problem', 'MISSING').expect(200)
    let line1 = (await ctx.admin$.get(`/installation-plans/${id}`).expect(200)).body.data.devices[1]
    expect(line1).toMatchObject({ state: 'REPLACEMENT_REQUESTED', problem: { kind: 'MISSING', device_id: 'ctl-b' } })
    await ctx.admin$.post(`/installation-plans/${id}/allocate`, { items: [{ index: 1, provisioned_device_id: await ctx.stock('ctl-c') }] }).expect(200)
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-c' }).expect(200)
    const regC = await ctx.tech$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-c', zone_id: String(ctx.zone._id), secret_key: ctx.keys['ctl-c'],
    }).expect(201)
    const woC = await workOrderOf(id, 1)
    await ctx.tech$.post(`/work-orders/${woC._id}/start`).expect(200)
    const doneC = new Date()
    await finishChecklist(ctx, String(woC._id))
    await sensorRunsFor(regC.body.data._id, ctx.zone._id, doneC, 11)
    await verifyInstallationWorkOrders(new Date(doneC.getTime() + 12 * MIN))
    await ctx.owner$.post(`/work-orders/${woC._id}/approve`).expect(200)
    line1 = (await ctx.owner$.get(`/installation-plans/${id}`)).body.data.devices[1]
    expect(line1.state).toBe('COMMISSIONED')

    // Camera hỏng khi nhận: phiếu chờ máy, nhận máy thay thì làm tiếp
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'cam-a' }).expect(200)
    const woCam = await workOrderOf(id, 2)
    await ctx.tech$.post(`/work-orders/${woCam._id}/start`).expect(200)
    await ctx.tech$.putForm(`/work-orders/${woCam._id}/checklist`).field('item_index', '0').field('result', 'DEFECT')
      .field('note', 'Vỡ ống kính').attach('photo', photo, jpg).expect(200)
    expect((await WorkOrder.findById(woCam._id).lean())!.status).toBe('WAITING_PARTS')
    await ctx.admin$.post(`/installation-plans/${id}/allocate`, { items: [{ index: 2, provisioned_device_id: await ctx.stock('cam-b') }] }).expect(200)
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'cam-b' }).expect(200)
    expect((await WorkOrder.findById(woCam._id).lean())!.status).toBe('IN_PROGRESS')
    const cam = await ctx.tech$.post('/devices/camera-nodes/register', {
      device_id: 'cam-b', house_id: String(ctx.house._id), secret_key: ctx.keys['cam-b'],
    }).expect(201)
    await finishChecklist(ctx, String(woCam._id))
    const now = new Date()
    await CameraNode.updateOne({ _id: cam.body.data._id }, { $set: { status: 'ONLINE', camera_status: 'OK', fps: 10, camera_status_at: new Date(now.getTime() - 11 * MIN) } })
    expect(await verifyInstallationWorkOrders(now)).toBe(1)
    await ctx.owner$.post(`/work-orders/${woCam._id}/approve`).expect(200)

    const final = (await ctx.owner$.get(`/installation-plans/${id}`)).body.data
    expect(final.status).toBe('COMMISSIONED')
    expect(final.devices.every((d: { state: string }) => d.state === 'COMMISSIONED')).toBe(true)
    expect(notifyAdmins).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining('đã vào vận hành'), ref: { kind: 'installation_plan', id } }))
  })

  it('đăng ký trước rồi mới quét nhận: phiếu mang sẵn máy và Zone đã lắp, báo xong được', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    const reg = await ctx.tech$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zone2._id), secret_key: ctx.keys['ctl-a'],
    }).expect(201)
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    const wo = await workOrderOf(id, 0)
    expect(String(wo.node_id)).toBe(reg.body.data._id)
    expect(String(wo.zone_id)).toBe(String(ctx.zone2._id))
    await ctx.tech$.post(`/work-orders/${wo._id}/start`).expect(200)
    expect((await finishChecklist(ctx, String(wo._id))).body.data.status).toBe('VERIFYING')
  })

  it('đã nhận mà chưa có phiếu (lần mở phiếu trước lỗi): quét lại thì mở phiếu', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    await InstallationPlan.updateOne({ _id: id }, { $set: { 'devices.0.received_at': new Date(), status: 'INSTALLING' } })
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    expect((await workOrderOf(id, 0)).status).toBe('OPEN')
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    expect(await WorkOrder.countDocuments({ installation_plan_id: id })).toBe(1)

    // Hai lần quét cùng lúc chỉ mở một phiếu
    await InstallationPlan.updateOne({ _id: id }, { $set: { 'devices.1.received_at': new Date() } })
    const scans = await Promise.all([1, 2].map(() => ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-b' })))
    expect(scans.map(r => r.status)).toEqual([200, 200])
    expect(await WorkOrder.countDocuments({ installation_line_id: (await InstallationPlan.findById(id).lean())!.devices[1]._id })).toBe(1)
  })

  it('báo phiếu lắp đặt lỗi thì phiếu vẫn giữ trên dòng kế hoạch, quét lại không mở phiếu thứ hai', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    ;(notifyUser as jest.Mock).mockRejectedValueOnce(new Error('notify down'))
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    const wo = await workOrderOf(id, 0)
    expect(String((await InstallationPlan.findById(id).lean())!.devices[0].work_order_id)).toBe(String(wo._id))
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    expect(await WorkOrder.countDocuments({ installation_plan_id: id })).toBe(1)
  })

  it('máy đã lắp rồi bị gỡ khỏi nhà: kế hoạch ghi đã gỡ, máy thôi bị giữ và thu hồi được', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    const reg = await ctx.tech$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zone._id), secret_key: ctx.keys['ctl-a'],
    }).expect(201)
    const revoke = async (deviceId: string, status: number) =>
      (await ctx.admin$.putForm(`/admin/provisioned-devices/${await ctx.stock(deviceId)}/revoke`).send({ reason: 'Thay nhãn' }).expect(status)).body
    expect((await revoke('ctl-a', 409)).error.code).toBe('DEVICE_IN_SERVICE')
    // ctl-b đã cấp mà chưa lắp: vẫn bị kế hoạch giữ
    expect((await revoke('ctl-b', 409)).error.code).toBe('DEVICE_RESERVED')

    await SensorNode.updateOne({ _id: reg.body.data._id }, { decommissioned_at: new Date() })
    const line0 = (await ctx.owner$.get(`/installation-plans/${id}`).expect(200)).body.data.devices[0]
    expect(line0.node.decommissioned_at).not.toBeNull()
    const free = (await ctx.admin$.get('/admin/provisioned-devices?available=true&kind=SENSOR').expect(200)).body.data
    expect(free.map((d: { device_id: string }) => d.device_id)).toContain('ctl-a')
    await revoke('ctl-a', 200)
  })

  it('máy gỡ khỏi nhà A khi kế hoạch A còn mở được cấp, nhận và lắp ở kế hoạch nhà B', async () => {
    const ctx = await seed()
    const idA = await allocatedPlan(ctx)
    const regA = await ctx.tech$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zone._id), secret_key: ctx.keys['ctl-a'],
    }).expect(201)
    await SensorNode.updateOne({ _id: regA.body.data._id }, { decommissioned_at: new Date() })

    const created = await ctx.owner$.post('/installation-plans', {
      house_id: String(ctx.house2._id), cameras: 0, zones: [{ zone_id: String(ctx.zoneY._id), controllers: 1 }],
    }).expect(201)
    const idB = created.body.data._id as string
    await ctx.owner$.post(`/installation-plans/${idB}/submit`).expect(200)
    await ctx.admin$.post(`/installation-plans/${idB}/allocate`, { items: [{ index: 0, provisioned_device_id: await ctx.stock('ctl-a') }] }).expect(200)
    await ctx.other$.post(`/installation-plans/${idB}/receive`, { deviceId: 'ctl-a' }).expect(200)
    const regB = await ctx.other$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zoneY._id), secret_key: ctx.keys['ctl-a'],
    }).expect(201)

    const lineB = (await ctx.owner$.get(`/installation-plans/${idB}`).expect(200)).body.data.devices[0]
    expect(lineB.node._id).toBe(regB.body.data._id)
    expect(lineB.state).toBe('INSTALLED')
    // Dòng cũ ở kế hoạch A giữ thiết bị đã lắp và gỡ ở đó
    const lineA = (await ctx.owner$.get(`/installation-plans/${idA}`).expect(200)).body.data.devices[0]
    expect(lineA.node._id).toBe(regA.body.data._id)
    expect(lineA.zone_id).toBe(String(ctx.zone._id))
  })

  it('thiết bị đã gỡ khỏi nhà không giữ kế hoạch mở: đóng theo thiết bị còn lại và lập được kế hoạch mới', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'cam-a' }).expect(200)
    const cam = await ctx.tech$.post('/devices/camera-nodes/register', {
      device_id: 'cam-a', house_id: String(ctx.house._id), secret_key: ctx.keys['cam-a'],
    }).expect(201)
    await InstallationPlan.updateOne({ _id: id }, { $set: { 'devices.0.commissioned_at': new Date(), 'devices.1.commissioned_at': new Date() } })

    // Camera còn trong nhà mà chưa duyệt: kế hoạch vẫn mở
    expect(await closeSettledInstallationPlans()).toBe(0)
    await CameraNode.updateOne({ _id: cam.body.data._id }, { decommissioned_at: new Date() })
    expect(await closeSettledInstallationPlans()).toBe(1)
    expect((await InstallationPlan.findById(id).lean())!.status).toBe('COMMISSIONED')
    expect((await workOrderOf(id, 2)).status).toBe('CANCELLED')
    // Người được giao phiếu bị huỷ được báo
    expect(notifyUser).toHaveBeenCalledWith(String((await workOrderOf(id, 2)).assignee_id),
      expect.objectContaining({ title: expect.stringContaining('đã huỷ') }))
    expect(await closeSettledInstallationPlans()).toBe(0)
    await ctx.owner$.post('/installation-plans', { house_id: String(ctx.house._id), cameras: 1, zones: [] }).expect(201)
  })

  it('mọi thiết bị trong kế hoạch đang lắp đã gỡ khỏi nhà thì kế hoạch bị huỷ', async () => {
    const ctx = await seed()
    const created = await ctx.owner$.post('/installation-plans', { house_id: String(ctx.house._id), cameras: 1, zones: [] }).expect(201)
    const id = created.body.data._id as string
    await ctx.owner$.post(`/installation-plans/${id}/submit`).expect(200)
    await ctx.admin$.post(`/installation-plans/${id}/allocate`, { items: [{ index: 0, provisioned_device_id: await ctx.stock('cam-a') }] }).expect(200)
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'cam-a' }).expect(200)
    const cam = await ctx.tech$.post('/devices/camera-nodes/register', {
      device_id: 'cam-a', house_id: String(ctx.house._id), secret_key: ctx.keys['cam-a'],
    }).expect(201)
    await CameraNode.updateOne({ _id: cam.body.data._id }, { decommissioned_at: new Date() })
    expect(await closeSettledInstallationPlans()).toBe(1)
    const plan = (await InstallationPlan.findById(id).lean())!
    expect(plan.status).toBe('CANCELLED')
    expect(plan.cancel_reason).toContain('gỡ khỏi nhà')
  })

  it('Bộ điều khiển dời sang nhà khác cũng không giữ kế hoạch nhà cũ mở', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    const reg = await ctx.tech$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zone._id), secret_key: ctx.keys['ctl-a'],
    }).expect(201)
    await InstallationPlan.updateOne({ _id: id }, {
      $set: { status: 'INSTALLING', 'devices.1.commissioned_at': new Date(), 'devices.2.commissioned_at': new Date() },
    })
    expect(await closeSettledInstallationPlans()).toBe(0)
    await SensorNode.updateOne({ _id: reg.body.data._id }, { zone_id: ctx.zoneY._id })
    expect(await closeSettledInstallationPlans()).toBe(1)
    expect((await InstallationPlan.findById(id).lean())!.status).toBe('COMMISSIONED')
  })

  it('mục checklist hỏng không xin được máy thay thì không được ghi', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    const wo = await workOrderOf(id, 0)
    await ctx.tech$.post(`/work-orders/${wo._id}/start`).expect(200)
    // Dòng đã có máy đăng ký (phiếu chưa biết): xin máy thay sẽ bị từ chối
    await InstallationPlan.updateOne({ _id: id }, { $set: { 'devices.0.node_id': ctx.node._id } })
    await ctx.tech$.putForm(`/work-orders/${wo._id}/checklist`).field('item_index', '0').field('result', 'DEFECT')
      .field('note', 'Vỡ vỏ').attach('photo', photo, jpg).expect(409)
    const after = (await WorkOrder.findById(wo._id).lean())!
    expect(after.status).toBe('IN_PROGRESS')
    expect(after.checklist[0].result).toBeUndefined()
  })

  it('báo máy hỏng cần ảnh; thợ nhà khác không nhận hay báo được; kế hoạch đang lắp không huỷ được', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    await ctx.other$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(403)
    await ctx.other$.upload(`/installation-plans/${id}/report`).field('index', '0').field('problem', 'MISSING').expect(403)
    await ctx.tech$.upload(`/installation-plans/${id}/report`).field('index', '0').field('problem', 'DEFECTIVE').expect(422)
    await ctx.tech$.post(`/installation-plans/${id}/receive`, { deviceId: 'ctl-a' }).expect(200)
    await ctx.owner$.post(`/installation-plans/${id}/cancel`, { reason: 'Đổi thiết kế' }).expect(409)
  })

  it('máy báo hỏng bị thu hồi khỏi kho kèm lý do, không cấp lại được kể cả sau khi kế hoạch xong', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    await ctx.tech$.upload(`/installation-plans/${id}/report`)
      .field('index', '0').field('problem', 'DEFECTIVE').field('note', 'Vỏ hộp nứt').attach('photo', photo, jpg).expect(200)
    const entry = (await ProvisionedDevice.findOne({ device_id: 'ctl-a' }).lean())!
    expect(entry.revoked_at).toBeInstanceOf(Date)
    expect(entry.revoke_reason).toBe('Hỏng khi nhận ở nhà "H": Vỏ hộp nứt')
    await ctx.admin$.post(`/installation-plans/${id}/allocate`, { items: [{ index: 0, provisioned_device_id: await ctx.stock('ctl-a') }] }).expect(409)
    await InstallationPlan.updateOne({ _id: id }, { $set: { status: 'COMMISSIONED' } })
    const stock = await ctx.admin$.get('/admin/provisioned-devices?available=true&kind=SENSOR').expect(200)
    expect(stock.body.data.map((d: { device_id: string }) => d.device_id)).not.toContain('ctl-a')
  })

  it('thu hồi máy hỏng thất bại thì vẫn ghi báo hỏng và báo Quản trị viên tự thu hồi', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    const revoke = jest.spyOn(provisionedDeviceService, 'revokeProvisionedDevice').mockRejectedValueOnce(new Error('đang dùng'))
    await ctx.tech$.upload(`/installation-plans/${id}/report`)
      .field('index', '0').field('problem', 'DEFECTIVE').field('note', 'Vỏ hộp nứt').attach('photo', photo, jpg).expect(200)
    revoke.mockRestore()
    expect((await InstallationPlan.findById(id).lean())!.devices[0].problem?.kind).toBe('DEFECTIVE')
    expect(notifyAdmins).toHaveBeenCalledWith(expect.objectContaining({ body: expect.stringContaining('chưa thu hồi được'), ref: { kind: 'installation_plan', id } }))
  })

  it('sửa bản nháp với ghi chú trống thì xoá ghi chú cũ', async () => {
    const ctx = await seed()
    const body = { cameras: 0, zones: [{ zone_id: String(ctx.zone._id), controllers: 1 }] }
    const created = await ctx.owner$.post('/installation-plans', { ...body, house_id: String(ctx.house._id), note: 'Lắp trước Tết' }).expect(201)
    const id = created.body.data._id as string
    expect(created.body.data.note).toBe('Lắp trước Tết')
    const cleared = await request(app).put(`/installation-plans/${id}`).set('Authorization', `Bearer ${ctx.token}`).send({ ...body, note: '  ' }).expect(200)
    expect(cleared.body.data.note).toBeNull()
    expect((await InstallationPlan.findById(id).lean())!.note).toBeUndefined()
    const kept = await request(app).put(`/installation-plans/${id}`).set('Authorization', `Bearer ${ctx.token}`).send({ ...body, note: 'Lắp sau Tết' }).expect(200)
    expect(kept.body.data.note).toBe('Lắp sau Tết')
  })

  it('mỗi nhà một kế hoạch mở; giới hạn số máy', async () => {
    const ctx = await seed()
    const body = { house_id: String(ctx.house._id), cameras: 0, zones: [{ zone_id: String(ctx.zone._id), controllers: 1 }] }
    await ctx.owner$.post('/installation-plans', body).expect(201)
    await ctx.owner$.post('/installation-plans', body).expect(409)
    await ctx.owner$.post('/installation-plans', { ...body, house_id: String(ctx.house2._id), zones: [] }).expect(422)
    await ctx.owner$.post('/installation-plans', { ...body, house_id: String(ctx.house2._id), zones: [{ zone_id: String(ctx.zone._id), controllers: 1 }] }).expect(422)
    await ctx.owner$.post('/installation-plans', { ...body, house_id: String(ctx.house2._id), cameras: 3 }).expect(422)
  })

  it('mỗi Zone một Bộ điều khiển: Zone đã có thiết bị không lập, sửa hay gửi kế hoạch được; thiết bị đã gỡ không tính', async () => {
    const ctx = await seed()
    const zones = (controllers: number) => [{ zone_id: String(ctx.zone2._id), controllers }]
    await ctx.owner$.post('/installation-plans', { house_id: String(ctx.house._id), cameras: 0, zones: zones(2) }).expect(422)

    // Bản nháp lập trước, Zone được đăng ký thiết bị bằng hai lần quét sau đó
    const draft = await ctx.owner$.post('/installation-plans', { house_id: String(ctx.house._id), cameras: 0, zones: zones(1) }).expect(201)
    const id = draft.body.data._id as string
    const node = await SensorNode.create({ device_id: 'esp-z2', zone_id: ctx.zone2._id, status: 'ONLINE' })
    const submit = await ctx.owner$.post(`/installation-plans/${id}/submit`).expect(409)
    expect(submit.body.error).toMatchObject({ code: 'ZONE_HAS_CONTROLLER', message: expect.stringContaining('Z2') })
    const edit = await ctx.owner$.putForm(`/installation-plans/${id}`).send({ cameras: 1, zones: zones(1) }).expect(409)
    expect(edit.body.error.code).toBe('ZONE_HAS_CONTROLLER')
    await ctx.owner$.putForm(`/installation-plans/${id}`).send({ cameras: 1, zones: [] }).expect(200)
    await ctx.owner$.post(`/installation-plans/${id}/cancel`, { reason: 'Lập lại' }).expect(200)

    await SensorNode.updateOne({ _id: node._id }, { decommissioned_at: new Date() })
    const fresh = await ctx.owner$.post('/installation-plans', { house_id: String(ctx.house._id), cameras: 0, zones: zones(1) }).expect(201)

    // Bản nháp lập khi một Zone còn nhận nhiều Bộ điều khiển: gửi bị chặn, không mở phiếu lắp cho máy thừa
    await InstallationPlan.updateOne({ _id: fresh.body.data._id }, { $push: { devices: { kind: 'SENSOR', zone_id: ctx.zone2._id } } })
    const old = await ctx.owner$.post(`/installation-plans/${fresh.body.data._id}/submit`).expect(422)
    expect(old.body.error.message).toContain('sửa lại kế hoạch')
    expect((await InstallationPlan.findById(fresh.body.data._id).lean())!.status).toBe('DRAFT')
  })

  it('máy đã cấp cho kế hoạch của nhà khác không đăng ký được; cấp sai loại bị từ chối', async () => {
    const ctx = await seed()
    const id = await submittedPlan(ctx)
    await ctx.admin$.post(`/installation-plans/${id}/allocate`, { items: [{ index: 2, provisioned_device_id: await ctx.stock('ctl-a') }] }).expect(409)
    await allocatedPlanFrom(ctx, id)
    const res = await ctx.other$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zoneY._id), secret_key: ctx.keys['ctl-a'],
    }).expect(409)
    expect(res.body.error.code).toBe('DEVICE_RESERVED')
    // Huỷ kế hoạch thì máy hết giữ chỗ
    await ctx.owner$.post(`/installation-plans/${id}/cancel`, { reason: 'Đổi thiết kế' }).expect(200)
    await ctx.other$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-a', zone_id: String(ctx.zoneY._id), secret_key: ctx.keys['ctl-a'],
    }).expect(201)
  })

  it('kho: available=true chỉ còn máy cấp được; máy bị báo thiếu hay đã cấp cho kế hoạch không cấp lại được', async () => {
    const ctx = await seed()
    const id = await allocatedPlan(ctx)
    // ctl-a, ctl-b, cam-a đã cấp cho kế hoạch; ctl-c đang dùng ở nhà H2; ctl-d đã thu hồi; ctl-e còn trong kho
    await ctx.other$.post('/devices/sensor-nodes/register', {
      device_id: 'ctl-c', zone_id: String(ctx.zoneY._id), secret_key: ctx.keys['ctl-c'],
    }).expect(201)
    const admin = (await User.findOne({ role: 'ADMIN' }).lean())!
    for (const deviceId of ['ctl-d', 'ctl-e']) await createProvisionedDevice(String(admin._id), { device_id: deviceId, kind: 'SENSOR' })
    await ProvisionedDevice.updateOne({ device_id: 'ctl-d' }, { $set: { revoked_at: new Date() } })
    const available = async (kind: string) =>
      (await ctx.admin$.get(`/admin/provisioned-devices?available=true&kind=${kind}`).expect(200)).body.data.map((d: { device_id: string }) => d.device_id)
    expect(await available('SENSOR')).toEqual(['ctl-e'])
    expect(await available('CAMERA')).toEqual(['cam-b'])
    // deviceId và revoked không gỡ điều kiện cấp được
    expect((await ctx.admin$.get('/admin/provisioned-devices?available=true&deviceId=ctl-c').expect(200)).body.data).toEqual([])
    expect((await ctx.admin$.get('/admin/provisioned-devices?available=true&revoked=true').expect(200)).body.data).toEqual([])

    // Máy bị báo thiếu vẫn chưa rảnh: không cấp lại cho dòng đó, không hiện trong kho rảnh
    await ctx.tech$.upload(`/installation-plans/${id}/report`).field('index', '0').field('problem', 'MISSING').expect(200)
    await ctx.admin$.post(`/installation-plans/${id}/allocate`, { items: [{ index: 0, provisioned_device_id: await ctx.stock('ctl-a') }] }).expect(409)
    expect(await available('SENSOR')).toEqual(['ctl-e'])

    // Phiếu chờ máy thay không lấy được máy đang giữ cho kế hoạch
    const wo = await WorkOrder.create({
      farm_id: ctx.farm._id, house_id: ctx.house2._id, kind: 'REPAIR', origin: 'MANUAL', title: 'Thay Bộ điều khiển',
      status: 'WAITING_PARTS', replacement: { kind: 'SENSOR', requested_at: new Date() },
    })
    const allocate = (deviceId: string) => ctx.admin$.post(`/admin/replacement-requests/${wo._id}/allocate`, { provisionedDeviceId: deviceId })
    await allocate(await ctx.stock('ctl-b')).expect(409)
    await allocate(await ctx.stock('ctl-a')).expect(409)
    await allocate(await ctx.stock('ctl-e')).expect(200)
    expect(await available('SENSOR')).toEqual([])
    await WorkOrder.deleteMany({ _id: wo._id })
  })

  it('quyền: chuyên gia, thợ nhà khác và Quản trị viên lập kế hoạch bị chặn; Quản trị viên không thấy bản nháp', async () => {
    const ctx = await seed()
    const body = { house_id: String(ctx.house._id), cameras: 1, zones: [] }
    await ctx.admin$.post('/installation-plans', body).expect(403)
    await ctx.tech$.post('/installation-plans', body).expect(403)
    const id = (await ctx.owner$.post('/installation-plans', body).expect(201)).body.data._id as string
    await ctx.expert$.get(`/installation-plans/${id}`).expect(403)
    await ctx.other$.get(`/installation-plans/${id}`).expect(403)
    expect((await ctx.admin$.get('/installation-plans').expect(200)).body.data).toHaveLength(0)
    await ctx.admin$.get(`/installation-plans/${id}`).expect(404)
    await ctx.owner$.post(`/installation-plans/${id}/submit`).expect(200)
    expect((await ctx.admin$.get('/installation-plans').expect(200)).body.data).toHaveLength(1)
    await ctx.admin$.post(`/installation-plans/${id}/return`, { reason: 'Thiếu ghi chú vị trí' }).expect(200)
    expect((await ctx.owner$.get(`/installation-plans/${id}`)).body.data).toMatchObject({ status: 'DRAFT', return_reason: 'Thiếu ghi chú vị trí' })
  })
})

describe('mục checklist chọn trong kế hoạch', () => {
  const plan = { extra_checklist: ['Thử quạt', 'Ảnh dây và nguồn'], skip_checklist: { SENSOR: [0, 2], CAMERA: [] } }

  it('phiếu chỉ mang mục còn chọn cộng mục thêm, không lặp', () => {
    expect(installationChecklist('SENSOR', plan)).toEqual(['Ảnh dây và nguồn', 'Nhãn thiết bị còn đọc được', 'Thử quạt'])
    expect(installationChecklist('CAMERA', plan)).toHaveLength(5)
  })
})
