import { useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AnalyticsRange } from '@/types'
import { getSectionRangeKind, RANGES_BY_KIND } from '@/utils/analyticsSection.utils'
import { t } from '@/utils/i18n.utils'

const BUTTON_HEIGHT = 32

const RANGE_LABELS: Record<AnalyticsRange, string> = {
  '1h': '1 giờ',
  '6h': '6 giờ',
  '24h': '24 giờ',
  '7d': '7 ngày',
  '30d': '30 ngày',
}

export function getRangeLabel(range: AnalyticsRange): string {
  return t(RANGE_LABELS[range])
}

interface RangePickerButtonProps {
  scope: AnalyticsScope
}

// Nút khoảng thời gian ở góc tiêu đề thẻ ("24 giờ ▾", chỗ của chip khoảng trong khung web): chạm mở sheet các khoảng của
// mục đang mở, thay cho một hàng chip riêng. Mục không dùng khoảng thì không có nút
export function RangePickerButton({ scope }: RangePickerButtonProps) {
  const palette = usePalette()
  const [isOpen, setOpen] = useState(false)
  const kind = getSectionRangeKind(scope.tab)
  if (kind === null) return null

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        // Nút thấp hơn 44 nên nới vùng chạm (MOBILE_GUIDE 3.7)
        hitSlop={Spacing.sm}
        style={[styles.button, { backgroundColor: palette.surfaceStrong }]}
        accessibilityRole="button"
        accessibilityLabel={t('Khoảng thời gian: {range}, bấm để đổi', { range: getRangeLabel(scope.range) })}
      >
        <Text variant="small" weight="semiBold">
          {getRangeLabel(scope.range)}
        </Text>
        <CaretDownIcon size={12} color={palette.text} weight="bold" />
      </Pressable>
      <OptionSheet
        visible={isOpen}
        title={t('Khoảng thời gian')}
        options={RANGES_BY_KIND[kind].map(range => ({ id: range, label: getRangeLabel(range) }))}
        selectedId={scope.range}
        onSelect={range => {
          scope.selectRange(range as AnalyticsRange)
          setOpen(false)
        }}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    height: BUTTON_HEIGHT,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
  },
})
