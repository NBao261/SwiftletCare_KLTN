import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useSwitchingReview } from '@/hooks/analytics/useSwitchingReview'
import { usePalette } from '@/hooks/theme/usePalette'
import type { SwitchingReviewRelay } from '@/types'
import { t } from '@/utils/i18n.utils'
import { getRelayLabel } from '@/utils/label.utils'
import { formatDuration } from '@/utils/relay.utils'
import { formatCauseCounts } from '@/utils/relayLog.utils'

const SKELETON_HEIGHT = 120
const BAR_HEIGHT = 6
const SECOND_MS = 1000

interface SwitchingReviewCardProps {
  zoneId: string
  date: string
  // Có đề xuất hệ số chờ duyệt mà người xem quyết được: nút mở danh sách đề xuất
  onOpenProposals?: () => void
}

// Một relay của một Bộ điều khiển: số lần tự động so với hạn mức (cam khi vượt), các lần theo nguyên nhân, thời gian bật, chu kỳ
// ngắn (cam khi có)
function ReviewRelayRow({ row, hasDivider }: { row: SwitchingReviewRelay; hasDivider: boolean }) {
  const palette = usePalette()
  const ratio = row.budget > 0 ? Math.min(row.auto_switches / row.budget, 1) : 0
  const notCounted = row.switches - row.auto_switches
  const causes = formatCauseCounts(row.by_cause)

  return (
    <View style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}>
      <View style={styles.rowHeader}>
        <Text variant="body" weight="semiBold" style={styles.flex}>
          {row.device_id ? `${getRelayLabel(row.relay)} · ${row.device_id}` : getRelayLabel(row.relay)}
        </Text>
        <Text variant="small" weight="semiBold" color={row.over_budget ? palette.alert : palette.text}>
          {t('{count}/{budget} lần tự động', { count: row.auto_switches, budget: row.budget })}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: palette.surfaceStrong }]}>
        <View
          style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: row.over_budget ? palette.alert : palette.text }]}
        />
      </View>
      <Text variant="small" color={palette.textSecondary}>
        {t('Bật {duration} · {count} lần đổi', { duration: formatDuration(row.on_sec * SECOND_MS), count: row.switches })}
        {causes ? ` · ${causes}` : ''}
      </Text>
      {notCounted > 0 && (
        <Text variant="small" color={palette.textSecondary}>
          {t('{count} lần tay hoặc bị ép không tính hạn mức', { count: notCounted })}
        </Text>
      )}
      <Text
        variant="small"
        weight={row.short_cycles > 0 ? 'semiBold' : 'regular'}
        color={row.short_cycles > 0 ? palette.alert : palette.textSecondary}
      >
        {t('{count} chu kỳ ngắn', { count: row.short_cycles })}
      </Text>
    </View>
  )
}

// Thẻ rà soát đóng cắt một ngày ở đầu trang nhật ký relay (ANALYTICS-FR-019, BR-48), như thẻ cùng tên của web: không sửa hệ số tại
// đây; ngày vượt hạn mức hay có chu kỳ ngắn thì nói job đã mở đề xuất hệ số hay vì sao chưa
export function SwitchingReviewCard({ zoneId, date, onOpenProposals }: SwitchingReviewCardProps) {
  const palette = usePalette()
  const review = useSwitchingReview(zoneId, date)
  const data = review.data

  const renderBody = () => {
    if (review.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.md} />
    if (review.isError || !data) {
      return (
        <EmptyState message={t('Không tải được rà soát đóng cắt')} actionLabel={t('Thử lại')} onAction={() => review.refetch()} />
      )
    }
    if (data.relays.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Ngày này không có lần đóng cắt nào của phun sương hay quạt.')}
        </Text>
      )
    }
    return (
      <>
        {data.relays.map((row, index) => (
          <ReviewRelayRow key={`${row.node_id}-${row.relay}`} row={row} hasDivider={index < data.relays.length - 1} />
        ))}
        {!data.needs_review && (
          <Text variant="small" color={palette.textSecondary}>
            {data.reason ?? t('Mọi relay trong hạn mức, không có chu kỳ ngắn.')}
          </Text>
        )}
        {data.needs_review && data.proposal && (
          <View style={styles.proposal}>
            <Text variant="small" color={palette.text}>
              {data.proposal.status === 'PROPOSED'
                ? t('Hệ thống đã mở một đề xuất hệ số ít đóng cắt hơn, đang chờ duyệt.')
                : t('Hệ thống đã mở một đề xuất hệ số cho ngày này.')}
            </Text>
            {data.proposal.status === 'PROPOSED' && onOpenProposals && (
              <Button label={t('Xem đề xuất hệ số')} variant="outline" size="sm" onPress={onOpenProposals} />
            )}
          </View>
        )}
        {data.needs_review && !data.proposal && data.reason ? (
          <Text variant="small" color={palette.textSecondary}>
            {data.reason}
          </Text>
        ) : null}
      </>
    )
  }

  return (
    <Card style={styles.card}>
      <Text variant="body" weight="semiBold">
        {t('Rà soát đóng cắt')}
      </Text>
      {renderBody()}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  row: { gap: Spacing.xs, paddingBottom: Spacing.sm },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  track: { height: BAR_HEIGHT, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: BAR_HEIGHT, borderRadius: Radius.full },
  proposal: { gap: Spacing.sm },
  flex: { flex: 1 },
})
