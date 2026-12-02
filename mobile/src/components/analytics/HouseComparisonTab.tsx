import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { HouseComparisonCard } from '@/components/analytics/HouseComparisonCard'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useHouseComparison } from '@/hooks/farm/useHouseComparison'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ComparisonSortKey } from '@/types'
import { formatVietnamDateOf } from '@/utils/date.utils'
import {
  COMPARISON_PERIODS,
  COMPARISON_SORT_OPTIONS,
  getComparisonLastDay,
  getNextComparisonSort,
  type ComparisonPeriod,
} from '@/utils/houseComparison.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_COUNT = 3
const SKELETON_HEIGHT = 240
const BUTTON_HEIGHT = 32

interface HouseComparisonTabProps {
  scope: AnalyticsScope
  // Chạm một nhà: chọn nhà đó và mở tab Môi trường
  onOpenHouse: (houseId: string) => void
}

// Mục "So sánh nhà" (MF-06, như nhóm "So sánh nhà" của trang Phân tích web): các nhà của farm đang xem trong kỳ 7/30/90
// ngày, sắp theo một chỉ số; mỗi nhà một thẻ dọc thay cho bảng ngang. Kỳ và cách sắp gộp vào một nút ở góc tiêu đề
// ("30 ngày · Tên nhà ↑ ▾") mở sheet, thay cho hai hàng chip
export function HouseComparisonTab({ scope, onOpenHouse }: HouseComparisonTabProps) {
  const palette = usePalette()
  const sort = scope.comparisonSort
  const order = scope.comparisonOrder
  const comparison = useHouseComparison(
    scope.farm?._id,
    { days: scope.comparisonPeriod, sort, order },
    scope.permissions.canCompareHouses,
  )
  const data = comparison.data
  const rows = data?.rows ?? []
  const [isSheetOpen, setSheetOpen] = useState(false)
  const sortLabel = t(COMPARISON_SORT_OPTIONS.find(option => option.key === sort)?.label ?? 'Tên nhà')
  const arrow = order === 'asc' ? '↑' : '↓'
  const buttonLabel = `${t('{count} ngày', { count: scope.comparisonPeriod })} · ${sortLabel} ${arrow}`

  const selectSort = (key: ComparisonSortKey) => {
    const next = getNextComparisonSort({ sort, order }, key)
    scope.setComparisonSort(next.sort, next.order)
  }

  const renderBody = () => {
    if (comparison.isLoading) {
      return Array.from({ length: SKELETON_COUNT }, (_item, index) => (
        <Skeleton key={index} width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (comparison.isError) {
      return (
        <EmptyState
          message={t('Không tải được bảng so sánh')}
          actionLabel={t('Thử lại')}
          onAction={() => comparison.refetch()}
        />
      )
    }
    if (rows.length === 0) return <EmptyState message={t('Trang trại chưa có nhà yến')} />
    return rows.map(row => (
      <HouseComparisonCard
        key={row.house_id}
        row={row}
        sort={sort}
        onPress={() => onOpenHouse(row.house_id)}
      />
    ))
  }

  return (
    <View style={styles.tab}>
      <SectionHeader
        title={t('So sánh các nhà yến')}
        subtitle={t('Không có điểm tổng hay xếp hạng, mỗi chỉ số đọc riêng.')}
        action={
          <Pressable
            onPress={() => setSheetOpen(true)}
            // Nút thấp hơn 44 nên nới vùng chạm (MOBILE_GUIDE 3.7)
            hitSlop={Spacing.sm}
            style={[styles.button, { backgroundColor: palette.surface }]}
            accessibilityRole="button"
            accessibilityLabel={t('{label}, bấm để đổi kỳ và cách sắp', { label: buttonLabel })}
          >
            <Text variant="small" weight="semiBold">
              {buttonLabel}
            </Text>
            <CaretDownIcon size={12} color={palette.text} weight="bold" />
          </Pressable>
        }
      />
      <View style={[styles.list, comparison.isFetching && !comparison.isLoading && styles.fetching]}>{renderBody()}</View>
      {data && rows.length > 0 && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Số liệu từ {from} tới {to}', {
            from: formatVietnamDateOf(data.from),
            to: formatVietnamDateOf(getComparisonLastDay(data.to)),
          })}
          {' · '}
          {t('Điện năng là số ước tính từ dòng đo của bơm và quạt, không phải số công tơ. Ô "_" là chưa có số.')}
        </Text>
      )}
      {/* Kỳ ở đầu sheet, danh sách chỉ số để sắp bên dưới; chạm lại chỉ số đang sắp thì đảo chiều */}
      <OptionSheet
        visible={isSheetOpen}
        title={t('Kỳ và cách sắp')}
        header={
          <View style={styles.sheetHeader}>
            <Text variant="small" color={palette.textSecondary}>
              {t('Kỳ so sánh')}
            </Text>
            <ChoiceChips
              options={COMPARISON_PERIODS.map(days => ({ id: String(days), label: t('{count} ngày', { count: days }) }))}
              selectedId={String(scope.comparisonPeriod)}
              onSelect={id => scope.selectComparisonPeriod(Number(id) as ComparisonPeriod)}
              placement="card"
              accessibilityLabel={t('Chọn kỳ so sánh')}
            />
            <Text variant="small" color={palette.textSecondary}>
              {t('Sắp theo (chạm lại để đảo chiều)')}
            </Text>
          </View>
        }
        options={COMPARISON_SORT_OPTIONS.map(option => ({
          id: option.key,
          label: t(option.label),
          caption: option.key === sort ? (order === 'asc' ? t('Tăng dần ↑') : t('Giảm dần ↓')) : undefined,
        }))}
        selectedId={sort}
        onSelect={key => {
          selectSort(key as ComparisonSortKey)
          setSheetOpen(false)
        }}
        onClose={() => setSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.md },
  sheetHeader: { gap: Spacing.sm, paddingTop: Spacing.sm },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    height: BUTTON_HEIGHT,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
  },
  list: { gap: Spacing.md },
  fetching: { opacity: 0.6 },
})
