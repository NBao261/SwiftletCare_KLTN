import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import deviceRoutes from '@/routes/devices.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { AuditLog } from '@/models/auditLog.model'
import { SensorNode } from '@/models/device.model'
import { User } from '@/models/user.model'
import { publishDeviceCommand } from '@/mqtt/mqtt.client'
import { recordHeartbeat } from '@/services/device.service'
import type { HeartbeatPayload } from '@/types'
import { seedOwnerFarm as seed, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/socket', () => ({
  emitTelemetryUpdate: jest.fn(), emitRelayUpdate: jest.fn(), emitAlertNew: jest.fn(), emitHouseAlertNew: jest.fn(),
  emitDeviceStatusChange: jest.fn(), emitHouseDeviceStatusChange: jest.fn(), emitBirdCountUpdate: jest.fn(), emitNotificationNew: jest.fn(),
}))
jest.mock('@/services/notification.service', () => ({
  ...jest.requireActual('@/services/notification.service'),
  dispatchAlertNotification: jest.fn().mockResolvedValue(undefined),
  notifyUser: jest.fn().mockResolvedValue(undefined),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/devices', deviceRoutes)
app.use(errorHandler)

useTestDb()

// Mật khẩu giả ghép lúc chạy để công cụ quét bí mật không nhầm là mật khẩu thật
const NEW_WIFI = { ssid: 'Nha Yen Moi', password: ['mat', 'khau', 'moi'].join('-') }

async function onlineController(firmware = '2.4.4') {
  const ctx = await seed()
  await SensorNode.updateOne({ _id: ctx.node._id }, { firmware_version: firmware, status: 'ONLINE', wifi_ssid: 'Nha Yen Cu' })
  return ctx
}

const heartbeat = (deviceId: string, extra: object) =>
  recordHeartbeat({ deviceId, firmwareVersion: '2.4.4', rssi: -60, freeHeap: 1, uptime: 1, timestamp: 1, ...extra } as HeartbeatPayload)

describe('đổi Wi-Fi của bộ điều khiển từ xa (FARM-FR-003b)', () => {
  beforeEach(() => (publishDeviceCommand as jest.Mock).mockClear())

  it('gửi lệnh SET_WIFI kèm mật khẩu tới thiết bị, nhưng không lưu hay ghi nhật ký mật khẩu', async () => {
    const { node, token } = await onlineController()

    const res = await request(app).put(`/devices/sensor-nodes/${node._id}/wifi`).set('Authorization', `Bearer ${token}`).send(NEW_WIFI)

    expect(res.status).toBe(202)
    expect(publishDeviceCommand).toHaveBeenCalledWith(node.device_id, 'SET_WIFI', NEW_WIFI)
    const stored = (await SensorNode.findById(node._id).lean())!
    expect(stored.wifi_change).toMatchObject({ ssid: NEW_WIFI.ssid, status: 'PENDING' })
    expect(JSON.stringify(stored)).not.toContain(NEW_WIFI.password)
    expect(JSON.stringify(res.body)).not.toContain(NEW_WIFI.password)
    const audit = (await AuditLog.findOne({ action: 'DEVICE_WIFI_CHANGE_REQUESTED' }).lean())!
    expect(audit.metadata).toMatchObject({ ssid: NEW_WIFI.ssid })
    expect(JSON.stringify(audit)).not.toContain(NEW_WIFI.password)
  })

  it('heartbeat trên Wi-Fi mới là đã chuyển; báo thử thất bại thì vẫn ở Wi-Fi cũ', async () => {
    const applied = await onlineController()
    await request(app).put(`/devices/sensor-nodes/${applied.node._id}/wifi`).set('Authorization', `Bearer ${applied.token}`).send(NEW_WIFI)
    await heartbeat(applied.node.device_id, { wifiSsid: 'Nha Yen Cu' }) // chưa kịp chuyển
    expect((await SensorNode.findById(applied.node._id).lean())!.wifi_change?.status).toBe('PENDING')
    await heartbeat(applied.node.device_id, { wifiSsid: NEW_WIFI.ssid })
    const done = (await SensorNode.findById(applied.node._id).lean())!
    expect(done.wifi_change?.status).toBe('APPLIED')
    expect(done.wifi_ssid).toBe(NEW_WIFI.ssid)

    const failed = await onlineController()
    await request(app).put(`/devices/sensor-nodes/${failed.node._id}/wifi`).set('Authorization', `Bearer ${failed.token}`).send(NEW_WIFI)
    await heartbeat(failed.node.device_id, { wifiSsid: 'Nha Yen Cu', wifiChange: { ssid: NEW_WIFI.ssid, result: 'FAILED' } })
    const kept = (await SensorNode.findById(failed.node._id).lean())!
    expect(kept.wifi_change?.status).toBe('FAILED')
    expect(kept.wifi_ssid).toBe('Nha Yen Cu')
  })

  it('chỉ đổi mật khẩu (cùng tên Wi-Fi): chưa khởi động lại thì chưa tính là đã chuyển', async () => {
    const { node, token } = await onlineController()
    await request(app).put(`/devices/sensor-nodes/${node._id}/wifi`).set('Authorization', `Bearer ${token}`).send({ ...NEW_WIFI, ssid: 'Nha Yen Cu' })
    await heartbeat(node.device_id, { wifiSsid: 'Nha Yen Cu', uptime: 3_600_000 }) // vẫn chạy từ trước lần gửi
    expect((await SensorNode.findById(node._id).lean())!.wifi_change?.status).toBe('PENDING')
    await heartbeat(node.device_id, { wifiSsid: 'Nha Yen Cu', uptime: 1 }) // vừa khởi động lại với mật khẩu mới
    expect((await SensorNode.findById(node._id).lean())!.wifi_change?.status).toBe('APPLIED')
  })

  it('thiết bị mất kết nối 409, firmware cũ 501; không gửi lệnh nào', async () => {
    const offline = await onlineController()
    await SensorNode.updateOne({ _id: offline.node._id }, { status: 'OFFLINE' })
    expect((await request(app).put(`/devices/sensor-nodes/${offline.node._id}/wifi`).set('Authorization', `Bearer ${offline.token}`).send(NEW_WIFI)).status).toBe(409)

    const old = await onlineController('2.4.3')
    expect((await request(app).put(`/devices/sensor-nodes/${old.node._id}/wifi`).set('Authorization', `Bearer ${old.token}`).send(NEW_WIFI)).status).toBe(501)
    expect(publishDeviceCommand).not.toHaveBeenCalled()
  })

  it('kiểm giới hạn của Wi-Fi và không trả lại mật khẩu sai trong lỗi', async () => {
    const { node, token } = await onlineController()
    const put = (body: object) => request(app).put(`/devices/sensor-nodes/${node._id}/wifi`).set('Authorization', `Bearer ${token}`).send(body)

    const short = await put({ ssid: 'A', password: 'ngan' })
    expect(short.status).toBe(422)
    expect(JSON.stringify(short.body)).not.toContain('ngan')
    expect((await put({ ssid: 'x'.repeat(33), password: '' })).status).toBe(422)
    expect((await put({ ssid: ['A'] })).status).toBe(422)
    expect((await put({ ssid: 'A', password: 'p'.repeat(64) })).status).toBe(422)
    // Mạng mở: không mật khẩu
    expect((await put({ ssid: 'Mang Mo' })).status).toBe(202)
  })

  it('chuyên gia không đổi được Wi-Fi (403)', async () => {
    const { node } = await onlineController()
    const expert = await User.create({ email: `expert-${node._id}@test.vn`, password_hash: 'password123', full_name: 'E', role: 'DOMAIN_EXPERT' })
    const expertToken = jwt.sign({ sub: String(expert._id), role: 'DOMAIN_EXPERT' }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })
    expect((await request(app).put(`/devices/sensor-nodes/${node._id}/wifi`).set('Authorization', `Bearer ${expertToken}`).send(NEW_WIFI)).status).toBe(403)
  })
})
