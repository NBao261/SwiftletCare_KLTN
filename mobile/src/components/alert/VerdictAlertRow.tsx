import { memo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SeverityLabel } from '@/components/alert/SeverityLabel'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Alert } from '@/types'
import { isAlertHandled, isInferredAlert } from '@/utils/alertList.utils'
import { formatDateTime, formatElapsed } from '@/utils/date.utils'
import { getAlertStatusLabel, getAlertTypeLabel, getAlertVerdictLabel, getSeverityLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

// Hàng đã xử lý mờ đi (user, 03/12/2026) — cùng mức với nút bị khoá (button.tsx), không thêm màu
const HANDLED_OPACITY = 0.5

// Chiều cao hàng đã kết luận (2 dòng chữ: tên 22 + nơi 18, cách 8, cộng lề) — khung xương lúc tải; hàng chờ quyết định cao hơn vì
// có 2 nút
export const VERDICT_ALERT_ROW_HEIGHT = 76

interface VerdictAlertRowProps {
  alert: Alert
  // "Nhà › Tầng" (kèm tên farm khi đang xem mọi farm), không có mã thiết bị
  placeText: string
  now: number
  // Tab "Tất cả": nhãn kết luận bên phải dòng nơi; tab theo kết luận thì nhãn đã nói ở tab nên không lặp
  showsVerdict: boolean
  onPress: (alert: Alert) => void
  // Cảnh báo chờ quyết định: nút "Bác bỏ" / "Xác nhận" mở trang chi tiết với sheet kết luận đó mở sẵn; không truyền thì không có nút
  onVerdict?: (alert: Alert, result: 'CONFIRMED' | 'REJECTED') => void
}

/** Một hàng của trang kiểm chứng (user, 02/12/2026: bỏ bớt cho đỡ rối): dòng 1 mức + loại cảnh báo, bên phải "4 giờ trước"; dòng 2
 * nhà › tầng, bên phải nhãn kết luận khi ở tab "Tất cả". Trạng thái vận hành, số lần lặp, mã thiết bị, câu bằng chứng xem ở chi tiết.
 * Đã xử lý (isAlertHandled: suy luận có kết luận, loại khác đã đóng) thì cả hàng xám mờ: nhãn mức xám, tên chữ xám, mờ 50%. memo: danh
 * sách tải lại 30 giây thì hàng không đổi không vẽ lại */
export const VerdictAlertRow = memo(function VerdictAlertRow({
  alert,
  placeText,
  now,
  showsVerdict,
  onPress,
  onVerdict,
}: VerdictAlertRowProps) {
  const palette = usePalette()
  // Cũng dùng cho cảnh báo đang mở của màn nhà (có cả cảnh báo thiết bị): nhãn kết luận và 2 nút chỉ có ở cảnh báo suy luận
  const isInferred = isInferredAlert(alert)
  const isConcluded = Boolean(alert.expert_verdict)
  const isHandled = isAlertHandled(alert)
  // Chờ quyết định: 2 nút thay cho nhãn (user, 03/12/2026); đã kết luận thì hàng như cũ
  const showsActions = isInferred && !isConcluded && Boolean(onVerdict)
  // Nhãn bên phải: kết luận của cảnh báo suy luận; cảnh báo thiết bị, vượt ngưỡng (chỉ xem) thì trạng thái xử lý
  const verdictLabel = isInferred ? getAlertVerdictLabel(alert.expert_verdict) : getAlertStatusLabel(alert.status)
  const ageText = t('{elapsed} trước', { elapsed: formatElapsed(now - Date.parse(alert.created_at)) })

  return (
    <Pressable
      onPress={() => onPress(alert)}
      style={[styles.row, { backgroundColor: palette.surface }, isHandled && styles.handled]}
      accessibilityRole="button"
      accessibilityLabel={[
        getSeverityLabel(alert.severity),
        getAlertTypeLabel(alert.type),
        placeText,
        verdictLabel,
        formatDateTime(alert.created_at),
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={t('Mở chi tiết cảnh báo')}
    >
      <View style={styles.line}>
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
        <Text variant="small" color={palette.textSecondary}>
          {ageText}
        </Text>
      </View>
      <View style={styles.line}>
        <Text variant="small" color={palette.textSecondary} numberOfLines={1} style={styles.flex}>
          {placeText}
        </Text>
        {showsVerdict && verdictLabel && !showsActions && (
          <Text variant="small" weight="semiBold" color={isHandled ? palette.textSecondary : palette.text}>
            {verdictLabel}
          </Text>
        )}
      </View>
      {showsActions && onVerdict && (
        <View style={styles.actions}>
          <Button
            label={t('Bác bỏ')}
            variant="outline"
            size="sm"
            onPress={() => onVerdict(alert, 'REJECTED')}
            style={styles.flex}
          />
          <Button label={t('Xác nhận')} size="sm" onPress={() => onVerdict(alert, 'CONFIRMED')} style={styles.flex} />
        </View>
      )}
    </Pressable>
  )
})

const styles = StyleSheet.create({
  row: {
    minHeight: VERDICT_ALERT_ROW_HEIGHT,
    gap: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: BorderWidth.strong,
    borderColor: 'transparent',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    justifyContent: 'space-between',
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  handled: { opacity: HANDLED_OPACITY },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  flex: { flex: 1, minWidth: 0 },
})
