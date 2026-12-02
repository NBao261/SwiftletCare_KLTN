import { StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { RetryLine } from '@/components/common/RetryLine'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useHealthEvaluation } from '@/hooks/health/useHealthEvaluation'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatAgreementIndex, formatRatioPercent } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_HEIGHT = 140

interface HealthEvaluationCardProps {
  houseId: string
  from: string
  to: string
}

// Thẻ "Độ khớp với người chấm" ở đầu danh sách ngày lệch (ANALYTICS-FR-014, NFR-14), cùng các số như web (DisagreementsSection): số lượt
// chấm, % khớp kèm khoảng tin cậy 95 %, Kappa và Gwet's AC1, tỷ lệ báo động giả gộp và theo từng nguồn. Số thiếu ghi "_"
export function HealthEvaluationCard({ houseId, from, to }: HealthEvaluationCardProps) {
  const palette = usePalette()
  const evaluationQuery = useHealthEvaluation(houseId, from, to, true)

  if (evaluationQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} />
  if (evaluationQuery.isError || !evaluationQuery.data) {
    return (
      <RetryLine
        message={t('Không tải được độ khớp')}
        onRetry={() => evaluationQuery.refetch()}
        isRetrying={evaluationQuery.isFetching}
      />
    )
  }
  const evaluation = evaluationQuery.data
  const agreement = evaluation.agreement
  const falseAlarm = evaluation.false_alarm_rate
  const sources = [
    t('Môi trường {value}', { value: formatRatioPercent(falseAlarm.environment) }),
    t('Không khí {value}', { value: formatRatioPercent(falseAlarm.air) }),
    t('Đàn chim {value}', { value: formatRatioPercent(falseAlarm.flock) }),
    t('Tiếng ồn {value}', { value: formatRatioPercent(falseAlarm.noise) }),
  ]

  return (
    <Card>
      <Text variant="body" weight="semiBold">
        {t('Độ khớp với người chấm')}
      </Text>
      <View>
        <StatRow
          label={t('Số lượt chấm')}
          value={
            evaluation.insufficient_data_count > 0
              ? t('{count} (thêm {missing} ngày thiếu dữ liệu)', {
                  count: evaluation.rated_count,
                  missing: evaluation.insufficient_data_count,
                })
              : String(evaluation.rated_count)
          }
        />
        <StatRow label={t('Khớp với hệ thống')} value={formatRatioPercent(agreement?.value)} />
        {agreement && (
          <StatRow
            label={t('Khoảng tin cậy 95 %')}
            value={`${formatRatioPercent(agreement.ci_low)} – ${formatRatioPercent(agreement.ci_high)}`}
          />
        )}
        <StatRow
          label={t('Kappa / Gwet AC1')}
          value={`${formatAgreementIndex(evaluation.weighted_kappa)} / ${formatAgreementIndex(evaluation.gwet_ac1)}`}
        />
        <StatRow label={t('Báo động giả')} value={formatRatioPercent(falseAlarm.combined)} />
      </View>
      <Text variant="small" color={palette.textSecondary} style={styles.sources}>
        {sources.join(' · ')}
      </Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  sources: { marginTop: Spacing.xs },
})
