import { Alert } from '@/models/alert.model'
import { Telemetry } from '@/models/telemetry.model'
import { ingestDeviceAlert, resolveRecoveredSensorAlerts, resolveSensorAlertsOnFullSample } from '@/services/alert.service'
import { ingestTelemetry } from '@/services/telemetry.service'
import type { TelemetryPayload } from '@/types'
import * as workOrderService from '@/services/workOrder.service'
import { RECOVERY_VERIFY_MS } from '@/services/workOrder.service'
import { seedOwnerFarm as seed, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/socket', () => ({
  emitTelemetryUpdate: jest.fn(), emitRelayUpdate: jest.fn(), emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn(),
  emitDeviceStatusChange: jest.fn(), emitBirdCountUpdate: jest.fn(), emitNotificationNew: jest.fn(), disconnectUser: jest.fn(),
}))
jest.mock('@/services/notification.service', () => ({
  ...jest.requireActual('@/services/notification.service'),
  dispatchAlertNotification: jest.fn().mockResolvedValue(undefined),
  notifyUser: jest.fn().mockResolvedValue(undefined),
  notifyAdmins: jest.fn().mockResolvedValue(undefined),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

useTestDb()

const MIN = 60_000
const FULL = { temperature: 29, humidity: 82, light_lux: 0.1, nh3_ppm: 0, co2_ppm: 600, sound_db: 45 }

// Một cảnh báo do firmware gửi lúc sự cố bắt đầu; trả mốc tính phục hồi (lần ghi nhận cuối)
async function raise(type: 'RS485_BUS_FAILURE' | 'SENSOR_FAULT') {
  const ctx = await seed()
  const alert = (await ingestDeviceAlert({ deviceId: ctx.node.device_id, type, message: 'lỗi bus' }))!
  const stored = (await Alert.findById(alert._id).lean())!
  return { ...ctx, alert, since: (stored.last_seen_at ?? stored.created_at).getTime() }
}

// Mỗi phút một bản ghi telemetry, từ phút `from` tới phút `to` sau mốc
function minutes(ctx: Awaited<ReturnType<typeof raise>>, from: number, to: number, values: Record<string, number>) {
  const rows = []
  for (let m = from; m <= to; m++) rows.push({ node_id: ctx.node._id, zone_id: ctx.zone._id, timestamp: new Date(ctx.since + m * MIN), ...values })
  return Telemetry.create(rows)
}

describe('cảnh báo cảm biến và bus RS485 tự đóng khi số đo trở lại (BR-16, BR-41)', () => {
  it('RS485_BUS_FAILURE đóng khi mọi cảm biến có số đo liền 10 phút sau lần thiếu cuối', async () => {
    const ctx = await raise('RS485_BUS_FAILURE')
    // Phút 1 còn thiếu CO2, từ phút 2 đủ cả 6 số đo
    const { co2_ppm: _co2, ...withoutCo2 } = FULL
    await minutes(ctx, 1, 1, withoutCo2)
    await minutes(ctx, 2, 2 + RECOVERY_VERIFY_MS / MIN, FULL)

    expect(await resolveRecoveredSensorAlerts()).toBe(1)
    const alert = (await Alert.findById(ctx.alert._id).lean())!
    expect(alert.status).toBe('RESOLVED')
    expect(alert.acknowledgement_note).toBe('Mọi cảm biến đã gửi số đo trở lại')
  })

  it('chưa đủ 10 phút số đo đủ thì chưa đóng', async () => {
    const ctx = await raise('RS485_BUS_FAILURE')
    await minutes(ctx, 1, 5, FULL)
    expect(await resolveRecoveredSensorAlerts()).toBe(0)
    expect((await Alert.findById(ctx.alert._id).lean())!.status).toBe('ACTIVE')
  })

  it('SENSOR_FAULT còn mở khi một cảm biến vẫn không có số đo, dù các cảm biến khác chạy', async () => {
    const ctx = await raise('SENSOR_FAULT')
    const { nh3_ppm: _nh3, ...withoutNh3 } = FULL
    await minutes(ctx, 1, 20, withoutNh3)
    expect(await resolveRecoveredSensorAlerts()).toBe(0)
  })

  it('không có telemetry thì không kết luận (mất kết nối là việc của NODE_OFFLINE)', async () => {
    await raise('RS485_BUS_FAILURE')
    expect(await resolveRecoveredSensorAlerts()).toBe(0)
  })

  it('giữ ghi chú người xác nhận đã viết, không đụng loại cảnh báo khác', async () => {
    const ctx = await raise('SENSOR_FAULT')
    await Alert.updateOne({ _id: ctx.alert._id }, { status: 'ACKNOWLEDGED', acknowledgement_note: 'Đã cắm lại dây cảm biến' })
    await ingestDeviceAlert({ deviceId: ctx.node.device_id, type: 'SPEAKER_FAILURE', message: 'loa' })
    await minutes(ctx, 1, 1 + RECOVERY_VERIFY_MS / MIN, FULL)

    expect(await resolveRecoveredSensorAlerts()).toBe(1)
    expect((await Alert.findById(ctx.alert._id).lean())!.acknowledgement_note).toBe('Đã cắm lại dây cảm biến')
    expect((await Alert.findOne({ type: 'SPEAKER_FAILURE' }).lean())!.status).toBe('ACTIVE')
  })

  it('firmware gửi lại đúng lúc job đang đọc số đo thì không đóng: sự cố vừa tái phát', async () => {
    const ctx = await raise('RS485_BUS_FAILURE')
    // Trong lúc job kiểm số đo, lần ghi nhận mới tới (dời last_seen_at)
    const spy = jest.spyOn(workOrderService, 'sensorReadingsRecovered').mockImplementation(async () => {
      await Alert.updateOne({ _id: ctx.alert._id }, { last_seen_at: new Date(ctx.since + 60_000) })
      return true
    })
    try {
      expect(await resolveRecoveredSensorAlerts()).toBe(0)
      expect((await Alert.findById(ctx.alert._id).lean())!.status).toBe('ACTIVE')
    } finally {
      spy.mockRestore()
    }
  })

  it('sự cố lặp lại sau khi đã tự đóng là cảnh báo mới', async () => {
    const ctx = await raise('RS485_BUS_FAILURE')
    await minutes(ctx, 1, 1 + RECOVERY_VERIFY_MS / MIN, FULL)
    await resolveRecoveredSensorAlerts()

    expect(await ingestDeviceAlert({ deviceId: ctx.node.device_id, type: 'RS485_BUS_FAILURE', message: 'lỗi bus' })).not.toBeNull()
    expect(await Alert.countDocuments({ type: 'RS485_BUS_FAILURE' })).toBe(2)
  })
})

describe('cảnh báo cảm biến đóng ngay ở mẫu sống đầu tiên có đủ số đo', () => {
  const live = (deviceId: string, at: number, values: Record<string, number>) => ingestTelemetry({
    deviceId, timestamp: at, ...values, relay_states: { misting: false, speaker: false, ventilation: false }, control_mode: 'AUTO',
  } as TelemetryPayload, at)

  it('SENSOR_FAULT đóng ở mẫu sống đầu tiên đủ sáu số đo, không cần chờ 10 phút', async () => {
    const ctx = await raise('SENSOR_FAULT')
    await live(ctx.node.device_id, ctx.since + 2000, FULL)
    const stored = (await Alert.findById(ctx.alert._id).lean())!
    expect(stored.status).toBe('RESOLVED')
    expect(stored.acknowledgement_note).toBe('Cảm biến đã gửi số đo trở lại')
  })

  it('cảm biến được nêu tên có lại nhưng cảm biến hỏng sau đó vẫn thiếu thì còn mở', async () => {
    const ctx = await seed()
    // CO2 hỏng trước; NH3 hỏng sau, firmware không báo thêm vì cờ lỗi đã bật
    const alert = (await ingestDeviceAlert({ deviceId: ctx.node.device_id, type: 'SENSOR_FAULT', message: 'CO2', sensors: ['co2'] }))!
    const { nh3_ppm: _nh3, ...withoutNh3 } = FULL
    const at = Date.now() + 2000
    await live(ctx.node.device_id, at, withoutNh3)
    expect((await Alert.findById(alert._id).lean())!.status).toBe('ACTIVE')
  })

  it('mẫu lấy trước lần ghi nhận cuối của cảnh báo không làm đóng', async () => {
    const ctx = await raise('RS485_BUS_FAILURE')
    expect(await resolveSensorAlertsOnFullSample(String(ctx.node._id), new Date(ctx.since - 1000))).toBe(0)
    expect(await resolveSensorAlertsOnFullSample(String(ctx.node._id), new Date(ctx.since + 1000))).toBe(1)
  })
})
