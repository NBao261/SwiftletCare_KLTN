import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Alert } from '@/types'
import { getVerdictActorName } from '@/utils/alertDetail.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getAlertVerdictLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

// Backend trả tối đa 10 kết luận gần nhất (api-spec AlertEvidence.earlier_verdicts); hiện sẵn 3 như web
const MAX_EARLIER_VERDICTS = 10
const VISIBLE_VERDICTS = 3

interface EarlierVerdictListProps {
  verdicts: Alert[]
  // Cảnh báo mức nhà (tỉ lệ về tổ giảm) không có Zone: kết luận cũ là của nhà
  isHouseLevel: boolean
}

/** "Kết luận trước đây cùng loại tại Zone" như web: số kết luận / 10 gần nhất, mỗi dòng nhãn kết luận, người kết luận (vai trò) ·
 * lúc kết luận, ghi chú; 3 dòng đầu hiện sẵn, còn lại mở bằng "Xem thêm"; trống thì một câu nói kết luận lần này sẽ được lưu */
export function EarlierVerdictList({ verdicts, isHouseLevel }: EarlierVerdictListProps) {
  const palette = usePalette()
  const [isExpanded, setExpanded] = useState(false)
  const shown = isExpanded ? verdicts : verdicts.slice(0, VISIBLE_VERDICTS)

  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <Text variant="small" weight="semiBold" style={styles.flex}>
          {isHouseLevel ? t('Kết luận trước đây cùng loại tại nhà yến') : t('Kết luận trước đây cùng loại tại Zone')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('{count}/{max} kết luận gần nhất', { count: verdicts.length, max: MAX_EARLIER_VERDICTS })}
        </Text>
      </View>
      {verdicts.length === 0 ? (
        <Text variant="small" color={palette.textSecondary}>
          {isHouseLevel
            ? t('Nhà yến chưa có kết luận nào cho loại cảnh báo này; kết luận của bạn sẽ được lưu lại.')
            : t('Zone chưa có kết luận nào cho loại cảnh báo này; kết luận của bạn sẽ được lưu lại.')}
        </Text>
      ) : (
        <>
          {shown.map(item => {
            const verdict = item.expert_verdict
            return (
              <View key={item._id} style={styles.row}>
                <View style={[styles.tag, { backgroundColor: palette.surfaceStrong }]}>
                  <Text variant="small" weight="semiBold">
                    {getAlertVerdictLabel(verdict)}
                  </Text>
                </View>
                <View style={styles.texts}>
                  <Text variant="small">
                    <Text variant="small" weight="semiBold">
                      {verdict ? getVerdictActorName(verdict) : t('Chuyên gia')}
                    </Text>
                    <Text variant="small" color={palette.textSecondary}>
                      {` (${verdict?.role === 'FARM_OWNER' ? t('Chủ trại') : t('Chuyên gia')}) · ${formatDateTime(verdict?.at ?? item.created_at)}`}
                    </Text>
                  </Text>
                  {verdict?.note ? (
                    <Text variant="small" color={palette.textSecondary}>
                      {`"${verdict.note}"`}
                    </Text>
                  ) : null}
                </View>
              </View>
            )
          })}
          {verdicts.length > VISIBLE_VERDICTS && (
            <Button
              label={isExpanded ? t('Thu gọn') : t('Xem thêm {count} kết luận', { count: verdicts.length - VISIBLE_VERDICTS })}
              variant="link"
              onPress={() => setExpanded(current => !current)}
              style={styles.more}
            />
          )}
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  tag: { borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  more: { alignSelf: 'flex-start' },
})
