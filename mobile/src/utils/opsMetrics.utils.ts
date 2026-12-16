import type { OpsMetrics } from '@/types'
import { t } from '@/utils/i18n.utils'
import { formatDecimal, formatPercentValue } from '@/utils/number.utils'

// Số liệu xử lý sự cố tính trên 30 ngày gần nhất, như thẻ Xử lý sự cố của web
export const OPS_METRICS_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000
const NO_VALUE = '_'

// Một ô của thẻ, cùng dạng ô của StatStrip
export interface OpsMetricItem {
  label: string
  value: string
  unit?: string
  sub?: string
}

// Khoảng [from, to) của 30 ngày tính tới mốc now (ISO), giữ cố định từ lúc mở màn như web
export function getOpsMetricsRange(now: number): { from: string; to: string } {
  return { from: new Date(now - OPS_METRICS_DAYS * DAY_MS).toISOString(), to: new Date(now).toISOString() }
}

// Số phút 1 chữ số lẻ kèm đơn vị; không có mẫu thì "_" không đơn vị
function formatMinutes(value: number | null): Pick<OpsMetricItem, 'value' | 'unit'> {
  return value === null ? { value: NO_VALUE } : { value: formatDecimal(value, 1), unit: t('phút') }
}

// Bốn ô của thẻ (OPS-FR-009, BR-40): MTTA kèm tỷ lệ xác nhận trong mục tiêu, MTTR, bảo trì đúng hạn, phiếu chưa đóng.
// openWorkOrders undefined là chưa đếm được, hiện "_"
export function buildOpsMetricItems(metrics: OpsMetrics, openWorkOrders: number | undefined): OpsMetricItem[] {
  const { overall } = metrics
  const alertsText = t('{count} cảnh báo', { count: formatDecimal(overall.alerts, 0) })
  return [
    {
      label: t('Thời gian xác nhận trung bình'),
      ...formatMinutes(overall.mtta_min),
      sub:
        overall.acknowledged_within_target_pct === null
          ? alertsText
          : t('{percent} xác nhận trong {target} phút', {
              percent: formatPercentValue(overall.acknowledged_within_target_pct, 0),
              target: formatDecimal(metrics.target_ack_min, 0),
            }),
    },
    { label: t('Thời gian xử lý trung bình'), ...formatMinutes(overall.mttr_min), sub: alertsText },
    {
      label: t('Bảo trì đúng hạn'),
      value: metrics.on_time_maintenance_rate === null ? NO_VALUE : formatPercentValue(metrics.on_time_maintenance_rate, 0),
      sub: metrics.on_time_maintenance_rate === null ? t('Chưa có phiếu bảo trì nào tới hạn') : undefined,
    },
    {
      label: t('Phiếu công việc chưa đóng'),
      value: openWorkOrders === undefined ? NO_VALUE : formatDecimal(openWorkOrders, 0),
    },
  ]
}
