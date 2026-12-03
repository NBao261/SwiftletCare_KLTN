import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useVerdictStats } from '@/hooks/alert/useVerdictStats'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertType, VerdictStat } from '@/types'
import { getAlertTypeLabel } from '@/utils/label.utils'
import { RETURN_TO_ANALYTICS } from '@/utils/navigation.utils'
import type { SettingsSectionKind } from '@/utils/settingsSection.utils'
import { t } from '@/utils/i18n.utils'

const CARD_SKELETON_HEIGHT = 132
const BAR_HEIGHT = 8

// Tham số phát hiện chỉnh được cho từng loại cảnh báo suy luận (EXPERT-FR-008): tiếng ồn bất thường theo Zone, tỷ lệ về tổ theo nhà.
// Loại khác (cảm biến bất thường, dự báo vượt ngưỡng) không có tham số phát hiện riêng nên không có nút
const TUNING_SECTION: Partial<Record<AlertType, SettingsSectionKind>> = {
  NOISE_ANOMALY: 'detection',
  LOW_RETURN_RATE: 'bird-count',
}

interface VerdictStatsTabProps {
  // Chỉ cần farm, nhà, tầng đang xem: dùng được cả ở màn Phân tích chuyên gia
  scope: Pick<AnalyticsScope, 'farm' | 'house' | 'focusZone'>
}

/** Tab Kiểm chứng của chuyên gia: mỗi loại cảnh báo suy luận ở farm đang xem có bao nhiêu được xác nhận đúng, bị bác bỏ, còn chờ, và
 * tỷ lệ đúng trên số đã kiểm chứng (EXPERT-FR-003). Tỷ lệ đúng thấp là dấu hiệu tham số phát hiện đang nhạy quá, nên thẻ có nút mở
 * thẳng mục tham số của nhà đang xem (EXPERT-FR-008) */
export function VerdictStatsTab({ scope }: VerdictStatsTabProps) {
  const palette = usePalette()
  const statsQuery = useVerdictStats(scope.farm?._id)

  if (statsQuery.isLoading) return <Skeleton width="100%" height={CARD_SKELETON_HEIGHT} radius={Radius.lg} />
  if (statsQuery.isError) {
    return (
      <EmptyState
        message={t('Không tải được tỷ lệ kiểm chứng')}
        actionLabel={t('Thử lại')}
        onAction={() => statsQuery.refetch()}
      />
    )
  }
  const stats = (statsQuery.data ?? []).filter(stat => stat.confirmed + stat.rejected + stat.pending > 0)
  if (stats.length === 0) return <EmptyState message={t('Farm chưa có cảnh báo suy luận nào')} />

  // Nút tắt mở Cài đặt nhà bản chuyên gia: tự chọn tab lớn, mở nhóm, cuộn tới mục và mở sẵn chế độ sửa (getExpertSettingsPlace).
  // Tham số phát hiện theo tầng nên cần một tầng (tầng đang chọn ở Phân tích, chưa chọn thì tầng đầu); nhà chưa có tầng thì không có nút
  const focusZone = scope.focusZone
  const openTuning = (section: SettingsSectionKind) => {
    if (!scope.house || (section === 'detection' && !focusZone)) return
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: {
        houseId: scope.house._id,
        section,
        zoneId: section === 'detection' ? (focusZone?._id ?? '') : '',
        edit: '1',
        returnTo: RETURN_TO_ANALYTICS,
      },
    })
  }

  const renderStat = (stat: VerdictStat) => {
    const decided = stat.confirmed + stat.rejected
    const confirmedRatio = decided > 0 ? stat.confirmed / decided : 0
    const tuningSection = TUNING_SECTION[stat.type]
    const section = tuningSection === 'detection' && !focusZone ? undefined : tuningSection
    return (
      <Card key={stat.type}>
        <View style={styles.titleRow}>
          <Text variant="body" weight="semiBold" style={styles.flex}>
            {getAlertTypeLabel(stat.type)}
          </Text>
          <Text variant="heading" weight="semiBold">
            {stat.confirmedPct === null ? '_' : `${stat.confirmedPct}%`}
          </Text>
        </View>
        {/* Thanh tỷ lệ đúng: phần đậm là số đã xác nhận đúng trên số đã kiểm chứng */}
        <View
          style={[styles.bar, { backgroundColor: palette.surfaceStrong }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={[styles.barFill, { backgroundColor: palette.text, width: `${Math.round(confirmedRatio * 100)}%` }]} />
        </View>
        <Text variant="small" color={palette.textSecondary}>
          {t('{confirmed} đúng · {rejected} bác bỏ · {pending} chờ kết luận', {
            confirmed: stat.confirmed,
            rejected: stat.rejected,
            pending: stat.pending,
          })}
        </Text>
        {section && scope.house && (
          <Button
            label={
              section === 'detection'
                ? t('Chỉnh tham số phát hiện của {house} › {zone}', { house: scope.house.name, zone: focusZone?.name ?? '_' })
                : t('Chỉnh mức giảm tỷ lệ về tổ của {house}', { house: scope.house.name })
            }
            variant="secondary"
            size="sm"
            onPress={() => openTuning(section)}
          />
        )}
      </Card>
    )
  }

  return (
    <View style={styles.list}>
      <Text variant="small" color={palette.textSecondary}>
        {t('Tỷ lệ đúng tính trên số cảnh báo đã kiểm chứng ở {farm}. Tỷ lệ thấp thì tham số phát hiện có thể đang nhạy quá.', {
          farm: scope.farm?.name ?? '_',
        })}
      </Text>
      {stats.map(renderStat)}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: Spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  bar: { height: BAR_HEIGHT, borderRadius: Radius.full, overflow: 'hidden' },
  barFill: { height: BAR_HEIGHT, borderRadius: Radius.full },
})
