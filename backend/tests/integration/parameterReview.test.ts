import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import deviceRoutes from '@/routes/devices.route'
import expertActivityRoutes from '@/routes/expertActivity.route'
import farmRoutes from '@/routes/farms.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { requestContext } from '@/middlewares/requestContext.middleware'
import { AuditLog } from '@/models/auditLog.model'
import { CameraNode, SensorNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import { Notification } from '@/models/notification.model'
import { ParameterReview } from '@/models/parameterReview.model'
import { SystemSetting } from '@/models/systemSetting.model'
import { User } from '@/models/user.model'
import { publishDeviceConfig } from '@/mqtt/mqtt.client'
import { DEFAULT_DETECTION_TUNING } from '@/utils/detectionTuning.util'
import * as thresholdUpdate from '@/utils/thresholdUpdate.util'
import type { Role } from '@/types'
import { allowLegacyOwnerChanges } from '../helpers/legacyOwnerChange'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/socket', () => ({
  emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn(), emitNotificationNew: jest.fn(),
  emitDeviceStatusChange: jest.fn(), emitHouseDeviceStatusChange: jest.fn(), emitRelayUpdate: jest.fn(),
}))
jest.mock('@/services/telegram.service', () => ({ sendTelegram: jest.fn().mockResolvedValue(undefined) }))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use(requestContext)
app.use('/devices', deviceRoutes)
app.use('/farms', farmRoutes)
app.use('/expert-activity', expertActivityRoutes)
app.use(errorHandler)

let mongod: MongoMemoryServer
beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  await mongoose.connect(mongod.getUri())
  await ParameterReview.init() // index unique 1 mục chờ mỗi Zone + nhóm
})
afterAll(async () => {
  await mongoose.disconnect()
  await mongod.stop()
})
// Mọi mục duyệt ở file này là mục cũ còn chờ; Farm Owner bị chặn sửa: expertOwnsParameters.test.ts
beforeEach(() => { allowLegacyOwnerChanges() })
afterEach(async () => {
  jest.restoreAllMocks()
  jest.clearAllMocks()
  await Promise.all([AuditLog, CameraNode, SensorNode, Farm, House, Zone, Notification, ParameterReview, SystemSetting, User]
    .map(m => (m as typeof User).deleteMany({})))
})

const tokenFor = (id: unknown, role: Role) =>
  jwt.sign({ sub: String(id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })

let seq = 0
async function seed({ withExpert = true } = {}) {
  seq++
  const mk = (prefix: string, role: Role, full_name: string) =>
    User.create({ email: `${prefix}${seq}@test.vn`, password_hash: 'password123', full_name, role })
  const [owner, expert, technician, admin] = await Promise.all([
    mk('o', 'FARM_OWNER', 'Chủ'), mk('e', 'DOMAIN_EXPERT', 'Chuyên gia'), mk('t', 'FARM_TECHNICIAN', 'KTV'), mk('a', 'ADMIN', 'QT'),
  ])
  const farm = await Farm.create({
    name: 'F', address: 'x', coordinates: { lat: 10, lng: 106 }, owner_id: owner._id,
    members: [{ user_id: owner._id, is_primary: true }, ...(withExpert ? [{ user_id: expert._id, role: 'DOMAIN_EXPERT' }] : [])],
  })
  const house = await House.create({ farm_id: farm._id, name: 'H' })
  const zone = await Zone.create({ house_id: house._id, farm_id: farm._id, name: 'Tầng 1' })
  const node = await SensorNode.create({ device_id: `ESP-${seq}`, zone_id: zone._id, status: 'ONLINE' })
  const t = {
    owner: tokenFor(owner._id, 'FARM_OWNER'), expert: tokenFor(expert._id, 'DOMAIN_EXPERT'),
    technician: tokenFor(technician._id, 'FARM_TECHNICIAN'), admin: tokenFor(admin._id, 'ADMIN'),
  }
  const send = (method: 'get' | 'put', path: string, token: string, body: object = {}) =>
    request(app)[method](path).set('Authorization', `Bearer ${token}`).send(body)
  return { owner, expert, farm, house, zone, node, t, send }
}

const reviewsOf = (zoneId: unknown) => ParameterReview.find({ zone_id: zoneId }).lean()

describe('mục duyệt cũ: Farm Owner đã sửa khi còn được sửa (EXPERT-FR-010)', () => {
  it('sửa ngưỡng: áp dụng ngay, gửi xuống thiết bị, mở 1 mục PENDING_REVIEW cũ/mới, chuyên gia được báo', async () => {
    const { expert, zone, t, send } = await seed()
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { humidity_min: 78 }).expect(200)

    expect((await Zone.findById(zone._id).lean())!.thresholds.humidity_min).toBe(78)
    expect(publishDeviceConfig).toHaveBeenCalled()
    const [review] = await reviewsOf(zone._id)
    expect(review).toMatchObject({ group: 'thresholds', status: 'PENDING_REVIEW' })
    expect(review.old_values.humidity_min).toBe(75)
    expect(review.new_values.humidity_min).toBe(78)
    const notice = await Notification.findOne({ user_id: expert._id }).lean()
    expect(notice?.ref).toMatchObject({ kind: 'parameter_review', id: review._id })
  })

  it('sửa tiếp cùng nhóm: vẫn 1 mục, giữ giá trị gốc; reset về gốc thì bỏ mục', async () => {
    const { zone, t, send } = await seed()
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { humidity_min: 78 }).expect(200)
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { humidity_min: 80 }).expect(200)
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { temp_max: 32 }).expect(200)

    const reviews = await reviewsOf(zone._id)
    expect(reviews).toHaveLength(1)
    expect(reviews[0].old_values).toMatchObject({ humidity_min: 75, temp_max: 31 })
    expect(reviews[0].new_values).toMatchObject({ humidity_min: 80, temp_max: 32 })

    // Về đúng giá trị gốc thì không còn gì để duyệt
    await send('put', `/farms/zones/${zone._id}/thresholds/reset`, t.owner).expect(200)
    expect(await reviewsOf(zone._id)).toHaveLength(0)
  })

  it('sửa rồi sửa lại như cũ: mục chờ bị bỏ; sửa lại lần nữa thì mở mục mới', async () => {
    const { zone, t, send } = await seed()
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { humidity_min: 78 }).expect(200)
    expect(await reviewsOf(zone._id)).toHaveLength(1)
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { humidity_min: 75 }).expect(200)
    expect(await reviewsOf(zone._id)).toHaveLength(0)

    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { humidity_min: 79 }).expect(200)
    expect(await reviewsOf(zone._id)).toMatchObject([{ status: 'PENDING_REVIEW', new_values: { humidity_min: 79 } }])
  })

  it('hệ số mờ mở mục riêng nhóm fuzzy; farm chưa có chuyên gia thì không mở mục nào', async () => {
    const s = await seed()
    await s.send('put', `/farms/zones/${s.zone._id}/thresholds`, s.t.owner, { humidity_min: 78 }).expect(200)
    await s.send('put', `/farms/zones/${s.zone._id}/fuzzy-tuning`, s.t.owner, { fuzzy_humidity_band: 10 }).expect(200)
    expect((await reviewsOf(s.zone._id)).map(r => r.group).sort()).toEqual(['fuzzy', 'thresholds'])

    const solo = await seed({ withExpert: false })
    await solo.send('put', `/farms/zones/${solo.zone._id}/thresholds`, solo.t.owner, { humidity_min: 78 }).expect(200)
    await solo.send('put', `/farms/zones/${solo.zone._id}/fuzzy-tuning`, solo.t.owner, { fuzzy_humidity_band: 10 }).expect(200)
    expect(await reviewsOf(solo.zone._id)).toHaveLength(0)
  })

  it('2 lần sửa đầu tiên tới cùng lúc: lần mở mục sau gặp E11000 thì ghi giá trị mới vào mục đã mở', async () => {
    const { zone, t, send } = await seed()
    // Giả lập lần sửa kia vừa mở mục (giá trị cũ hơn) ngay trước khi lần này tạo mục
    const realCreate = ParameterReview.create.bind(ParameterReview)
    jest.spyOn(ParameterReview, 'create').mockImplementationOnce((async (doc: Record<string, unknown>) => {
      await realCreate({ ...doc, new_values: { ...(doc.new_values as object), humidity_min: 77 } })
      throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 })
    }) as never)

    await send('put', `/farms/zones/${zone._id}/thresholds`, t.owner, { humidity_min: 78 }).expect(200)
    const reviews = await reviewsOf(zone._id)
    expect(reviews).toHaveLength(1)
    expect(reviews[0].new_values.humidity_min).toBe(78)
  })
})

describe('chuyên gia duyệt (Report 3 §6.10)', () => {
  async function pending() {
    const s = await seed()
    await s.send('put', `/farms/zones/${s.zone._id}/thresholds`, s.t.owner, { humidity_min: 78 }).expect(200)
    const [review] = await reviewsOf(s.zone._id)
    jest.clearAllMocks()
    return { ...s, review }
  }

  it('chấp nhận → ACCEPTED, giá trị giữ nguyên, Farm Owner được báo', async () => {
    const { owner, zone, review, t, send } = await pending()
    const res = await send('put', `/expert-activity/reviews/${review._id}/accept`, t.expert).expect(200)
    expect(res.body.data).toMatchObject({ status: 'ACCEPTED' })
    expect((await Zone.findById(zone._id).lean())!.thresholds.humidity_min).toBe(78)
    expect(await Notification.exists({ user_id: owner._id, title: /giữ thay đổi ngưỡng/ })).toBeTruthy()
  })

  it('hoàn lại → giá trị gốc, gửi xuống thiết bị, lịch sử EXPERT_REVERT, REVERTED, Farm Owner được báo', async () => {
    const { owner, zone, review, t, send } = await pending()
    await send('put', `/expert-activity/reviews/${review._id}/revert`, t.expert).expect(200)

    const after = (await Zone.findById(zone._id).lean())!
    expect(after.thresholds.humidity_min).toBe(75)
    expect(after.threshold_history.at(-1)).toMatchObject({ source: 'EXPERT_REVERT', changed_by_role: 'DOMAIN_EXPERT' })
    expect(publishDeviceConfig).toHaveBeenCalled()
    expect((await ParameterReview.findById(review._id).lean())!.status).toBe('REVERTED')
    expect(await Notification.countDocuments({ user_id: owner._id })).toBe(1)
  })

  it('hoàn lại hệ số mờ khôi phục hệ số gốc với lịch sử EXPERT_REVERT', async () => {
    const s = await seed()
    await s.send('put', `/farms/zones/${s.zone._id}/fuzzy-tuning`, s.t.owner, { fuzzy_humidity_band: 12 }).expect(200)
    const [review] = await reviewsOf(s.zone._id)
    await s.send('put', `/expert-activity/reviews/${review._id}/revert`, s.t.expert).expect(200)
    const after = (await Zone.findById(s.zone._id).lean())!
    expect(after.fuzzy_tuning.fuzzy_humidity_band).toBe(8)
    expect(after.fuzzy_tuning_history.at(-1)!.source).toBe('EXPERT_REVERT')
  })

  it('chấp nhận và hoàn lại cùng lúc: đúng 1 bên thắng, trạng thái mục khớp giá trị Zone', async () => {
    const { zone, review, t, send } = await pending()
    const results = await Promise.all([
      send('put', `/expert-activity/reviews/${review._id}/accept`, t.expert),
      send('put', `/expert-activity/reviews/${review._id}/revert`, t.expert),
    ])
    expect(results.map(r => r.status).sort()).toEqual([200, 409])

    const status = (await ParameterReview.findById(review._id).lean())!.status
    const humidityMin = (await Zone.findById(zone._id).lean())!.thresholds.humidity_min
    expect(status === 'ACCEPTED' ? 78 : 75).toBe(humidityMin)
  })

  it('hoàn lại lỗi khi áp → mục mở lại PENDING_REVIEW, giá trị giữ nguyên, hoàn lại lần sau được', async () => {
    const { zone, review, t, send } = await pending()
    jest.spyOn(thresholdUpdate, 'applyThresholdUpdate').mockRejectedValueOnce(new Error('Mất kết nối DB'))
    await send('put', `/expert-activity/reviews/${review._id}/revert`, t.expert).expect(500)
    expect((await ParameterReview.findById(review._id).lean())!.status).toBe('PENDING_REVIEW')
    expect((await Zone.findById(zone._id).lean())!.thresholds.humidity_min).toBe(78)

    await send('put', `/expert-activity/reviews/${review._id}/revert`, t.expert).expect(200)
    expect((await Zone.findById(zone._id).lean())!.thresholds.humidity_min).toBe(75)
  })

  it('lịch sử hoạt động: hoàn lại là 1 dòng REVIEW_REVERTED; chuyên gia tự sửa ngưỡng vẫn có THRESHOLD_UPDATED', async () => {
    const { farm, zone, review, t, send } = await pending()
    await send('put', `/expert-activity/reviews/${review._id}/revert`, t.expert).expect(200)
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.expert, { humidity_min: 76 }).expect(200)
    const res = await send('get', `/expert-activity?farmId=${farm._id}`, t.owner).expect(200)
    expect(res.body.data.map((e: { action: string }) => e.action)).toEqual(['THRESHOLD_UPDATED', 'REVIEW_REVERTED'])
  })

  it('chuyên gia tự sửa cùng nhóm → ADJUSTED với giá trị mới của chuyên gia', async () => {
    const { zone, review, t, send } = await pending()
    await send('put', `/farms/zones/${zone._id}/thresholds`, t.expert, { humidity_min: 77 }).expect(200)
    expect((await ParameterReview.findById(review._id).lean())!.status).toBe('ADJUSTED')
    expect((await Zone.findById(zone._id).lean())!.thresholds.humidity_min).toBe(77)
  })

  it('mục đã đóng → 409; Farm Owner, Technician, Administrator → 403', async () => {
    const { review, t, send } = await pending()
    for (const token of [t.owner, t.technician, t.admin]) {
      await send('put', `/expert-activity/reviews/${review._id}/accept`, token).expect(403)
    }
    await send('put', `/expert-activity/reviews/${review._id}/accept`, t.expert).expect(200)
    await send('put', `/expert-activity/reviews/${review._id}/accept`, t.expert).expect(409)
    await send('put', `/expert-activity/reviews/${review._id}/revert`, t.expert).expect(409)
  })

  it('danh sách mục duyệt theo farm, lọc trạng thái; quyết định có trong lịch sử hoạt động', async () => {
    const { farm, review, t, send } = await pending()
    await send('put', `/expert-activity/reviews/${review._id}/accept`, t.expert).expect(200)

    const list = await send('get', `/expert-activity/reviews?farmId=${farm._id}&status=ACCEPTED`, t.owner).expect(200)
    expect(list.body.meta.total).toBe(1)
    const activity = await send('get', `/expert-activity?farmId=${farm._id}&type=REVIEW_ACCEPTED`, t.owner).expect(200)
    expect(activity.body.meta.total).toBe(1)
  })
})

describe('nhóm tham số mới (BR-22, Report 3 4.2.15)', () => {
  const RING = [[0.38, 0.23], [0.53, 0.14], [0.58, 0.28], [0.43, 0.48]]
  const review = (targetId: unknown, group: string) => ParameterReview.findOne({ target_id: targetId, group }).lean()

  it('tham số phát hiện: chuyên gia hoàn tác thì Zone về giá trị gốc, gửi lại thiết bị, Farm Owner được báo một lần', async () => {
    const { owner, zone, t, send } = await seed()
    await send('put', `/farms/zones/${zone._id}/detection-tuning`, t.owner, { noise_margin_db: 12 }).expect(200)
    const opened = await review(zone._id, 'detection')
    jest.clearAllMocks()

    await send('put', `/expert-activity/reviews/${opened!._id}/revert`, t.expert).expect(200)
    expect((await Zone.findById(zone._id).lean())!.detection_tuning).toEqual(DEFAULT_DETECTION_TUNING)
    expect(publishDeviceConfig).toHaveBeenCalled()
    expect(await review(zone._id, 'detection')).toMatchObject({ status: 'REVERTED' })
    // Chỉ một thông báo "hoàn tác"
    expect(await AuditLog.findOne({ action: 'DETECTION_TUNING_UPDATED', actor_role: 'DOMAIN_EXPERT' }).lean())
      .toMatchObject({ metadata: { decided_in: 'parameter_review' } })
    const ownerNotices = await Notification.find({ user_id: owner._id }).lean()
    expect(ownerNotices).toHaveLength(1)
    expect(ownerNotices[0].title).toMatch(/hoàn tác thay đổi tham số phát hiện/)
  })

  it('mức chỉ số sức khoẻ: chuyên gia giữ thì mục ACCEPTED, mức của chủ còn nguyên', async () => {
    const { house, t, send } = await seed()
    await send('put', `/farms/houses/${house._id}/health-levels`, t.owner, { noise_clear: 5 }).expect(200)
    const opened = await review(house._id, 'health_levels')
    await send('put', `/expert-activity/reviews/${opened!._id}/accept`, t.expert).expect(200)
    expect(await review(house._id, 'health_levels')).toMatchObject({ status: 'ACCEPTED' })
    expect((await House.findById(house._id).lean())!.health_levels.noise_clear).toBe(5)
  })

  it('lịch đếm thêm khung tạm rồi xoá: mục chờ bị bỏ', async () => {
    const { house, t, send } = await seed()
    const temporary = [{ from: '2026-12-01', to: '2026-12-01', morning: { start: '05:00', end: '07:00' }, evening: { start: '17:00', end: '19:00' } }]
    await send('put', `/farms/houses/${house._id}/counting-schedule`, t.owner, { temporary }).expect(200)
    expect(await review(house._id, 'counting_schedule')).toBeTruthy()
    await send('put', `/farms/houses/${house._id}/counting-schedule`, t.owner, { temporary: [] }).expect(200)
    expect(await review(house._id, 'counting_schedule')).toBeNull()
  })

  it('lịch đếm: hoàn tác trả về lịch trước đó', async () => {
    const { house, t, send } = await seed()
    const temporary = [{ from: '2026-12-01', to: '2026-12-01', morning: { start: '05:00', end: '07:00' }, evening: { start: '17:00', end: '19:00' } }]
    await send('put', `/farms/houses/${house._id}/counting-schedule`, t.owner, { temporary }).expect(200)
    const opened = await review(house._id, 'counting_schedule')
    await send('put', `/expert-activity/reviews/${opened!._id}/revert`, t.expert).expect(200)
    expect((await House.findById(house._id).lean())!.counting_schedule!.temporary).toEqual([])
  })

  it('vòng đếm: chưa có vòng cũ thì hoàn tác về vòng mặc định; có vòng cũ thì hoàn tác về vòng đó', async () => {
    const { house, t, send } = await seed()
    const camera = await CameraNode.create({ device_id: `cam-${seq}`, house_id: house._id, status: 'ONLINE' })
    const path = `/devices/camera-nodes/${camera._id}/counting-ring`
    await send('put', path, t.owner, { points: RING, into_ring_is_exit: true }).expect(200)
    const first = await review(camera._id, 'counting_ring')
    await send('put', `/expert-activity/reviews/${first!._id}/revert`, t.expert).expect(200)
    expect((await CameraNode.findById(camera._id).lean())!.counting_rings).toEqual([])

    // Mục mới giữ vòng của chuyên gia làm giá trị gốc
    await send('put', path, t.expert, { points: RING, into_ring_is_exit: false }).expect(200)
    await send('put', path, t.owner, { points: RING.slice(0, 3), into_ring_is_exit: true }).expect(200)
    const second = await ParameterReview.findOne({ target_id: camera._id, status: 'PENDING_REVIEW' }).lean()
    await send('put', `/expert-activity/reviews/${second!._id}/revert`, t.expert).expect(200)
    expect((await CameraNode.findById(camera._id).lean())!.counting_ring).toMatchObject({ points: RING, into_ring_is_exit: false })
  })

  it('mức giảm tỷ lệ chim về và mức chỉ số sức khoẻ: hoàn tác trả về giá trị gốc', async () => {
    const { house, t, send } = await seed()
    const levelsBefore = (await send('get', `/farms/houses/${house._id}/health-levels`, t.owner).expect(200)).body.data.health_levels
    await send('put', `/farms/houses/${house._id}/bird-count-tuning`, t.owner, { return_rate_drop_pct: 30 }).expect(200)
    await send('put', `/farms/houses/${house._id}/health-levels`, t.owner, { noise_clear: 5 }).expect(200)
    for (const group of ['return_rate_drop', 'health_levels']) {
      const opened = await review(house._id, group)
      await send('put', `/expert-activity/reviews/${opened!._id}/revert`, t.expert).expect(200)
    }
    const saved = (await House.findById(house._id).lean())!
    expect(saved.bird_count_tuning.return_rate_drop_pct).toBe(20)
    expect(saved.health_levels.noise_clear).toBe(levelsBefore.noise_clear)
  })

  it('lưu lại đúng giá trị đang có không mở mục duyệt', async () => {
    const { zone, t, send } = await seed()
    await send('put', `/farms/zones/${zone._id}/detection-tuning/reset`, t.owner).expect(200)
    expect(await ParameterReview.countDocuments({})).toBe(0)
  })

  it('Farm Technician vẽ lại vòng khi mục của Farm Owner đang chờ: mục ghi vòng mới, chuyên gia duyệt đúng vòng đang chạy', async () => {
    const { farm, house, t, send } = await seed()
    const technician = await User.create({ email: `tech-ring-${seq}@test.vn`, password_hash: 'password123', full_name: 'KTV', role: 'FARM_TECHNICIAN' })
    await Farm.updateOne({ _id: farm._id }, { $push: { members: { user_id: technician._id, role: 'FARM_TECHNICIAN' } } })
    await House.updateOne({ _id: house._id }, { technicians: [{ user_id: technician._id, primary: true }] })
    const camera = await CameraNode.create({ device_id: `cam-t-${seq}`, house_id: house._id, status: 'ONLINE' })
    const path = `/devices/camera-nodes/${camera._id}/counting-ring`
    await send('put', path, t.owner, { points: RING, into_ring_is_exit: true }).expect(200)
    await send('put', path, tokenFor(technician._id, 'FARM_TECHNICIAN'), { points: RING.slice(0, 3), into_ring_is_exit: false }).expect(200)
    expect(await review(camera._id, 'counting_ring')).toMatchObject({
      status: 'PENDING_REVIEW', new_values: { rings: [{ points: RING.slice(0, 3), into_ring_is_exit: false }] },
    })
  })
})
