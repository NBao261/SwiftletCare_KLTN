import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { CameraNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House } from '@/models/houseZone.model'
import { User } from '@/models/user.model'
import { cleanRecordings, closedSegments, segmentStart } from '@/services/sessionRecording.service'

let mongod: MongoMemoryServer
let root: string
beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  await mongoose.connect(mongod.getUri())
})
afterAll(async () => {
  await mongoose.disconnect()
  await mongod.stop()
})
beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'recordings-')) })
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
  await Promise.all([CameraNode, Farm, House, User].map(m => (m as typeof User).deleteMany({})))
})

// Tên file MediaMTX theo giờ UTC: 22:20 UTC = 05:20 giờ VN
const segmentName = (utc: string) => `${utc.replace(/:/g, '-').replace('T', '_')}-000000.mp4`

async function cameraWithSegments(deviceId: string, utcStarts: string[], counting_schedule_history?: unknown[]) {
  const owner = await User.create({ email: `${deviceId}@test.vn`, password_hash: 'password123', full_name: 'Chủ', role: 'FARM_OWNER' })
  const farm = await Farm.create({ name: 'F', address: 'x', owner_id: owner._id, members: [{ user_id: owner._id, is_primary: true }] })
  const house = await House.create({ farm_id: farm._id, name: 'H', ...(counting_schedule_history && { counting_schedule_history }) })
  await CameraNode.create({ device_id: deviceId, house_id: house._id })
  return writeSegments(`cam-${deviceId}`, utcStarts)
}

async function writeSegments(dirName: string, utcStarts: string[]) {
  const dir = path.join(root, dirName)
  await fs.mkdir(dir, { recursive: true })
  await Promise.all(utcStarts.map(start => fs.writeFile(path.join(dir, segmentName(start)), 'x')))
  return async () => (await fs.readdir(dir)).sort()
}

describe('segmentStart, closedSegments', () => {
  it('đọc giờ UTC từ tên file, bỏ file lạ, đoạn mới nhất đang ghi không tính', () => {
    expect(segmentStart('2026-12-06_22-20-00-500000.mp4')).toBe(Date.parse('2026-12-06T22:20:00.500Z'))
    expect(segmentStart('note.txt')).toBeNull()
    const segments = closedSegments('/r', [segmentName('2026-12-06T22:30:00'), 'x.tmp', segmentName('2026-12-06T22:20:00'), segmentName('2026-12-07T05:00:00')])
    expect(segments.map(s => [new Date(s.start).toISOString(), new Date(s.end).toISOString()])).toEqual([
      ['2026-12-06T22:20:00.000Z', '2026-12-06T22:30:00.000Z'],
      // Đoạn kế sau đó lâu (nút AI mất kết nối): kết thúc đoán tối đa 11 phút
      ['2026-12-06T22:30:00.000Z', '2026-12-06T22:41:00.000Z'],
    ])
  })
})

describe('cleanRecordings', () => {
  it('giữ đoạn chồng lên khung giờ đếm, xoá đoạn ngoài khung, không đụng đoạn đang ghi', async () => {
    // Khung mặc định 05:30–07:00 và 17:30–19:00 giờ VN
    const files = await cameraWithSegments('cam1', [
      '2026-12-06T22:10:00', // 05:10–05:20: ngoài khung
      '2026-12-06T22:25:00', // 05:25–05:35: chạm đầu khung sáng
      '2026-12-06T23:00:00', // 06:00: trong khung
      '2026-12-07T03:00:00', // 10:00: ngoài khung
      '2026-12-07T03:10:00', // đang ghi, ngoài khung vẫn giữ
    ])
    const result = await cleanRecordings(root, 0)
    expect(result).toEqual({ outsideWindows: 2, lowDisk: 0 })
    expect(await files()).toEqual([
      segmentName('2026-12-06T22:25:00'), segmentName('2026-12-06T23:00:00'), segmentName('2026-12-07T03:10:00'),
    ])
  })

  it('dùng khung tạm của lịch đếm trong ngày đó', async () => {
    const window = { start: '09:55', end: '10:30' }
    const files = await cameraWithSegments('cam2', ['2026-12-07T03:00:00', '2026-12-07T05:00:00', '2026-12-07T05:10:00'], [{
      effective_from: '2026-12-01', changed_at: new Date(), changed_by: new mongoose.Types.ObjectId(), changed_by_role: 'DOMAIN_EXPERT',
      schedule: { profiles: [], temporary: [{ from: '2026-12-07', to: '2026-12-07', morning: window, evening: { start: '17:00', end: '18:00' } }] },
    }])
    await cleanRecordings(root, 0)
    expect(await files()).toEqual([segmentName('2026-12-07T03:00:00'), segmentName('2026-12-07T05:10:00')])
  })

  it('camera không còn dùng thì chờ MediaMTX xoá sau 7 ngày', async () => {
    const files = await writeSegments('cam-removed', ['2026-12-07T03:00:00', '2026-12-07T03:10:00'])
    await cleanRecordings(root, 0)
    expect(await files()).toHaveLength(2)
  })

  it('ổ còn ít chỗ: xoá đoạn cũ nhất của mọi camera, vẫn không đụng đoạn đang ghi', async () => {
    const first = await cameraWithSegments('cam3', ['2026-12-06T22:30:00', '2026-12-06T22:40:00'])
    const second = await cameraWithSegments('cam4', ['2026-12-06T22:35:00', '2026-12-06T22:45:00'])
    const result = await cleanRecordings(root, Number.MAX_SAFE_INTEGER)
    expect(result).toEqual({ outsideWindows: 0, lowDisk: 2 })
    expect(await first()).toEqual([segmentName('2026-12-06T22:40:00')])
    expect(await second()).toEqual([segmentName('2026-12-06T22:45:00')])
  })
})
