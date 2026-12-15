import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import adminRoutes from '@/routes/admin.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { AuditLog } from '@/models/auditLog.model'
import { CameraNode, SensorNode } from '@/models/device.model'
import { ProvisionedDevice } from '@/models/provisionedDevice.model'
import { User } from '@/models/user.model'
import {
  createProvisionedDevice, revokeProvisionedDevice, rotateProvisionedKey, verifyActivationKey,
} from '@/services/provisionedDevice.service'
import type { Role } from '@/types'

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/admin', adminRoutes)
app.use(errorHandler)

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
  await Promise.all([
    AuditLog.deleteMany({}), ProvisionedDevice.deleteMany({}), SensorNode.deleteMany({}), CameraNode.deleteMany({}), User.deleteMany({}),
  ])
})

const tokenFor = (id: unknown, role: Role) =>
  jwt.sign({ sub: String(id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })
const mkUser = (email: string, role: Role, extra: object = {}) =>
  User.create({ email, password_hash: 'password123', full_name: email, role, ...extra })

async function provision(deviceId = 'esp-001') {
  const admin = await mkUser('admin@test.vn', 'ADMIN')
  const created = await createProvisionedDevice(String(admin._id), { device_id: deviceId, kind: 'SENSOR' })
  const doc = (await ProvisionedDevice.findOne({ device_id: deviceId }))!
  return { adminId: String(admin._id), id: String(doc._id), secretKey: created.secret_key }
}

describe('thu hồi thiết bị trong kho', () => {
  it('blocks activation once revoked, telling the reason only to someone holding the right key', async () => {
    const { adminId, id, secretKey } = await provision()

    await revokeProvisionedDevice(adminId, id, '  Mất nhãn ngoài kho  ')

    const doc = (await ProvisionedDevice.findById(id))!
    expect(doc.revoked_at).toBeInstanceOf(Date)
    expect(doc.revoke_reason).toBe('Mất nhãn ngoài kho')
    await expect(verifyActivationKey('esp-001', 'SENSOR', secretKey)).rejects.toMatchObject({ statusCode: 409 })
    // Sai key thì vẫn chỉ là "mã không đúng": không lộ thiết bị đã bị thu hồi
    await expect(verifyActivationKey('esp-001', 'SENSOR', 'AAAA-BBBB-CCCC')).rejects.toMatchObject({ statusCode: 400 })
    expect(await AuditLog.countDocuments({ action: 'DEVICE_PROVISION_REVOKED' })).toBe(1)
  })

  it('refuses a device still running at a farm, and a second revoke', async () => {
    const { adminId, id } = await provision()
    await SensorNode.create({ device_id: 'esp-001', zone_id: new mongoose.Types.ObjectId(), status: 'ONLINE' })

    await expect(revokeProvisionedDevice(adminId, id, 'x')).rejects.toMatchObject({ statusCode: 409 })

    await SensorNode.updateOne({ device_id: 'esp-001' }, { decommissioned_at: new Date() })
    await revokeProvisionedDevice(adminId, id, 'Hỏng, đã gỡ')
    await expect(revokeProvisionedDevice(adminId, id, 'lần 2')).rejects.toMatchObject({ statusCode: 409 })
  })

  it('requires a reason at the route', async () => {
    const { adminId, id } = await provision()
    await request(app).put(`/admin/provisioned-devices/${id}/revoke`)
      .set('Authorization', `Bearer ${tokenFor(adminId, 'ADMIN')}`).send({ reason: ' ' }).expect(422)
  })
})

describe('cấp lại secretKey', () => {
  it('replaces the key of an unclaimed device: the new key works, the old one no longer does', async () => {
    const { adminId, id, secretKey: oldKey } = await provision()

    const { secret_key: newKey } = await rotateProvisionedKey(adminId, id)

    expect(newKey).not.toBe(oldKey)
    await expect(verifyActivationKey('esp-001', 'SENSOR', newKey)).resolves.toEqual({ simulated: false })
    await expect(verifyActivationKey('esp-001', 'SENSOR', oldKey)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('re-issues the key of a released device: the old label no longer registers it (BR-26)', async () => {
    const { adminId, id, secretKey: oldKey } = await provision()
    await ProvisionedDevice.updateOne({ _id: id }, { claimed_at: new Date() })
    await SensorNode.create({ device_id: 'esp-001', zone_id: new mongoose.Types.ObjectId(), status: 'ONLINE', decommissioned_at: new Date() })

    const { secret_key: newKey } = await rotateProvisionedKey(adminId, id)

    await expect(verifyActivationKey('esp-001', 'SENSOR', newKey)).resolves.toEqual({ simulated: false })
    await expect(verifyActivationKey('esp-001', 'SENSOR', oldKey)).rejects.toMatchObject({ statusCode: 400 })
    const audit = await AuditLog.findOne({ action: 'DEVICE_PROVISION_KEY_ROTATED' }).lean()
    expect(audit?.metadata).toMatchObject({ device_id: 'esp-001', released: true })
  })

  it('refuses a device in service or revoked', async () => {
    const { adminId, id, secretKey } = await provision()
    await ProvisionedDevice.updateOne({ _id: id }, { claimed_at: new Date() })
    await SensorNode.create({ device_id: 'esp-001', zone_id: new mongoose.Types.ObjectId(), status: 'ONLINE' })
    await request(app).post(`/admin/provisioned-devices/${id}/rotate-key`)
      .set('Authorization', `Bearer ${tokenFor(adminId, 'ADMIN')}`).expect(409)
    await expect(verifyActivationKey('esp-001', 'SENSOR', secretKey)).resolves.toEqual({ simulated: false })   // key cũ vẫn giữ

    const other = await createProvisionedDevice(adminId, { device_id: 'esp-002', kind: 'SENSOR' })
    const otherId = String((await ProvisionedDevice.findOne({ device_id: other.device_id }))!._id)
    await revokeProvisionedDevice(adminId, otherId, 'Lỗi')
    await expect(rotateProvisionedKey(adminId, otherId)).rejects.toMatchObject({ statusCode: 409 })
  })
})

describe('GET /admin/provisioned-devices — trạng thái nhãn (Report 3 §6.16)', () => {
  it('derives IN_STOCK, IN_SERVICE, RELEASED and REVOKED for controllers and cameras', async () => {
    const { adminId } = await provision('in-stock')
    const add = (device_id: string, kind: 'SENSOR' | 'CAMERA') => createProvisionedDevice(adminId, { device_id, kind })
    await Promise.all([add('serving', 'SENSOR'), add('released', 'SENSOR'), add('revoked', 'SENSOR'), add('cam-serving', 'CAMERA')])
    await ProvisionedDevice.updateMany({ device_id: { $in: ['serving', 'released', 'cam-serving'] } }, { claimed_at: new Date() })
    await SensorNode.create([
      { device_id: 'serving', zone_id: new mongoose.Types.ObjectId(), status: 'ONLINE' },
      { device_id: 'released', zone_id: new mongoose.Types.ObjectId(), status: 'ONLINE', decommissioned_at: new Date() },
    ])
    await CameraNode.create({ device_id: 'cam-serving', house_id: new mongoose.Types.ObjectId(), status: 'ONLINE' })
    await revokeProvisionedDevice(adminId, String((await ProvisionedDevice.findOne({ device_id: 'revoked' }))!._id), 'Mất')

    const res = await request(app).get('/admin/provisioned-devices')
      .set('Authorization', `Bearer ${tokenFor(adminId, 'ADMIN')}`).expect(200)

    const status = Object.fromEntries((res.body.data as Array<{ device_id: string; stock_status: string }>).map(d => [d.device_id, d.stock_status]))
    expect(status).toEqual({
      'in-stock': 'IN_STOCK', serving: 'IN_SERVICE', released: 'RELEASED', revoked: 'REVOKED', 'cam-serving': 'IN_SERVICE',
    })
  })
})

describe('GET /admin/users — tìm kiếm', () => {
  async function seed() {
    const admin = await mkUser('admin@test.vn', 'ADMIN')
    await mkUser('nguyen.van.a@test.vn', 'FARM_TECHNICIAN', { full_name: 'Nguyễn Văn A', phone: '0911111111' })
    await mkUser('tran.b@test.vn', 'FARM_TECHNICIAN', { full_name: 'Trần B' })
    await mkUser('locked@test.vn', 'FARM_OWNER', { status: 'LOCKED' })
    await mkUser('deleted-x@swiftletcare.local', 'FARM_OWNER', { status: 'DELETED', deleted_at: new Date() })
    return tokenFor(admin._id, 'ADMIN')
  }
  const emails = (res: request.Response) => (res.body.data as Array<{ email: string }>).map(u => u.email).sort()

  it('finds users by name, email or phone, case-insensitively', async () => {
    const token = await seed()
    const get = (qs: string) => request(app).get(`/admin/users?${qs}`).set('Authorization', `Bearer ${token}`).expect(200)

    expect(emails(await get(`q=${encodeURIComponent('nguyễn')}`))).toEqual(['nguyen.van.a@test.vn'])
    expect(emails(await get('q=TRAN.B'))).toEqual(['tran.b@test.vn'])
    expect(emails(await get('q=0911'))).toEqual(['nguyen.van.a@test.vn'])
    // Ký tự đặc biệt của regex không làm vỡ truy vấn
    expect(emails(await get(`q=${encodeURIComponent('.*')}`))).toEqual([])
  })

  it('separates locked from deleted accounts', async () => {
    const token = await seed()
    const get = (qs: string) => request(app).get(`/admin/users?${qs}`).set('Authorization', `Bearer ${token}`).expect(200)

    expect(emails(await get('status=inactive'))).toEqual(['locked@test.vn'])
    expect(emails(await get('status=deleted'))).toEqual(['deleted-x@swiftletcare.local'])
  })
})

describe('nạp thiết bị từ màn kho qua USB (FARM-FR-010)', () => {
  const post = (token: string, body: object) =>
    request(app).post('/admin/provisioned-devices').set('Authorization', `Bearer ${token}`).send(body)

  it('ghi MAC của chip, trả địa chỉ broker để nạp; một chip chỉ một mã trong kho', async () => {
    const admin = await mkUser('admin@test.vn', 'ADMIN')
    const token = tokenFor(admin._id, 'ADMIN')
    process.env.DEVICE_BROKER_HOST = 'mqtt.swiftletcare.io.vn'
    try {
      const created = await post(token, { device_id: 'ctl-a1b2c3', kind: 'SENSOR', chip_mac: 'a1b2c3d4e5f6' }).expect(201)
      expect(created.body.data).toMatchObject({ chip_mac: 'A1B2C3D4E5F6', broker_host: 'mqtt.swiftletcare.io.vn' })
      expect(created.body.data.broker_secret).toEqual(expect.any(String))

      // Cùng chip thêm lần nữa dưới mã khác: 409, chỉ cho nạp lại mã cũ
      const again = await post(token, { device_id: 'ctl-other', kind: 'SENSOR', chip_mac: 'A1B2C3D4E5F6' }).expect(409)
      expect(again.body.error.message).toContain('ctl-a1b2c3')
      await post(token, { device_id: 'ctl-bad', kind: 'SENSOR', chip_mac: 'XYZ' }).expect(422)
      // Firmware chỉ nhận mã tối đa 40 ký tự khi nạp qua USB
      await post(token, { device_id: 'c'.repeat(41), kind: 'SENSOR' }).expect(422)

      // Màn nạp tìm mục kho theo mã đọc từ chip
      const found = await request(app).get('/admin/provisioned-devices?deviceId=ctl-a1b2c3').set('Authorization', `Bearer ${token}`).expect(200)
      expect(found.body.data).toHaveLength(1)
      expect(found.body.data[0]).toMatchObject({ device_id: 'ctl-a1b2c3', chip_mac: 'A1B2C3D4E5F6' })
      // Bo mất mã (nạp lại toàn bộ chip) vẫn tìm được mục kho qua MAC, chữ thường cũng được
      const byMac = await request(app).get('/admin/provisioned-devices?chipMac=a1b2c3d4e5f6').set('Authorization', `Bearer ${token}`).expect(200)
      expect(byMac.body.data.map((d: { device_id: string }) => d.device_id)).toEqual(['ctl-a1b2c3'])

      const rotated = await request(app).post(`/admin/provisioned-devices/${found.body.data[0]._id}/rotate-broker-secret`)
        .set('Authorization', `Bearer ${token}`).expect(200)
      expect(rotated.body.data.broker_host).toBe('mqtt.swiftletcare.io.vn')

      // Mục đã thu hồi nhả MAC: chính bo đó vào kho lại được với mã mới
      await request(app).put(`/admin/provisioned-devices/${found.body.data[0]._id}/revoke`)
        .set('Authorization', `Bearer ${token}`).send({ reason: 'Hàng lỗi' }).expect(200)
      const readded = await post(token, { device_id: 'ctl-new', kind: 'SENSOR', chip_mac: 'A1B2C3D4E5F6' }).expect(201)
      expect(readded.body.data.chip_mac).toBe('A1B2C3D4E5F6')
    } finally {
      delete process.env.DEVICE_BROKER_HOST
    }
  })

  it('không cấu hình địa chỉ broker thì broker_host null; thêm không kèm MAC vẫn được', async () => {
    const { adminId } = await provision('esp-no-mac')
    const created = await createProvisionedDevice(adminId, { device_id: 'esp-no-mac-2', kind: 'SENSOR' })
    expect(created).toMatchObject({ broker_host: null, chip_mac: null })
  })
})
