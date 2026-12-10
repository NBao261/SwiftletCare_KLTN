import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import deviceRoutes from '@/routes/devices.route'
import internalRoutes from '@/routes/internal.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { CameraNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import { User } from '@/models/user.model'
import { listKeys } from '@/config/minio.config'
import { STREAM_TOKEN_TTL_SEC, recordedSpans } from '@/services/stream.service'

jest.mock('@/config/minio.config', () => ({
  ...jest.requireActual('@/config/minio.config'),
  listKeys: jest.fn(),
  presignedGetUrl: jest.fn(async (key: string) => `https://r2.test/${key}`),
}))

process.env.JWT_ACCESS_SECRET = 'test-access-secret'
const STREAM_ENV = {
  STREAM_TOKEN_SECRET: 'test-stream-token-secret',
  STREAM_AUTH_KEY: 'test-auth-key',
  STREAM_PUBLISH_SECRET: 'test-publish-secret',
}

const app = express()
app.use(express.json())
app.use('/devices', deviceRoutes)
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
afterEach(async () => {
  await Promise.all([CameraNode, Farm, House, Zone, User].map(m => (m as typeof User).deleteMany({})))
})

let seq = 0
const tokenFor = (id: unknown, role: string) =>
  jwt.sign({ sub: String(id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })

async function seed(deviceId?: string) {
  seq++
  const mk = (name: string, role: string) =>
    User.create({ email: `${name}${seq}@test.vn`, password_hash: 'password123', full_name: name, role })
  const [owner, expert, technician, stranger] = await Promise.all([
    mk('owner', 'FARM_OWNER'), mk('expert', 'DOMAIN_EXPERT'), mk('tech', 'FARM_TECHNICIAN'), mk('stranger', 'FARM_OWNER'),
  ])
  const farm = await Farm.create({
    name: 'F', address: 'x', owner_id: owner._id,
    members: [{ user_id: owner._id, is_primary: true }, { user_id: expert._id, role: 'DOMAIN_EXPERT' }],
  })
  const house = await House.create({ farm_id: farm._id, name: 'H' })
  const zone = await Zone.create({ house_id: house._id, name: 'Z' })
  // Lắp trước mọi đoạn ghi của các ca (bản ghi chỉ tính từ lúc camera lắp ở nhà)
  const camera = await CameraNode.create({ device_id: deviceId ?? `cam-house${seq}`, house_id: house._id, registered_at: new Date('2026-11-01T00:00:00Z') })
  return {
    camera,
    t: {
      owner: tokenFor(owner._id, 'FARM_OWNER'), expert: tokenFor(expert._id, 'DOMAIN_EXPERT'),
      technician: tokenFor(technician._id, 'FARM_TECHNICIAN'), stranger: tokenFor(stranger._id, 'FARM_OWNER'),
    },
  }
}

const getToken = (cameraId: unknown, bearer: string) =>
  request(app).get(`/devices/camera-nodes/${cameraId}/stream-token`).set('Authorization', `Bearer ${bearer}`)

const auth = (body: Record<string, unknown>, key = STREAM_ENV.STREAM_AUTH_KEY) =>
  request(app).post(`/internal/stream-auth?key=${encodeURIComponent(key)}`).send(body)

describe('GET /devices/camera-nodes/:id/stream-token', () => {
  it('Farm Owner và Domain Expert của farm nhận token 60 giây cho đúng đường cam-<device_id>', async () => {
    const { camera, t } = await seed()
    for (const bearer of [t.owner, t.expert]) {
      const res = await getToken(camera._id, bearer).expect(200)
      expect(res.body.data).toMatchObject({ path: `cam-${camera.device_id}`, expires_in: STREAM_TOKEN_TTL_SEC })
      const payload = jwt.verify(res.body.data.token, STREAM_ENV.STREAM_TOKEN_SECRET) as jwt.JwtPayload
      expect(payload.path).toBe(`cam-${camera.device_id}`)
      expect(payload.exp! - payload.iat!).toBe(STREAM_TOKEN_TTL_SEC)
    }
  })

  it('token xem stream không dùng được làm access token', async () => {
    const { camera, t } = await seed()
    const res = await getToken(camera._id, t.owner).expect(200)
    await getToken(camera._id, res.body.data.token).expect(401)
  })

  it('Technician (SRS §4.4) và Farm Owner của farm khác bị chặn', async () => {
    const { camera, t } = await seed()
    await getToken(camera._id, t.technician).expect(403)
    await getToken(camera._id, t.stranger).expect(403)
  })

  it('camera không tồn tại hoặc đã gỡ → 404', async () => {
    const { camera, t } = await seed()
    await getToken(new mongoose.Types.ObjectId(), t.owner).expect(404)
    await CameraNode.updateOne({ _id: camera._id }, { decommissioned_at: new Date() })
    await getToken(camera._id, t.owner).expect(404)
  })

  it('device_id kết thúc bằng -raw hoặc có ký tự lạ thì không cấp token', async () => {
    for (const id of ['x-raw', 'cam 1', 'cam/../x']) {
      const { camera, t } = await seed(id)
      await getToken(camera._id, t.owner).expect(400)
    }
  })

  it('chưa cấu hình máy chủ video → 503', async () => {
    const { camera, t } = await seed()
    delete process.env.STREAM_TOKEN_SECRET
    await getToken(camera._id, t.owner).expect(503)
    // Quyền kiểm trước cấu hình: người không có quyền vẫn nhận 403
    await getToken(camera._id, t.technician).expect(403)
    await getToken(camera._id, t.stranger).expect(403)
  })
})

describe('POST /internal/stream-auth', () => {
  const viewerToken = (path: string, opts: jwt.SignOptions = { expiresIn: 60 }) =>
    jwt.sign({ path }, STREAM_ENV.STREAM_TOKEN_SECRET, opts)

  it('sai khóa hoặc chưa cấu hình khóa thì từ chối mọi việc', async () => {
    const ok = { action: 'publish', path: 'cam-a', password: STREAM_ENV.STREAM_PUBLISH_SECRET }
    await auth(ok, 'wrong').expect(401)
    delete process.env.STREAM_AUTH_KEY
    await auth(ok, '').expect(401)
  })

  it('chỉ pipeline (mật khẩu dịch vụ) được đẩy video', async () => {
    await auth({ action: 'publish', path: 'cam-a', user: 'pipeline', password: STREAM_ENV.STREAM_PUBLISH_SECRET }).expect(200)
    await auth({ action: 'publish', path: 'cam-a', user: 'pipeline', password: 'wrong' }).expect(401)
    await auth({ action: 'publish', path: 'cam-a', token: viewerToken('cam-a') }).expect(401)   // token người xem không đẩy được
    await auth({ action: 'publish', path: 'other', password: STREAM_ENV.STREAM_PUBLISH_SECRET }).expect(401)
  })

  it('người xem đọc được bằng token qua header Bearer, ?token= hoặc ô mật khẩu', async () => {
    const token = viewerToken('cam-a')
    await auth({ action: 'read', path: 'cam-a', token }).expect(200)
    await auth({ action: 'read', path: 'cam-a', query: `token=${token}` }).expect(200)
    await auth({ action: 'read', path: 'cam-a', user: 'x', password: token }).expect(200)
  })

  it('token của camera khác, hết hạn hoặc sai chữ ký bị từ chối', async () => {
    await auth({ action: 'read', path: 'cam-a', token: viewerToken('cam-b') }).expect(401)
    await auth({ action: 'read', path: 'cam-a', token: viewerToken('cam-a', { expiresIn: -10 }) }).expect(401)
    await auth({ action: 'read', path: 'cam-a', token: jwt.sign({ path: 'cam-a' }, 'other-secret') }).expect(401)
    await auth({ action: 'read', path: 'cam-a', user: '', password: '' }).expect(401)   // RTSP hỏi lần đầu chưa kèm mật khẩu
  })

  it('hình gốc -raw chỉ pipeline đọc được, token người xem thì không', async () => {
    await auth({ action: 'read', path: 'cam-a-raw', password: STREAM_ENV.STREAM_PUBLISH_SECRET }).expect(200)
    await auth({ action: 'read', path: 'cam-a-raw', token: viewerToken('cam-a-raw') }).expect(401)
  })

  it('xem lại bản ghi bằng token của đúng camera; hình gốc, mật khẩu dịch vụ hay token camera khác thì không', async () => {
    await auth({ action: 'playback', path: 'cam-a', query: `path=cam-a&token=${viewerToken('cam-a')}` }).expect(200)
    await auth({ action: 'playback', path: 'cam-a', token: viewerToken('cam-b') }).expect(401)
    await auth({ action: 'playback', path: 'cam-a-raw', token: viewerToken('cam-a-raw') }).expect(401)
    await auth({ action: 'playback', path: 'cam-a', password: STREAM_ENV.STREAM_PUBLISH_SECRET }).expect(401)
  })

  it('các hành động khác (api, metrics…) bị từ chối', async () => {
    for (const action of ['api', 'metrics', 'pprof']) {
      await auth({ action, path: 'cam-a', password: STREAM_ENV.STREAM_PUBLISH_SECRET }).expect(401)
    }
  })
})

describe('GET /devices/camera-nodes/:id/recordings', () => {
  const listKeysMock = jest.mocked(listKeys)
  // Hôm nay là 08/12/2026 (giờ VN) để ngày 07/12 của các ca còn trong 15 ngày lưu
  beforeEach(() => { jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-08T05:00:00Z')) })
  afterEach(() => {
    listKeysMock.mockReset()
    jest.restoreAllMocks()
  })
  const list = (cameraId: unknown, bearer: string, date = '2026-12-07') =>
    request(app).get(`/devices/camera-nodes/${cameraId}/recordings?date=${date}`).set('Authorization', `Bearer ${bearer}`)
  const key = (deviceId: string, startUtc: string, minutes: number) => {
    const start = Date.parse(startUtc)
    return `recordings/cam-${deviceId}/2026-12-07/${start}-${start + minutes * 60_000}.mp4`
  }

  it('trả hai phiên theo khung mặc định, mỗi phiên kèm khoảng có hình cắt theo khung và đoạn trên kho với link ký', async () => {
    const { camera, t } = await seed()
    // Phiên sáng 05:30–07:00 VN = 22:30–00:00 UTC; đoạn 05:20–05:30 nằm ngoài, 05:25–05:35 chạm đầu khung,
    // 06:00–06:04 ngắn vì nút AI mất kết nối; phiên chiều không có hình
    listKeysMock.mockResolvedValue([
      key(camera.device_id, '2026-12-06T23:00:00Z', 4),
      key(camera.device_id, '2026-12-06T22:25:00Z', 10),
      key(camera.device_id, '2026-12-06T22:15:00Z', 10),
      'recordings/x/2026-12-07/note.txt',
    ])
    const { data } = (await list(camera._id, t.expert).expect(200)).body
    expect(listKeysMock).toHaveBeenCalledWith(`recordings/cam-${camera.device_id}/2026-12-07/`)
    expect(data).toEqual({
      date: '2026-12-07',
      sessions: [
        {
          session: 'MORNING_EXIT', start: '2026-12-06T22:30:00.000Z', end: '2026-12-07T00:00:00.000Z',
          spans: [
            { start: '2026-12-06T22:30:00.000Z', end: '2026-12-06T22:35:00.000Z' },
            { start: '2026-12-06T23:00:00.000Z', end: '2026-12-06T23:04:00.000Z' },
          ],
          segments: [
            { start: '2026-12-06T22:25:00.000Z', end: '2026-12-06T22:35:00.000Z', url: `https://r2.test/${key(camera.device_id, '2026-12-06T22:25:00Z', 10)}` },
            { start: '2026-12-06T23:00:00.000Z', end: '2026-12-06T23:04:00.000Z', url: `https://r2.test/${key(camera.device_id, '2026-12-06T23:00:00Z', 4)}` },
          ],
        },
        { session: 'EVENING_ENTRY', start: '2026-12-07T10:30:00.000Z', end: '2026-12-07T12:00:00.000Z', spans: [], segments: [] },
      ],
    })
  })

  it('ngày quá 15 ngày lưu (kể cả hôm nay) thì không liệt kê đoạn nào, dù kho còn giữ', async () => {
    const { camera, t } = await seed()
    listKeysMock.mockResolvedValue([key(camera.device_id, '2026-12-06T23:00:00Z', 10)])
    // 24/11 là ngày thứ 15 tính cả hôm nay 08/12: còn liệt kê; 23/11 thì không hỏi kho nữa
    await list(camera._id, t.owner, '2026-11-24').expect(200)
    expect(listKeysMock).toHaveBeenCalledTimes(1)
    const { data } = (await list(camera._id, t.owner, '2026-11-23').expect(200)).body
    expect(data.sessions.map((session: { segments: unknown[] }) => session.segments)).toEqual([[], []])
    expect(listKeysMock).toHaveBeenCalledTimes(1)
  })

  it('camera đã gỡ còn xem lại được trong 15 ngày, chỉ phần đã ghi trước lúc gỡ; camera cùng mã lắp lại chỉ thấy phần sau', async () => {
    const { camera, t } = await seed()
    // Gỡ lúc 06:10 VN ngày 07/12 (23:10 UTC ngày 06/12), rồi mã đó được đăng ký lại ở nhà khác lúc 06:20
    await CameraNode.updateOne({ _id: camera._id }, {
      decommissioned_at: new Date('2026-12-06T23:10:00Z'), device_id: `${camera.device_id}#retired-1`,
    })
    const again = await CameraNode.create({ device_id: camera.device_id, house_id: camera.house_id, registered_at: new Date('2026-12-06T23:20:00Z') })
    listKeysMock.mockResolvedValue([
      key(camera.device_id, '2026-12-06T22:50:00Z', 10),
      key(camera.device_id, '2026-12-06T23:30:00Z', 10),
    ])
    const starts = (body: { data: { sessions: Array<{ segments: Array<{ start: string }> }> } }) =>
      body.data.sessions[0].segments.map(segment => segment.start)
    const old = (await list(camera._id, t.owner).expect(200)).body
    expect(listKeysMock).toHaveBeenLastCalledWith(`recordings/cam-${camera.device_id}/2026-12-07/`)
    expect(starts(old)).toEqual(['2026-12-06T22:50:00.000Z'])
    expect(starts((await list(again._id, t.owner).expect(200)).body)).toEqual(['2026-12-06T23:30:00.000Z'])

    // Danh sách camera đã gỡ còn bản ghi; xem trực tiếp thì không
    const removedList = (bearer: string, query = `houseId=${camera.house_id}&removed=recordings`) =>
      request(app).get(`/devices/camera-nodes?${query}`).set('Authorization', `Bearer ${bearer}`)
    const removed = await removedList(t.expert).expect(200)
    // device_id gốc, không có hậu tố retired
    expect(removed.body.data.map((node: { _id: string; device_id: string }) => [node._id, node.device_id]))
      .toEqual([[String(camera._id), camera.device_id]])
    await getToken(camera._id, t.owner).expect(404)
    // Cùng quyền với xem lại: người ngoài farm và Administrator bị chặn; thiếu houseId thì 400
    await removedList(t.stranger).expect(403)
    const admin = await User.create({ email: `admin-rec${seq}@test.vn`, password_hash: 'password123', full_name: 'admin', role: 'ADMIN' })
    await removedList(tokenFor(admin._id, 'ADMIN')).expect(403)
    await removedList(t.owner, 'removed=recordings').expect(400)

    // Gỡ quá 15 ngày thì hết
    await CameraNode.updateOne({ _id: camera._id }, { decommissioned_at: new Date('2026-11-20T00:00:00Z') })
    await list(camera._id, t.owner).expect(404)
    const none = await request(app).get(`/devices/camera-nodes?houseId=${camera.house_id}&removed=recordings`)
      .set('Authorization', `Bearer ${t.owner}`).expect(200)
    expect(none.body.data).toEqual([])
  })

  it('kho không phản hồi thì 503', async () => {
    const { camera, t } = await seed()
    listKeysMock.mockRejectedValue(new Error('ECONNRESET'))
    await list(camera._id, t.owner).expect(503)
  })

  it('production mà kho là ổ local (phát không cần đăng nhập) thì 503, không liệt kê', async () => {
    const { camera, t } = await seed()
    const saved = [process.env.NODE_ENV, process.env.STORAGE_DRIVER]
    Object.assign(process.env, { NODE_ENV: 'production', STORAGE_DRIVER: 'local' })
    try {
      await list(camera._id, t.owner).expect(503)
    } finally {
      process.env.NODE_ENV = saved[0]
      if (saved[1] === undefined) delete process.env.STORAGE_DRIVER
      else process.env.STORAGE_DRIVER = saved[1]
    }
    expect(listKeysMock).not.toHaveBeenCalled()
  })

  it('người ngoài nhà và Administrator bị chặn; ngày sai định dạng 422; chưa cấu hình video 503 sau khi kiểm quyền', async () => {
    const { camera, t } = await seed()
    listKeysMock.mockResolvedValue([])
    await list(camera._id, t.technician).expect(403)
    await list(camera._id, t.stranger).expect(403)
    const admin = await User.create({ email: `admin${seq}@test.vn`, password_hash: 'password123', full_name: 'admin', role: 'ADMIN' })
    await list(camera._id, tokenFor(admin._id, 'ADMIN')).expect(403)
    await list(camera._id, t.owner, '2026-13-40').expect(422)
    delete process.env.STREAM_TOKEN_SECRET
    await list(camera._id, t.owner).expect(503)
    await list(camera._id, t.stranger).expect(403)
    expect(listKeysMock).toHaveBeenCalledTimes(0)
  })
})

describe('recordedSpans', () => {
  const PLAYBACK_URL = 'http://mediamtx.test:9996'
  let fetchMock: jest.SpyInstance
  beforeEach(() => {
    process.env.MEDIAMTX_PLAYBACK_URL = PLAYBACK_URL
    fetchMock = jest.spyOn(global, 'fetch')
  })
  afterEach(() => {
    fetchMock.mockRestore()
    delete process.env.MEDIAMTX_PLAYBACK_URL
  })
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
  const from = new Date('2026-12-06T22:00:00Z')
  const to = new Date('2026-12-07T00:00:00Z')

  it('đọc /list của MediaMTX bằng token tự ký cho đúng camera', async () => {
    fetchMock.mockResolvedValue(reply(200, [{ start: '2026-12-06T22:20:00Z', duration: 40 * 60 }, { start: 'x', duration: 5 }]))
    expect(await recordedSpans('cam-a', from, to)).toEqual([
      { start: Date.parse('2026-12-06T22:20:00Z'), end: Date.parse('2026-12-06T23:00:00Z') },
    ])
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe(`${PLAYBACK_URL}/list`)
    expect(url.searchParams.get('path')).toBe('cam-a')
    // MediaMTX hỏi lại /internal/stream-auth với token này
    const payload = jwt.verify(url.searchParams.get('token')!, STREAM_ENV.STREAM_TOKEN_SECRET) as jwt.JwtPayload
    expect(payload.path).toBe('cam-a')
  })

  it('404 (không có đoạn) hay 400 (camera chưa ghi lần nào) thì rỗng; lỗi khác, không phản hồi hay chưa cấu hình thì 503', async () => {
    for (const status of [404, 400]) {
      fetchMock.mockResolvedValueOnce(reply(status, { status: 'error' }))
      expect(await recordedSpans('cam-a', from, to)).toEqual([])
    }
    fetchMock.mockResolvedValueOnce(reply(500, {}))
    await expect(recordedSpans('cam-a', from, to)).rejects.toMatchObject({ statusCode: 503 })
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'))
    await expect(recordedSpans('cam-a', from, to)).rejects.toMatchObject({ statusCode: 503 })
    delete process.env.MEDIAMTX_PLAYBACK_URL
    await expect(recordedSpans('cam-a', from, to)).rejects.toMatchObject({ statusCode: 503 })
  })
})
