import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import deviceRoutes from '@/routes/devices.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { SensorNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House } from '@/models/houseZone.model'
import { User } from '@/models/user.model'
import { publishDeviceCommand } from '@/mqtt/mqtt.client'
import { markOtaTimeouts, OTA_CONFIRM_TIMEOUT_MS } from '@/services/device.service'
import { notifyUser } from '@/services/notification.service'
import type { Role } from '@/types'
import { seedOwnerFarm, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/services/notification.service', () => ({
  ...jest.requireActual('@/services/notification.service'),
  notifyUser: jest.fn().mockResolvedValue(undefined),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'
process.env.OTA_ALLOWED_HOSTS = 'fw.swiftletcare.io.vn'

const app = express()
app.use(express.json())
app.use('/devices', deviceRoutes)
app.use(errorHandler)

useTestDb()

const OTA = { version: '2.4.5', url: 'https://fw.swiftletcare.io.vn/esp32-2.4.5.bin', sha256: 'b'.repeat(64) }
const tokenOf = (id: unknown, role: Role) => jwt.sign({ sub: String(id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })

// Farm Owner + chuyên gia + kỹ thuật viên của nhà, bộ điều khiển 2.4.4 đang kết nối
async function farmWithMembers() {
  const ctx = await seedOwnerFarm()
  await SensorNode.updateOne({ _id: ctx.node._id }, { firmware_version: '2.4.4' })
  const admin = await User.create({ email: `admin-${ctx.node._id}@test.vn`, password_hash: 'password123', full_name: 'A', role: 'ADMIN' })
  const expert = await User.create({ email: `expert-${ctx.node._id}@test.vn`, password_hash: 'password123', full_name: 'E', role: 'DOMAIN_EXPERT' })
  const tech = await User.create({ email: `tech-${ctx.node._id}@test.vn`, password_hash: 'password123', full_name: 'T', role: 'FARM_TECHNICIAN' })
  const otherTech = await User.create({ email: `tech2-${ctx.node._id}@test.vn`, password_hash: 'password123', full_name: 'T2', role: 'FARM_TECHNICIAN' })
  await Farm.updateOne({ _id: ctx.farm._id }, { $push: { members: { $each: [
    { user_id: expert._id, role: 'DOMAIN_EXPERT' }, { user_id: tech._id, role: 'FARM_TECHNICIAN' }, { user_id: otherTech._id, role: 'FARM_TECHNICIAN' },
  ] } } })
  const zone = ctx.zone as unknown as { house_id: unknown }
  await House.updateOne({ _id: zone.house_id }, { technicians: [{ user_id: tech._id, primary: true }] })
  return { ...ctx, admin, expert, tech, otherTech }
}

const recipients = () => new Set((notifyUser as jest.Mock).mock.calls.map(([to]) => String(to)))

describe('gửi lại bản firmware không lên được (FARM-FR-013)', () => {
  it('bản mới báo mọi thành viên của bộ điều khiển; lỗi thì báo nữa; Farm Owner gửi lại đúng bản đó', async () => {
    const { node, owner, admin, expert, tech, otherTech, token } = await farmWithMembers()
    await request(app).post(`/devices/sensor-nodes/${node._id}/commands`).set('Authorization', `Bearer ${tokenOf(admin._id, 'ADMIN')}`)
      .send({ command: 'OTA', ota: OTA }).expect(202)
    // Chủ, chuyên gia và kỹ thuật viên của nhà; kỹ thuật viên nhà khác thì không
    expect(recipients()).toEqual(new Set([String(owner._id), String(expert._id), String(tech._id)]))
    expect(recipients().has(String(otherTech._id))).toBe(false)

    ;(notifyUser as jest.Mock).mockClear()
    await SensorNode.updateOne({ _id: node._id }, { 'ota_pending.requested_at': new Date(Date.now() - OTA_CONFIRM_TIMEOUT_MS - 1000) })
    await markOtaTimeouts()
    expect([...recipients()].sort()).toEqual([admin, owner, expert, tech].map(u => String(u._id)).sort())
    expect((await SensorNode.findById(node._id).lean())!.ota_failed).toMatchObject({ version: '2.4.5', url: OTA.url, sha256: OTA.sha256 })

    ;(publishDeviceCommand as jest.Mock).mockClear()
    ;(notifyUser as jest.Mock).mockClear()
    await request(app).post(`/devices/sensor-nodes/${node._id}/ota/retry`).set('Authorization', `Bearer ${token}`).expect(202)
    expect(publishDeviceCommand).toHaveBeenCalledWith(node.device_id, 'OTA', OTA)
    const retried = (await SensorNode.findById(node._id).lean())!
    expect(retried.ota_pending).toMatchObject({ version: '2.4.5', sha256: OTA.sha256 })
    expect(retried.ota_failed).toBeUndefined()
    // Người gửi lại không nhận thông báo của chính mình
    expect(recipients()).toEqual(new Set([String(expert._id), String(tech._id)]))
    // Đã gửi lại rồi thì không còn gì để gửi lại
    await request(app).post(`/devices/sensor-nodes/${node._id}/ota/retry`).set('Authorization', `Bearer ${token}`).expect(409)
  })

  it('kỹ thuật viên của nhà gửi lại được; chuyên gia 403; offline hay chưa lỗi thì 409', async () => {
    const { node, expert, tech, token } = await farmWithMembers()
    const retry = (t: string) => request(app).post(`/devices/sensor-nodes/${node._id}/ota/retry`).set('Authorization', `Bearer ${t}`)
    await retry(token).expect(409) // chưa có bản lỗi
    await SensorNode.updateOne({ _id: node._id }, { ota_failed: { version: '2.4.5', failed_at: new Date(), running_version: '2.4.4', url: OTA.url, sha256: OTA.sha256 } })
    await retry(tokenOf(expert._id, 'DOMAIN_EXPERT')).expect(403)
    await SensorNode.updateOne({ _id: node._id }, { status: 'OFFLINE' })
    await retry(token).expect(409)
    await SensorNode.updateOne({ _id: node._id }, { status: 'ONLINE' })
    await retry(tokenOf(tech._id, 'FARM_TECHNICIAN')).expect(202)
  })
})
