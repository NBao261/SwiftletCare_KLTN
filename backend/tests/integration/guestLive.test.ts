import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import internalRoutes from '@/routes/internal.route'
import publicRoutes from '@/routes/public.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { CameraNode } from '@/models/device.model'
import { guestCode, STREAM_TOKEN_TTL_SEC } from '@/services/stream.service'

const STREAM_ENV = { STREAM_TOKEN_SECRET: 'test-stream-token-secret', STREAM_AUTH_KEY: 'test-auth-key' }

const app = express()
app.use(express.json())
app.use('/public', publicRoutes)
app.use('/internal', internalRoutes)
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
beforeEach(() => { Object.assign(process.env, STREAM_ENV) })
afterEach(() => CameraNode.deleteMany({}))

const newCamera = (deviceId: string) => CameraNode.create({ device_id: deviceId, house_id: new mongoose.Types.ObjectId() })
const live = (code: string) => request(app).get(`/public/live/${encodeURIComponent(code)}`)

describe('GET /public/live/:code (link khách của người hướng dẫn)', () => {
  it('mã đúng nhận token 60 giây cho đúng đường cam-<device_id>, MediaMTX chấp nhận token đó', async () => {
    const camera = await newCamera('cam-house1')
    const res = await live(guestCode(String(camera._id))).expect(200)
    expect(res.body.data).toMatchObject({ path: 'cam-cam-house1', expires_in: STREAM_TOKEN_TTL_SEC })
    expect((jwt.verify(res.body.data.token, STREAM_ENV.STREAM_TOKEN_SECRET) as jwt.JwtPayload).path).toBe('cam-cam-house1')
    await request(app).post(`/internal/stream-auth?key=${STREAM_ENV.STREAM_AUTH_KEY}`)
      .send({ action: 'read', path: 'cam-cam-house1', token: res.body.data.token }).expect(200)
  })

  it('token khách chỉ xem trực tiếp: MediaMTX từ chối playback, token của nhân viên vẫn playback được', async () => {
    const camera = await newCamera('cam-house1')
    const { token } = (await live(guestCode(String(camera._id))).expect(200)).body.data
    const staffToken = jwt.sign({ path: 'cam-cam-house1' }, STREAM_ENV.STREAM_TOKEN_SECRET, { expiresIn: 60 })
    const ask = (action: string, t: string) => request(app).post(`/internal/stream-auth?key=${STREAM_ENV.STREAM_AUTH_KEY}`)
      .send({ action, path: 'cam-cam-house1', query: `token=${t}` })
    await ask('read', token).expect(200)
    await ask('playback', token).expect(401)
    await ask('playback', staffToken).expect(200)
  })

  it('mã dùng được mãi, không hết hạn', async () => {
    const camera = await newCamera('cam-house1')
    const code = guestCode(String(camera._id))
    await live(code).expect(200)
    jest.useFakeTimers({ now: Date.now() + 400 * 24 * 3600 * 1000, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval'] })
    try { await live(code).expect(200) } finally { jest.useRealTimers() }
  })

  it('sai chữ ký, mã của camera khác, thiếu chữ ký hoặc id lạ đều 404', async () => {
    const a = await newCamera('cam-a')
    const b = await newCamera('cam-b')
    const [idA, signatureA] = guestCode(String(a._id)).split('.')
    for (const code of [`${idA}.x${signatureA}`, `${b._id}.${signatureA}`, idA, `${idA}.${signatureA}.extra`, 'abc.def', `${new mongoose.Types.ObjectId()}.${signatureA}`]) {
      await live(code).expect(404)
    }
  })

  it('camera đã gỡ → 404', async () => {
    const camera = await newCamera('cam-house1')
    const code = guestCode(String(camera._id))
    await CameraNode.updateOne({ _id: camera._id }, { decommissioned_at: new Date() })
    await live(code).expect(404)
  })

  it('đổi STREAM_TOKEN_SECRET thì link cũ hỏng (thu hồi)', async () => {
    const camera = await newCamera('cam-house1')
    const code = guestCode(String(camera._id))
    process.env.STREAM_TOKEN_SECRET = 'rotated-secret'
    await live(code).expect(404)
  })

  it('chưa cấu hình máy chủ video → 503', async () => {
    const camera = await newCamera('cam-house1')
    const code = guestCode(String(camera._id))
    delete process.env.STREAM_TOKEN_SECRET
    await live(code).expect(503)
  })
})
