import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { HouseHealthDay } from '@/models/houseHealthDay.model'
import { Farm } from '@/models/farm.model'
import { House } from '@/models/houseZone.model'
import { User } from '@/models/user.model'
import { Alert } from '@/models/alert.model'
import { CameraNode } from '@/models/device.model'
import { BirdCountRecord } from '@/models/birdCountRecord.model'
import { Telemetry } from '@/models/telemetry.model'
import { vnDate } from '@/services/birdCount.service'
import { addDays, assessAllHouses, assessHouseDay, computeHouseDay, recomputeForAlert, vnDayStart } from '@/services/healthAssessment.service'
import { notifyUser } from '@/services/notification.service'
import {
  HEALTH_MODELS, SLOTS_PER_DAY, seedCounts, seedDryWeather, seedHouse, seedNoise, seedRainOverEvening, seedTelemetry,
} from '../helpers/healthDay'

jest.mock('@/socket', () => ({ emitNotificationNew: jest.fn() }))
jest.mock('@/services/notification.service', () => ({
  ...jest.requireActual('@/services/notification.service'),
  notifyUser: jest.fn().mockResolvedValue(undefined),
}))

let mongod: MongoMemoryServer
beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  await mongoose.connect(mongod.getUri())
})
afterAll(async () => {
  await mongoose.disconnect()
  await mongod.stop()
})
afterEach(async () => {
  jest.clearAllMocks()
  await Promise.all([...HEALTH_MODELS, CameraNode].map(m => (m as typeof House).deleteMany({})))
})

const DATE = '2026-10-20'
const NOW = vnDayStart(addDays(DATE, 1))
// 15 % mẫu độ ẩm ngoài ngưỡng → 85 % trong ngưỡng: SLIGHT (dưới 90, không dưới 75)
const HUMIDITY_SLIGHT = Math.round(SLOTS_PER_DAY * 0.15)
// Nền 3 ngày 100 %, hôm nay 70 %: giảm 30 % ≥ return_rate_drop_pct 20 → CLEAR
const FLOCK_CLEAR = [100, 100, 100, 70]

async function scenario(opts: { humidityOutSlots?: number; sound?: boolean; rates?: (number | null)[]; weather?: boolean } = {}) {
  const seeded = await seedHouse()
  await seedTelemetry(seeded.zone, DATE, { humidityOutSlots: opts.humidityOutSlots, sound: opts.sound })
  await seedCounts(seeded.house, DATE, opts.rates ?? [100, 100, 100, 100])
  if (opts.weather !== false) await seedDryWeather(seeded.farm, DATE)
  return seeded
}
const compute = (houseId: unknown) => computeHouseDay(String(houseId), DATE, NOW)
// Lý do có cấu trúc (mã + số liệu), không phải câu: web, mobile tự dịch
const reasonOf = (code: string, fields: object = {}) => expect.objectContaining({ code, ...fields })

describe('TC-F20-01 — đồng thuận giữa các nguồn', () => {
  it('đàn chim CLEAR + độ ẩm SLIGHT → ACTION, lý do nêu cả hai kèm số liệu', async () => {
    const { house } = await scenario({ humidityOutSlots: HUMIDITY_SLIGHT, rates: FLOCK_CLEAR })
    const a = await compute(house._id)

    expect(a?.current_status).toBe('ACTION')
    expect(a?.indicators.flock).toMatchObject({ value: 30, level: 'CLEAR' })
    expect(a?.indicators.environment).toMatchObject({ value: 85, level: 'SLIGHT' })
    expect(a?.indicators.air.level).toBe('NORMAL')
    expect(a?.current_reasons).toEqual(expect.arrayContaining([
      reasonOf('FLOCK_DROP', { source: 'flock', level: 'CLEAR', values: { return_rate: 70, drop_pct: 30, baseline_avg: 100, baseline_days: 3 } }),
      reasonOf('ENV_IN_RANGE', { source: 'environment', level: 'SLIGHT', values: expect.objectContaining({ in_range_pct: 85 }) }),
    ]))
  })

  it('mức của nhà đổi thì mức chỉ số đổi theo (BR-28: chuyên gia đặt mức)', async () => {
    const { house } = await scenario({ humidityOutSlots: HUMIDITY_SLIGHT, rates: FLOCK_CLEAR })
    await House.updateOne({ _id: house._id }, { 'health_levels.in_range_slight_pct': 80, 'health_levels.in_range_clear_pct': 70 })
    const a = await compute(house._id)
    expect(a?.indicators.environment.level).toBe('NORMAL')
    expect(a?.current_status).toBe('WATCH')
  })
})

describe('TC-F20-02 — một nguồn đơn lẻ và mưa (BR-29, BR-30)', () => {
  it('chỉ đàn chim CLEAR → WATCH', async () => {
    const { house } = await scenario({ rates: FLOCK_CLEAR })
    expect((await compute(house._id))?.current_status).toBe('WATCH')
  })

  it('đàn chim CLEAR + tiếng ồn SLIGHT, không mưa → ACTION, bằng chứng có cảnh báo ồn', async () => {
    const { farm, house, zone } = await scenario({ rates: FLOCK_CLEAR })
    const noise = await seedNoise(farm, zone, DATE)
    const a = await compute(house._id)
    expect(a?.current_status).toBe('ACTION')
    expect(a?.indicators.noise).toMatchObject({ value: 1, level: 'SLIGHT' })
    expect(a?.evidence.noise_alert_ids.map(String)).toEqual([String(noise._id)])
  })

  it('cùng ngày đó có mưa 2 mm trùng phiên chiều và đợt ồn → WATCH, lý do nêu mưa', async () => {
    const { farm, house, zone } = await scenario({ rates: FLOCK_CLEAR })
    await seedNoise(farm, zone, DATE)
    await seedRainOverEvening(farm, house, DATE, 2)
    const a = await compute(house._id)
    expect(a?.current_status).toBe('WATCH')
    expect(a?.current_reasons).toContainEqual({ code: 'RAIN_DOWNGRADE', source: null, level: null, values: { mm_per_hour: 1 } })
  })

  it('mưa dưới 1 mm không đổi gì', async () => {
    const { farm, house, zone } = await scenario({ rates: FLOCK_CLEAR })
    await seedNoise(farm, zone, DATE)
    await seedRainOverEvening(farm, house, DATE, 0.5)
    expect((await compute(house._id))?.current_status).toBe('ACTION')
  })

  it('mưa không hạ ACTION do môi trường (chỉ khi nguồn quyết định đúng là đàn chim + tiếng ồn)', async () => {
    const { farm, house, zone } = await scenario({ humidityOutSlots: HUMIDITY_SLIGHT, rates: FLOCK_CLEAR })
    await seedNoise(farm, zone, DATE)
    await seedRainOverEvening(farm, house, DATE, 2)
    expect((await compute(house._id))?.current_status).toBe('ACTION')
  })

  it('NOISE_ANOMALY đã bị bác bỏ (DISMISSED) không được tính', async () => {
    const { farm, house, zone } = await scenario({ rates: FLOCK_CLEAR })
    await seedNoise(farm, zone, DATE, 'DISMISSED')
    const a = await compute(house._id)
    expect(a?.indicators.noise).toMatchObject({ value: 0, level: 'NORMAL' })
    expect(a?.current_status).toBe('WATCH')
  })
})

describe('TC-F20-03 — thiếu dữ liệu (DS-22)', () => {
  it('thiếu phiên chiều → INSUFFICIENT_DATA (không bao giờ GOOD), lý do nêu phiên thiếu', async () => {
    const { house } = await scenario({ rates: [100, 100, 100, null] })
    const a = await compute(house._id)
    expect(a?.current_status).toBe('INSUFFICIENT_DATA')
    expect(a?.completeness.flock).toBe(false)
    expect(a?.current_reasons[0]).toEqual({ code: 'MISSING_DATA', source: 'flock', level: null, values: { missing: 'EVENING' } })
  })

  it('nhà chưa có camera → lý do nói nhà chưa có camera, không phải thiếu phiên sáng', async () => {
    const seeded = await seedHouse()
    await seedTelemetry(seeded.zone, DATE)
    const a = await compute(seeded.house._id)
    expect(a?.current_status).toBe('INSUFFICIENT_DATA')
    expect(a?.current_reasons[0]).toEqual({ code: 'MISSING_DATA', source: 'flock', level: null, values: { missing: 'NO_CAMERA' } })
  })

  it('camera gỡ trước ngày đó hoặc lắp sau ngày đó cũng là chưa có camera', async () => {
    const seeded = await seedHouse()
    await seedTelemetry(seeded.zone, DATE)
    await CameraNode.create({
      device_id: 'cam-removed', house_id: seeded.house._id, status: 'OFFLINE',
      registered_at: vnDayStart(addDays(DATE, -10)), decommissioned_at: vnDayStart(addDays(DATE, -2)),
    })
    await CameraNode.create({ device_id: 'cam-later', house_id: seeded.house._id, status: 'ONLINE', registered_at: NOW })
    const a = await compute(seeded.house._id)
    expect(a?.current_reasons[0]).toEqual(reasonOf('MISSING_DATA', { source: 'flock', values: { missing: 'NO_CAMERA' } }))
  })

  it('có camera trong ngày nhưng không có số đếm → vẫn báo thiếu phiên sáng', async () => {
    const seeded = await seedHouse()
    await seedTelemetry(seeded.zone, DATE)
    await CameraNode.create({ device_id: 'cam-silent', house_id: seeded.house._id, status: 'OFFLINE', registered_at: vnDayStart(addDays(DATE, -5)) })
    const a = await compute(seeded.house._id)
    expect(a?.current_reasons[0]).toEqual(reasonOf('MISSING_DATA', { source: 'flock', values: { missing: 'MORNING' } }))
  })

  it('Bộ điều khiển mất số đo nhiệt độ, độ ẩm quá 2 giờ → INSUFFICIENT_DATA, lý do nêu số giờ của Zone', async () => {
    const seeded = await seedHouse()
    await seedTelemetry(seeded.zone, DATE, { slots: Math.round(SLOTS_PER_DAY * 0.7) })
    await seedCounts(seeded.house, DATE, [100, 100, 100, 100])
    const a = await compute(seeded.house._id)
    expect(a?.current_status).toBe('INSUFFICIENT_DATA')
    expect(a?.current_reasons[0]).toEqual(reasonOf('MISSING_DATA', {
      source: 'environment', values: { max_hours: 2, zones: [{ zone_name: 'Tầng 1', missing_hours: 7.2 }] },
    }))
  })

  it('mất kết nối 1,5 giờ giữa ngày rồi có lại → vẫn đánh giá; 3 giờ → INSUFFICIENT_DATA', async () => {
    const short = await seedHouse()
    await seedTelemetry(short.zone, DATE, { gapHours: 1.5 })
    await seedCounts(short.house, DATE, [100, 100, 100, 100])
    const a = await compute(short.house._id)
    expect(a?.completeness.environment).toBe(true)
    expect(a?.current_status).toBe('GOOD')

    const long = await seedHouse()
    await seedTelemetry(long.zone, DATE, { gapHours: 3 })
    await seedCounts(long.house, DATE, [100, 100, 100, 100])
    const b = await compute(long.house._id)
    expect(b?.current_status).toBe('INSUFFICIENT_DATA')
    expect(b?.current_reasons[0]).toEqual(reasonOf('MISSING_DATA', {
      source: 'environment', values: { max_hours: 2, zones: [{ zone_name: 'Tầng 1', missing_hours: 3 }] },
    }))
  })

  it('mẫu vượt ngưỡng (is_anomaly) vẫn là dữ liệu: ngày ẩm thấp nhiều giờ không thành thiếu dữ liệu', async () => {
    const { house } = await scenario({ humidityOutSlots: Math.round(SLOTS_PER_DAY * 0.3) })
    await Telemetry.updateMany({ humidity: 60 }, { is_anomaly: true })
    const a = await compute(house._id)
    expect(a?.completeness.environment).toBe(true)
    expect(a?.indicators.environment).toMatchObject({ value: 70, level: 'CLEAR' })
    expect(a?.current_status).toBe('WATCH')
  })

  const cameraOffline = (house: { _id: unknown; farm_id: unknown }, from: string, to: string) => Alert.create({
    farm_id: house.farm_id, house_id: house._id, type: 'EDGE_AI_DEGRADED', severity: 'MEDIUM', title: 'x', message: 'x',
    status: 'RESOLVED', created_at: new Date(`${DATE}T${from}:00+07:00`), resolved_at: new Date(`${DATE}T${to}:00+07:00`),
  })

  it('camera rớt 30 phút trong phiên chiều → đàn chim không so tỷ lệ nhưng ngày vẫn đánh giá, lý do nêu phiên không đầy đủ', async () => {
    const { house } = await scenario({ rates: [100, 100, 100, 30] })
    await BirdCountRecord.updateMany({ house_id: house._id, session_date: DATE }, { complete: false })
    await cameraOffline(house, '18:10', '18:40')
    const a = await compute(house._id)
    expect(a?.current_status).toBe('GOOD')
    expect(a?.indicators.flock.level).toBeNull()
    expect(a?.completeness.flock).toBe(false)
    expect(a?.current_reasons).toContainEqual(reasonOf('MISSING_DATA', { source: 'flock', values: { missing: 'INCOMPLETE' } }))
  })

  it('camera mất kết nối tổng quá 2 giờ trong ngày → INSUFFICIENT_DATA', async () => {
    const { house } = await scenario()
    await BirdCountRecord.updateMany({ house_id: house._id, session_date: DATE }, { complete: false })
    await cameraOffline(house, '05:00', '06:30')
    await cameraOffline(house, '18:00', '18:45')
    const a = await compute(house._id)
    expect(a?.current_status).toBe('INSUFFICIENT_DATA')
    expect(a?.current_reasons[0]).toEqual(reasonOf('MISSING_DATA', { source: 'flock', values: { missing: 'INCOMPLETE' } }))
  })

  it('không có mẫu độ ồn → vẫn đánh giá, tiếng ồn không đánh giá và lý do ghi rõ', async () => {
    const { house } = await scenario({ sound: false })
    const a = await compute(house._id)
    expect(a?.current_status).toBe('GOOD')
    expect(a?.indicators.noise).toMatchObject({ value: null, level: null })
    expect(a?.current_reasons).toEqual([
      reasonOf('ALL_NORMAL'), { code: 'NOT_ASSESSED', source: 'noise', level: null, values: {} },
    ])
  })

  it('không có thời tiết → trạng thái giữ nguyên, lý do ghi "Không có dữ liệu thời tiết"', async () => {
    const { house } = await scenario({ weather: false })
    const a = await compute(house._id)
    expect(a?.current_status).toBe('GOOD')
    expect(a?.current_reasons).toContainEqual({ code: 'WEATHER_UNAVAILABLE', source: null, level: null, values: {} })
    expect(a?.weather).toBeNull()
  })

  it('chưa đủ 3 ngày nền → đàn chim bình thường, lý do nêu chưa đủ ngày nền', async () => {
    const { house } = await scenario({ rates: [100, 60] })
    const a = await compute(house._id)
    expect(a?.indicators.flock).toMatchObject({ value: null, level: 'NORMAL' })
    expect(a?.current_reasons).toContainEqual(reasonOf('FLOCK_NO_BASELINE', { source: 'flock', values: { min_days: 3, baseline_days: 1 } }))
  })
})

describe('job đánh giá (SM-17)', () => {
  it('ngày mới: ghi 1 bản ghi và báo người chấm mở ngày để xem trạng thái rồi chấm (BR-31), không báo chuyên gia; chạy lại không trùng, không báo lại', async () => {
    const { house, owner, expert } = await scenario({ humidityOutSlots: HUMIDITY_SLIGHT, rates: FLOCK_CLEAR })
    expect(await assessAllHouses(DATE, NOW)).toBe(1)
    expect(await assessAllHouses(DATE, NOW)).toBe(0)

    expect(await HouseHealthDay.countDocuments({ house_id: house._id })).toBe(1)
    // Chỉ người chấm được báo: chuyên gia không chấm nên không nhận
    const recipients = (notifyUser as jest.Mock).mock.calls.map(c => c[0])
    expect(recipients).toEqual([String(owner._id)])
    expect(recipients).not.toContain(String(expert!._id))
    for (const [, message] of (notifyUser as jest.Mock).mock.calls) {
      // Thông báo không chép trạng thái vì trạng thái còn đổi khi dữ liệu trễ
      expect(JSON.stringify(message)).not.toMatch(/ACTION|WATCH|GOOD|Cần xử lý/)
      expect(message.body).toMatch(/xác nhận hoặc sửa/)
      expect(message.body).not.toMatch(/trước khi xem/)
      expect(message.ref.kind).toBe('health_day')
    }
  })

  it('báo cả Farm Technician được giao nhà (BR-31), không báo thợ đã rời farm hay bị khoá', async () => {
    const { farm, house, owner } = await scenario({ rates: FLOCK_CLEAR })
    const [assigned, left, locked] = await Promise.all(['a', 'b', 'c'].map(tag => User.create({
      email: `ft-${tag}-${house._id}@t.vn`, password_hash: 'password123', full_name: tag, role: 'FARM_TECHNICIAN', status: tag === 'c' ? 'LOCKED' : 'ACTIVE',
    })))
    await Farm.updateOne({ _id: farm._id }, { $push: { members: { $each: [assigned, locked].map(u => ({ user_id: u._id, role: 'FARM_TECHNICIAN' })) } } })
    await House.updateOne({ _id: house._id }, {
      $set: { technicians: [{ user_id: assigned._id, primary: true }, { user_id: left._id, primary: false }, { user_id: locked._id, primary: false }] },
    })

    expect(await assessAllHouses(DATE, NOW)).toBe(1)
    const recipients = (notifyUser as jest.Mock).mock.calls.map(c => c[0]).sort()
    expect(recipients).toEqual([String(owner._id), String(assigned._id)].sort())
  })

  it('chuyên gia bác bỏ NOISE_ANOMALY của ngày đã đánh giá → tính lại ngay, ACTION thành WATCH', async () => {
    const { farm, house, zone } = await scenario({ rates: FLOCK_CLEAR })
    // Đợt ồn của ngày cũ đã đóng: cùng sự cố chỉ một cảnh báo còn mở
    const noise = await seedNoise(farm, zone, DATE, 'RESOLVED')
    // Ngày trong 7 ngày gần nhất mới được tính lại: dùng ngày thật
    const today = vnDate(new Date())
    await seedTelemetry(zone, today)
    await seedCounts(house, today, FLOCK_CLEAR)
    const todayNoise = await seedNoise(farm, zone, today)
    await assessHouseDay(String(house._id), today, new Date(vnDayStart(today).getTime() + 86_400_000))
    expect((await HouseHealthDay.findOne({ house_id: house._id, date: today }).lean())!.current_status).toBe('ACTION')

    await Alert.updateOne({ _id: todayNoise._id }, { status: 'DISMISSED' })
    await recomputeForAlert(todayNoise)
    const after = await HouseHealthDay.findOne({ house_id: house._id, date: today }).lean()
    expect(after!.current_status).toBe('WATCH')
    expect(after!.indicators.noise.value).toBe(0)

    // Ngày ngoài 7 ngày (DATE) chưa đánh giá → không tạo mới
    await recomputeForAlert(noise)
    expect(await HouseHealthDay.exists({ house_id: house._id, date: DATE })).toBeNull()
  })

  it('tính lại giữ nguyên ratings', async () => {
    const { house, owner } = await scenario({ rates: FLOCK_CLEAR })
    const first = await assessHouseDay(String(house._id), DATE, NOW)
    await HouseHealthDay.updateOne({ _id: first!.day._id }, {
      $push: { ratings: { by: owner._id, role: 'FARM_OWNER', outcome: 'RATED', rating: 'GOOD', at: NOW, snapshot: { status: 'WATCH', reasons: [{ code: 'FLOCK_DROP', source: 'flock', level: 'CLEAR', values: { drop_pct: 30 } }] } } },
    })
    const again = await assessHouseDay(String(house._id), DATE, NOW)
    expect(again?.created).toBe(false)
    expect(again?.day.ratings).toHaveLength(1)
  })
})

describe('BR-46 — nhà giai đoạn dẫn dụ (FARM-FR-014)', () => {
  // Đổi giai đoạn lúc 08:00 giờ VN của ngày `date`
  const stageAt = (stage: 'ATTRACTING' | 'OCCUPIED', date: string) =>
    ({ stage, changed_by: new mongoose.Types.ObjectId(), changed_by_role: 'FARM_OWNER', changed_at: new Date(vnDayStart(date).getTime() + 8 * 3600_000) })

  it('nhà ATTRACTING: không đánh giá đàn chim, không thành INSUFFICIENT_DATA vì thiếu số đếm, lý do ghi giai đoạn dẫn dụ', async () => {
    const { house } = await scenario({ rates: [100, 100, 100, null] })
    await House.updateOne({ _id: house._id }, { stage: 'ATTRACTING', stage_history: [stageAt('ATTRACTING', addDays(DATE, -10))] })
    const a = await compute(house._id)
    expect(a?.current_status).toBe('GOOD')
    expect(a?.indicators.flock).toMatchObject({ value: null, level: null })
    expect(a?.current_reasons).toContainEqual({ code: 'ATTRACTING_STAGE', source: 'flock', level: null, values: {} })
    expect(a?.current_reasons).not.toContainEqual(reasonOf('MISSING_DATA', { source: 'flock' }))
  })

  it('nhà ATTRACTING: đàn chim giảm mạnh không góp vào trạng thái', async () => {
    const { house } = await scenario({ rates: FLOCK_CLEAR, humidityOutSlots: HUMIDITY_SLIGHT })
    await House.updateOne({ _id: house._id }, { stage: 'ATTRACTING', stage_history: [stageAt('ATTRACTING', addDays(DATE, -10))] })
    const a = await compute(house._id)
    // Không có ATTRACTING thì đàn chim CLEAR + độ ẩm SLIGHT là ACTION; ở đây chỉ còn độ ẩm SLIGHT
    expect(a?.current_status).toBe('GOOD')
    expect(a?.current_reasons).not.toContainEqual(reasonOf('FLOCK_DROP'))
  })

  it('về OCCUPIED: nền so sánh chỉ gồm các ngày sau lần chuyển; ngày cũ tính lại theo giai đoạn lúc ấy', async () => {
    const { house } = await scenario({ rates: FLOCK_CLEAR })
    await House.updateOne({ _id: house._id }, {
      stage: 'OCCUPIED',
      stage_history: [stageAt('ATTRACTING', addDays(DATE, -20)), stageAt('OCCUPIED', addDays(DATE, -2))],
    })
    const a = await compute(house._id)
    // Chỉ còn 1 ngày nền (DATE-1) → chưa đủ 3 ngày, đàn chim bình thường
    expect(a?.indicators.flock).toMatchObject({ value: null, level: 'NORMAL' })
    expect(a?.current_reasons).toContainEqual(reasonOf('FLOCK_NO_BASELINE', { values: { min_days: 3, baseline_days: 1 } }))

    // Ngày trước lần chuyển vẫn là ATTRACTING khi tính lại
    const earlier = await computeHouseDay(String(house._id), addDays(DATE, -3), NOW)
    expect(earlier?.current_reasons).toContainEqual(reasonOf('ATTRACTING_STAGE'))
  })
})
