import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ArrowUpRightIcon, ClockCounterClockwiseIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useExpertActivityList } from '@/hooks/expert-activity/useExpertActivityList'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

const ICON_BOX_SIZE = 44
const ARROW_BOX_SIZE = 36

// Thẻ "Hoạt động chuyên gia" nổi bật ngay dưới thông tin cá nhân ở trang Tài khoản của chuyên gia (user, 02/12/2026): nền Ink, ô icon
// Lime, số quyết định đã làm ở farm đang xem (meta.total của GET /expert-activity, EXPERT-FR-009); chạm mở màn Hoạt động chuyên gia
export function ExpertActivityCard() {
  const palette = usePalette()
  const router = useRouter()
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const decisionsQuery = useExpertActivityList(farm?._id ?? '', Boolean(farm))
  const total = decisionsQuery.data?.pages[0]?.meta?.total
  let countText = '_'
  if (farm && total !== undefined) {
    countText = farmQuery.hasMultipleFarms
      ? t('{count} quyết định ở {farm}', { count: total, farm: farm.name })
      : t('{count} quyết định đã làm', { count: total })
  }
  const openActivity = () => router.push('/(tabs)/profile/expert-activity')

  return (
    <Card
      tone="inverse"
      onPress={openActivity}
      accessibilityLabel={`${t('Hoạt động chuyên gia')}, ${countText}`}
      accessibilityHint={t('Mở lịch sử quyết định của bạn')}
      style={styles.card}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconBox, { backgroundColor: palette.primary }]}>
          <ClockCounterClockwiseIcon size={24} color={palette.onPrimary} weight="bold" />
        </View>
        <View style={styles.flex}>
          <Text variant="heading" color={palette.onInverse}>
            {t('Hoạt động chuyên gia')}
          </Text>
          <Text variant="small" color={palette.onInverseSecondary}>
            {t('Các kết luận cảnh báo, duyệt thay đổi và gợi ý hệ số bạn đã làm')}
          </Text>
        </View>
      </View>
      <View style={styles.bottomRow}>
        <Text variant="body" weight="semiBold" color={palette.primary} style={styles.flex} numberOfLines={1}>
          {countText}
        </Text>
        <View style={[styles.arrowBox, { backgroundColor: palette.primary }]}>
          <ArrowUpRightIcon size={20} color={palette.onPrimary} weight="bold" />
        </View>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1, minWidth: 0 },
  iconBox: {
    width: ICON_BOX_SIZE,
    height: ICON_BOX_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBox: {
    width: ARROW_BOX_SIZE,
    height: ARROW_BOX_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
