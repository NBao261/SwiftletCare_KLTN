import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import analyticsRoutes from '@/routes/analytics.route'
import expertActivityRoutes from '@/routes/expertActivity.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { Alert } from '@/models/alert.model'
import { CoefficientProposal } from '@/models/coefficientProposal.model'
import { House, Zone } from '@/models/houseZone.model'
import { ParameterReview } from '@/models/parameterReview.model'
import { RelayEvent, type RelayEventCause } from '@/models/relayEvent.model'
import { Telemetry } from '@/models/telemetry.model'
import { User } from '@/models/user.model'
import { runFalseAlertReview, runSwitchingReview } from '@/services/switchingReview.service'
import { mistingDemand } from '@/utils/fuzzyModel.util'
import type { AlertType, Role } from '@/types'
import { seedOwnerFarm, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/socket', () => ({ emitNotificationNew: jest.fn(), emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn() }))
jest.mock('@/services/telegram.service', () => ({ sendTelegram: jest.fn().mockResolvedValue(undefined) }))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/analytics', analyticsRoutes)
app.use('/expert-activity', expertActivityRoutes)
app.use(errorHandler)

useTestDb()
afterEach(() => Promise.all([RelayEvent.deleteMany({}), CoefficientProposal.deleteMany({}), ParameterReview.deleteMany({})]))

// Rà soát lúc 00:20 ngày 05/12 xét ngày 04/12 (giờ Việt Nam)
const NOW = new Date('2026-12-05T00:20:00+07:00')
const DAY = '2026-12-04'
const DAY_START = new Date(`${DAY}T00:00:00+07:00`).getTime()
const STEP = 10 * 60_000

let seq = 0
async function account(role: Role) {
  seq++
  const user = await User.create({ email: `sw${seq}@test.vn`, password_hash: 'password123', full_name: `${role}${seq}`, role })
  return { user, token: jwt.sign({ sub: String(user._id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' }) }
}
const as = (token: string) => ({
  get: (path: string, q: object = {}) => request(app).get(path).query(q).set('Authorization', `Bearer ${token}`),
  put: (path: string, body: object = {}) => request(app).put(path).set('Authorization', `Bearer ${token}`).send(body),
})

async function seed(withExpert = true) {
  const ctx = await seedOwnerFarm()
  const [expert, tech] = [await account('DOMAIN_EXPERT'), await account('FARM_TECHNICIAN')]
  if (withExpert) ctx.farm.members.push({ user_id: expert.user._id, role: 'DOMAIN_EXPERT' } as never)
  ctx.farm.members.push({ user_id: tech.user._id, role: 'FARM_TECHNICIAN' } as never)
  await ctx.farm.save()
  const house = (await House.findById(ctx.zone.house_id))!
  return { ...ctx, house, techUser: tech.user, owner$: as(ctx.token), expert$: as(expert.token), tech$: as(tech.token) }
}

// Nhà khô nhanh, 4 ngày tới hết ngày được rà soát (như tuningSuggestion.test)
async function writeDryHouse(nodeId: unknown, zoneId: unknown) {
  const end = DAY_START + 86_400_000 - STEP
  const n = 4 * 144
  let h = 82
  let x = 42
  const rand = () => { x = (x * 16807) % 2147483647; return x / 2147483647 }
  const docs = []
  for (let i = 0; i < n; i++) {
    const temperature = 29 + 2 * Math.sin(i / 20)
    const misting = rand() < 0.3 ? Math.round(rand() * 100) : Math.round(100 * mistingDemand(h, temperature, 75, 95, 31))
    const ventilation = Math.round(rand() * 20)
    docs.push({
      node_id: nodeId, zone_id: zoneId, timestamp: new Date(end - (n - 1 - i) * STEP), humidity: Math.round(h * 10) / 10,
      temperature, misting_pct: misting, ventilation_pct: ventilation,
    })
    h = Math.min(100, Math.max(40, h + 0.05 * misting - 0.02 * ventilation - 2.2 + (rand() - 0.5) * 0.2))
  }
  await Telemetry.insertMany(docs)
}

// count lần đổi trạng thái luân phiên, cách nhau gapSec, từ offsetSec sau đầu ngày
async function switches(node: { _id: unknown; zone_id: unknown }, count: number, cause: RelayEventCause, gapSec = 180, offsetSec = 60, relay = 'misting') {
  await RelayEvent.insertMany(Array.from({ length: count }, (_, i) => ({
    node_id: node._id, zone_id: node.zone_id, relay, cause, mode: cause === 'MANUAL' ? 'MANUAL' : 'AUTO',
    state: i % 2 === 0, at: new Date(DAY_START + (offsetSec + i * gapSec) * 1000),
  })))
}

const review = (ctx: Awaited<ReturnType<typeof seed>>) =>
  ctx.owner$.get('/analytics/switching-review', { zoneId: String(ctx.zone._id), date: DAY }).expect(200).then(r => r.body.data)

describe('rà soát đóng cắt mỗi ngày', () => {
  it('400 lần tự động phun sương vượt hạn mức 274: mở 1 đề xuất ít đóng cắt hơn, không đổi hệ số của Zone', async () => {
    const ctx = await seed()
    await writeDryHouse(ctx.node._id, ctx.zone._id)
    await switches(ctx.node, 400, 'AUTO')
    const before = (await Zone.findById(ctx.zone._id).lean())!.fuzzy_tuning

    expect(await runSwitchingReview(NOW)).toEqual({ reviewed: 1, proposed: 1 })
    const proposal = (await CoefficientProposal.findOne({ zone_id: ctx.zone._id }).lean())!
    expect(proposal).toMatchObject({ status: 'PROPOSED', source: 'SWITCHING_REVIEW', review_date: DAY })
    expect(proposal.submitted_by).toBeUndefined()
    const p = proposal.predicted!
    expect(p.switches_misting_suggested + p.switches_ventilation_suggested).toBeLessThan(p.switches_misting_now + p.switches_ventilation_now)
    expect(p.in_range_suggested).toBeGreaterThanOrEqual(p.in_range_now - 2)
    expect((await Zone.findById(ctx.zone._id).lean())!.fuzzy_tuning).toEqual(before)

    // Job chạy trễ (hay chạy tay) vài ngày sau vẫn gắn đúng ngày được rà
    await CoefficientProposal.collection.updateOne({ _id: proposal._id }, { $set: { created_at: new Date(NOW.getTime() + 3 * 86_400_000) } })
    const data = await review(ctx)
    expect(data.relays[0]).toMatchObject({ relay: 'misting', auto_switches: 400, budget: 274, over_budget: true, short_cycles: 0 })
    expect(data.proposal._id).toBe(String(proposal._id))

    // Rà soát lần sau thay đề xuất đang chờ
    await runSwitchingReview(NOW)
    expect(await CoefficientProposal.countDocuments({ zone_id: ctx.zone._id, status: 'PROPOSED' })).toBe(1)
    expect(await CoefficientProposal.countDocuments({ zone_id: ctx.zone._id, status: 'SUPERSEDED' })).toBe(1)
  })

  it('200 lần tự động cộng 100 lần tay: lần tay hiện ra nhưng không tính hạn mức, không mở đề xuất', async () => {
    const ctx = await seed()
    await switches(ctx.node, 200, 'AUTO')
    await switches(ctx.node, 100, 'MANUAL', 180, 30)
    expect(await runSwitchingReview(NOW)).toEqual({ reviewed: 1, proposed: 0 })
    const data = await review(ctx)
    expect(data.relays[0]).toMatchObject({ switches: 300, auto_switches: 200, over_budget: false })
    expect(data.relays[0].by_cause).toMatchObject({ AUTO: 200, MANUAL: 100 })
    expect(data.reason).toMatch(/giới hạn bật tắt/)
  })

  it('đếm chu kỳ ngắn và thời gian bật', async () => {
    const ctx = await seed()
    // bật 01:00, tắt 02:00
    await RelayEvent.insertMany([
      { node_id: ctx.node._id, zone_id: ctx.zone._id, relay: 'ventilation', cause: 'AUTO', mode: 'AUTO', state: true, at: new Date(DAY_START + 3600_000) },
      { node_id: ctx.node._id, zone_id: ctx.zone._id, relay: 'ventilation', cause: 'AUTO', mode: 'AUTO', state: false, at: new Date(DAY_START + 7200_000) },
    ])
    await switches(ctx.node, 10, 'AUTO', 5)
    const data = await review(ctx)
    const byRelay = Object.fromEntries(data.relays.map((r: { relay: string }) => [r.relay, r]))
    expect(byRelay.ventilation).toMatchObject({ on_sec: 3600, short_cycles: 0 })
    expect(byRelay.misting.short_cycles).toBe(9)
    expect(data.needs_review).toBe(true)
    // Không đủ 3 ngày dữ liệu: không đề xuất, có lý do
    expect(data.proposal).toBeNull()
    expect(data.reason).toMatch(/3 ngày/)
  })

  it('trang trại chưa có chuyên gia: Chủ nhà yến không duyệt, đề xuất chờ chuyên gia và hệ số giữ nguyên', async () => {
    const solo = await seed(false)
    await writeDryHouse(solo.node._id, solo.zone._id)
    await switches(solo.node, 400, 'AUTO')
    await runSwitchingReview(NOW)
    const proposal = (await CoefficientProposal.findOne({ zone_id: solo.zone._id }).lean())!
    const before = (await Zone.findById(solo.zone._id).lean())!.fuzzy_tuning.fuzzy_window_sec
    await solo.owner$.put(`/expert-activity/proposals/${proposal._id}/approve`).expect(403)
    expect((await Zone.findById(solo.zone._id).lean())!.fuzzy_tuning.fuzzy_window_sec).toBe(before)
    expect((await CoefficientProposal.findById(proposal._id).lean())!.status).toBe('PROPOSED')
  })

  it('từ chối đề xuất của rà soát: thợ của nhà và Chủ nhà yến không quyết, chỉ chuyên gia', async () => {
    for (const withExpert of [true, false]) {
      const ctx = await seed(withExpert)
      await House.updateOne({ _id: ctx.house._id }, { $set: { technicians: [{ user_id: ctx.techUser._id, primary: true }] } })
      await writeDryHouse(ctx.node._id, ctx.zone._id)
      await switches(ctx.node, 400, 'AUTO')
      await runSwitchingReview(NOW)
      const proposal = (await CoefficientProposal.findOne({ zone_id: ctx.zone._id, status: 'PROPOSED' }).lean())!
      const reject = (who: ReturnType<typeof as>) => who.put(`/expert-activity/proposals/${proposal._id}/reject`, { note: 'Nhà đang thử máy phun mới' })
      await reject(ctx.tech$).expect(403)
      await reject(ctx.owner$).expect(403)
      if (withExpert) await reject(ctx.expert$).expect(200)
      expect((await CoefficientProposal.findById(proposal._id).lean())!.status).toBe(withExpert ? 'REJECTED' : 'PROPOSED')
      await Telemetry.deleteMany({})
    }
  })

  it('xem rà soát: quyền và kiểm đầu vào', async () => {
    const ctx = await seed()
    const admin = await account('ADMIN')
    const q = { zoneId: String(ctx.zone._id), date: DAY }
    await as(admin.token).get('/analytics/switching-review', q).expect(403)
    // Thợ chưa được giao nhà thì không xem; được giao thì xem được
    await ctx.tech$.get('/analytics/switching-review', q).expect(403)
    await House.updateOne({ _id: ctx.house._id }, { $set: { technicians: [{ user_id: ctx.techUser._id, primary: true }] } })
    await ctx.tech$.get('/analytics/switching-review', q).expect(200)
    await ctx.owner$.get('/analytics/switching-review', { ...q, date: '2999-01-01' }).expect(400)
    await ctx.owner$.get('/analytics/switching-review', { ...q, date: '04/12/2026' }).expect(422)
    await ctx.owner$.get('/analytics/switching-review', { date: DAY }).expect(422)
  })
})

describe('đề xuất khi có cảnh báo giả', () => {
  async function noise(ctx: Awaited<ReturnType<typeof seed>>, total: number, rejected: number, type: AlertType = 'NOISE_ANOMALY') {
    for (let i = 0; i < total; i++) {
      await Alert.create({
        farm_id: ctx.farm._id, zone_id: ctx.zone._id, house_id: ctx.house._id, type, severity: 'MEDIUM',
        title: `Tiếng ồn ${i}`, message: 'x', created_at: new Date(NOW.getTime() - (i + 1) * 86_400_000),
        // Đã đóng: cảnh báo đang mở cùng loại gộp vào một
        details: { sound_db: 70 + i }, status: 'RESOLVED', resolved_at: NOW,
        ...(i < rejected && { expert_verdict: { result: 'REJECTED', by: ctx.owner._id, at: NOW } }),
      })
    }
  }

  it('6 cảnh báo tiếng ồn, 4 bị bác: mở 1 đề xuất nêu noise_margin_db, noise_min_sec và cả 6 cảnh báo; chạy lại không mở thêm', async () => {
    const ctx = await seed()
    await noise(ctx, 6, 4)
    expect(await runFalseAlertReview(NOW)).toBe(1)
    expect(await runFalseAlertReview(NOW)).toBe(0)
    const review = (await ParameterReview.findOne({ source: 'FALSE_ALERT_REVIEW' }).lean())!
    expect(review).toMatchObject({ kind: 'PROPOSAL', status: 'PROPOSED', group: 'detection', new_values: {} })
    expect(Object.keys(review.old_values).sort()).toEqual(['noise_margin_db', 'noise_min_sec'])
    expect(review.evidence).toHaveLength(6)
    expect(review.evidence!.filter(e => e.false_by === 'REJECTED')).toHaveLength(4)
    expect(review.changed_by).toBeUndefined()

    // Thợ không quyết; không nhập giá trị thì 422; nhập thì áp qua hàm sửa tham số phát hiện
    await ctx.tech$.put(`/expert-activity/reviews/${review._id}/apply`).expect(403)
    await ctx.expert$.put(`/expert-activity/reviews/${review._id}/apply`).expect(422)
    await ctx.expert$.put(`/expert-activity/reviews/${review._id}/apply`, { values: { noise_margin_db: 14 } }).expect(200)
    expect((await Zone.findById(ctx.zone._id).lean())!.detection_tuning.noise_margin_db).toBe(14)

    // Sau quyết định chỉ đếm cảnh báo mới
    expect(await runFalseAlertReview(NOW)).toBe(0)
  })

  it('4 cảnh báo, hoặc dưới 50 % giả, không mở', async () => {
    const ctx = await seed()
    await noise(ctx, 4, 4)
    expect(await runFalseAlertReview(NOW)).toBe(0)
    await Alert.deleteMany({})
    await noise(ctx, 6, 2)
    expect(await runFalseAlertReview(NOW)).toBe(0)
  })
})
