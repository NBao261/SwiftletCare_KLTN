import { ChoiceChips, type ChoiceOption } from '@/components/analytics/ChoiceChips'
import type { ExpertAnalyticsScope } from '@/hooks/analytics/useExpertAnalyticsScope'
import type { AnalyticsRange } from '@/types'
import { BIRD_SPANS, getBirdSpan, getBirdSpanSelection, type BirdSpan } from '@/utils/birdSpan.utils'
import { t } from '@/utils/i18n.utils'

const BIRD_SPAN_LABELS: Record<BirdSpan, string> = { '7d': '7 ngày', '30d': '30 ngày', '12w': '12 tuần', '12m': '12 tháng' }

// Tab không dùng khoảng thời gian: Sản lượng gộp theo tháng / quý / năm, Báo cáo theo tuần
const TABS_WITHOUT_RANGE = new Set(['harvest', 'verdicts'])

function getRangeOptions(isEnvironment: boolean): ChoiceOption<AnalyticsRange>[] {
  const common: ChoiceOption<AnalyticsRange>[] = [
    { id: '24h', label: t('24 giờ') },
    { id: '7d', label: t('7 ngày') },
    { id: '30d', label: t('30 ngày') },
  ]
  // 1 giờ, 6 giờ chỉ ở tab Môi trường (ANALYTICS-FR-001)
  return isEnvironment ? [{ id: '1h', label: t('1 giờ') }, { id: '6h', label: t('6 giờ') }, ...common] : common
}

interface AnalyticsRangeChipsProps {
  scope: ExpertAnalyticsScope
}

// Chip khoảng thời gian ngay dưới hàng tab nội bộ, dính cùng hàng tab khi cuộn — đi với nội dung tab đang mở
// (ô KPI cũng tính theo khoảng này); ẩn ở tab không dùng khoảng thời gian
export function AnalyticsRangeChips({ scope }: AnalyticsRangeChipsProps) {
  if (TABS_WITHOUT_RANGE.has(scope.tab)) return null
  // Đàn chim: một hàng vừa là khoảng vừa là cách gộp (thay hàng Ngày / Tuần / Tháng trong biểu đồ)
  if (scope.tab === 'birds') {
    return (
      <ChoiceChips
        isFullBleed
        options={BIRD_SPANS.map(span => ({ id: span, label: t(BIRD_SPAN_LABELS[span]) }))}
        selectedId={getBirdSpan(scope.range, scope.birdPeriod)}
        onSelect={span => {
          const selection = getBirdSpanSelection(span)
          scope.selectBirdPeriod(selection.period)
          if (selection.range) scope.selectRange(selection.range)
        }}
        accessibilityLabel={t('Chọn khoảng thời gian')}
      />
    )
  }
  const isEnvironment = scope.tab === 'env'

  return (
    <ChoiceChips
      isFullBleed
      options={getRangeOptions(isEnvironment)}
      selectedId={isEnvironment ? scope.storedRange : scope.range}
      onSelect={scope.selectRange}
      accessibilityLabel={t('Chọn khoảng thời gian')}
    />
  )
}
