import cron from 'node-cron'
import { runFalseAlertReview, runSwitchingReview } from '@/services/switchingReview.service'
import logger from '@/utils/logger.util'
import { emitDataChanged } from '@/socket/dataChanged.util'

// Sau nửa đêm để có đủ một ngày relayevents; lệch các job đầu ngày khác
const CRON_EXPRESSION = '0 20 0 * * *'

export function startSwitchingReviewJob(): void {
  cron.schedule(CRON_EXPRESSION, () => {
    runSwitchingReview()
      .then(({ reviewed, proposed }) => {
        logger.info(`Rà soát đóng cắt ${reviewed} Zone, mở ${proposed} đề xuất (ANALYTICS-FR-019)`)
        if (proposed > 0) emitDataChanged('reviews')
      })
      .catch((err: Error) => logger.error('runSwitchingReview failed', { err }))
      .then(() => runFalseAlertReview())
      .then(count => { if (count && count > 0) { logger.info(`Mở ${count} đề xuất vì cảnh báo giả (EXPERT-FR-023)`); emitDataChanged('reviews') } })
      .catch((err: Error) => logger.error('runFalseAlertReview failed', { err }))
  }, { timezone: 'Asia/Ho_Chi_Minh' })
  logger.info('Switching review job scheduled (daily 00:20 Asia/Ho_Chi_Minh)')
}
