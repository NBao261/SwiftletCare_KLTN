import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import farmRoutes from '@/routes/farms.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { Alert } from '@/models/alert.model'
import { AuditLog } from '@/models/auditLog.model'
import { BirdCountBucket } from '@/models/birdCountBucket.model'
import { BirdCountRecord } from '@/models/birdCountRecord.model'
import { CameraNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import { ParameterReview } from '@/models/parameterReview.model'
import { Telemetry } from '@/models/telemetry.model'
import { Notification } from '@/models/notification.model'
import { User } from '@/models/user.model'
import {
  averageReturnRate, checkReturnRateDrops, claimDueHouses, computeHouseSessions, houseDailyCounts, ingestBirdCount,
} from '@/services/birdCount.service'
import { getBirdCountTrends, getEnvBirdCorrelation } from '@/services/analytics.service'
import { updateCountingSchedule } from '@/services/countingSchedule.service'
import { revertReview } from '@/services/expertReview.service'
import { addDays, windowsOn } from '@/utils/countingSchedule.util'
import { publishDeviceConfig } from '@/mqtt/mqtt.client'
import { Types } from 'mongoose'
import type { Role } from '@/types'
import { useTestDb } from '../helpers/ownerFarm'
import { allowLegacyOwnerChanges } from '../helpers/legacyOwnerChange'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/socket', () => ({
  emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn(), emitBirdCountUpdate: jest.fn(), emitNotificationNew: jest.fn(),
  emitDeviceStatusChange: jest.fn(), emitHouseDeviceStatusChange: jest.fn(),
}))
jest.mock('@/services/notification.service', () => ({
  ...jest.requireActual('@/services/notification.service'),
  dispatchAlertNotification: jest.fn().mockResolvedValue(undefined),
  notifyUser: jest.fn().mockResolvedValue(undefined),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/farms', farmRoutes)
app.use(errorHandler)

useTestDb()
beforeAll(async () => { await Promise.all([BirdCountRecord.init(), BirdCountBucket.init()]) })
afterEach(async () => {
  await Promise.all([BirdCountBucket.deleteMany({}), CameraNode.deleteMany({}), Notification.deleteMany({})])
})

const tokenFor = (id: unknown, role: Role) => jwt.sign({ sub: String(id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })
const vnAt = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+07:00`)
const RAINY = { morning: { start: '06:00', end: '07:30' }, evening: { start: '17:00', end: '18:30' } }

let seq = 0
async function seed({ withExpert = true } = {}) {
  seq++
  const mk = (role: Role, p: string) => User.create({ email: `${p}${seq}@cs.vn`, password_hash: 'password123', full_name: p, role })
  const [owner, expert, tech, otherTech] = await Promise.all([
    mk('FARM_OWNER', 'o'), mk('DOMAIN_EXPERT', 'e'), mk('FARM_TECHNICIAN', 't'), mk('FARM_TECHNICIAN', 'x'),
  ])
  const farm = await Farm.create({
    name: 'F', address: 'x', owner_id: owner._id,
    members: [
      { user_id: owner._id, is_primary: true }, { user_id: tech._id, role: 'FARM_TECHNICIAN' }, { user_id: otherTech._id, role: 'FARM_TECHNICIAN' },
      ...(withExpert ? [{ user_id: expert._id, role: 'DOMAIN_EXPERT' }] : []),
    ],
  })
  const house = await House.create({ farm_id: farm._id, name: `Nhà ${seq}`, technicians: [{ user_id: tech._id, primary: true }] })
  await House.create({ farm_id: farm._id, name: `Nhà khác ${seq}`, technicians: [{ user_id: otherTech._id, primary: true }] })
  const [camA, camB] = await Promise.all(['a', 'b'].map(side => CameraNode.create({
    device_id: `cam-${side}-${seq}`, house_id: house._id, rtsp_url: 'rtsp://x/s', status: 'ONLINE', last_heartbeat: new Date(),
  })))
  const t = {
    owner: tokenFor(owner._id, 'FARM_OWNER'), expert: tokenFor(expert._id, 'DOMAIN_EXPERT'),
    tech: tokenFor(tech._id, 'FARM_TECHNICIAN'), otherTech: tokenFor(otherTech._id, 'FARM_TECHNICIAN'),
  }
  const call = (method: 'get' | 'put', token: string, body?: object) =>
    request(app)[method](`/farms/houses/${house._id}/counting-schedule`).set('Authorization', `Bearer ${token}`).send(body)
  return { owner, expert, farm, house, camA, camB, t, call }
}

// Số 5 phút của một camera, `hhmm` giờ VN
const bucket = (camera: { _id: unknown; house_id: unknown }, date: string, hhmm: string, exit_count: number, entry_count: number) =>
  BirdCountBucket.create({ camera_node_id: camera._id, house_id: camera.house_id, bucket_start: vnAt(date, hhmm), exit_count, entry_count })

describe('VISION-FR-019 — counting schedule', () => {
  it('the Domain Expert stores a schedule with history, applied from the next day; the house technician reads it', async () => {
    const s = await seed()
    const body = { profiles: [{ name: 'Mùa mưa', from: '09-01', to: '01-14', ...RAINY }], temporary: [] }
    const saved = await s.call('put', s.t.expert, body)
    expect(saved.status).toBe(200)
    const tomorrow = addDays(new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), 1)
    expect(saved.body.data).toMatchObject({ effective_from: tomorrow, schedule: body })
    expect(saved.body.data.history).toHaveLength(1)
    // Hôm nay vẫn theo lịch cũ (mặc định)
    expect(saved.body.data.today.source).toBe('DEFAULT')
    expect(await AuditLog.countDocuments({ action: 'COUNTING_SCHEDULE_UPDATED' })).toBe(1)
    // Hai camera của nhà nhận khung mới ngay, ngày mai theo lịch vừa lưu
    expect(publishDeviceConfig).toHaveBeenCalledTimes(2)
    const sent = (publishDeviceConfig as jest.Mock).mock.calls[0][1]
    const expected = windowsOn(body, tomorrow)
    expect(sent.session_windows[tomorrow]).toEqual({
      MORNING_EXIT: [expected.morning.start, expected.morning.end], EVENING_ENTRY: [expected.evening.start, expected.evening.end],
    })
    expect(await Notification.countDocuments({ user_id: s.owner._id })).toBe(1)

    expect((await s.call('get', s.t.tech)).body.data.schedule).toEqual(body)
    expect((await s.call('get', s.t.otherTech)).status).toBe(403)
    expect((await s.call('put', s.t.tech, body)).status).toBe(403)
  })

  it('keeps the saved schedule, its audit and the owner notification when sending it to the AI nodes fails', async () => {
    const s = await seed()
    ;(publishDeviceConfig as jest.Mock).mockImplementationOnce(() => { throw new Error('broker down') })
    // Lịch phải khác lịch đang áp dụng: lưu lại lịch giống hệt thì không ghi, không gửi, không báo ai
    const temporary = [{ from: '2026-12-01', to: '2026-12-01', morning: { start: '05:00', end: '07:00' }, evening: { start: '17:00', end: '19:00' } }]
    const saved = await s.call('put', s.t.expert, { profiles: [], temporary })
    expect(saved.status).toBe(200)
    expect(await AuditLog.countDocuments({ action: 'COUNTING_SCHEDULE_UPDATED', target_id: s.house._id })).toBe(1)
    expect(await Notification.countDocuments({ user_id: s.owner._id })).toBe(1)
  })

  it('the house can replace the system default windows; without them the system default applies again', async () => {
    const s = await seed()
    const own = { morning: { start: '05:00', end: '06:45' }, evening: { start: '17:15', end: '18:45' } }
    const saved = await s.call('put', s.t.expert, { profiles: [], temporary: [], default_windows: own })
    expect(saved.status).toBe(200)
    expect(saved.body.data).toMatchObject({ schedule: { default_windows: own }, default_windows: own })
    expect(saved.body.data.system_default_windows).toEqual({ morning: { start: '05:30', end: '07:00' }, evening: { start: '17:30', end: '19:00' } })
    const tomorrow = addDays(new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), 1)
    const sent = (publishDeviceConfig as jest.Mock).mock.calls[0][1]
    expect(sent.session_windows[tomorrow]).toEqual({ MORNING_EXIT: ['05:00', '06:45'], EVENING_ENTRY: ['17:15', '18:45'] })
    // hồ sơ theo mùa vẫn thắng khung mặc định của nhà
    expect(windowsOn({ profiles: [{ name: 'Mưa', from: '01-01', to: '12-31', ...RAINY }], temporary: [], default_windows: own }, tomorrow).source).toBe('PROFILE')

    // Hôm nay giữ khung cũ, ngày mai theo khung vừa lưu
    expect(saved.body.data.today).toMatchObject({ morning: { start: '05:30', end: '07:00' }, source: 'DEFAULT' })
    expect(saved.body.data.tomorrow).toMatchObject({ date: tomorrow, morning: own.morning, evening: own.evening, source: 'DEFAULT' })

    const reset = await s.call('put', s.t.expert, { profiles: [], temporary: [] })
    expect(reset.body.data.default_windows).toEqual(saved.body.data.system_default_windows)
    expect(reset.body.data.schedule.default_windows).toBeUndefined()

    const crossing = { default_windows: { morning: { start: '05:00', end: '18:00' }, evening: { start: '17:15', end: '18:45' } } }
    expect((await s.call('put', s.t.expert, crossing)).status).toBe(400)
    expect((await s.call('put', s.t.expert, { default_windows: '05:00' })).status).toBe(422)
  })

  it('the Farm Owner is told when only the default windows change, and the expert can revert them', async () => {
    const s = await seed()
    const own = { morning: { start: '05:00', end: '06:45' }, evening: { start: '17:15', end: '18:45' } }
    await s.call('put', s.t.expert, { profiles: [], temporary: [], default_windows: own })
    const told = await Notification.findOne({ user_id: s.owner._id }).sort({ created_at: -1 }).lean()
    expect(told?.body).toContain('khung mặc định của nhà sáng 05:00–06:45, chiều 17:15–18:45')

    // Mục duyệt cũ: Farm Owner bỏ khung riêng khi còn được sửa; chuyên gia hoàn tác thì khung riêng quay lại
    const legacy = allowLegacyOwnerChanges()
    await updateCountingSchedule(String(s.house._id), { _id: String(s.owner._id), email: s.owner.email, role: 'FARM_OWNER' as const }, { profiles: [], temporary: [] })
    legacy.mockRestore()
    const review = await ParameterReview.findOne({ target_id: s.house._id, group: 'counting_schedule', status: 'PENDING_REVIEW' }).lean()
    await revertReview(String(review!._id), { _id: String(s.expert._id), email: s.expert.email, role: 'DOMAIN_EXPERT' })
    expect((await House.findById(s.house._id).lean())!.counting_schedule?.default_windows).toEqual(own)
  })

  it('rejects an invalid schedule with 400 and a wrong shape with 422', async () => {
    const s = await seed()
    const overlap = { profiles: [{ name: 'A', from: '01-01', to: '03-31', ...RAINY }, { name: 'B', from: '03-01', to: '04-30', ...RAINY }] }
    expect((await s.call('put', s.t.expert, overlap)).status).toBe(400)
    const badWindow = { temporary: [{ from: '2026-11-20', to: '2026-11-20', ...RAINY, evening: { start: '18:30', end: '17:00' } }] }
    expect((await s.call('put', s.t.expert, badWindow)).status).toBe(400)
    expect((await s.call('put', s.t.expert, { profiles: 'mùa mưa' })).status).toBe(422)
  })

  it('BR-22: the Farm Owner never sets it, with or without a Domain Expert, and no review item opens', async () => {
    const withExpert = await seed()
    const rainy = { temporary: [{ from: '2026-12-01', to: '2026-12-01', ...RAINY }] }
    expect((await withExpert.call('put', withExpert.t.owner, rainy)).status).toBe(403)
    expect((await House.findById(withExpert.house._id).lean())!.counting_schedule?.temporary ?? []).toHaveLength(0)
    expect(await ParameterReview.countDocuments({ target_id: withExpert.house._id })).toBe(0)
    const withoutExpert = await seed({ withExpert: false })
    expect((await withoutExpert.call('put', withoutExpert.t.owner, rainy)).status).toBe(403)
    expect((await House.findById(withoutExpert.house._id).lean())!.counting_schedule?.temporary ?? []).toHaveLength(0)
    expect(await ParameterReview.countDocuments({ target_id: withoutExpert.house._id })).toBe(0)
  })
})

describe('VISION-FR-008, 020 — sessions from the 5-minute counts', () => {
  const DAY = '2026-11-10'

  it('sums the 5-minute counts of both cameras inside the windows of the day and stores those windows', async () => {
    const s = await seed()
    await Promise.all([
      bucket(s.camA, DAY, '05:30', 400, 10), bucket(s.camA, DAY, '06:55', 100, 0), bucket(s.camB, DAY, '06:00', 500, 40),
      bucket(s.camA, DAY, '07:00', 999, 999), // sau khung sáng 05:30–07:00
      bucket(s.camA, DAY, '17:30', 5, 300), bucket(s.camB, DAY, '18:55', 15, 600),
      bucket(s.camB, DAY, '12:00', 77, 77), // giữa ngày, ngoài hai phiên
    ])
    await computeHouseSessions(String(s.house._id), DAY)
    const [day] = await houseDailyCounts(String(s.house._id), { from: DAY, to: DAY })
    expect(day).toMatchObject({ morning_exit: 1000, morning_entry: 50, evening_entry: 900, evening_exit: 20 })
    expect(day.return_rate).toBeCloseTo((900 / 1000) * 100, 1)   // VỀ chiều ÷ RA sáng, không trừ chiều ngược
    const records = await BirdCountRecord.find({ house_id: s.house._id }).lean()
    expect(records).toHaveLength(4)
    expect(records.filter(r => r.session_type === 'MORNING_EXIT').every(r => r.window_start === '05:30' && r.window_end === '07:00')).toBe(true)
  })

  it('uses a temporary window of the day, and a computed day keeps its windows after the schedule changes', async () => {
    const s = await seed()
    await House.updateOne({ _id: s.house._id }, {
      counting_schedule_history: [{
        schedule: { profiles: [], temporary: [{ from: DAY, to: DAY, ...RAINY }] }, effective_from: '2026-11-01',
        changed_by: s.owner._id, changed_by_role: 'DOMAIN_EXPERT', changed_at: new Date(),
      }],
    })
    await Promise.all([bucket(s.camA, DAY, '07:15', 300, 0), bucket(s.camA, DAY, '17:00', 0, 280)])
    await computeHouseSessions(String(s.house._id), DAY)
    let [day] = await houseDailyCounts(String(s.house._id), { from: DAY, to: DAY })
    expect(day).toMatchObject({ morning_exit: 300, evening_entry: 280 })

    // Lịch đổi về mặc định cho ngày đó, rồi số trễ về: phiên tính lại vẫn theo khung đã lưu
    await House.updateOne({ _id: s.house._id }, { counting_schedule_history: [] })
    await ingestBirdCount({ deviceId: s.camA.device_id, kind: 'BUCKET', bucket_start: vnAt(DAY, '07:20').getTime(), exit_count: 20, entry_count: 0 })
    ;[day] = await houseDailyCounts(String(s.house._id), { from: DAY, to: DAY })
    expect(day.morning_exit).toBe(320)
    // Số 5 phút giữa ngày (ngoài cả hai khung) không tính lại phiên nào
    const before = (await BirdCountRecord.findOne({ house_id: s.house._id, session_type: 'MORNING_EXIT' }).lean())?.computed_at
    expect(await ingestBirdCount({ deviceId: s.camA.device_id, kind: 'BUCKET', bucket_start: vnAt(DAY, '12:00').getTime(), exit_count: 5, entry_count: 5 })).toBeNull()
    expect((await BirdCountRecord.findOne({ house_id: s.house._id, session_type: 'MORNING_EXIT' }).lean())?.computed_at).toEqual(before)
    expect((await BirdCountRecord.findOne({ house_id: s.house._id, session_type: 'EVENING_ENTRY' }).lean())?.window_start).toBe('17:00')
  })

  it('a session message of the AI node arriving after the computation does not overwrite the session', async () => {
    const s = await seed()
    await bucket(s.camA, DAY, '05:30', 400, 0)
    await computeHouseSessions(String(s.house._id), DAY)
    expect(await ingestBirdCount({
      deviceId: s.camA.device_id, session_type: 'MORNING_EXIT', exit_count: 999, entry_count: 0, timestamp: vnAt(DAY, '06:00').getTime(),
    })).toBeNull()
    const [day] = await houseDailyCounts(String(s.house._id), { from: DAY, to: DAY })
    expect(day.morning_exit).toBe(400)
  })

  it('VISION-FR-020: a camera offline during a window does not void the day, its counts are checked and enter the baseline', async () => {
    const s = await seed()
    const days = [-4, -3, -2, -1, 0].map(n => addDays(DAY, n))
    const evening: Record<string, number> = { [days[3]]: 100, [DAY]: 700 }
    for (const date of days) {
      await Promise.all([bucket(s.camA, date, '06:00', 1000, 0), bucket(s.camA, date, '18:00', 0, evening[date] ?? 950)])
    }
    const offline = (date: string) => Alert.create({
      farm_id: s.farm._id, house_id: s.house._id, type: 'EDGE_AI_DEGRADED', severity: 'MEDIUM', title: 'x', message: 'x',
      status: 'RESOLVED', created_at: vnAt(date, '18:10'), resolved_at: vnAt(date, '18:40'),
    })
    await Promise.all([offline(days[3]), offline(DAY)])
    for (const date of days) await computeHouseSessions(String(s.house._id), date)
    const counts = await houseDailyCounts(String(s.house._id), { from: days[0], to: DAY })
    expect(counts.map(d => d.return_rate)).toEqual([95, 95, 95, 10, 70])
    expect(counts[0]).not.toHaveProperty('incomplete')
    // Ngày −1 vào nền: trung bình 73,75 %, nên 70 % hôm nay không giảm quá 20 %
    expect(averageReturnRate(counts.slice(0, -1))).toBeCloseTo(73.75, 5)
    expect(await checkReturnRateDrops(DAY)).toBe(0)
  })

  it('VISION-FR-020: an evening with no birds back has no return rate, so it is neither checked nor in the baseline', async () => {
    const s = await seed()
    const days = [-3, -2, -1, 0].map(n => addDays(DAY, n))
    for (const date of days) {
      await Promise.all([bucket(s.camA, date, '06:00', 1000, 0), bucket(s.camA, date, '18:00', 0, date === DAY ? 0 : 950)])
      await computeHouseSessions(String(s.house._id), date)
    }
    const counts = await houseDailyCounts(String(s.house._id), { from: days[0], to: DAY })
    expect(counts.at(-1)).toMatchObject({ has_morning: true, has_evening: true, return_rate: null })
    expect(averageReturnRate(counts)).toBeCloseTo(95, 5)
    expect(await checkReturnRateDrops(DAY)).toBe(0)
  })
})

describe('VISION-FR-020 — days without a return rate in charts', () => {
  it('trends keep the day without birds back with a null rate and leave it out of the average; the correlation leaves it out', async () => {
    const s = await seed()
    const zone = await Zone.create({ house_id: s.house._id, name: 'Tầng 1' })
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
    const days = [-3, -2, -1].map(n => addDays(today, n))
    for (const date of days) {
      const noArrivals = date === days[2]
      for (const [session_type, exit_count, entry_count] of [['MORNING_EXIT', 1000, 0], ['EVENING_ENTRY', 0, noArrivals ? 0 : 900]] as const) {
        await BirdCountRecord.create({
          camera_node_id: s.camA._id, house_id: s.house._id, session_date: date, session_type, exit_count, entry_count,
          timestamp: vnAt(date, '19:00'), window_start: '05:30', window_end: '07:00', computed_at: new Date(),
        })
      }
      await Telemetry.create({ node_id: new Types.ObjectId(), zone_id: zone._id, timestamp: vnAt(date, '12:00'), temperature: 29, humidity: 85 })
    }
    const user = { _id: String(s.owner._id), email: s.owner.email, role: 'FARM_OWNER' as const }
    const trends = await getBirdCountTrends(user, { houseId: String(s.house._id) }, { days: 7 })
    expect(trends.records.map(r => r.return_rate)).toEqual([90, 90, null])
    expect(trends.avg_return_rate).toBe(90)
    const correlation = await getEnvBirdCorrelation(user, String(zone._id), { days: 7 })
    expect(correlation.points.map(p => p.date)).toEqual(days.slice(0, 2))
  })
})

describe('BR-21 — evening check per house', () => {
  it('claims each house once a day, 15 min after its own evening window', async () => {
    const s = await seed()
    const date = '2026-11-17'
    // Nhà có khung chiều tới 20:00 hôm đó
    await House.updateOne({ _id: s.house._id }, {
      counting_schedule_history: [{
        schedule: { profiles: [], temporary: [{ from: date, to: date, ...RAINY, evening: { start: '18:30', end: '20:00' } }] },
        effective_from: '2026-11-01', changed_by: s.owner._id, changed_by_role: 'DOMAIN_EXPERT', changed_at: new Date(),
      }],
    })
    const other = await House.findOne({ farm_id: s.farm._id, _id: { $ne: s.house._id } }).lean()

    expect((await claimDueHouses(vnAt(date, '19:10'))).houseIds).toEqual([])
    expect((await claimDueHouses(vnAt(date, '19:15'))).houseIds).toEqual([String(other!._id)])
    expect((await claimDueHouses(vnAt(date, '19:20'))).houseIds).toEqual([])
    expect((await claimDueHouses(vnAt(date, '20:15'))).houseIds).toEqual([String(s.house._id)])
    expect((await claimDueHouses(vnAt(date, '21:00'))).houseIds).toEqual([])
  })
})
