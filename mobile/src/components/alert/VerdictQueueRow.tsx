import { StyleSheet, View } from 'react-native'
import { CaretRightIcon } from 'phosphor-react-native'
import { SeverityLabel } from '@/components/alert/SeverityLabel'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Alert } from '@/types'
import { formatTimeAgo } from '@/utils/date.utils'
import { getAlertTypeLabel, getOnsiteObservationLabel } from '@/utils/label.utils'
import { isOnsiteCheckAnswered } from '@/utils/workOrder.utils'
import { t } from '@/utils/i18n.utils'

interface VerdictQueueRowProps {
  alert: Alert
  // Nhà › Zone của cảnh báo
  locationText: string
  onPress: (alert: Alert) => void
}

// Kết quả kiểm tra tại chỗ của thợ (EXPERT-FR-021): đã trả lời thì điều quan sát được, còn chờ thì nói chờ thợ, nhà chưa có thợ
// (không có yêu cầu) thì null
function getOnsiteText(alert: Alert): string | null {
  const checks = alert.onsite_checks ?? []
  if (checks.length === 0) return null
  const answered = [...checks].reverse().find(isOnsiteCheckAnswered)
  if (!answered) return t('Chờ thợ kiểm tại chỗ')
  const observation = answered.observation ? getOnsiteObservationLabel(answered.observation) : t('Đã kiểm')
  return answered.note
    ? t('Thợ kiểm tại chỗ: {observation} · {note}', { observation, note: answered.note })
    : t('Thợ kiểm tại chỗ: {observation}', { observation })
}

// Một cảnh báo suy luận chờ chuyên gia kết luận (MF-04): mức, loại, nơi, lúc, kết quả kiểm tại chỗ và lời nhắc của chủ trại. Chạm mở
// trang chi tiết có bằng chứng ±30 phút và hai nút Bác bỏ / Xác nhận đúng
export function VerdictQueueRow({ alert, locationText, onPress }: VerdictQueueRowProps) {
  const palette = usePalette()
  const onsiteText = getOnsiteText(alert)
  const typeLabel = getAlertTypeLabel(alert.type)

  return (
    <Card
      style={styles.card}
      onPress={() => onPress(alert)}
      accessibilityLabel={[typeLabel, locationText, onsiteText].filter(Boolean).join(', ')}
      accessibilityHint={t('Mở bằng chứng để kết luận')}
    >
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <SeverityLabel severity={alert.severity} />
          <Text variant="body" weight="semiBold" numberOfLines={1} style={styles.flex}>
            {typeLabel}
          </Text>
        </View>
        <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
          {`${locationText} · ${formatTimeAgo(alert.created_at)}`}
        </Text>
        {onsiteText && (
          <View style={[styles.onsite, { backgroundColor: palette.surfaceStrong }]}>
            <Text variant="small" weight="semiBold" numberOfLines={2}>
              {onsiteText}
            </Text>
          </View>
        )}
        {alert.expert_reminded_at && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chủ trại đã nhắc')}
          </Text>
        )}
      </View>
      <CaretRightIcon size={16} color={palette.textSecondary} />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  onsite: { alignSelf: 'flex-start', borderRadius: Radius.md, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
})
