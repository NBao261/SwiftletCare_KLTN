import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Mọi thẻ cao bằng nhau dù tóm tắt dài ngắn khác nhau
export const QUICK_APPROVAL_CARD_HEIGHT = 212
const ACTION_ROW_HEIGHT = 52
// Tóm tắt thay đổi tối đa chừng này dòng; xem đủ thì chạm thân thẻ mở sheet chi tiết
const SUMMARY_MAX_LINES = 2

interface QuickApprovalCardProps {
  width: number
  // Nhà › Zone (kèm farm khi xem mọi farm)
  scopeText: string
  timeText: string
  title: string
  summaryLines: string[]
  secondaryLabel: string
  primaryLabel: string
  onSecondary: () => void
  onPrimary: () => void
  // Chạm thân thẻ: mở sheet chi tiết (đủ các dòng thay đổi, nút "Chỉnh thêm")
  onOpen: () => void
  // Nút đang gửi của thẻ này; null là không gửi gì
  pendingAction: 'primary' | 'secondary' | null
}

// Một thẻ duyệt nhanh ở Trang chủ chuyên gia (user, 02/12/2026, theo ảnh mẫu thẻ có Chấp nhận | Từ chối): dải trên ghi nơi, nhãn
// "Chờ duyệt" (cam — việc chờ bạn) và lúc gửi, tên thay đổi, tóm tắt cũ → mới; đáy chia đôi hai nút quyết định ngay
export function QuickApprovalCard({
  width,
  scopeText,
  timeText,
  title,
  summaryLines,
  secondaryLabel,
  primaryLabel,
  onSecondary,
  onPrimary,
  onOpen,
  pendingAction,
}: QuickApprovalCardProps) {
  const palette = usePalette()
  const isBusy = pendingAction !== null

  const renderAction = (label: string, onPress: () => void, isPrimary: boolean) => {
    const isPending = pendingAction === (isPrimary ? 'primary' : 'secondary')
    return (
      <Pressable
        onPress={onPress}
        disabled={isBusy}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${title}`}
        accessibilityState={{ disabled: isBusy, busy: isPending }}
        style={({ pressed }) => [styles.action, pressed && { backgroundColor: palette.surfaceStrong }]}
      >
        {isPending ? (
          <ActivityIndicator color={palette.text} />
        ) : (
          <Text
            variant={isPrimary ? 'button' : 'body'}
            color={isPrimary ? palette.text : palette.textSecondary}
            numberOfLines={1}
            style={isBusy && styles.dimmed}
          >
            {label}
          </Text>
        )}
      </Pressable>
    )
  }

  return (
    <View style={[styles.card, { width, backgroundColor: palette.surface }]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={[title, scopeText, timeText, ...summaryLines].filter(Boolean).join(', ')}
        accessibilityHint={t('Mở chi tiết thay đổi')}
        style={styles.flex}
      >
        <View style={[styles.band, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
            {scopeText || '_'}
          </Text>
        </View>
        <View style={styles.body}>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, { borderColor: palette.alert }]}>
              <Text variant="label" color={palette.alert}>
                {t('Chờ duyệt')}
              </Text>
            </View>
            <Text variant="small" color={palette.textSecondary} numberOfLines={1} style={styles.time}>
              {timeText}
            </Text>
          </View>
          <Text variant="body" weight="semiBold" numberOfLines={1}>
            {title}
          </Text>
          {summaryLines.length === 0 ? (
            <Text variant="small" color={palette.textSecondary}>
              _
            </Text>
          ) : (
            summaryLines.slice(0, SUMMARY_MAX_LINES).map((line, index) => (
              <Text key={`${index}-${line}`} variant="small" color={palette.textSecondary} numberOfLines={1}>
                {line}
              </Text>
            ))
          )}
        </View>
      </Pressable>
      <View style={[styles.actions, { borderTopColor: palette.divider }]}>
        {renderAction(secondaryLabel, onSecondary, false)}
        <View style={[styles.actionDivider, { backgroundColor: palette.divider }]} />
        {renderAction(primaryLabel, onPrimary, true)}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { height: QUICK_APPROVAL_CARD_HEIGHT, borderRadius: Radius.lg, overflow: 'hidden' },
  flex: { flex: 1 },
  band: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  body: { flex: 1, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, gap: Spacing.xs },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  badge: {
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  time: { flex: 1, textAlign: 'right' },
  actions: { height: ACTION_ROW_HEIGHT, flexDirection: 'row', borderTopWidth: BorderWidth.hairline },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.sm },
  actionDivider: { width: BorderWidth.hairline },
  dimmed: { opacity: 0.4 },
})
