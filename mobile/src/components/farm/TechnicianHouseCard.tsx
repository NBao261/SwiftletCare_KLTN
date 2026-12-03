import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { CaretRightIcon, ClockIcon, WarningCircleIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { t } from '@/utils/i18n.utils'
import { formatShiftLine } from '@/utils/roster.utils'
import type { TechnicianHouseRow } from '@/utils/technicianHouse.utils'

const STATUS_DOT_SIZE = 8
// Viền cam của nhà có cảnh báo: dày 2, dải loang chạy hết một vòng trong 3 giây; không đổ bóng ra ngoài (user, 04/12/2026)
const GLOW_BORDER_WIDTH = 2
const GLOW_SPIN_MS = 3000

// Khung viền cam loang chạy quanh thẻ (user, 04/12/2026: nhà có cảnh báo dễ thấy trong danh sách): một dải cam → đỏ (cùng cặp màu dòng
// cảnh báo nền cam) xoay sau thẻ, khung cắt chỉ để lộ phần viền. Máy bật giảm chuyển động thì dải đứng yên
function AlertGlowFrame({ children }: { children: ReactNode }) {
  const palette = usePalette()
  const isReducedMotion = useReducedMotion()
  const rotation = useSharedValue(0)
  const [size, setSize] = useState({ width: 0, height: 0 })
  // Dải xoay là hình vuông bằng đường chéo của thẻ để luôn phủ kín cả bốn góc
  const diagonal = Math.ceil(Math.hypot(size.width, size.height))

  useEffect(() => {
    if (isReducedMotion) return
    rotation.value = withRepeat(withTiming(360, { duration: GLOW_SPIN_MS, easing: Easing.linear }), -1, false)
    return () => cancelAnimation(rotation)
  }, [isReducedMotion, rotation])

  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }))
  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    setSize({ width, height })
  }

  return (
    <View style={styles.glowClip} onLayout={handleLayout}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glowSpinner,
          { width: diagonal, height: diagonal, left: (size.width - diagonal) / 2, top: (size.height - diagonal) / 2 },
          spinStyle,
        ]}
      >
        <LinearGradient
          colors={[palette.alert, palette.urgentAlertGradientEnd, palette.alert]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {children}
    </View>
  )
}

interface TechnicianHouseCardProps {
  row: TechnicianHouseRow
  // Đang trong ca ở nhà này
  isOnShift: boolean
  // Số cảnh báo, thiết bị chưa tải được: hiện "_" thay vì số giả
  isDetailMissing: boolean
  onOpenHouse: () => void
}

/** Thẻ một nhà được giao, cùng mẫu thẻ nhà của chuyên gia (user, 04/12/2026: đơn giản, không lặp): hàng 1 tên nhà và viên trạng thái
 * kết nối (Trực tuyến · Mất kết nối · Chưa có thiết bị) ở góc phải; hàng 2 việc của thợ ở nhà gộp một dòng — cảnh báo đang mở,
 * thiết bị mất kết nối, phiếu công việc đang mở — cam khi còn việc, xám "Không có việc" khi hết; hàng 3 farm và ca của tôi (đậm khi
 * đang trong ca). Mũi tên › bên phải, chạm thẻ mở màn nhà (tab Việc mở sẵn khi còn việc). Nhà có cảnh báo đang mở thì thẻ có viền
 * cam loang chạy quanh (AlertGlowFrame) */
export function TechnicianHouseCard({ row, isOnShift, isDetailMissing, onOpenHouse }: TechnicianHouseCardProps) {
  const palette = usePalette()
  const { house, farmName, openAlertCount, devices } = row
  // Cùng khoá cache với tab Việc của màn nhà: mở nhà không tải lại
  const workOrdersQuery = useWorkOrders({ houseId: house._id, open: 'true' })
  const workOrderTotal = workOrdersQuery.data?.pages[0]?.meta?.total ?? workOrdersQuery.data?.pages[0]?.data.length
  const alertCount = openAlertCount ?? 0
  const shifts = house.roster ?? []

  // Viên trạng thái: trực tuyến khi còn ít nhất một thiết bị online, như thẻ của chuyên gia
  const connection = isDetailMissing ? 'unknown' : devices.total === 0 ? 'none' : devices.online > 0 ? 'online' : 'offline'
  const connectionText = { online: t('Trực tuyến'), offline: t('Mất kết nối'), none: t('Chưa có thiết bị'), unknown: '_' }[
    connection
  ]

  // Dòng việc: chỉ ghi phần đang có. Phiếu đang tải hoặc tải lỗi thì ghi "_ phiếu đang mở", không ngầm coi là 0 phiếu
  const isWorkOrderCountMissing = workOrdersQuery.isLoading || workOrdersQuery.isError || workOrderTotal === undefined
  const knownWorkParts = [
    alertCount > 0 ? t('{count} cảnh báo', { count: alertCount }) : null,
    devices.offline > 0 ? t('{count} mất kết nối', { count: devices.offline }) : null,
    !isWorkOrderCountMissing && workOrderTotal ? t('{count} phiếu đang mở', { count: workOrderTotal }) : null,
  ].filter((part): part is string => part !== null)
  const hasWork = !isDetailMissing && knownWorkParts.length > 0
  const workParts = isWorkOrderCountMissing ? [...knownWorkParts, t('{count} phiếu đang mở', { count: '_' })] : knownWorkParts
  const workText = isDetailMissing ? '_' : workParts.length > 0 ? workParts.join(' · ') : t('Không có việc')

  // Ca của tôi: backend chỉ trả ca của chính kỹ thuật viên (AUTH-FR-014); nhiều ca thì ghi ca đầu và "+n ca"
  const shiftText = isOnShift
    ? t('Đang trong ca')
    : shifts.length === 0
      ? t('Chưa có ca')
      : shifts.length === 1
        ? formatShiftLine(shifts[0])
        : t('{shift} · +{count} ca', { shift: formatShiftLine(shifts[0]), count: shifts.length - 1 })
  const placeLine = [farmName, shiftText].filter(Boolean).join(' · ')

  // Nhà có cảnh báo đang mở: thẻ nằm trong khung viền cam loang chạy, thẻ bỏ viền xám của nó
  const hasAlert = !isDetailMissing && alertCount > 0
  const card = (
    <Card
      onPress={onOpenHouse}
      accessibilityLabel={`${house.name}, ${connectionText}, ${workText}, ${placeLine}`}
      accessibilityHint={t('Mở màn nhà yến')}
      style={[styles.card, hasAlert ? styles.cardInGlow : { borderColor: palette.border }]}
    >
      <View style={styles.texts}>
        <View style={styles.nameRow}>
          <Text variant="heading" numberOfLines={1} style={styles.name}>
            {house.name}
          </Text>
          <View style={[styles.statusPill, { backgroundColor: palette.surfaceStrong }]}>
            {(connection === 'online' || connection === 'offline') && (
              <View
                style={[styles.dot, { backgroundColor: connection === 'online' ? palette.deviceOnline : palette.deviceOffline }]}
              />
            )}
            <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
              {connectionText}
            </Text>
          </View>
        </View>
        <View style={styles.metaItem}>
          <WarningCircleIcon size={14} color={hasWork ? palette.alert : palette.textSecondary} weight="bold" />
          <Text
            variant="small"
            weight="semiBold"
            color={hasWork ? palette.alert : palette.textSecondary}
            numberOfLines={1}
            style={styles.flexText}
          >
            {workText}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <ClockIcon size={14} color={isOnShift ? palette.text : palette.textSecondary} weight="bold" />
          <Text
            variant="small"
            weight={isOnShift ? 'semiBold' : 'regular'}
            color={isOnShift ? palette.text : palette.textSecondary}
            numberOfLines={1}
            style={styles.flexText}
          >
            {placeLine}
          </Text>
        </View>
      </View>
      <CaretRightIcon size={24} color={palette.textSecondary} weight="bold" />
    </Card>
  )
  return hasAlert ? <AlertGlowFrame>{card}</AlertGlowFrame> : card
}

const styles = StyleSheet.create({
  // Thẻ trắng một hàng, viền mảnh tách khỏi nền Paper, như thẻ nhà của chuyên gia
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderWidth: BorderWidth.regular },
  // Trong khung cam: không viền xám, góc bo nhỏ hơn khung đúng bằng bề dày viền
  cardInGlow: { borderWidth: 0 },
  // Khung cắt dải xoay theo góc bo và chừa viền 2
  glowClip: { borderRadius: Radius.lg + GLOW_BORDER_WIDTH, padding: GLOW_BORDER_WIDTH, overflow: 'hidden' },
  glowSpinner: { position: 'absolute' },
  texts: { flex: 1, minWidth: 0, gap: Spacing.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  name: { flex: 1, minWidth: 0 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  flexText: { flexShrink: 1 },
  dot: { width: STATUS_DOT_SIZE, height: STATUS_DOT_SIZE, borderRadius: Radius.full },
})
