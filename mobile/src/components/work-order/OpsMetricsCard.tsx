import { StyleSheet } from 'react-native'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { StatStrip } from '@/components/analytics/StatStrip'
import { RetryLine } from '@/components/common/RetryLine'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useOpsMetrics } from '@/hooks/work-order/useOpsMetrics'
import { useWorkOrderCount } from '@/hooks/work-order/useWorkOrderCount'
import { t } from '@/utils/i18n.utils'
import { buildOpsMetricItems } from '@/utils/opsMetrics.utils'

// Cao của dải 4 ô lúc chờ (2 hàng, mỗi hàng nhãn, số, dòng phụ)
const STRIP_SKELETON_HEIGHT = 196

interface OpsMetricsCardProps {
  // null: đang xem tất cả trang trại, số liệu cần một farm
  farmId: string | null
  // null: cả farm
  houseId: string | null
}

// Thẻ "Xử lý sự cố" của chủ trại ở màn Phiếu công việc, như thẻ của web (OPS-FR-009, BR-40): MTTA, MTTR, bảo trì đúng hạn
// trong 30 ngày và số phiếu chưa đóng, theo farm và nhà đang lọc. Số thống kê không tô màu; thiếu số thì "_"
export function OpsMetricsCard({ farmId, houseId }: OpsMetricsCardProps) {
  const palette = usePalette()
  const metrics = useOpsMetrics(farmId ?? undefined, houseId ?? undefined, true)
  const openCount = useWorkOrderCount(
    houseId ? { houseId, open: 'true' } : { farmId: farmId ?? '', open: 'true' },
    Boolean(farmId),
  )
  // Chung một trạng thái tải để không hiện "_" thay cho số chưa tải xong
  const isLoading = metrics.isLoading || openCount.isLoading

  const renderBody = () => {
    if (!farmId) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chọn một trang trại ở hàng lọc để xem số liệu xử lý sự cố')}
        </Text>
      )
    }
    if (isLoading) return <Skeleton width="100%" height={STRIP_SKELETON_HEIGHT} radius={Radius.md} />
    if (metrics.isError || !metrics.data) {
      return (
        <RetryLine
          message={t('Không tải được số liệu xử lý sự cố')}
          onRetry={() => {
            void metrics.refetch()
            void openCount.refetch()
          }}
          isRetrying={metrics.isFetching}
        />
      )
    }
    return <StatStrip items={buildOpsMetricItems(metrics.data, openCount.data)} />
  }

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('Xử lý sự cố')} subtitle={t('30 ngày gần nhất')} />
      {renderBody()}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
})
