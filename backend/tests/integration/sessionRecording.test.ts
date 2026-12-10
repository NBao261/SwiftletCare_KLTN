import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { CameraNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House } from '@/models/houseZone.model'
import { User } from '@/models/user.model'
import { putFile } from '@/config/minio.config'
import { recordedSpans } from '@/services/stream.service'
import { archiveRecordings, closedSegments, segmentStart, trueEnd } from '@/services/sessionRecording.service'
import { parseRecordingKey, recordingKey } from '@/utils/recordingKey.util'
import { remuxForBrowser } from '@/utils/mp4Faststart.util'

jest.mock('@/config/minio.config', () => ({ putFile: jest.fn(), isLocalStorage: () => process.env.STORAGE_DRIVER === 'local' }))
jest.mock('@/services/stream.service', () => ({ recordedSpans: jest.fn() }))
jest.mock('@/utils/mp4Faststart.util', () => ({ remuxForBrowser: jest.fn() }))
const putFileMock = jest.mocked(putFile)
const remuxMock = jest.mocked(remuxForBrowser)
const spansMock = jest.mocked(recordedSpans)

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
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'recordings-'))
  putFileMock.mockReset().mockResolvedValue()
  spansMock.mockReset().mockResolvedValue([])
  // Bản đóng gói lại nằm cạnh file gốc, đuôi .faststart
  remuxMock.mockReset().mockImplementation(async file => {
    await fs.writeFile(`${file}.faststart`, 'y')
    return `${file}.faststart`
  })
})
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

describe('recordingKey, parseRecordingKey, trueEnd', () => {
  it('key theo ngày giờ VN của đầu đoạn, đọc lại đúng giờ; key lạ bỏ qua', () => {
    const start = Date.parse('2026-12-06T22:25:00Z')
    const key = recordingKey('cam-a', { start, end: start + 600_000 })
    expect(key).toBe(`recordings/cam-a/2026-12-07/${start}-${start + 600_000}.mp4`)
    expect(parseRecordingKey(key)).toEqual({ key, start, end: start + 600_000 })
    expect(parseRecordingKey('recordings/cam-a/2026-12-07/x.mp4')).toBeNull()
    expect(parseRecordingKey(`recordings/cam-a/2026-12-07/${start}-${start}.mp4`)).toBeNull()
  })

  it('đoạn trước lúc nút AI mất kết nối kết thúc ở cuối khoảng có hình, không ở mức đoán 11 phút', () => {
    const segment = { file: 'f', start: 1_000_000, end: 1_000_000 + 660_000 }
    expect(trueEnd(segment, [{ start: 400_000, end: 1_240_000 }])).toBe(1_240_000)
    expect(trueEnd(segment, [{ start: 1_000_400, end: 9_000_000 }])).toBe(segment.end)
    expect(trueEnd(segment, [])).toBe(segment.end)
  })
})

describe('archiveRecordings', () => {
  const uploadedKeys = () => putFileMock.mock.calls.map(call => call[0])

  it('chuyển đoạn chồng lên khung giờ đếm lên kho rồi xoá trên ổ, xoá đoạn ngoài khung, không đụng đoạn đang ghi', async () => {
    // Khung mặc định 05:30–07:00 và 17:30–19:00 giờ VN
    const files = await cameraWithSegments('cam1', [
      '2026-12-06T22:10:00', // 05:10–05:20: ngoài khung
      '2026-12-06T22:25:00', // 05:25–05:35: chạm đầu khung sáng
      '2026-12-06T23:00:00', // 06:00: trong khung, nút AI mất kết nối lúc 06:04
      '2026-12-07T03:00:00', // 10:00: ngoài khung
      '2026-12-07T03:10:00', // đang ghi, ngoài khung vẫn giữ
    ])
    const at = (utc: string) => Date.parse(`${utc}Z`)
    spansMock.mockResolvedValue([
      { start: at('2026-12-06T22:10:00'), end: at('2026-12-06T22:35:00') },
      { start: at('2026-12-06T23:00:00'), end: at('2026-12-06T23:04:00') },
    ])
    const result = await archiveRecordings(root, 0)
    expect(result).toEqual({ archived: 2, outsideWindows: 2, lowDisk: 0 })
    expect(spansMock).toHaveBeenCalledWith('cam-cam1', new Date(at('2026-12-06T22:25:00')), new Date(at('2026-12-06T23:11:00')))
    expect(uploadedKeys()).toEqual([
      `recordings/cam-cam1/2026-12-07/${at('2026-12-06T22:25:00')}-${at('2026-12-06T22:35:00')}.mp4`,
      `recordings/cam-cam1/2026-12-07/${at('2026-12-06T23:00:00')}-${at('2026-12-06T23:04:00')}.mp4`,
    ])
    // Tải bản đóng gói lại (mục lục ở đầu, trình duyệt tua được), rồi xoá cả bản đó lẫn file gốc
    expect(putFileMock.mock.calls[0][1]).toBe(`${path.join(root, 'cam-cam1', segmentName('2026-12-06T22:25:00'))}.faststart`)
    expect(await files()).toEqual([segmentName('2026-12-07T03:10:00')])
  })

  it('không đóng gói lại được (thiếu ffmpeg, file hỏng) thì vẫn tải file gốc và xoá trên ổ', async () => {
    const files = await cameraWithSegments('cam1', ['2026-12-06T22:40:00', '2026-12-06T22:50:00'])
    remuxMock.mockRejectedValue(new Error('spawn ffmpeg ENOENT'))
    expect(await archiveRecordings(root, 0)).toMatchObject({ archived: 1 })
    expect(putFileMock.mock.calls[0][1]).toBe(path.join(root, 'cam-cam1', segmentName('2026-12-06T22:40:00')))
    expect(await files()).toEqual([segmentName('2026-12-06T22:50:00')])
  })

  it('kho lỗi ở camera đầu thì các camera sau chờ lượt tới, không đóng gói lại vô ích', async () => {
    await cameraWithSegments('cam1', ['2026-12-06T22:40:00', '2026-12-06T22:50:00'])
    await cameraWithSegments('cam2', ['2026-12-06T22:40:00', '2026-12-06T22:50:00'])
    putFileMock.mockRejectedValue(new Error('ECONNRESET'))
    expect(await archiveRecordings(root, 0)).toMatchObject({ archived: 0 })
    expect(remuxMock).toHaveBeenCalledTimes(1)
    expect(putFileMock).toHaveBeenCalledTimes(1)
  })

  it('kho lỗi thì bản đóng gói lại cũng bị xoá, file gốc nằm lại trên ổ', async () => {
    const files = await cameraWithSegments('cam1', ['2026-12-06T22:40:00', '2026-12-06T22:50:00'])
    putFileMock.mockRejectedValue(new Error('ECONNRESET'))
    await archiveRecordings(root, 0)
    expect(await files()).toEqual([segmentName('2026-12-06T22:40:00'), segmentName('2026-12-06T22:50:00')])
  })

  it('dùng khung tạm của lịch đếm trong ngày đó', async () => {
    const window = { start: '09:55', end: '10:30' }
    const files = await cameraWithSegments('cam2', ['2026-12-07T03:00:00', '2026-12-07T05:00:00', '2026-12-07T05:10:00'], [{
      effective_from: '2026-12-01', changed_at: new Date(), changed_by: new mongoose.Types.ObjectId(), changed_by_role: 'DOMAIN_EXPERT',
      schedule: { profiles: [], temporary: [{ from: '2026-12-07', to: '2026-12-07', morning: window, evening: { start: '17:00', end: '18:00' } }] },
    }])
    expect(await archiveRecordings(root, 0)).toEqual({ archived: 1, outsideWindows: 1, lowDisk: 0 })
    expect(uploadedKeys()).toHaveLength(1)
    expect(await files()).toEqual([segmentName('2026-12-07T05:10:00')])
  })

  it('kho lỗi thì để đoạn lại trên ổ, các đoạn sau chờ lần chạy sau; chưa đọc được /list thì chưa tải', async () => {
    const files = await cameraWithSegments('cam5', ['2026-12-06T22:30:00', '2026-12-06T22:40:00', '2026-12-06T22:50:00'])
    putFileMock.mockRejectedValueOnce(new Error('ECONNRESET'))
    expect(await archiveRecordings(root, 0)).toEqual({ archived: 0, outsideWindows: 0, lowDisk: 0 })
    expect(putFileMock).toHaveBeenCalledTimes(1)
    expect(await files()).toHaveLength(3)

    putFileMock.mockClear()
    spansMock.mockRejectedValueOnce(new Error('503'))
    expect(await archiveRecordings(root, 0)).toEqual({ archived: 0, outsideWindows: 0, lowDisk: 0 })
    expect(putFileMock).not.toHaveBeenCalled()
    expect(await files()).toHaveLength(3)
  })

  it('nút AI đã ngừng đẩy hình: đoạn cuối không được ghi thêm quá 1 phút cũng lên kho, với giờ kết thúc thật', async () => {
    const files = await cameraWithSegments('cam6', ['2026-12-06T22:30:00', '2026-12-06T22:40:00'])
    const at = (utc: string) => Date.parse(`${utc}Z`)
    spansMock.mockResolvedValue([{ start: at('2026-12-06T22:30:00'), end: at('2026-12-06T22:44:00') }])
    expect(await archiveRecordings(root, 0)).toEqual({ archived: 2, outsideWindows: 0, lowDisk: 0 })
    expect(uploadedKeys().at(-1)).toBe(`recordings/cam-cam6/2026-12-07/${at('2026-12-06T22:40:00')}-${at('2026-12-06T22:44:00')}.mp4`)
    expect(await files()).toEqual([])
  })

  it('đoạn mới nhất vừa được ghi thêm (dưới 1 phút) thì còn đang ghi, để lại', async () => {
    const files = await cameraWithSegments('cam7', ['2026-12-06T22:30:00', '2026-12-06T22:40:00'])
    const at = (utc: string) => Date.parse(`${utc}Z`)
    const now = jest.spyOn(Date, 'now').mockReturnValue(at('2026-12-06T22:44:30'))
    spansMock.mockResolvedValue([{ start: at('2026-12-06T22:30:00'), end: at('2026-12-06T22:44:00') }])
    try {
      expect(await archiveRecordings(root, 0)).toEqual({ archived: 1, outsideWindows: 0, lowDisk: 0 })
    } finally {
      now.mockRestore()
    }
    expect(await files()).toEqual([segmentName('2026-12-06T22:40:00')])
  })

  it('production mà kho là ổ local (phát không cần đăng nhập) thì không chuyển, đoạn nằm lại trên ổ', async () => {
    const saved = [process.env.NODE_ENV, process.env.STORAGE_DRIVER]
    Object.assign(process.env, { NODE_ENV: 'production', STORAGE_DRIVER: 'local' })
    const files = await cameraWithSegments('cam8', ['2026-12-06T22:30:00', '2026-12-06T22:40:00', '2026-12-06T22:50:00'])
    try {
      expect(await archiveRecordings(root, 0)).toEqual({ archived: 0, outsideWindows: 0, lowDisk: 0 })
    } finally {
      process.env.NODE_ENV = saved[0]
      if (saved[1] === undefined) delete process.env.STORAGE_DRIVER
      else process.env.STORAGE_DRIVER = saved[1]
    }
    expect(putFileMock).not.toHaveBeenCalled()
    expect(await files()).toHaveLength(3)
  })

  it('camera vừa gỡ: đoạn ghi trước lúc gỡ còn chờ trên ổ vẫn lên kho để xem lại, đoạn sau lúc gỡ thì xoá; gỡ quá 15 ngày thì không', async () => {
    // Gỡ lúc 06:00 VN; nút AI chưa tắt nên còn đẩy đoạn 06:10 trong khung sáng
    const files = await cameraWithSegments('cam-gone', ['2026-12-06T22:25:00', '2026-12-06T23:10:00', '2026-12-07T03:10:00'])
    const at = (utc: string) => Date.parse(`${utc}Z`)
    spansMock.mockResolvedValue([{ start: at('2026-12-06T22:25:00'), end: at('2026-12-06T23:20:00') }])
    await CameraNode.updateOne({ device_id: 'cam-gone' }, { decommissioned_at: new Date(at('2026-12-06T23:00:00')) })
    const result = await archiveRecordings(root, 0)
    expect(result.archived).toBe(1)
    // Chỉ đoạn 05:25 lên kho; đoạn 06:10 sau lúc gỡ bị xoá
    expect(uploadedKeys()).toHaveLength(1)
    expect(uploadedKeys()[0]).toMatch(new RegExp(`^recordings/cam-cam-gone/2026-12-07/${at('2026-12-06T22:25:00')}-`))
    expect(await files()).toEqual([segmentName('2026-12-07T03:10:00')])

    const old = await cameraWithSegments('cam-old', ['2026-12-06T22:25:00', '2026-12-07T03:10:00'])
    await CameraNode.updateOne({ device_id: 'cam-old' }, { decommissioned_at: new Date(Date.now() - 16 * 86_400_000) })
    putFileMock.mockClear()
    await archiveRecordings(root, 0)
    expect(await old()).toHaveLength(2)
    expect(putFileMock).not.toHaveBeenCalled()
  })

  it('camera không còn dùng thì chờ MediaMTX tự xoá', async () => {
    const files = await writeSegments('cam-removed', ['2026-12-07T03:00:00', '2026-12-07T03:10:00'])
    await archiveRecordings(root, 0)
    expect(await files()).toHaveLength(2)
    expect(putFileMock).not.toHaveBeenCalled()
  })

  it('kho lỗi lâu và ổ còn ít chỗ: xoá đoạn cũ nhất còn trên ổ của mọi camera, vẫn không đụng đoạn đang ghi', async () => {
    putFileMock.mockRejectedValue(new Error('ECONNRESET'))
    const first = await cameraWithSegments('cam3', ['2026-12-06T22:30:00', '2026-12-06T22:40:00'])
    const second = await cameraWithSegments('cam4', ['2026-12-06T22:35:00', '2026-12-06T22:45:00'])
    const result = await archiveRecordings(root, Number.MAX_SAFE_INTEGER)
    expect(result).toEqual({ archived: 0, outsideWindows: 0, lowDisk: 2 })
    expect(await first()).toEqual([segmentName('2026-12-06T22:40:00')])
    expect(await second()).toEqual([segmentName('2026-12-06T22:45:00')])
  })
})
