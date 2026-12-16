import { DropIcon, SpeakerHighIcon, WindIcon } from '@phosphor-icons/react'
import { Badge, Card, RadialGauge } from '@/components/ui'
import { useTranslation } from '@/hooks/common/useTranslation'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { NO_VALUE } from '@/constants/display'
import { cn } from '@/lib/cn'
import type { DashboardRelayStates } from '@/components/features/farm-owner/dashboard/dashboardMetrics'
import type { ControlMode, ControlOutput } from '@/types'

// 3 relay: phun sương, quạt, loa (không có relay sưởi)
const RELAY_ITEMS = [
  { key: 'misting', labelKey: 'relay.misting', icon: DropIcon },
  { key: 'ventilation', labelKey: 'relay.ventilation', icon: WindIcon },
  { key: 'speaker', labelKey: 'relay.speaker', icon: SpeakerHighIcon },
] as const

type RelayItem = (typeof RELAY_ITEMS)[number]
type RelayTone = 'unknown' | 'anomaly' | 'on' | 'off'

const GAUGE_CLASS: Record<RelayTone, string> = {
  unknown: 'stroke-warmGray/20',
  anomaly: 'stroke-climateOrange',
  on: 'stroke-success',
  off: 'stroke-warmGray/25',
}

const ICON_CLASS: Record<RelayTone, string> = {
  unknown: 'text-warmGray',
  anomaly: 'text-climateOrange',
  on: 'text-success',
  off: 'text-warmGray',
}

interface ControlSubsystemPanelProps {
  zoneName?: string
  relayStates?: DashboardRelayStates
  controlMode?: ControlMode
  controlOutput?: ControlOutput
  tooHot?: boolean
  // Có giá trị khi bộ điều khiển mất kết nối: mốc số đo cuối, rơ-le hiện trạng thái cuối và làm mờ
  staleSince?: string
}

// Trạng thái 3 relay của Zone, chỉ xem; phun sương/quạt hiện % công suất logic mờ khi có telemetry live
export default function ControlSubsystemPanel({ zoneName, relayStates, controlMode, controlOutput, tooHot, staleSince }: ControlSubsystemPanelProps) {
  const { t, ago, dateTime } = useTranslation(dashboardDict)
  const isStale = staleSince !== undefined

  return (
    <Card size="lg" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-h2 text-charcoal">{t('control.title')}</h2>
          <p className="mt-1 text-sm text-warmGray">
            {zoneName ? t('control.subtitleZone', { zone: zoneName }) : t('control.subtitle')}
          </p>
          {isStale && (
            <p className="mt-1 text-small font-medium text-climateOrange">{t('control.offline', { time: dateTime(staleSince), ago: ago(staleSince) })}</p>
          )}
        </div>
        {isStale && <Badge tone="neutral">{t('deviceStatus.OFFLINE')}</Badge>}
        {!isStale && controlMode && (
          <Badge tone={controlMode === 'AUTO' ? 'info' : 'warning'}>
            {t(controlMode === 'AUTO' ? 'scada.modeAuto' : 'scada.modeManual')}
          </Badge>
        )}
      </div>

      {/* Luôn 3 ô một hàng; dưới lg mỗi ô dựng dọc cho vừa màn hẹp */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {RELAY_ITEMS.map(item => (
          <RelayTile
            key={item.key}
            item={item}
            relayStates={relayStates}
            fuzzyPercent={item.key === 'misting' || item.key === 'ventilation' ? controlOutput?.[item.key] : undefined}
            isAnomaly={!isStale && item.key === 'ventilation' && !!tooHot}
            isStale={isStale}
          />
        ))}
      </div>
    </Card>
  )
}

interface RelayTileProps {
  item: RelayItem
  relayStates?: DashboardRelayStates
  fuzzyPercent?: number
  isAnomaly: boolean
  isStale: boolean
}

// 1 ô relay: dưới lg vòng ở trên, chữ căn giữa; từ lg vòng bên trái, chữ bên phải; từ xl (cột hẹp cạnh Thời tiết) vòng ở trên, chữ căn trái
function RelayTile({ item, relayStates, fuzzyPercent, isAnomaly, isStale }: RelayTileProps) {
  const { t } = useTranslation(dashboardDict)
  const Icon = item.icon
  // Relay thiếu trong dữ liệu thì xem như chưa có dữ liệu, không báo TẮT sai
  const hasData = relayStates?.[item.key] !== undefined
  const isOn = relayStates?.[item.key] ?? false
  const hasFuzzy = hasData && fuzzyPercent !== undefined

  let tone: RelayTone = 'unknown'
  // Trạng thái cuối khi mất kết nối: vẫn ghi BẬT/TẮT nhưng vòng xám, không xanh như đang chạy
  if (hasData) tone = isAnomaly ? 'anomaly' : isOn && !isStale ? 'on' : 'off'

  let gaugePercent = 0
  if (hasFuzzy) gaugePercent = fuzzyPercent
  else if (isOn) gaugePercent = 100

  let stateText: string = NO_VALUE
  if (hasData) stateText = isOn ? t('relay.on') : t('relay.off')

  let footer = ''
  if (isAnomaly) footer = t('control.tooHot')
  else if (hasFuzzy) footer = t('control.output', { percent: fuzzyPercent })

  return (
    <div className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-warmGray/15 p-2 text-center sm:p-3 lg:flex-row lg:gap-4 lg:p-4 lg:text-left xl:flex-col xl:items-start xl:gap-3">
      <RadialGauge percent={gaugePercent} size={56} strokeWidth={6} trackClassName="stroke-warmGray/10" className={GAUGE_CLASS[tone]}>
        <Icon width={20} height={20} className={ICON_CLASS[tone]} />
      </RadialGauge>
      {/* Chữ in hoa có dấu (TẮT, BẬT) cần khoảng trên để dấu không chạm nhãn */}
      <div className="flex w-full min-w-0 flex-col gap-1 lg:w-auto xl:w-full">
        {/* Nhãn dài (EN "Attraction sound system") xuống dòng, không cắt "…" */}
        <p className="label-caption break-words">{t(item.labelKey)}</p>
        <p className={cn('text-lg font-extrabold leading-snug lg:text-xl', hasData && !isStale ? 'text-charcoal' : 'text-warmGray')}>{stateText}</p>
        {footer && <p className={cn('text-small font-medium', isAnomaly ? 'text-climateOrange' : 'text-warmGray')}>{footer}</p>}
      </div>
    </div>
  )
}
