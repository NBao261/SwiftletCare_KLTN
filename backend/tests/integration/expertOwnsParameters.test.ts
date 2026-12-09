import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import farmRoutes from '@/routes/farms.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { requestContext } from '@/middlewares/requestContext.middleware'
import { Farm } from '@/models/farm.model'
import { Zone } from '@/models/houseZone.model'
import { User } from '@/models/user.model'
import { seedOwnerFarm, useTestDb } from '../helpers/ownerFarm'

jest.mock('@/mqtt/mqtt.client', () => ({ publishDeviceCommand: jest.fn().mockReturnValue(true), publishDeviceConfig: jest.fn().mockReturnValue(true) }))
jest.mock('@/socket', () => ({ emitNotificationNew: jest.fn(), emitDeviceStatusChange: jest.fn(), emitRelayUpdate: jest.fn() }))
jest.mock('@/services/telegram.service', () => ({ sendTelegram: jest.fn().mockResolvedValue(undefined) }))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use(requestContext)
app.use('/farms', farmRoutes)
app.use(errorHandler)

useTestDb()

// Farm có chuyên gia: ngưỡng và hệ số mờ do chuyên gia chỉnh, Farm Owner chỉ xem
async function seed({ withExpert }: { withExpert: boolean }) {
  const seeded = await seedOwnerFarm()
  await Zone.updateOne({ _id: seeded.zone._id }, { farm_id: seeded.farm._id })
  const expert = await User.create({ email: `e${seeded.owner._id}@test.vn`, password_hash: 'password123', full_name: 'E', role: 'DOMAIN_EXPERT' })
  if (withExpert) await Farm.updateOne({ _id: seeded.farm._id }, { $push: { members: { user_id: expert._id, role: 'DOMAIN_EXPERT' } } })
  const expertToken = jwt.sign({ sub: String(expert._id), role: 'DOMAIN_EXPERT' }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })
  const put = (path: string, token: string, body: object = {}) =>
    request(app).put(`/farms/zones/${seeded.zone._id}${path}`).set('Authorization', `Bearer ${token}`).send(body)
  return { ...seeded, expertToken, put }
}

const CHANGES: Array<[string, string, object]> = [
  ['ngưỡng', '/thresholds', { humidity_min: 78 }],
  ['khôi phục ngưỡng', '/thresholds/reset', {}],
  ['hệ số mờ', '/fuzzy-tuning', { fuzzy_humidity_band: 10 }],
]

describe.each(CHANGES)('Farm Owner sửa %s', (_name, path, body) => {
  it('farm có chuyên gia: 403, thông số giữ nguyên; chuyên gia sửa được', async () => {
    const { put, token, expertToken, zone } = await seed({ withExpert: true })
    const before = await Zone.findById(zone._id).lean()
    await put(path, token, body).expect(403)
    expect(await Zone.findById(zone._id).lean()).toEqual(before)
    await put(path, expertToken, body).expect(200)
  })

  it('farm chưa có chuyên gia: Farm Owner vẫn 403, thông số giữ tới khi có chuyên gia', async () => {
    const { put, token, zone } = await seed({ withExpert: false })
    const before = await Zone.findById(zone._id).lean()
    await put(path, token, body).expect(403)
    expect(await Zone.findById(zone._id).lean()).toEqual(before)
  })
})
