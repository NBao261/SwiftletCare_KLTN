import cron from 'node-cron'
import {
  closeSettledInstallationPlans, openWorkOrdersForLongBreaches, openWorkOrdersForOutages, verifyInstallationWorkOrders, verifyWorkOrders,
} from '@/services/workOrder.service'
import logger from '@/utils/logger.util'
import { emitDataChanged } from '@/socket/dataChanged.util'

// Giây 15 để lệch các job khác
const CRON_EXPRESSION = '15 * * * * *'

export function startRecoveryCheckJob(): void {
  cron.schedule(CRON_EXPRESSION, () => {
    verifyWorkOrders()
      .then(({ verified, selfRecovered, escalated }) => {
        if (verified + selfRecovered + escalated > 0) {
          logger.info('Kiểm phục hồi Work Order (BR-41)', { verified, selfRecovered, escalated })
          emitDataChanged('work-orders')
        }
      })
      .catch((err: Error) => logger.error('verifyWorkOrders failed', { err }))
    openWorkOrdersForOutages()
      .then(count => {
        if (count > 0) { logger.info(`Mở ${count} Work Order cho thiết bị mất kết nối quá 30 phút (BR-39)`); emitDataChanged('work-orders') }
      })
      .catch((err: Error) => logger.error('openWorkOrdersForOutages failed', { err }))
    openWorkOrdersForLongBreaches()
      .then(count => {
        if (count > 0) { logger.info(`Mở ${count} Work Order cho vi phạm ngưỡng quá 60 phút (BR-39)`); emitDataChanged('work-orders') }
      })
      .catch((err: Error) => logger.error('openWorkOrdersForLongBreaches failed', { err }))
    verifyInstallationWorkOrders()
      .then(count => {
        if (count > 0) { logger.info(`${count} phiếu lắp đặt đủ dữ liệu, chờ Chủ nhà yến duyệt`); emitDataChanged('work-orders') }
      })
      .catch((err: Error) => logger.error('verifyInstallationWorkOrders failed', { err }))
    closeSettledInstallationPlans()
      .then(count => {
        if (count > 0) { logger.info(`Đóng ${count} kế hoạch lắp đặt có thiết bị đã gỡ khỏi nhà`); emitDataChanged('installation-plans') }
      })
      .catch((err: Error) => logger.error('closeSettledInstallationPlans failed', { err }))
  })
}
