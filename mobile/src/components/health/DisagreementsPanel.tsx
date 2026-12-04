import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { StatStrip, type StatItem } from '@/components/analytics/StatStrip'
import { DisagreementDayCard } from '@/components/health/DisagreementDayCard'
import { RetryLine } from '@/components/common/RetryLine'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useFarmHealthDisagreements } from '@/hooks/health/useFarmHealthDisagreements'
import { useHealthDisagreements } from '@/hooks/health/useHealthDisagreements'
import { useHealthEvaluation } from '@/hooks/health/useHealthEvaluation'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Farm, HealthEvaluation, House } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'
import {
  HEALTH_SOURCES,
  countDisagreements,
  formatAgreementIndex,
  formatEvaluationRate,
  formatHealthDate,
  getHealthSourceLabel,
  shiftDate,
} from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'

// Như web: xem 7 / 14 / 30 / 90 ngày gần nhất (kể cả hôm nay), mặc định 14
type RangeDays = '7' | '14' | '30' | '90'
const DEFAULT_RANGE: RangeDays = '14'
// Như web: mặc định xem mọi nhà của trang trại
type ScopeMode = 'farm' | 'house'
const STRIP_SKELETON_HEIGHT = 168
const CARD_SKELETON_HEIGHT = 220

interface DisagreementsPanelProps {
  farm: Farm | null
  // null: đang xem "Tất cả nhà" ở hàng lọc — chỉ còn phạm vi cả trang trại
  house: House | null
  // Mở mức chỉ số của một nhà (Cài đặt nhà)
  onOpenLevels: (houseId: string) => void
}

// Bốn ô độ khớp như dải số của web (GET /health-reports/evaluation): số lượt đánh giá, mức khớp (khoảng dao động), chỉ số khớp có
// trọng số (kappa, AC1), báo nặng nhầm khi người đánh giá chọn Tốt (chung, rồi từng nguồn)
function buildEvaluationItems(evaluation: HealthEvaluation, dayCount: number, disagreementCount: number): StatItem[] {
  const agreement = evaluation.agreement
  return [
    {
      label: t('Số lượt đánh giá'),
      value: String(evaluation.rated_count),
      sub: t('{days} ngày · {n} lượt khác hệ thống', { days: dayCount, n: disagreementCount }),
    },
    {
      label: t('Mức khớp với hệ thống'),
      value: formatEvaluationRate(agreement?.value),
      sub: agreement
        ? t('Dao động từ {low} đến {high}', { low: formatEvaluationRate(agreement.ci_low), high: formatEvaluationRate(agreement.ci_high) })
        : t('Chưa đủ lượt đánh giá để tính khoảng dao động'),
    },
    {
      label: t('Chỉ số khớp có trọng số'),
      value: `κ ${formatAgreementIndex(evaluation.weighted_kappa)}`,
      sub: t('AC1 {value} · càng gần 1 càng khớp', { value: formatAgreementIndex(evaluation.gwet_ac1) }),
    },
    {
      label: t('Hệ thống báo nặng nhầm'),
      value: formatEvaluationRate(evaluation.false_alarm_rate.combined),
      sub: HEALTH_SOURCES.map(
        source => `${getHealthSourceLabel(source)} ${formatEvaluationRate(evaluation.false_alarm_rate[source])}`,
      ).join(' · '),
    },
  ]
}

/** Tab "Ngày lệch" của Sức khoẻ và báo cáo, như thẻ "Ngày đánh giá khác hệ thống" của web (EXPERT-FR-022, ANALYTICS-FR-014): khung lọc
 * (mọi nhà của trang trại hoặc nhà đang chọn; 7 / 14 / 30 / 90 ngày), dải độ khớp giữa người đánh giá và hệ thống, rồi từng ngày có
 * lượt đánh giá khác hệ thống. Chủ trại xem dù farm có chuyên gia hay không, chuyên gia cũng xem; kỹ thuật viên không (backend 403) */
export function DisagreementsPanel({ farm, house, onOpenLevels }: DisagreementsPanelProps) {
  const palette = usePalette()
  const [scopeMode, setScopeMode] = useState<ScopeMode>('farm')
  const [rangeDays, setRangeDays] = useState<RangeDays>(DEFAULT_RANGE)
  const to = getVietnamDate()
  const from = shiftDate(to, 1 - Number(rangeDays))
  // Chưa biết farm thì chỉ xem được nhà đang chọn
  const isFarmScope = (scopeMode === 'farm' || house === null) && farm !== null
  const houseQuery = useHealthDisagreements(house?._id ?? '', from, to, !isFarmScope)
  const farmQuery = useFarmHealthDisagreements(farm?._id ?? '', from, to, isFarmScope)
  const daysQuery = isFarmScope ? farmQuery : houseQuery
  const evaluationQuery = useHealthEvaluation(
    isFarmScope && farm ? { farmId: farm._id } : { houseId: house?._id ?? '' },
    from,
    to,
  )
  const days = daysQuery.data ?? []

  const renderEvaluation = () => {
    if (evaluationQuery.isLoading) {
      return <Skeleton width="100%" height={STRIP_SKELETON_HEIGHT} radius={Radius.md} color={palette.surfaceStrong} />
    }
    if (evaluationQuery.isError || !evaluationQuery.data) {
      return (
        <RetryLine
          message={t('Không tải được độ khớp với hệ thống')}
          onRetry={() => evaluationQuery.refetch()}
          isRetrying={evaluationQuery.isFetching}
        />
      )
    }
    return <StatStrip items={buildEvaluationItems(evaluationQuery.data, days.length, countDisagreements(days))} />
  }

  const renderDays = () => {
    if (daysQuery.isLoading) return <Skeleton width="100%" height={CARD_SKELETON_HEIGHT} radius={Radius.lg} />
    if (daysQuery.isError) {
      return (
        <Card>
          <RetryLine
            message={t('Không tải được các ngày đánh giá khác hệ thống')}
            onRetry={() => daysQuery.refetch()}
            isRetrying={daysQuery.isFetching}
          />
        </Card>
      )
    }
    if (days.length === 0) {
      const ratedCount = evaluationQuery.data?.rated_count ?? 0
      return (
        <Card>
          <Text variant="body" weight="semiBold">
            {t('Không có ngày nào khác hệ thống trong khoảng này')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {ratedCount > 0
              ? t('Cả {n} lượt đánh giá trong {days} ngày qua đều khớp với trạng thái hệ thống lúc đánh giá.', {
                  n: ratedCount,
                  days: rangeDays,
                })
              : t('Chưa có lượt đánh giá nào khác với trạng thái hệ thống trong khoảng đã chọn.')}
          </Text>
        </Card>
      )
    }
    return days.map(day => <DisagreementDayCard key={day.day_id} day={day} onOpenLevels={() => onOpenLevels(day.house_id)} />)
  }

  return (
    <View style={styles.panel}>
      <Card>
        <View style={styles.group}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {t('Phạm vi')}
          </Text>
          <ChoiceChips
            placement="card"
            options={[
              ...(farm ? [{ id: 'farm' as const, label: t('Tất cả nhà') }] : []),
              ...(house ? [{ id: 'house' as const, label: house.name }] : []),
            ]}
            selectedId={isFarmScope ? 'farm' : 'house'}
            onSelect={setScopeMode}
            accessibilityLabel={t('Chọn phạm vi nhà yến')}
          />
        </View>
        <View style={styles.group}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {t('Khoảng thời gian')}
          </Text>
          <ChoiceChips
            placement="card"
            options={(['7', '14', '30', '90'] as const).map(id => ({ id, label: t('{n} ngày', { n: id }) }))}
            selectedId={rangeDays}
            onSelect={setRangeDays}
            accessibilityLabel={t('Chọn khoảng thời gian')}
          />
          <Text variant="small" color={palette.textSecondary}>
            {t('Từ {from} đến {to}', { from: formatHealthDate(from), to: formatHealthDate(to) })}
          </Text>
        </View>
        {renderEvaluation()}
      </Card>
      {renderDays()}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.md },
  group: { gap: Spacing.sm },
})
