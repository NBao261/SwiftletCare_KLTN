// Bản ghi phiên đếm đã lên kho ở dạng fMP4 (trước khi job đóng gói lại) → MP4 thường, mục lục ở đầu, ghi đè đúng key.
// Bỏ qua file đã là MP4 thường nên chạy lại an toàn. Cần ffmpeg (có trong image backend)
import 'dotenv/config'
import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import { getObject, listKeys, putFile } from '@/config/minio.config'
import { isFragmentedMp4, remuxForBrowser } from '@/utils/mp4Faststart.util'
import logger from '@/utils/logger.util'

// Hộp moov của fMP4 nằm trong vài KB đầu
const HEAD_BYTES = 64 * 1024

async function remuxStoredRecordings(): Promise<{ remuxed: number; skipped: number }> {
  const keys = (await listKeys('recordings/')).filter(key => key.endsWith('.mp4'))
  let remuxed = 0
  let skipped = 0
  for (const key of keys) {
    const body = await getObject(key)
    if (!isFragmentedMp4(body.subarray(0, HEAD_BYTES))) {
      skipped++
      continue
    }
    const input = path.join(os.tmpdir(), `stored-${process.pid}-${path.basename(key)}`)
    await fs.writeFile(input, body)
    try {
      const output = await remuxForBrowser(input)
      try {
        await putFile(key, output, 'video/mp4')
      } finally {
        await fs.rm(output, { force: true })
      }
    } finally {
      await fs.rm(input, { force: true })
    }
    remuxed++
    logger.info(`[migrate] recordings-faststart: ${key}`)
  }
  return { remuxed, skipped }
}

if (require.main === module) {
  remuxStoredRecordings()
    .then(({ remuxed, skipped }) => logger.info(`[migrate] recordings-faststart: đóng gói lại ${remuxed}, bỏ qua ${skipped}`))
    .catch((err: Error) => {
      logger.error('[migrate] Failed', { err })
      process.exit(1)
    })
}
