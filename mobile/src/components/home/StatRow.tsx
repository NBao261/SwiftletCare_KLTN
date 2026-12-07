import { Pressable, StyleSheet, View } from 'react-native'
import { CaretRightIcon, type Icon } from 'phosphor-react-native'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { HOME_SKELETON_DELAY_MS } from '@/constants/homeSkeleton'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

const ICON_BOX_SIZE = 36
// Chiều cao một dòng: ô icon 36 + lề trên dưới 12×2
const STAT_ROW_HEIGHT = ICON_BOX_SIZE + Spacing.md * 2

// Màu icon theo tình trạng: neutral khi chưa có số, healthy khi ổn, problem khi có lỗi/cảnh báo
export type StatTone = 'neutral' | 'healthy' | 'problem'

interface StatRowProps {
  icon: Icon
  tone: StatTone
  label: string
  value: string
  // Chạm cả dòng mở bảng chi tiết
  onPress: () => void
  // Đang tải số: hiện khung xương đúng cỡ dòng
  isLoading?: boolean
}

// Một dòng số liệu trong thẻ Tổng quan của Trang chủ (user, 05/12/2026): icon trong ô Paper bo góc, nhãn, số
// lớn bên phải (cam khi có vấn đề) và mũi tên ›
export function StatRow({ icon: IconComponent, tone, label, value, onPress, isLoading = false }: StatRowProps) {
  const palette = usePalette()
  if (isLoading) return <Skeleton width="100%" height={STAT_ROW_HEIGHT} delayMs={HOME_SKELETON_DELAY_MS.stats} />
  const iconColor = { neutral: palette.text, healthy: palette.deviceOnline, problem: palette.alert }[tone]

  return (
    <Pressable
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={t('Mở thêm lựa chọn')}
    >
      <View style={[styles.iconBox, { backgroundColor: palette.surfaceStrong }]}>
        <IconComponent size={20} color={iconColor} />
      </View>
      <Text variant="body" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      <Text variant="heading" weight="semiBold" color={tone === 'problem' ? palette.alert : palette.text}>
        {value}
      </Text>
      <CaretRightIcon size={16} color={palette.textSecondary} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  iconBox: {
    width: ICON_BOX_SIZE,
    height: ICON_BOX_SIZE,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1, minWidth: 0 },
})
