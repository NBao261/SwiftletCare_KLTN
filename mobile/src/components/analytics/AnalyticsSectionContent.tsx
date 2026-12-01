import { StyleSheet, View } from 'react-native'
import { BirdTab } from '@/components/analytics/BirdTab'
import { ControlTab } from '@/components/analytics/ControlTab'
import { CorrelationCard } from '@/components/analytics/CorrelationCard'
import { CurrentWeatherStrip } from '@/components/analytics/CurrentWeatherStrip'
import { EnergyCard } from '@/components/analytics/EnergyCard'
import { EnvTrendCard } from '@/components/analytics/EnvTrendCard'
import { ForecastSection } from '@/components/analytics/ForecastSection'
import { HarvestTab } from '@/components/analytics/HarvestTab'
import { HouseComparisonTab } from '@/components/analytics/HouseComparisonTab'
import { OverrideHistoryCard } from '@/components/analytics/OverrideHistoryCard'
import { RangePickerButton } from '@/components/analytics/RangePickerButton'
import { ReportsSection } from '@/components/analytics/ReportsSection'
import { SuggestionCard } from '@/components/analytics/SuggestionCard'
import { VerdictStatsTab } from '@/components/analytics/VerdictStatsTab'
import { ZoneCompareSection } from '@/components/analytics/ZoneCompareSection'
import { EmptyState } from '@/components/ui/empty-state'
import { Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { getRangeDays } from '@/utils/analytics.utils'
import { t } from '@/utils/i18n.utils'

// Mục theo nhà hoặc farm, không cần Zone
const HOUSE_SECTIONS = new Set(['birds', 'reports', 'verdicts', 'energy', 'houses', 'harvest'])

interface AnalyticsSectionContentProps {
  scope: AnalyticsScope
  // Ngày hôm nay giờ Việt Nam (YYYY-MM-DD)
  today: string
  // Chạm một nhà ở So sánh nhà: chọn nhà đó và mở mục Theo thời gian
  onOpenHouse: (houseId: string) => void
}

// Nội dung của mục đang mở: đúng một khối (khoảng thời gian là nút ở góc tiêu đề của khối). Nhóm Môi trường có dải trời
// ngoài nhà ở đầu như web, làm bối cảnh cho mọi mục của nhóm
export function AnalyticsSectionContent({ scope, today, onOpenHouse }: AnalyticsSectionContentProps) {
  const zone = scope.focusZone
  const house = scope.house

  const renderSection = () => {
    if (!HOUSE_SECTIONS.has(scope.tab) && !zone) return <EmptyState message={t('Nhà chưa có khu vực')} />
    switch (scope.tab) {
      case 'env':
        return zone ? <EnvTrendCard scope={scope} zone={zone} /> : null
      case 'compare':
        return <ZoneCompareSection scope={scope} />
      case 'forecast':
        return zone ? <ForecastSection zoneId={zone._id} thresholds={zone.thresholds} /> : null
      case 'correlation':
        return scope.zones.length > 0 ? (
          <CorrelationCard
            zones={scope.zones}
            days={getRangeDays(scope.range)}
            headerAction={<RangePickerButton scope={scope} />}
          />
        ) : null
      case 'birds':
        return <BirdTab scope={scope} today={today} />
      case 'verdicts':
        return <VerdictStatsTab scope={scope} />
      case 'reports':
        return <ReportsSection scope={scope} />
      case 'control':
        return <ControlTab scope={scope} />
      // Gợi ý hệ số: backend chỉ cho chủ trại và chuyên gia (mục đã ẩn với role khác)
      case 'tuning':
        return zone ? <SuggestionCard zoneId={zone._id} zoneName={zone.name} farm={scope.farm} /> : null
      case 'energy':
        return house ? <EnergyCard houseId={house._id} houseName={house.name} /> : null
      case 'overrides':
        return zone ? <OverrideHistoryCard zoneId={zone._id} /> : null
      case 'houses':
        return <HouseComparisonTab scope={scope} onOpenHouse={onOpenHouse} />
      case 'harvest':
        return (
          <HarvestTab
            farmId={scope.farm?._id ?? ''}
            house={scope.house}
            zoneIds={scope.zones.map(zone => zone._id)}
            today={today}
          />
        )
    }
  }

  return (
    <View style={styles.stack}>
      {scope.group === 'env' && house && <CurrentWeatherStrip houseId={house._id} />}
      {renderSection()}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.md },
})
