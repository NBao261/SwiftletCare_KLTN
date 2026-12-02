import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon, PackageIcon, PlusIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useFarmHarvests } from '@/hooks/harvest/useFarmHarvests'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { useNow } from '@/hooks/time/useNow'
import { formatVietnamDayMonth, getVietnamDate } from '@/utils/date.utils'
import { summarizeHouseMonthYield } from '@/utils/harvest.utils'
import { formatDecimal } from '@/utils/number.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Như web: số kg hiện 2 chữ số lẻ (KILOGRAM_DIGITS)
const KILOGRAM_DIGITS = 2
// Cao bằng ô thật: lề 12×2 + dòng tiêu đề 20 + khoảng 4 + dòng phụ 16
const ROW_HEIGHT = 64
// Sang tháng mới thì ô tự đổi tháng; kiểm mỗi phút là đủ
const CLOCK_INTERVAL_MS = 60 * 1000

interface HouseYieldRowProps {
  farmId: string
  // Nhà đang xem: chạm ô thì mở các lần thu của nhà này
  houseId: string
  // Các zone của nhà: đợt thu gắn zone nên cộng theo zone
  zoneIds: string[]
}

// Ô ngang dưới dải chim ra / chim về: sản lượng tháng này của nhà (HARVEST-FR-001, SF-04), cách tính như web
export function HouseYieldRow({ farmId, houseId, zoneIds }: HouseYieldRowProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  // Ghi lần thu (HARVEST-FR-001): chủ trại, kỹ thuật viên của nhà; chuyên gia chỉ xem
  const canRecord = canPerform(user, 'recordHarvest')
  const harvestsQuery = useFarmHarvests(farmId)
  const now = useNow(CLOCK_INTERVAL_MS)
  const month = Number(getVietnamDate(now).slice(5, 7))
  const title = t('Sản lượng tháng {month}', { month })

  if (harvestsQuery.isLoading) return <Skeleton width="100%" height={ROW_HEIGHT} />
  if (harvestsQuery.isError) {
    return (
      <Card style={[styles.row, { borderColor: palette.text }]} accessibilityLabel={t('Không tải được')}>
        <PackageIcon size={20} color={palette.text} />
        <Text variant="body" color={palette.textSecondary} style={styles.texts}>
          {t('Không tải được')}
        </Text>
        <Button variant="link" label={t('Thử lại')} onPress={() => harvestsQuery.refetch()} />
      </Card>
    )
  }

  const monthYield = summarizeHouseMonthYield(harvestsQuery.data?.data ?? [], zoneIds, now)
  const valueText = monthYield ? `${formatDecimal(monthYield.kg, KILOGRAM_DIGITS)} kg` : '_'
  const detailText = monthYield
    ? [
        t('{n} tổ · {batches} đợt thu', { n: formatDecimal(monthYield.nests), batches: monthYield.batches }),
        t('gần nhất {date}', { date: formatVietnamDayMonth(Date.parse(monthYield.lastHarvestAt)) }),
      ].join(' · ')
    : t('Chưa có đợt thu nào trong tháng')

  return (
    // Mở các lần thu của nhà này (ghi, sửa lần thu — SF-04); thống kê theo tháng / quý / năm ở nút biểu đồ của màn đó
    <Card
      style={[styles.row, { borderColor: palette.text }]}
      onPress={() => router.push({ pathname: '/harvests', params: { houseId } })}
      accessibilityLabel={`${title}: ${valueText}, ${detailText}`}
      accessibilityHint={t('Mở các lần thu')}
    >
      <PackageIcon size={20} color={palette.text} />
      <View style={styles.texts}>
        <Text variant="body" weight="semiBold" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
          {detailText}
        </Text>
      </View>
      <Text variant="heading" weight="bold">
        {valueText}
      </Text>
      {/* Nút + ghi lần thu ngay từ màn nhà (user, 03/12/2026): mở màn Thu hoạch với sheet ghi mở sẵn (record=1) */}
      {canRecord && (
        <IconButton
          icon={PlusIcon}
          label={t('Ghi lần thu')}
          onPress={() => router.push({ pathname: '/harvests', params: { houseId, record: '1' } })}
        />
      )}
      <CaretRightIcon size={16} color={palette.textSecondary} />
    </Card>
  )
}

const styles = StyleSheet.create({
  // Nền trắng viền Ink (user, 03/12/2026)
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderWidth: BorderWidth.strong,
  },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
})
