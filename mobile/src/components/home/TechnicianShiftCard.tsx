import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon, ClockIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useNow } from '@/hooks/time/useNow'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House } from '@/types'
import { formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { findCurrentAndNextShift, formatShiftDay, formatShiftHours, getRosterRoleLabel, hasAnyShift } from '@/utils/roster.utils'
import { RETURN_TO_HOME } from '@/utils/navigation.utils'

// Ca đổi theo phút: cập nhật mỗi phút
const CLOCK_INTERVAL_MS = 60 * 1000
const CARD_HEIGHT = 96

interface TechnicianShiftCardProps {
  houses: readonly House[]
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

/** "Ca trực hôm nay" ở Trang chủ của kỹ thuật viên (AUTH-FR-014, "read own roster"): đang trong ca thì nhà, giờ ca, trực chính
 * hay phụ, giờ hết ca (card tối, chạm mở nhà); ngoài ca thì ca kế tiếp; chưa có ca thì báo chủ trại chưa xếp ca. Ngoài ca của thợ
 * chính, cảnh báo của nhà tới thợ đang trực (ALERT-FR-017) */
export function TechnicianShiftCard({ houses, isLoading, isError, onRetry }: TechnicianShiftCardProps) {
  const palette = usePalette()
  const now = useNow(CLOCK_INTERVAL_MS)

  if (isLoading) return <Skeleton width="100%" height={CARD_HEIGHT} />
  if (isError)
    return <EmptyState message={t('Không tải được ca trực')} actionLabel={t('Thử lại')} onAction={onRetry} height={CARD_HEIGHT} />
  if (houses.length === 0) return <EmptyState message={t('Bạn chưa được giao nhà nào')} height={CARD_HEIGHT} />
  if (!hasAnyShift(houses)) {
    return (
      <Card style={styles.row}>
        <ClockIcon size={20} color={palette.textSecondary} />
        <Text variant="small" color={palette.textSecondary} style={styles.flex}>
          {t('Chủ trại chưa xếp ca trực cho bạn')}
        </Text>
      </Card>
    )
  }

  const { current, next } = findCurrentAndNextShift(houses, now)

  if (current) {
    const detail = `${current.house.name} · ${formatShiftHours(current.shift)} · ${getRosterRoleLabel(current.shift.role)}`
    const endsAt = formatVietnamTime(new Date(current.endsAt).toISOString())
    return (
      <Card
        tone="inverse"
        style={styles.row}
        // Lối tắt từ Trang chủ: ‹ ở màn nhà về Trang chủ, không về danh sách Nhà yến (như thẻ Zone của chủ trại)
        onPress={() =>
          router.navigate({
            pathname: '/(tabs)/farms/[houseId]',
            params: { houseId: current.house._id, returnTo: RETURN_TO_HOME },
          })
        }
        accessibilityLabel={`${t('Đang trong ca')}: ${detail}`}
        accessibilityHint={t('Mở màn nhà yến')}
      >
        <View style={styles.flex}>
          {/* Lime chỉ làm chữ trên nền Ink */}
          <Text variant="body" weight="semiBold" color={palette.primary}>
            {t('Đang trong ca')}
          </Text>
          <Text variant="body" color={palette.onInverse}>
            {detail}
          </Text>
          <Text variant="small" color={palette.onInverseSecondary}>
            {t('Hết ca lúc {time}', { time: endsAt })}
          </Text>
        </View>
        <CaretRightIcon size={16} color={palette.onInverse} />
      </Card>
    )
  }

  return (
    <Card style={styles.row}>
      <ClockIcon size={20} color={palette.text} />
      <View style={styles.flex}>
        <Text variant="body" weight="semiBold">
          {t('Ngoài ca')}
        </Text>
        {next && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Ca kế tiếp: {day} {hours} · {house} · {role}', {
              day: formatShiftDay(next.startsAt, now),
              hours: formatShiftHours(next.shift),
              house: next.house.name,
              role: getRosterRoleLabel(next.shift.role),
            })}
          </Text>
        )}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1, gap: Spacing.xs },
})
