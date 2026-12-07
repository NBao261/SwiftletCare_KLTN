// Dọn ghi hình phiên đếm: bỏ đoạn ngoài khung giờ đếm, giữ ổ còn chỗ
import cron from 'node-cron'
import { cleanRecordings } from '@/services/sessionRecording.service'
import logger from '@/utils/logger.util'

// Đoạn ghi dài 10 phút: dọn theo cùng nhịp nên ngoài khung chỉ còn tối đa 2 đoạn
const CRON_EXPRESSION = '0 */10 * * * *'

export function startSessionRecordingJob(): void {
  const root = process.env.RECORDINGS_DIR
  if (!root) {
    logger.info('Session recording clean-up off (RECORDINGS_DIR empty)')
    return
  }
  cron.schedule(CRON_EXPRESSION, () => {
    cleanRecordings(root)
      .then(({ outsideWindows, lowDisk }) => {
        if (outsideWindows || lowDisk) logger.info(`Recordings removed: ${outsideWindows} outside the session windows, ${lowDisk} for disk space (VISION-FR-021)`)
      })
      .catch((err: Error) => logger.error('sessionRecording.job failed', { err }))
  })
  logger.info(`Session recording clean-up scheduled every 10 min in ${root}`)
}
