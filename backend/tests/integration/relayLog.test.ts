import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import analyticsRoutes from '@/routes/analytics.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { Alert } from '@/models/alert.model'
import { SensorNode } from '@/models/device.model'
import { House } from '@/models/houseZone.model'
import { RelayEvent } from '@/models/relayEvent.model'
import { RelayOverrideLog } from '@/models/relayOverrideLog.model'
import { Telemetry } from '@/models/telemetry.model'
import { User } from '@/models/user.model'
import { WeatherCompensation } from '@/models/weatherCompensation.model'
import { confirmRelayStatus } from '@/services/device.service'
import type { RelayStatusPayload, Role } from '@/types'
import { seedOwnerFarm, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/socket', () => ({
  emitTelemetryUpdate: jest.fn(), emitRelayUpdate: jest.fn(), emitAlertNew: jest.fn(), emitDeviceStatusChange: jest.fn(),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/analytics', analyticsRoutes)
app.use(errorHandler)

useTestDb()
afterEach(() => Promise.all([RelayEvent.deleteMany({}), WeatherCompensation.deleteMany({})]))

let seq = 0
async function account(role: Role) {
  seq++
  const user = await User.create({ email: `rl${seq}@test.vn`, password_hash: 'password123', full_name: `${role}${seq}`, role })
  return { user, token: jwt.sign({ sub: String(user._id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' }) }
}
const ago = (sec: number) => new Date(Date.now() - sec * 1000)
const OFF = { misting: false, speaker: false, ventilation: false }

async function seed() {
  const ctx = await seedOwnerFarm()
  const sample = (sec: number, extra: object = {}) => Telemetry.create({
    node_id: ctx.node._id, zone_id: ctx.zone._id, timestamp: ago(sec), temperature: 30, humidity: 78, misting_pct: 40, ventilation_pct: 10, ...extra,
  })
  const status = (relayStates: Partial<typeof OFF>, relays?: RelayStatusPayload['relays']) =>
    confirmRelayStatus({ deviceId: ctx.node.device_id, relay_states: { ...OFF, ...relayStates }, control_mode: relays ? 'MANUAL' : 'AUTO', ...(relays && { relays }) })
  return { ...ctx, sample, status }
}

describe('nhật ký relay: nguyên nhân mỗi lần đổi', () => {
  it('tự động: kèm số đo, nhu cầu và offset thời tiết đang có hiệu lực; loa không kèm số đo', async () => {
    const { farm, zone, sample, status } = await seed()
    await sample(5)
    await WeatherCompensation.create({
      farm_id: farm._id, house_id: zone.house_id, rule_id: farm._id, offset_pct: 5, sent_at: ago(600), expires_at: new Date(Date.now() + 3600_000), controllers: 1,
    })
    await status({ misting: true, speaker: true })
    const rows = await RelayEvent.find().sort({ relay: 1 }).lean()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ relay: 'misting', state: true, mode: 'AUTO', cause: 'AUTO', temperature: 30, humidity: 78, demand_pct: 40, compensation_pct: 5 })
    expect(rows[1]).toMatchObject({ relay: 'speaker', state: true, cause: 'AUTO' })
    expect(rows[1].temperature).toBeUndefined()
  })

  it('tin không đổi relay, hay cùng thay đổi tới hai lần, không ghi thêm', async () => {
    const { sample, status } = await seed()
    await sample(5)
    await status({})
    expect(await RelayEvent.countDocuments()).toBe(0)
    await status({ ventilation: true })
    await status({ ventilation: true })
    expect(await RelayEvent.countDocuments()).toBe(1)
  })

  it('mẫu cũ hơn 20 giây hoặc độ ẩm đọc lỗi → trạng thái an toàn', async () => {
    const { sample, status } = await seed()
    await sample(60)
    await status({ misting: true })
    await Telemetry.deleteMany({})
    await sample(5, { stale_fields: ['humidity'] })
    await status({ misting: false })
    expect((await RelayEvent.find().lean()).map(r => r.cause)).toEqual(['SAFE_STATE', 'SAFE_STATE'])
  })

  it('tắt phun khi MISTING_INEFFECTIVE còn mở → chốt ngừng phun', async () => {
    const { farm, zone, node, sample, status } = await seed()
    await SensorNode.updateOne({ _id: node._id }, { $set: { 'relay_states.misting': true } })
    await sample(5)
    await Alert.create({ farm_id: farm._id, zone_id: zone._id, node_id: node._id, type: 'MISTING_INEFFECTIVE', severity: 'MEDIUM', title: 't', message: 'm' })
    await status({ misting: false })
    expect(await RelayEvent.findOne().lean()).toMatchObject({ relay: 'misting', state: false, cause: 'MISTING_LATCH' })
  })

  it('chỉnh tay kèm log can thiệp; rời tay về tự động → hết can thiệp', async () => {
    const { owner, farm, zone, node, sample, status } = await seed()
    await sample(5)
    const log = await RelayOverrideLog.create({
      node_id: node._id, zone_id: zone._id, farm_id: farm._id, relay: 'ventilation', state: true,
      started_by: owner._id, started_by_role: 'FARM_OWNER', started_at: ago(120), expires_at: new Date(Date.now() + 600_000),
    })
    await status({ ventilation: true }, { ventilation: { mode: 'MANUAL', remaining_ms: 600_000 } })
    expect(await RelayEvent.findOne().lean()).toMatchObject({ relay: 'ventilation', mode: 'MANUAL', cause: 'MANUAL', override_log_id: log._id })

    await status({ ventilation: false }, { ventilation: { mode: 'AUTO' } })
    expect(await RelayEvent.findOne({ state: false }).lean()).toMatchObject({ mode: 'AUTO', cause: 'OVERRIDE_END' })
  })

  it.each(['CLEARED_EARLY', 'EXPIRED'] as const)('backend trả về tự động (%s) trước khi thiết bị báo → hết can thiệp; log đóng đã lâu → tự động', async endReason => {
    const { owner, farm, zone, node, sample, status } = await seed()
    await sample(5)
    await SensorNode.updateOne({ _id: node._id }, { $set: { 'relay_states.ventilation': true } })
    // DB đã AUTO và log đã đóng, như clearRelayOverride hay job hết hạn làm
    const log = await RelayOverrideLog.create({
      node_id: node._id, zone_id: zone._id, farm_id: farm._id, relay: 'ventilation', state: true,
      started_by: owner._id, started_by_role: 'FARM_OWNER', started_at: ago(600), expires_at: ago(5), ended_at: ago(5), end_reason: endReason,
    })
    await status({ ventilation: false })
    expect(await RelayEvent.findOne({ state: false }).lean()).toMatchObject({ mode: 'AUTO', cause: 'OVERRIDE_END' })

    await RelayOverrideLog.updateOne({ _id: log._id }, { $set: { ended_at: ago(300) } })
    await status({ ventilation: true })
    expect(await RelayEvent.findOne({ state: true }).lean()).toMatchObject({ mode: 'AUTO', cause: 'AUTO' })
  })

  it.each([['EXPIRED', 'OVERRIDE_END'], ['CLEARED_EARLY', 'AUTO']] as const)(
    'log đóng 40 giây trước (%s): job hết hạn chạy muộn tới 1 phút nên vẫn là hết can thiệp, trả về tay thì không → %s',
    async (endReason, cause) => {
      const { owner, farm, zone, node, sample, status } = await seed()
      await sample(5)
      await SensorNode.updateOne({ _id: node._id }, { $set: { 'relay_states.ventilation': true } })
      await RelayOverrideLog.create({
        node_id: node._id, zone_id: zone._id, farm_id: farm._id, relay: 'ventilation', state: true,
        started_by: owner._id, started_by_role: 'FARM_OWNER', started_at: ago(600), expires_at: ago(40), ended_at: ago(40), end_reason: endReason,
      })
      await status({ ventilation: false })
      expect(await RelayEvent.findOne({ state: false }).lean()).toMatchObject({ mode: 'AUTO', cause })
    })
})

describe('đọc nhật ký relay', () => {
  it('danh sách, lọc và số mỗi giờ khớp các dòng; giờ mất kết nối có đánh dấu', async () => {
    const { owner, token, farm, zone, node } = await seed()
    const hour = new Date(Math.floor(Date.now() / 3600_000) * 3600_000 - 3600_000)
    const at = (min: number) => new Date(hour.getTime() + min * 60_000)
    const log = await RelayOverrideLog.create({
      node_id: node._id, zone_id: zone._id, farm_id: farm._id, relay: 'misting', state: true,
      started_by: owner._id, started_by_role: 'FARM_OWNER', started_at: at(30), expires_at: at(60),
    })
    await RelayEvent.insertMany([
      { node_id: node._id, zone_id: zone._id, at: at(1), relay: 'misting', state: true, mode: 'AUTO', cause: 'AUTO' },
      { node_id: node._id, zone_id: zone._id, at: at(2), relay: 'misting', state: false, mode: 'AUTO', cause: 'AUTO' },
      { node_id: node._id, zone_id: zone._id, at: at(3), relay: 'misting', state: true, mode: 'AUTO', cause: 'SAFE_STATE' },
      { node_id: node._id, zone_id: zone._id, at: at(30), relay: 'misting', state: false, mode: 'MANUAL', cause: 'MANUAL', override_log_id: log._id },
      { node_id: node._id, zone_id: zone._id, at: at(61), relay: 'ventilation', state: true, mode: 'AUTO', cause: 'AUTO' },
    ])
    await Alert.create({
      farm_id: farm._id, zone_id: zone._id, node_id: node._id, type: 'NODE_OFFLINE', severity: 'HIGH', title: 't', message: 'm',
      status: 'RESOLVED', created_at: at(10), resolved_at: at(20),
    })
    const get = (path: string, t = token) => request(app).get(path).set('Authorization', `Bearer ${t}`)
    const range = `zoneId=${zone._id}&from=${hour.toISOString()}&to=${new Date(hour.getTime() + 2 * 3600_000).toISOString()}`

    const all = await get(`/analytics/relay-log?${range}`).expect(200)
    expect(all.body.meta.total).toBe(5)
    expect(all.body.data[0]).toMatchObject({ relay: 'ventilation', device_id: node.device_id })
    expect(all.body.data.find((r: { cause: string }) => r.cause === 'MANUAL').override).toMatchObject({ by_name: 'O' })
    const manual = await get(`/analytics/relay-log?${range}&cause=MANUAL&relay=misting`).expect(200)
    expect(manual.body.meta.total).toBe(1)

    const hourly = (await get(`/analytics/relay-log/hourly?${range}`).expect(200)).body.data
    expect(hourly.budget_per_day).toEqual({ misting: 274, ventilation: 274 })
    expect(hourly.hours).toEqual([
      { hour: hour.toISOString(), relay: 'misting', auto: 2, manual: 1, forced: 1 },
      { hour: new Date(hour.getTime() + 3600_000).toISOString(), relay: 'ventilation', auto: 1, manual: 0, forced: 0 },
    ])
    expect(hourly.offline).toEqual([{ device_id: node.device_id, from: at(10).toISOString(), to: at(20).toISOString() }])

    await get(`/analytics/relay-log?zoneId=${zone._id}&from=2026-01-01T00:00:00Z&to=2026-01-09T00:00:00Z`).expect(400)
  })

  it('Quản trị viên và kỹ thuật viên nhà khác → 403; kỹ thuật viên của nhà đọc được', async () => {
    const { farm, zone } = await seed()
    const [admin, tech, other] = [await account('ADMIN'), await account('FARM_TECHNICIAN'), await account('FARM_TECHNICIAN')]
    farm.members.push({ user_id: tech.user._id, role: 'FARM_TECHNICIAN' } as never, { user_id: other.user._id, role: 'FARM_TECHNICIAN' } as never)
    await farm.save()
    await House.updateOne({ _id: zone.house_id }, { $set: { technicians: [{ user_id: tech.user._id, primary: true }] } })
    const get = (t: string) => request(app).get(`/analytics/relay-log/hourly?zoneId=${zone._id}`).set('Authorization', `Bearer ${t}`)
    await get(admin.token).expect(403)
    await get(other.token).expect(403)
    await get(tech.token).expect(200)
  })
})
