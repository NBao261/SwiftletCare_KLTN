import { execFileSync } from 'child_process'
import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import { isFragmentedMp4, remuxForBrowser } from '@/utils/mp4Faststart.util'

// Máy không có ffmpeg (CI tối giản) thì bỏ qua phần chạy thật
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()
const withFfmpeg = hasFfmpeg ? it : it.skip

describe('mp4Faststart', () => {
  let dir: string
  beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'faststart-')) })
  afterEach(() => fs.rm(dir, { recursive: true, force: true }))

  withFfmpeg('đóng gói lại fMP4 như MediaMTX ghi thành MP4 thường, không còn mảnh moof', async () => {
    const fragmented = path.join(dir, 'segment.mp4')
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=25:duration=4', '-c:v', 'libx264', '-g', '25',
      '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '1000000', fragmented])
    expect(isFragmentedMp4(await fs.readFile(fragmented))).toBe(true)

    const output = await remuxForBrowser(fragmented)
    try {
      const head = await fs.readFile(output)
      expect(isFragmentedMp4(head)).toBe(false)
      // Mục lục (moov) đứng trước dữ liệu hình (mdat): trình duyệt tua bằng 1–2 request
      expect(head.indexOf('moov')).toBeLessThan(head.indexOf('mdat'))
    } finally {
      await fs.rm(output, { force: true })
    }
  })

  withFfmpeg('file không phải video thì báo lỗi và không để lại file tạm', async () => {
    const broken = path.join(dir, 'broken.mp4')
    await fs.writeFile(broken, 'not a video')
    const before = await fs.readdir(os.tmpdir())
    await expect(remuxForBrowser(broken)).rejects.toThrow()
    const left = (await fs.readdir(os.tmpdir())).filter(name => name.startsWith('faststart-') && name.endsWith('broken.mp4') && !before.includes(name))
    expect(left).toEqual([])
  })

  it('nhận ra fMP4 qua hộp moof hoặc mvex', () => {
    expect(isFragmentedMp4(Buffer.from('....ftyp....moov....mvex....'))).toBe(true)
    expect(isFragmentedMp4(Buffer.from('....ftyp....moov....trak....mdat'))).toBe(false)
  })
})
