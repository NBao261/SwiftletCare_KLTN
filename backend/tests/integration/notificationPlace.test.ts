import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose, { Types } from 'mongoose'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import notificationRoutes from '@/routes/notifications.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { Alert } from '@/models/alert.model'
import { AuditLog } from '@/models/auditLog.model'
import { CameraNode, SensorNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import { Notification, type NotificationRefKind } from '@/models/notification.model'
import { User } from '@/models/user.model'
import { WorkOrder } from '@/models/workOrder.model'

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/notifications', notificationRoutes)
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
  await Promise.all([Alert, AuditLog, CameraNode, Farm, House, Notification, SensorNode, User, WorkOrder, Zone]
    .map(model => (model as typeof User).deleteMany({})))
})

// Mục đích: kiểm cách tra nơi từ ref, nên mục đích ghi thẳng vào collection, bỏ qua các trường bắt buộc không liên quan
const insert = (model: { collection: { insertOne: (doc: object) => Promise<unknown> } }, doc: object) => model.collection.insertOne(doc)

async function inbox(userId: unknown) {
  const token = jwt.sign({ sub: String(userId), role: 'FARM_OWNER' }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })
  const response = await request(app).get('/notifications').set('Authorization', `Bearer ${token}`)
  expect(response.status).toBe(200)
  return new Map<string, { farm_id: string | null; house_id: string | null }>(
    (response.body.data as Array<{ title: string; farm_id: string | null; house_id: string | null }>).map(item => [item.title, item]),
  )
}

describe('GET /notifications trả nơi thông báo nói tới (EXPERT-FR-007)', () => {
  it('tra farm và nhà từ ref, kể cả khi mục đích chỉ biết Zone hay nhà', async () => {
    const owner = await User.create({ email: 'o@test.vn', password_hash: 'password123', full_name: 'O', role: 'FARM_OWNER' })
    const farm = await Farm.create({ name: 'F', address: 'x', owner_id: owner._id, members: [{ user_id: owner._id, is_primary: true }] })
    const house = await House.create({ farm_id: farm._id, name: 'H' })
    const zone = await Zone.create({ house_id: house._id, name: 'Z' })

    const ids = { alert: new Types.ObjectId(), workOrder: new Types.ObjectId(), sensor: new Types.ObjectId(), camera: new Types.ObjectId(), audit: new Types.ObjectId() }
    await insert(Alert, { _id: ids.alert, farm_id: farm._id, zone_id: zone._id })
    await insert(WorkOrder, { _id: ids.workOrder, farm_id: farm._id, house_id: house._id })
    await insert(SensorNode, { _id: ids.sensor, zone_id: zone._id })
    await insert(CameraNode, { _id: ids.camera, house_id: house._id })
    await insert(AuditLog, { _id: ids.audit, farm_id: farm._id })

    const refs: Array<[string, NotificationRefKind, unknown]> = [
      ['alert', 'alert', ids.alert], ['work_order', 'work_order', ids.workOrder],
      ['sensor', 'device_action', ids.sensor], ['camera', 'device_action', ids.camera],
      ['weather', 'weather_rules', house._id], ['decision', 'expert_decision', ids.audit],
      ['gone', 'work_order', new Types.ObjectId()],
    ]
    await Notification.insertMany(refs.map(([title, kind, id]) => ({ user_id: owner._id, title, body: '-', ref: { kind, id } })))
    // nơi lưu sẵn khi tạo (scope) thắng nơi tra từ ref
    const otherHouse = new Types.ObjectId()
    await Notification.create({ user_id: owner._id, title: 'stored', body: '-', farm_id: farm._id, house_id: otherHouse })

    // id hỏng (không phải ObjectId) chỉ mất nơi của chính nó
    await Notification.collection.insertOne({ user_id: owner._id, title: 'broken', body: '-', ref: { kind: 'alert', id: 'not-an-id' }, created_at: new Date() })

    const items = await inbox(owner._id)
    const here = { farm_id: String(farm._id), house_id: String(house._id) }
    expect(items.get('alert')).toMatchObject(here)
    expect(items.get('work_order')).toMatchObject(here)
    expect(items.get('sensor')).toMatchObject(here) // bộ điều khiển → Zone → nhà
    expect(items.get('camera')).toMatchObject(here) // camera → nhà → farm
    expect(items.get('weather')).toMatchObject(here) // id là nhà
    expect(items.get('decision')).toMatchObject({ farm_id: String(farm._id), house_id: null }) // chỉ biết farm
    expect(items.get('gone')).toMatchObject({ farm_id: null, house_id: null }) // mục đã xoá
    expect(items.get('broken')).toMatchObject({ farm_id: null, house_id: null })
    expect(items.get('stored')).toMatchObject({ farm_id: String(farm._id), house_id: String(otherHouse) })
  })
})
