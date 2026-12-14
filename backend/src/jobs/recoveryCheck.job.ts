import cron from 'node-cron'
import {
  closeSettledInstallationPlans, openWorkOrdersForLongBreaches, openWorkOrdersForOutages, verifyInstallationWorkOrders, verifyWorkOrders,
} from '@/services/workOrder.service'
import logger from '@/utils/logger.util'
import { emitDataChanged } from '@/socket/dataChanged.util'

// Giây 15 để lệch các job khác
const CRON_EXPRESSION = '15 * * * * *'
// Work Order sửa chữa (BR-41) và phiếu lắp đặt (BR-47) sang chờ duyệt không quá 60 s sau khi đủ thời gian phục hồi
// (NFR-15 b). Chạy mỗi phút cộng nhịp lưu telemetry 10 s thì trễ tới ~70 s (đo trên staging 15/12/2026: P95 66,5 s).
// Lệch 5 s với job leo thang
export const VERIFY_CRON = '5,20,35,50 * * * * *'

let verifying = false

// Lượt trước chưa xong thì bỏ nhịp này, không chạy chồng
export function runVerification(): Promise<void> | undefined {
  if (verifying) return undefined
  verifying = true
  const repairs = verifyWorkOrders()
    .then(({ verified, selfRecovered, escalated }) => {
      if (verified + selfRecovered + escalated > 0) {
        logger.info('Kiểm phục hồi Work Order (BR-41)', { verified, selfRecovered, escalated })
        emitDataChanged('work-orders')
      }
    })
    .catch((err: Error) => { logger.error('verifyWorkOrders failed', { err }) })
  const installations = verifyInstallationWorkOrders()
    .then(count => {
      if (count > 0) { logger.info(`${count} phiếu lắp đặt đủ dữ liệu, chờ Chủ nhà yến duyệt`); emitDataChanged('work-orders') }
    })
    .catch((err: Error) => { logger.error('verifyInstallationWorkOrders failed', { err }) })
  return Promise.all([repairs, installations]).then(() => undefined).finally(() => { verifying = false })
}

export function startRecoveryCheckJob(): void {
  cron.schedule(VERIFY_CRON, () => { void runVerification() })
  cron.schedule(CRON_EXPRESSION, () => {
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
    closeSettledInstallationPlans()
      .then(count => {
        if (count > 0) { logger.info(`Đóng ${count} kế hoạch lắp đặt có thiết bị đã gỡ khỏi nhà`); emitDataChanged('installation-plans') }
      })
      .catch((err: Error) => logger.error('closeSettledInstallationPlans failed', { err }))
  })
}
