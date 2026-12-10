import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon } from 'phosphor-react-native'
import { RangePickerButton } from '@/components/analytics/RangePickerButton'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { StatRow } from '@/components/analytics/StatRow'
import { StatStrip } from '@/components/analytics/StatStrip'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { ControlChart } from '@/components/charts/ControlChart'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useAutonomies } from '@/hooks/analytics/useAutonomies'
import { useControlPerformances } from '@/hooks/analytics/useControlPerformances'
import { usePalette } from '@/hooks/theme/usePalette'
import { useParameterEditAccess } from '@/hooks/farm/useParameterEditAccess'
import { useAuthStore } from '@/stores/authStore'
import type { AnalyticsRange, FuzzyTuning, LoadUsage, TuningChange } from '@/types'
import { getAxisBounds, isUsageDue, summarizeValues } from '@/utils/analytics.utils'
import { formatDateTime, formatVietnamDayMonthOf, formatVietnamTime } from '@/utils/date.utils'
import { formatFuzzyTuningValue, getFuzzyTuningLabel, getRoleLabel } from '@/utils/label.utils'
import { RETURN_TO_ANALYTICS } from '@/utils/navigation.utils'
import { formatDecimal, formatPercentValue } from '@/utils/number.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

interface ControlTabProps {
  scope: AnalyticsScope
}

// Số một chữ số lẻ, chưa có thì "_"
function formatOneDecimal(value: number | null | undefined): string {
  return value === null || value === undefined ? '_' : formatDecimal(value, 1)
}

function getTimeFormatter(range: AnalyticsRange): (isoDate: string) => string {
  return range === '7d' || range === '30d' ? formatVietnamDayMonthOf : formatVietnamTime
}

// "Bơm 120/2.000 giờ · 300/50.000 lần" như web
function formatUsage(label: string, usage: LoadUsage, limit: LoadUsage): string {
  return t('{load} {hours}/{hourLimit} giờ · {switches}/{switchLimit} lần', {
    load: label,
    hours: formatDecimal(usage.hours, 0),
    hourLimit: formatDecimal(limit.hours, 0),
    switches: formatDecimal(usage.switches, 0),
    switchLimit: formatDecimal(limit.switches, 0),
  })
}

// Mục "Vận hành tự động" của nhóm Thiết bị (theo Zone, đặc tả §6), như thẻ "Hiệu quả vận hành tự động" của web:
// bốn số tóm tắt, độ ẩm chồng mức chạy phun sương, quạt với mốc đổi hệ số, thời gian chạy từ lần bảo trì trước so với mốc,
// hệ số mờ đang áp kèm nút "Chỉnh hệ số mờ"
export function ControlTab({ scope }: ControlTabProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const zone = scope.focusZone
  const zoneId = zone?._id ?? ''
  const houseId = scope.house?._id ?? ''
  // Farm có chuyên gia thì chủ trại chỉ xem hệ số, không có nút chỉnh (BR-22, G-42)
  const { canEdit: canEditTuning } = useParameterEditAccess('editFuzzyTuning', scope.house?.farm_id ?? '')
  const performances = useControlPerformances(zoneId ? [zoneId] : [], scope.range)
  const autonomies = useAutonomies(zoneId ? [zoneId] : [], scope.range)
  const [openChange, setOpenChange] = useState<TuningChange | null>(null)
  const performance = performances.byZone.get(zoneId)
  const autonomy = autonomies.byZone.get(zoneId)
  const stats = performance?.stats
  const series = performance?.series ?? []
  const times = series.map(point => point.timestamp)
  const humidity = series.map(point => point.humidity)
  const formatTime = getTimeFormatter(scope.range)
  const thresholds = performance?.thresholds
  const changes = performance?.tuning_changes ?? []
  const tuning = performance?.fuzzy_tuning
  // Mốc đổi hệ số: điểm đầu tiên từ lúc đổi trở đi
  const markerIndexes = changes.map(change => times.findIndex(time => time >= change.changed_at)).filter(index => index >= 0)
  const humiditySummary = summarizeValues(humidity)
  // Người đổi lấy từ lịch sử của zone (chỉ có vai trò, không có tên)
  const openHistory = openChange
    ? zone?.fuzzy_tuning_history?.find(entry => entry.changed_at === openChange.changed_at)
    : undefined

  const openTuning = () =>
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId, section: 'fuzzy', zoneId, edit: '1', returnTo: RETURN_TO_ANALYTICS },
    })

  if (!zone) return null

  return (
    <Card style={styles.card}>
      <SectionHeader
        title={t('Hiệu quả vận hành tự động')}
        subtitle={t('Hệ thống tự điều khiển được bao nhiêu phần thời gian, và giữ độ ẩm, nhiệt độ trong ngưỡng tốt đến đâu')}
        action={<RangePickerButton scope={scope} />}
      />
      <StatStrip
        items={[
          {
            label: t('Thời gian chạy tự động'),
            value: formatOneDecimal(autonomy?.auto_mode_pct),
            unit: '%',
            sub: autonomy
              ? t('{count} lần điều khiển tay · {minutes} phút', {
                  count: formatDecimal(autonomy.override_count, 0),
                  minutes: formatDecimal(autonomy.manual_minutes, 0),
                })
              : t('Chưa đủ dữ liệu'),
          },
          {
            label: t('Độ ẩm trong ngưỡng'),
            value: formatOneDecimal(stats?.humidityInRangePct),
            unit: '%',
            sub: thresholds
              ? t('Ngưỡng {min}–{max}{unit}', { min: thresholds.humidity_min, max: thresholds.humidity_max, unit: '%' })
              : t('Chưa đủ dữ liệu'),
          },
          {
            label: t('Nhiệt độ trong ngưỡng'),
            value: formatOneDecimal(stats?.temperatureInRangePct),
            unit: '%',
            sub: thresholds
              ? t('Ngưỡng {min}–{max}{unit}', { min: thresholds.temp_min, max: thresholds.temp_max, unit: '°C' })
              : t('Chưa đủ dữ liệu'),
          },
          {
            label: t('Số lần bật tắt mỗi giờ'),
            value: `${formatOneDecimal(stats?.mistingSwitchesPerHour)} · ${formatOneDecimal(stats?.ventilationSwitchesPerHour)}`,
            sub: t('Phun sương · Quạt'),
          },
        ]}
      />
      <View style={styles.block}>
        <ChartFrame
          title={t('Độ ẩm và mức chạy do bộ điều khiển đặt')}
          summary={
            humiditySummary
              ? t('Độ ẩm thấp nhất {min}, cao nhất {max}', {
                  min: formatPercentValue(humiditySummary.min),
                  max: formatPercentValue(humiditySummary.max),
                })
              : t('Hiệu quả vận hành tự động')
          }
          isLoading={performances.isLoading || autonomies.isLoading}
          isError={performances.isError || autonomies.isError}
          isEmpty={series.length === 0 || !thresholds}
          isFetching={performances.isFetching && !performances.isLoading}
          onRetry={() => {
            performances.refetch()
            autonomies.refetch()
          }}
          emptyMessage={t('Chưa có dữ liệu điều khiển trong khoảng này. Bộ điều khiển cần đang gửi số đo.')}
          emptyAction={scope.range !== '30d' ? { label: t('Xem 30 ngày'), onPress: () => scope.selectRange('30d') } : undefined}
          legend={[
            { label: t('Độ ẩm'), color: palette.houseHealthy },
            { label: t('Phun sương %'), color: palette.text },
            { label: t('Quạt %'), color: palette.textSecondary },
          ]}
        >
          {width =>
            thresholds ? (
              <ControlChart
                width={width}
                height={CHART_HEIGHT}
                times={times}
                formatTime={formatTime}
                humidity={humidity}
                misting={series.map(point => point.misting_pct)}
                ventilation={series.map(point => point.ventilation_pct)}
                humidityBounds={{ min: thresholds.humidity_min, max: thresholds.humidity_max }}
                axis={getAxisBounds(humidity, [thresholds.humidity_min, thresholds.humidity_max])}
                markerIndexes={markerIndexes}
              />
            ) : null
          }
        </ChartFrame>
        {series.length > 0 && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Vạch đứng là lúc đổi hệ số mờ, để so cách điều khiển trước và sau. Chạm một mốc bên dưới để xem đã đổi gì.')}
          </Text>
        )}
        {changes.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.markers}>
            {changes.map(change => (
              <Pressable
                key={change.changed_at}
                onPress={() => setOpenChange(change)}
                // Chip thấp hơn 44 nên nới vùng chạm (MOBILE_GUIDE 3.7)
                hitSlop={Spacing.sm}
                style={[styles.marker, { borderColor: palette.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('Đổi hệ số lúc {time}', { time: formatDateTime(change.changed_at) })}
              >
                <Text variant="small" color={palette.text}>
                  {t('Đổi hệ số {time}', { time: formatDateTime(change.changed_at) })}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Tiến độ tới mốc bảo trì theo thời gian chạy của từng bộ điều khiển; tới mốc thì chữ cam */}
      {performance && performance.relay_usage.length > 0 && (
        <View style={[styles.block, styles.divided, { borderTopColor: palette.divider }]}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {t('Thời gian chạy từ lần bảo trì trước, so với mốc cần bảo trì')}
          </Text>
          {performance.relay_usage.map(usage => {
            const limits = performance.service_limits
            const isPumpDue =
              isUsageDue(usage.misting.hours, limits.misting.hours) || isUsageDue(usage.misting.switches, limits.misting.switches)
            const isFanDue =
              isUsageDue(usage.ventilation.hours, limits.ventilation.hours) ||
              isUsageDue(usage.ventilation.switches, limits.ventilation.switches)
            return (
              <View key={usage.device_id} style={styles.usage}>
                <View style={styles.deviceRow}>
                  <Text variant="small" weight="semiBold">
                    {usage.device_id}
                  </Text>
                  <SimulatedBadge simulated={usage.simulated} />
                </View>
                <Text variant="small" color={isPumpDue ? palette.alert : palette.text}>
                  {formatUsage(t('Bơm'), usage.misting, limits.misting)}
                  {isPumpDue ? ` · ${t('đã tới mốc bảo trì')}` : ''}
                </Text>
                <Text variant="small" color={isFanDue ? palette.alert : palette.text}>
                  {formatUsage(t('Quạt'), usage.ventilation, limits.ventilation)}
                  {isFanDue ? ` · ${t('đã tới mốc bảo trì')}` : ''}
                </Text>
              </View>
            )
          })}
          {canPerform(user, 'viewMaintenance') && (
            <Button label={t('Xem kế hoạch bảo trì')} variant="link" size="sm" onPress={() => router.push('/maintenance')} />
          )}
        </View>
      )}

      {/* Hệ số điều khiển đang áp dụng và nút chỉnh, như web */}
      {tuning && (
        <View style={[styles.block, styles.divided, { borderTopColor: palette.divider }]}>
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Hệ số mờ hiện tại: dải biên độ ẩm {humidityBand}%RH · dải biên nhiệt độ {temperatureBand}°C · mức quạt khử ẩm {fanDryLevel}% · chu kỳ điều khiển {window} giây · lọc nhiễu số đo {filter}',
              {
                humidityBand: formatOneDecimal(tuning.fuzzy_humidity_band),
                temperatureBand: formatOneDecimal(tuning.fuzzy_temp_band),
                fanDryLevel: tuning.fuzzy_fan_dry_level === undefined ? '_' : formatDecimal(tuning.fuzzy_fan_dry_level, 0),
                window: tuning.fuzzy_window_sec === undefined ? '_' : formatDecimal(tuning.fuzzy_window_sec, 0),
                filter: tuning.fuzzy_input_filter === false ? t('tắt') : t('bật'),
              },
            )}
            {stats ? ` · ${t('{count} mẫu', { count: formatDecimal(stats.sampleCount, 0) })}` : ''}
          </Text>
          {canEditTuning && (
            <Button label={t('Chỉnh hệ số mờ')} variant="outline" size="md" onPress={openTuning} />
          )}
        </View>
      )}

      {/* Nhật ký relay của Zone (ENV-FR-031, ANALYTICS-FR-018, 019): từng lần đổi kèm nguyên nhân, rà soát đóng cắt — chỗ web đặt
          relayLogPath */}
      {canPerform(user, 'viewRelayLog') && (
        <View style={[styles.block, styles.divided, { borderTopColor: palette.divider }]}>
          <Button
            label={t('Xem nhật ký relay')}
            variant="link"
            size="sm"
            trailingIcon={CaretRightIcon}
            onPress={() => router.push({ pathname: '/relay-log/[zoneId]', params: { zoneId, zoneName: zone.name } })}
          />
        </View>
      )}

      <BottomSheet visible={openChange !== null} onClose={() => setOpenChange(null)}>
        <Text variant="heading">{t('Đổi hệ số')}</Text>
        <Text variant="small" color={palette.textSecondary}>
          {openChange ? formatDateTime(openChange.changed_at) : ''}
          {openHistory?.changed_by_role ? ` · ${getRoleLabel(openHistory.changed_by_role)}` : ''}
        </Text>
        <View style={styles.stats}>
          {openChange &&
            (Object.keys(openChange.new_values) as (keyof FuzzyTuning)[]).map(key => (
              <StatRow
                key={key}
                label={getFuzzyTuningLabel(key).label}
                value={`${formatFuzzyTuningValue(key, openHistory?.old_values[key])} → ${formatFuzzyTuningValue(key, openChange.new_values[key])}`}
              />
            ))}
        </View>
      </BottomSheet>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.lg },
  block: { gap: Spacing.sm },
  divided: { borderTopWidth: BorderWidth.hairline, paddingTop: Spacing.lg },
  usage: { gap: Spacing.xs },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  stats: { gap: Spacing.sm },
  markers: { gap: Spacing.sm },
  marker: {
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
})
