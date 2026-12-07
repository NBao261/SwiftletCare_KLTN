import { Pressable, StyleSheet, View } from 'react-native'
import { GearSixIcon, StarIcon } from 'phosphor-react-native'
import { AlertGlowFrame } from '@/components/common/AlertGlowFrame'
import { CARD_CORNER_BUTTON_SIZE, CARD_CORNER_HIT_SLOP, CardRings } from '@/components/farm/CardRings'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House } from '@/types'
import { t } from '@/utils/i18n.utils'

// Cao của thẻ để khung xương lúc tải đúng cỡ thẻ thật
export const HOUSE_CARD_HEIGHT = 140

interface HouseCardProps {
  house: House
  // Số chưa tải được thì undefined: hiện "_" thay vì số giả
  zoneCount: number | undefined
  devices: { online: number; total: number } | undefined
  openAlertCount: number | undefined
  // Bấm thẻ: mở màn nhà (camera, cảm biến, relay)
  onOpen: () => void
  // Có quyền thì truyền: nút bánh răng mở trang Thông tin nhà (nhà, khu vực, vị trí — user, 05/12/2026)
  onOpenInfo?: () => void
  // Có quyền ghim thì truyền: nút ghim (ngôi sao, như ★ của web) trước tên nhà, ghim rồi thì sao tô đặc; nhà ghim lên đầu danh sách
  isPinned?: boolean
  onTogglePin?: () => void
}

// Thẻ một nhà yến trong danh sách nhà của farm (user, 05/12/2026): nền trắng, hai vòng Lime quanh nút bánh răng (chỉ icon) ở góc
// phải; tên nhà, số khu vực và thiết bị online, cảnh báo đang mở (cam khi có). Bấm thẻ mở màn nhà; sao trước tên nhà ghim nhà lên đầu danh sách; bánh răng mở Thông tin nhà. Nhà
// có cảnh báo đang mở thì thẻ có viền cam loang chạy quanh
export function HouseCard({
  house,
  zoneCount,
  devices,
  openAlertCount,
  onOpen,
  onOpenInfo,
  isPinned = false,
  onTogglePin,
}: HouseCardProps) {
  const palette = usePalette()
  const zoneText = zoneCount === undefined ? '_' : String(zoneCount)
  const deviceText = devices === undefined ? '_' : `${devices.online}/${devices.total}`
  const hasAlert = (openAlertCount ?? 0) > 0
  const alertText =
    openAlertCount === undefined
      ? t('{count} cảnh báo chưa xử lý', { count: '_' })
      : hasAlert
        ? t('{count} cảnh báo chưa xử lý', { count: openAlertCount })
        : t('Không có cảnh báo chưa xử lý')
  const summaryText = t('{zones} khu vực · {devices} thiết bị online', { zones: zoneText, devices: deviceText })

  const card = (
    <Card
      style={styles.card}
      onPress={onOpen}
      hasPressEffect={false}
      accessibilityLabel={`${house.name}, ${summaryText}, ${alertText}`}
      accessibilityHint={t('Mở màn nhà yến')}
    >
      <CardRings outerColor={palette.houseCardRingOuter} innerColor={palette.houseCardRingInner} />
      <View style={styles.topRow}>
        {/* Sao ghim đứng trước tên nhà như ★ ở bảng nhà của web; bánh răng ở riêng góc phải, trùng tâm hai vòng */}
        <View style={styles.titleRow}>
          {onTogglePin && (
            <Pressable
              style={styles.cornerButton}
              onPress={onTogglePin}
              hitSlop={CARD_CORNER_HIT_SLOP}
              accessibilityRole="button"
              accessibilityState={{ selected: isPinned }}
              accessibilityLabel={
                isPinned ? t('Bỏ ghim {house}', { house: house.name }) : t('Ghim {house}', { house: house.name })
              }
            >
              <StarIcon size={24} color={palette.text} weight={isPinned ? 'fill' : 'regular'} />
            </Pressable>
          )}
          <Text variant="heading" weight="semiBold" numberOfLines={1} style={styles.name}>
            {house.name}
          </Text>
        </View>
        {onOpenInfo && (
          <Pressable
            style={styles.cornerButton}
            onPress={onOpenInfo}
            hitSlop={CARD_CORNER_HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={t('Thông tin {house}', { house: house.name })}
          >
            <GearSixIcon size={24} color={palette.text} />
          </Pressable>
        )}
      </View>
      <View style={styles.summary}>
        <Text variant="body" weight="semiBold" color={palette.text} numberOfLines={1}>
          {summaryText}
        </Text>
        <Text
          variant="small"
          weight={hasAlert ? 'semiBold' : 'regular'}
          color={hasAlert ? palette.alert : palette.textSecondary}
          numberOfLines={1}
        >
          {alertText}
        </Text>
      </View>
    </Card>
  )
  return hasAlert ? <AlertGlowFrame>{card}</AlertGlowFrame> : card
}

const styles = StyleSheet.create({
  card: { height: HOUSE_CARD_HEIGHT, justifyContent: 'space-between', overflow: 'hidden' },
  // Sao, tên và bánh răng cùng một hàng ngang
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  name: { flex: 1 },
  // Chỉ icon, không nền (user, 05/12/2026); ô 32 ngang hàng tên, hitSlop nới vùng chạm đủ 48 × 48
  cornerButton: {
    width: CARD_CORNER_BUTTON_SIZE,
    height: CARD_CORNER_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: { gap: Spacing.xs },
})
