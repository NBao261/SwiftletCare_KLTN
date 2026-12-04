import { CloudSunIcon } from 'phosphor-react-native'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SettingsList, SettingsListRow } from '@/components/farm/settings/SettingsListRow'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useWeatherRules } from '@/hooks/farm/useWeatherRules'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House, WeatherRule, WeatherRulesView } from '@/types'
import { formatDateTime, formatVietnamTime } from '@/utils/date.utils'
import { getWeatherMetricLabel } from '@/utils/label.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 72

interface TechnicianWeatherRulesSectionProps {
  house: House
  editor: SectionEditor
}

// Điều kiện của luật: "Nhiệt độ cao nhất dự báo ≥ 33 °C"
function formatCondition(rule: WeatherRule): string {
  const { label, unit } = getWeatherMetricLabel(rule.metric)
  return `${label} ≥ ${formatStoredNumber(rule.min)} ${unit}`
}

// Số dự báo đã khớp luật ở lần bù gần nhất, như web: "Dự báo: nhiệt 34 °C · ẩm 80 % · mưa 2 mm"; số nào thiếu thì bỏ, thiếu cả thì null
function getForecastText(forecast: NonNullable<WeatherRulesView['last_compensation']>['forecast']): string | null {
  const parts = [
    forecast.temperature_max !== null ? t('nhiệt {value} °C', { value: formatStoredNumber(forecast.temperature_max) }) : null,
    forecast.humidity_max !== null ? t('ẩm {value} %', { value: formatStoredNumber(forecast.humidity_max) }) : null,
    forecast.rain_mm !== null ? t('mưa {value} mm', { value: formatStoredNumber(forecast.rain_mm) }) : null,
  ].filter(Boolean)
  return parts.length > 0 ? t('Dự báo: {parts}', { parts: parts.join(' · ') }) : null
}

// Mức bù của luật: "Bù +5 % · 30 phút"
function formatOffset(rule: WeatherRule): string {
  const sign = rule.offset_pct > 0 ? '+' : ''
  return t('Bù {offset} % · {minutes} phút', {
    offset: `${sign}${formatStoredNumber(rule.offset_pct)}`,
    minutes: rule.duration_min,
  })
}

// Danh sách luật, chỉ xem
function RuleList({ rules }: { rules: WeatherRule[] }) {
  return (
    <SettingsList isEmpty={rules.length === 0} emptyText={t('Chưa có luật nào')}>
      {rules.map((rule, index) => (
        <SettingsListRow
          key={rule._id ?? `new-${index}`}
          title={formatCondition(rule)}
          trailing={rule.active ? t('Bật') : t('Tắt')}
          isTrailingMuted={!rule.active}
          caption={formatOffset(rule)}
          hasDivider={index > 0}
        />
      ))}
    </SettingsList>
  )
}

// Bản riêng của kỹ thuật viên, chỉ xem, thay WeatherRulesSection (04/12/2026, review PR: mỗi role một màn riêng): mục "Bù phun sương
// theo thời tiết" của nhà (ENV-FR-030, BR-38) — luật đang chạy, lần bù gần nhất kèm số dự báo, đề xuất đang chờ chuyên gia duyệt.
// Chuyên gia đặt luật, chủ trại đặt hoặc đề xuất (BR-22 nhóm B) ở màn của họ; kỹ thuật viên của nhà chỉ xem
export function TechnicianWeatherRulesSection({ house, editor }: TechnicianWeatherRulesSectionProps) {
  const palette = usePalette()
  const rulesQuery = useWeatherRules(house._id)
  const id = getSettingsSectionId('weather')

  if (rulesQuery.isLoading) return <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} />
  if (rulesQuery.isError || !rulesQuery.data) {
    return (
      <EmptyState
        message={t('Không tải được luật bù thời tiết')}
        actionLabel={t('Thử lại')}
        onAction={() => rulesQuery.refetch()}
      />
    )
  }
  const view = rulesQuery.data
  const last = view.last_compensation
  const rulesSummary = view.rules.length > 0 ? t('{count} luật', { count: view.rules.length }) : t('Chưa có luật nào')
  const forecastText = last ? getForecastText(last.forecast) : null

  return (
    <SettingsSection
      icon={CloudSunIcon}
      title={t('Bù phun sương theo thời tiết')}
      subtitle={view.proposal ? `${rulesSummary} · ${t('có đề xuất chờ duyệt')}` : rulesSummary}
      scopeLabel={t('Nhà')}
      isExpanded={editor.isExpanded(id)}
      onToggle={() => editor.toggle(id)}
      isEditing={false}
    >
      <RuleList rules={view.rules} />
      <Text variant="small" color={palette.textSecondary}>
        {last
          ? t('Lần bù gần nhất: {offset} % lúc {sent}, hết hạn {expires}', {
              offset: `${last.offset_pct > 0 ? '+' : ''}${formatStoredNumber(last.offset_pct)}`,
              sent: formatVietnamTime(last.sent_at),
              expires: formatVietnamTime(last.expires_at),
            })
          : t('Chưa bù lần nào')}
      </Text>
      {forecastText && (
        <Text variant="small" color={palette.textSecondary}>
          {forecastText}
        </Text>
      )}
      {view.proposal && (
        <>
          <Text variant="small" weight="semiBold">
            {t('Đề xuất chờ chuyên gia duyệt · gửi {time}', { time: formatDateTime(view.proposal.proposed_at) })}
          </Text>
          <RuleList rules={view.proposal.rules} />
        </>
      )}
      <Text variant="small" color={palette.textSecondary}>
        {t('Bạn chỉ xem mục này')}
      </Text>
    </SettingsSection>
  )
}
