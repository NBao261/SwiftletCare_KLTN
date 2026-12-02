import { StyleSheet, View } from 'react-native'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { EnergyBarChart } from '@/components/charts/EnergyBarChart'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useEnergy } from '@/hooks/analytics/useEnergy'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

interface EnergyCardProps {
  houseId: string
  houseName: string
}

// kWh có một chữ số lẻ; không có dòng đo thì nói rõ, không viết 0
function formatKwh(value: number | null): string {
  return value === null ? t('Không đo được dòng điện') : t('{value} kWh', { value: formatDecimal(value, 1) })
}

// "2026-11" → "T11"
function formatMonthLabel(month: string): string {
  return t('T{month}', { month: Number(month.slice(5, 7)) })
}

// Điện năng ước tính của bơm và quạt theo tháng, 90 ngày gần nhất (như thẻ Điện năng của web)
export function EnergyCard({ houseId, houseName }: EnergyCardProps) {
  const palette = usePalette()
  const energy = useEnergy(houseId)
  const data = energy.data
  const months = data?.months ?? []
  const hasReading = months.some(month => month.misting_kwh !== null || month.ventilation_kwh !== null)
  const totals = [
    { label: t('Bơm phun sương'), value: data?.total.misting_kwh ?? null },
    { label: t('Quạt thông gió'), value: data?.total.ventilation_kwh ?? null },
    { label: t('Tổng'), value: data?.total.total_kwh ?? null },
  ]

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="heading">{t('Điện năng ước tính')}</Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('{house} · bơm và quạt theo tháng trong 90 ngày gần nhất. Số ước tính từ dòng đo, không phải số công tơ.', {
            house: houseName,
          })}
        </Text>
      </View>
      {hasReading && (
        <View style={styles.totals}>
          {totals.map(total => (
            <View key={total.label} style={styles.total} accessible accessibilityLabel={`${total.label}: ${formatKwh(total.value)}`}>
              <Text variant="small" color={palette.textSecondary}>
                {total.label}
              </Text>
              <Text variant="body" weight="semiBold">
                {total.value === null ? '_' : formatDecimal(total.value, 1)}
              </Text>
            </View>
          ))}
        </View>
      )}
      <ChartFrame
        summary={t('Điện năng theo tháng của {house}', { house: houseName })}
        height={CHART_HEIGHT}
        isLoading={energy.isLoading}
        isError={energy.isError}
        isEmpty={!hasReading}
        onRetry={() => energy.refetch()}
        emptyMessage={t('Bơm và quạt của nhà này chưa có dòng đo trong 90 ngày gần nhất.')}
        legend={[
          { label: t('Bơm phun sương'), color: palette.text },
          { label: t('Quạt thông gió'), color: palette.textSecondary },
        ]}
      >
        {width => (
          <EnergyBarChart
            width={width}
            height={CHART_HEIGHT}
            labels={months.map(month => formatMonthLabel(month.month))}
            misting={months.map(month => month.misting_kwh)}
            ventilation={months.map(month => month.ventilation_kwh)}
          />
        )}
      </ChartFrame>
      {data && hasReading && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Đơn vị kWh. Điện áp dùng để tính: bơm {misting} V, quạt {ventilation} V.', {
            misting: formatDecimal(data.supply_voltage.misting, 0),
            ventilation: formatDecimal(data.supply_voltage.ventilation, 0),
          })}
        </Text>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
  header: { gap: Spacing.xs },
  totals: { flexDirection: 'row', gap: Spacing.md },
  total: { flex: 1, gap: Spacing.xs },
})
