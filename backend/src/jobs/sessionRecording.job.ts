// Ghi hình phiên đếm: chuyển đoạn trong khung giờ đếm lên kho file, bỏ đoạn ngoài khung, giữ ổ còn chỗ
import cron from 'node-cron'
import { archiveRecordings } from '@/services/sessionRecording.service'
import logger from '@/utils/logger.util'

// Đoạn ghi dài 10 phút: chạy theo cùng nhịp nên trên ổ chỉ còn tối đa 2 đoạn
const CRON_EXPRESSION = '0 */10 * * * *'

export function startSessionRecordingJob(): void {
  const root = process.env.RECORDINGS_DIR
  if (!root) {
    logger.info('Session recording archive off (RECORDINGS_DIR empty)')
    return
  }
  // Lần đầu hay mạng chậm, tải lên có thể quá 10 phút: lần sau chờ, không tải cùng đoạn hai lần
  let running = false
  cron.schedule(CRON_EXPRESSION, () => {
    if (running) return
    running = true
    archiveRecordings(root)
      .then(({ archived, outsideWindows, lowDisk }) => {
        if (archived || outsideWindows || lowDisk) {
          logger.info(`Recordings: ${archived} moved to storage, ${outsideWindows} removed outside the session windows, ${lowDisk} removed for disk space (VISION-FR-021)`)
        }
      })
      .catch((err: Error) => logger.error('sessionRecording.job failed', { err }))
      .finally(() => { running = false })
  })
  logger.info(`Session recording archive scheduled every 10 min from ${root}`)
}
