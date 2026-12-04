import { memo, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import * as Haptics from 'expo-haptics'
import { CheckIcon } from 'phosphor-react-native'
import { SeverityLabel } from '@/components/alert/SeverityLabel'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Alert } from '@/types'
import { getRenotifyState, isInferredAlert } from '@/utils/alertList.utils'
import { formatDateTime, formatTimeAgo } from '@/utils/date.utils'
import { getAlertStatusLabel, getAlertTypeLabel, getAlertVerdictLabel, getSeverityLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

// Hàng cao cố định để danh sách dài cuộn mượt (đặc tả §8)
// 4 dòng chữ (tiêu đề + 3 dòng nhỏ) cộng lề; cỡ chữ nội dung tăng 1 pt (02/12/2026) nên cao thêm 8 cho còn khoảng thở
export const ALERT_ROW_HEIGHT = 120
const ACTION_WIDTH = 96
// Cảnh báo đã qua bước của chủ trại / kỹ thuật viên (đã xác nhận, đã xử lý, bác bỏ) thì hàng mờ đi, cùng mức với hàng đã xử lý ở
// trang kiểm chứng của chuyên gia (VerdictAlertRow) và nút bị khoá — không thêm màu
const HANDLED_OPACITY = 0.5

interface AlertRowProps {
  alert: Alert
  locationText: string
  now: number
  // Chủ trại vuốt sang trái để xác nhận; không truyền thì hàng không vuốt được. Nhận chính cảnh báo để màn truyền một hàm
  // cố định (useCallback) cho mọi hàng — memo mới bỏ qua được hàng không đổi
  onAcknowledge?: (alert: Alert) => void
  onPress: (alert: Alert) => void
  // Cảnh báo mới vào khi đang mở app: viền nháy một lần
  isNew?: boolean
}

// Một hàng cảnh báo (đặc tả §2.5): mức + loại, vị trí, trạng thái, thời gian gần nhất, số lần lặp,
// "Chờ quyết định" của loại suy luận, đếm ngược nhắc lại (ALERT-FR-015). Còn chờ xác nhận thì hàng như thường, đã xác nhận / đã xử lý /
// bác bỏ thì cả hàng mờ: nhãn mức xám, tên chữ xám (user, 04/12/2026). memo: danh sách vẽ lại (mở sheet, tải lại 30 giây) thì hàng
// nào không đổi props không vẽ lại
export const AlertRow = memo(function AlertRow({
  alert,
  locationText,
  now,
  onAcknowledge,
  onPress,
  isNew = false,
}: AlertRowProps) {
  const palette = usePalette()
  const swipeRef = useRef<SwipeableMethods>(null)
  const [isFullTime, setFullTime] = useState(false)
  const latest = alert.last_seen_at ?? alert.created_at
  const occurrences = alert.occurrence_count ?? 1
  const renotify = getRenotifyState(alert, now)
  const isInferred = isInferredAlert(alert)
  const verdictTag = isInferred && !alert.expert_verdict ? getAlertVerdictLabel(undefined) : null
  const isHandled = alert.status !== 'ACTIVE'
  const canSwipe = Boolean(onAcknowledge) && !isHandled

  const meta = [
    getAlertStatusLabel(alert.status),
    isFullTime ? formatDateTime(latest) : formatTimeAgo(latest),
    occurrences > 1 ? `×${occurrences}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const renotifyText =
    renotify?.kind === 'sent'
      ? t('Đã nhắc lại')
      : renotify?.kind === 'countdown'
        ? renotify.minutes > 0
          ? t('Nhắc lại sau {minutes} phút', { minutes: renotify.minutes })
          : t('Sắp nhắc lại')
        : null

  const content = (
    <Pressable
      onPress={() => onPress(alert)}
      onLongPress={() => setFullTime(current => !current)}
      style={[
        styles.row,
        { backgroundColor: palette.surface, borderColor: isNew ? palette.alert : 'transparent' },
        isHandled && styles.handled,
      ]}
      accessibilityRole="button"
      accessibilityLabel={[
        getSeverityLabel(alert.severity),
        getAlertTypeLabel(alert.type),
        locationText,
        getAlertStatusLabel(alert.status),
        verdictTag,
        formatTimeAgo(latest),
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={canSwipe ? t('Vuốt sang trái để xác nhận, hoặc mở chi tiết') : t('Mở chi tiết cảnh báo')}
    >
      <View style={styles.titleRow}>
        <SeverityLabel severity={alert.severity} isMuted={isHandled} />
        <Text
          variant="body"
          weight="semiBold"
          color={isHandled ? palette.textSecondary : palette.text}
          numberOfLines={1}
          style={styles.flex}
        >
          {getAlertTypeLabel(alert.type)}
        </Text>
      </View>
      <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
        {locationText}
      </Text>
      <View style={styles.metaRow}>
        <Text variant="small" numberOfLines={1} style={styles.flex}>
          {meta}
        </Text>
        {verdictTag && (
          <View style={[styles.tag, { backgroundColor: palette.surfaceStrong }]}>
            <Text variant="small" weight="semiBold">
              {verdictTag}
            </Text>
          </View>
        )}
      </View>
      {renotifyText && (
        <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
          {renotifyText}
        </Text>
      )}
    </Pressable>
  )

  if (!canSwipe || !onAcknowledge) return content

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={2}
      rightThreshold={ACTION_WIDTH / 2}
      onSwipeableWillOpen={() => Haptics.selectionAsync().catch(() => undefined)}
      renderRightActions={() => (
        <Pressable
          onPress={() => {
            swipeRef.current?.close()
            onAcknowledge(alert)
          }}
          style={[styles.action, { backgroundColor: palette.inverse }]}
          accessibilityRole="button"
          accessibilityLabel={t('Xác nhận cảnh báo')}
        >
          <CheckIcon size={20} color={palette.onInverse} weight="bold" />
          <Text variant="small" weight="semiBold" color={palette.onInverse}>
            {t('Xác nhận')}
          </Text>
        </Pressable>
      )}
    >
      {content}
    </ReanimatedSwipeable>
  )
})

const styles = StyleSheet.create({
  row: {
    height: ALERT_ROW_HEIGHT,
    borderRadius: Radius.lg,
    borderWidth: BorderWidth.strong,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    justifyContent: 'space-between',
  },
  handled: { opacity: HANDLED_OPACITY },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  tag: { borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  action: {
    width: ACTION_WIDTH,
    marginLeft: Spacing.sm,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
})
