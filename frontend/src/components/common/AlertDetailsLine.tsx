import { t } from '@/i18n'
import { alertBreach, formatSensor } from '@/lib/helpers'
import { formatDateTime } from '@/lib/i18n'
import type { Alert } from '@/types'

// Tên chỉ số theo từ điển chung (src/i18n/en.ts); NH3, CO2 giữ nguyên
const METRIC_LABEL: Record<string, string> = {
  temperature: 'Nhiệt độ',
  humidity: 'Độ ẩm',
  light_lux: 'Ánh sáng',
  nh3_ppm: 'NH3',
  co2_ppm: 'CO2',
}

// Số đo: số nguyên giữ nguyên, số lẻ 1 chữ số (FE_Design 6.1)
const formatMeasure = (value: number, unit: string): string =>
  formatSensor(value, unit, Number.isInteger(value) ? 0 : 1)

// Cảm biến trên bus RS485, theo khoá firmware gửi (cùng khoá với màn Kiểm tra thiết bị)
const SENSOR_LABEL: Record<string, string> = {
  sound: 'Tiếng ồn', co2: 'CO2', nh3: 'NH3', light: 'Ánh sáng', temperature: 'Nhiệt độ', humidity: 'Độ ẩm',
}

// Cảm biến nào không trả lời; firmware cũ không gửi thì không hiện
function sensorText(alert: Alert): string | undefined {
  const sensors = alert.details?.sensors
  if ((alert.type !== 'SENSOR_FAULT' && alert.type !== 'RS485_BUS_FAILURE') || !sensors?.length) return undefined
  return t('Cảm biến không phản hồi: {{names}}', { names: sensors.map(key => t(SENSOR_LABEL[key] ?? key)).join(', ') })
}

// Tải mà bộ điều khiển đo dòng (shunt của board rev B2)
const LOAD_LABEL: Record<string, string> = { misting: 'Bơm phun sương', ventilation: 'Quạt' }

// Dòng đo của bơm, quạt khi chúng không chạy theo relay; thiếu số thì không hiện
function actuatorText(alert: Alert): string | undefined {
  const details = alert.details
  if (alert.type !== 'ACTUATOR_FAULT' || !details?.load || typeof details.current_a !== 'number') return undefined
  const load = t(LOAD_LABEL[details.load] ?? details.load)
  const current = formatSensor(details.current_a, 'A', 2)
  if (details.fault === 'CURRENT_WHILE_OFF') return t('{{load}} đang tắt nhưng vẫn có dòng {{current}}', { load, current })
  if (typeof details.normal_current_a !== 'number') return t('{{load}} đang bật nhưng dòng chỉ {{current}}', { load, current })
  return t('{{load}} đang bật nhưng dòng chỉ {{current}}, bình thường {{normal}}', {
    load, current, normal: formatSensor(details.normal_current_a, 'A', 2),
  })
}

// Dòng chi tiết cảnh báo: vượt ngưỡng, dòng điện của bơm hay quạt, hoặc lý do khởi động lại; không có chi tiết thì không hiện
export default function AlertDetailsLine({ alert }: { alert: Alert }) {
  const breach = alertBreach(alert)
  const resetReason = alert.details?.reset_reason
  const actuator = actuatorText(alert)
  const sensors = sensorText(alert)

  if (!breach && !resetReason && !actuator && !sensors) return null

  return (
    <p className="text-sm text-charcoal">
      {breach && (
        <>
          <span className="font-semibold">
            {t(breach.direction === 'below' ? '{{metric}} {{value}} · dưới ngưỡng {{limit}}' : '{{metric}} {{value}} · vượt ngưỡng trên {{limit}}', {
              metric: t(METRIC_LABEL[breach.metric] ?? breach.metric),
              value: formatMeasure(breach.value, breach.unit),
              limit: formatMeasure(breach.limit, breach.unit),
            })}
          </span>
          {breach.startedAt && (
            <span className="text-warmGray"> · {t('liên tục từ {{time}}', { time: formatDateTime(breach.startedAt) })}</span>
          )}
        </>
      )}
      {actuator && <span className="font-semibold">{actuator}</span>}
      {sensors && <span className="font-semibold">{sensors}</span>}
      {resetReason && <span className="font-semibold">{t('Lý do khởi động lại: {{reason}}', { reason: resetReason })}</span>}
    </p>
  )
}
