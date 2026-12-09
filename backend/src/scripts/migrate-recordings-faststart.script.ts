// Bản ghi phiên đếm đã lên kho ở dạng fMP4 (trước khi job đóng gói lại) → MP4 thường, mục lục ở đầu, ghi đè đúng key.
// Bỏ qua file đã là MP4 thường nên chạy lại an toàn. Cần ffmpeg (có trong image backend).
// Ghi đè làm luật vòng đời của kho tính lại 16 ngày từ lúc chạy: chạy một lần ngay sau khi deploy;
// trang xem lại vẫn chỉ liệt kê 15 ngày gần nhất
import 'dotenv/config'
import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import { getObject, getObjectHead, isLocalStorage, listKeys, putFile } from '@/config/minio.config'
import { isFragmentedMp4, remuxForBrowser } from '@/utils/mp4Faststart.util'
import logger from '@/utils/logger.util'

// Hộp moov của fMP4 nằm trong vài KB đầu
const HEAD_BYTES = 64 * 1024

async function remuxStoredRecording(key: string): Promise<void> {
  const input = path.join(os.tmpdir(), `stored-${process.pid}-${path.basename(key)}`)
  await fs.writeFile(input, await getObject(key))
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
}

export async function remuxStoredRecordings(): Promise<{ remuxed: number; skipped: number; failed: number }> {
  const keys = (await listKeys('recordings/')).filter(key => key.endsWith('.mp4'))
  let remuxed = 0
  let skipped = 0
  let failed = 0
  for (const key of keys) {
    // Một đoạn hỏng hay bị kho xoá giữa chừng không chặn các đoạn sau
    try {
      if (!isFragmentedMp4(await getObjectHead(key, HEAD_BYTES))) {
        skipped++
        continue
      }
      await remuxStoredRecording(key)
      remuxed++
      logger.info(`[migrate] recordings-faststart: ${key}`)
    } catch (err) {
      failed++
      logger.warn(`[migrate] recordings-faststart: bỏ qua ${key}`, { err })
    }
  }
  return { remuxed, skipped, failed }
}

if (require.main === module) {
  // Bản ghi chỉ lên kho S3/R2 (ổ local trong production không được phép); listKeys của ổ local không đọc thư mục con
  if (isLocalStorage()) {
    logger.info('[migrate] recordings-faststart: STORAGE_DRIVER=local, không có gì để đóng gói lại')
    process.exit(0)
  }
  remuxStoredRecordings()
    .then(({ remuxed, skipped, failed }) =>
      logger.info(`[migrate] recordings-faststart: đóng gói lại ${remuxed}, bỏ qua ${skipped}, lỗi ${failed}`))
    .catch((err: Error) => {
      logger.error('[migrate] Failed', { err })
      process.exit(1)
    })
}
