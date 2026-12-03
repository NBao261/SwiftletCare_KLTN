import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useVerdictStats } from '@/hooks/alert/useVerdictStats'
import { usePalette } from '@/hooks/theme/usePalette'
import { getSensitivityNote } from '@/utils/alert.utils'
import { getAlertTypeLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

interface SensitivityNoteProps {
  zoneId: string
}

// Ghi chú độ nhạy dưới bảng Tham số phát hiện (như web, DetectionColumn): từ kết luận của các cảnh báo suy luận ở Zone
// (GET /alerts/verdict-stats?zoneId=), cho biết chưa có kết luận, mọi cảnh báo đều đúng, hay loại nào báo động giả nhiều kèm gợi ý.
// Tải lỗi hoặc đang tải thì không hiện gì, bảng tham số vẫn dùng được
export function SensitivityNote({ zoneId }: SensitivityNoteProps) {
  const palette = usePalette()
  const statsQuery = useVerdictStats(undefined, zoneId)
  if (!statsQuery.data) return null
  const note = getSensitivityNote(statsQuery.data)

  return (
    <View style={[styles.block, { backgroundColor: palette.background }]}>
      {note.kind === 'noVerdicts' && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa có cảnh báo nào được kết luận trong kỳ, chưa đủ để đánh giá các tham số này.')}
        </Text>
      )}
      {note.kind === 'allConfirmed' && (
        <Text variant="small">
          {t('Mọi cảnh báo trong kỳ đều được xác nhận đúng ({count}/{count}).', { count: note.total })}
        </Text>
      )}
      {note.kind === 'falseAlarms' && (
        <>
          <View style={styles.titleRow}>
            <Text variant="small" weight="semiBold" style={styles.flex}>
              {t('Khuyến nghị độ nhạy')}
            </Text>
            <Text variant="small" weight="semiBold">
              {t('{percent} % báo động giả ({rejected}/{total})', { percent: note.percent, rejected: note.rejected, total: note.total })}
            </Text>
          </View>
          <Text variant="small" color={palette.textSecondary}>
            {t('Cảnh báo {type} có tỷ lệ báo động giả cao. Khuyến nghị: {hint}', {
              type: getAlertTypeLabel(note.type),
              hint: note.type === 'NOISE_ANOMALY' ? t('Tăng mức ồn vượt nền.') : t('Điều chỉnh tham số phát hiện tương ứng.'),
            })}
          </Text>
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  block: { borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
})
