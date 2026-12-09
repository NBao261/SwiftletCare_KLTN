import { promises as fs } from 'fs'
import { getObject, getObjectHead, listKeys, putFile } from '@/config/minio.config'
import { remuxForBrowser } from '@/utils/mp4Faststart.util'
import { remuxStoredRecordings } from '@/scripts/migrate-recordings-faststart.script'

jest.mock('@/config/minio.config', () => ({
  getObject: jest.fn(), getObjectHead: jest.fn(), isLocalStorage: jest.fn(), listKeys: jest.fn(), putFile: jest.fn(),
}))
jest.mock('@/utils/mp4Faststart.util', () => ({
  ...jest.requireActual('@/utils/mp4Faststart.util'),
  remuxForBrowser: jest.fn(),
}))

const FRAGMENTED = Buffer.from('....ftyp....moov....mvex....')
const PLAIN = Buffer.from('....ftyp....moov....trak....')

describe('migrate:recordings-faststart', () => {
  it('chỉ tải cả file khi là fMP4; một đoạn lỗi không chặn các đoạn sau', async () => {
    jest.mocked(listKeys).mockResolvedValue(['recordings/a.mp4', 'recordings/b.mp4', 'recordings/c.mp4', 'recordings/note.txt'])
    jest.mocked(getObjectHead).mockImplementation(async key => (key === 'recordings/b.mp4' ? PLAIN : FRAGMENTED))
    jest.mocked(getObject).mockImplementation(async key => {
      if (key === 'recordings/a.mp4') throw new Error('NoSuchKey')
      return FRAGMENTED
    })
    jest.mocked(remuxForBrowser).mockImplementation(async input => {
      await fs.writeFile(`${input}.out`, 'y')
      return `${input}.out`
    })
    jest.mocked(putFile).mockResolvedValue()

    expect(await remuxStoredRecordings()).toEqual({ remuxed: 1, skipped: 1, failed: 1 })
    expect(jest.mocked(getObject).mock.calls.map(([key]) => key)).toEqual(['recordings/a.mp4', 'recordings/c.mp4'])
    expect(jest.mocked(putFile)).toHaveBeenCalledWith('recordings/c.mp4', expect.stringMatching(/\.out$/), 'video/mp4')
  })
})
