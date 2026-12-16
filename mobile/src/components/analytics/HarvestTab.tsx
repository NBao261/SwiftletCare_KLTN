import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretLeftIcon, CaretRightIcon, ListBulletsIcon } from 'phosphor-react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { SegmentedTabs } from '@/components/common/SegmentedTabs'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { HarvestStackedChart } from '@/components/charts/HarvestStackedChart'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useFarmHarvests } from '@/hooks/harvest/useFarmHarvests'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House } from '@/types'
import { harvestTotalsByPeriod, harvestYears, NEST_TYPES, type HarvestPeriod } from '@/utils/harvest.utils'
import { getNestTypeLabel } from '@/utils/label.utils'
import { formatDecimal, formatPercentValue } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

// Như web: số kg hiện 2 chữ số lẻ
const KILOGRAM_DIGITS = 2
// Ô năm đủ rộng cho 4 chữ số để hai mũi tên không xê dịch khi đổi năm
const YEAR_TEXT_MIN_WIDTH = 44

type HarvestMetric = 'kilograms' | 'nests'

interface HarvestTabProps {
  farmId: string
  house: House | null
  // Tên phạm vi khi xem mọi nhà của farm; không truyền thì lấy tên nhà
  scopeLabel?: string
  // Các Zone của nhà, hoặc của mọi nhà đang xem: sản lượng tính cho cả phạm vi
  zoneIds: string[]
  // Ngày hôm nay giờ Việt Nam (YYYY-MM-DD)
  today: string
  // Nút "Các lần thu" mở màn /harvests; chính màn Thu hoạch đã có danh sách lần thu ngay trên nên không cần
  showRunsLink?: boolean
}

interface YearStepperProps {
  year: number
  onOlder?: () => void
  onNewer?: () => void
}

// Bộ chuyển năm như web: khung xám bo tròn cùng kiểu hàng chọn bên cạnh, mũi tên mờ khi hết năm có dữ liệu
function YearStepper({ year, onOlder, onNewer }: YearStepperProps) {
  const palette = usePalette()
  return (
    <View style={[styles.yearStepper, { backgroundColor: palette.divider }]}>
      <IconButton
        icon={CaretLeftIcon}
        label={t('Năm trước')}
        onPress={onOlder}
        color={onOlder ? palette.text : palette.textSecondary}
      />
      <Text variant="body" weight="semiBold" style={styles.yearText}>
        {year}
      </Text>
      <IconButton
        icon={CaretRightIcon}
        label={t('Năm sau')}
        onPress={onNewer}
        color={onNewer ? palette.text : palette.textSecondary}
      />
    </View>
  )
}

// Nhãn cột: tháng "T11", quý "Q4", năm "2026"
function formatBucket(bucket: number, period: HarvestPeriod): string {
  if (period === 'month') return t('T{month}', { month: bucket })
  if (period === 'quarter') return t('Q{quarter}', { quarter: bucket })
  return String(bucket)
}

// Tab Sản lượng (ANALYTICS-FR-004, HARVEST-FR-001): đợt thu của nhà hoặc khu vực đang chọn, cột xếp chồng theo loại tổ,
// gộp theo tháng / quý / năm, đổi giữa kg và số tổ — cùng cách tính biểu đồ năm của web
export function HarvestTab({ farmId, house, scopeLabel, zoneIds, today, showRunsLink = true }: HarvestTabProps) {
  const palette = usePalette()
  const currentYear = Number(today.slice(0, 4))
  const [period, setPeriod] = useState<HarvestPeriod>('month')
  const [metric, setMetric] = useState<HarvestMetric>('kilograms')
  const [year, setYear] = useState(currentYear)
  const harvestsQuery = useFarmHarvests(farmId)
  const batches = harvestsQuery.data?.data ?? []
  // Sản lượng tính cho cả nhà: lần thu gắn vào Zone cũ nhất của nhà (như web), xem theo một Zone sẽ thiếu số
  const years = harvestYears(batches, zoneIds, currentYear)
  const selectedYear = years.includes(year) ? year : years[0]
  const yearIndex = years.indexOf(selectedYear)
  const totals = harvestTotalsByPeriod(batches, zoneIds, period, selectedYear)
  const valuesByType = metric === 'kilograms' ? totals.kilogramsByType : totals.nestsByType
  const sumOf = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const totalKilograms = sumOf(NEST_TYPES.flatMap(type => totals.kilogramsByType[type]))
  const totalNests = sumOf(NEST_TYPES.flatMap(type => totals.nestsByType[type]))
  const totalRuns = sumOf(totals.runs)
  const scopeName = scopeLabel ?? house?.name ?? '_'
  const kilogramsText = `${formatDecimal(totalKilograms, KILOGRAM_DIGITS)} kg`
  // Tiêu đề và câu giải thích theo bộ lọc, cùng web
  const chartTitle =
    period === 'month'
      ? t('Sản lượng theo tháng {year}', { year: selectedYear })
      : period === 'quarter'
        ? t('Sản lượng theo quý {year}', { year: selectedYear })
        : t('Sản lượng theo năm')
  const chartSubtitle =
    metric === 'kilograms' ? t('Tổng khối lượng (kg) các đợt thu trong mỗi kỳ') : t('Tổng số tổ thu trong mỗi kỳ')

  return (
    <View style={styles.tab}>
      <Card>
        {/* Tiêu đề theo bộ lọc ở trên, rồi hai tầng chọn cùng kiểu khung xám như web: kỳ gộp; đơn vị và năm cùng một hàng */}
        <View style={styles.header}>
          <Text variant="heading">{chartTitle}</Text>
          <Text variant="small" color={palette.textSecondary}>
            {`${chartSubtitle} · ${scopeName}`}
          </Text>
        </View>
        <SegmentedTabs
          options={[
            { id: 'month', label: t('Tháng') },
            { id: 'quarter', label: t('Quý') },
            { id: 'year', label: t('Năm') },
          ]}
          selectedId={period}
          onSelect={setPeriod}
          accessibilityLabel={t('Mốc thời gian thống kê')}
        />
        <View style={styles.filterRow}>
          <View style={styles.flex}>
            <SegmentedTabs
              options={[
                { id: 'kilograms', label: t('Kg') },
                { id: 'nests', label: t('Số tổ') },
              ]}
              selectedId={metric}
              onSelect={setMetric}
              accessibilityLabel={t('Chỉ số biểu đồ')}
            />
          </View>
          {period !== 'year' && (
            <YearStepper
              year={selectedYear}
              onOlder={yearIndex < years.length - 1 ? () => setYear(years[yearIndex + 1]) : undefined}
              onNewer={yearIndex > 0 ? () => setYear(years[yearIndex - 1]) : undefined}
            />
          )}
        </View>
        <ChartFrame
          summary={t('Sản lượng {scope}: {kilograms}, {nests} tổ, {runs} lần thu', {
            scope: scopeName,
            kilograms: kilogramsText,
            nests: formatDecimal(totalNests),
            runs: totalRuns,
          })}
          isLoading={harvestsQuery.isLoading}
          isError={harvestsQuery.isError}
          isEmpty={totalRuns === 0}
          emptyMessage={
            period === 'year' ? t('Chưa có đợt thu nào') : t('Chưa có đợt thu nào trong năm {year}', { year: selectedYear })
          }
          onRetry={() => harvestsQuery.refetch()}
          legend={NEST_TYPES.map(type => ({
            label: getNestTypeLabel(type),
            color: { RAW: palette.nestWhite, CLEANED: palette.nestPink, PREMIUM: palette.nestBlood }[type],
          }))}
        >
          {width => (
            <HarvestStackedChart
              width={width}
              height={CHART_HEIGHT}
              labels={totals.buckets.map(bucket => formatBucket(bucket, period))}
              valuesByType={valuesByType}
              decimals={metric === 'kilograms' ? 1 : 0}
            />
          )}
        </ChartFrame>
        {totalRuns > 0 && (
          <View style={styles.stats}>
            <StatRow label={t('Tổng khối lượng')} value={kilogramsText} />
            <StatRow label={t('Tổng số tổ')} value={formatDecimal(totalNests)} />
            <StatRow label={t('Số lần thu')} value={formatDecimal(totalRuns)} />
            {NEST_TYPES.map(type => {
              const kilograms = sumOf(totals.kilogramsByType[type])
              return (
                <StatRow
                  key={type}
                  label={getNestTypeLabel(type)}
                  value={`${formatDecimal(kilograms, KILOGRAM_DIGITS)} kg · ${formatPercentValue(
                    totalKilograms > 0 ? (kilograms / totalKilograms) * 100 : 0,
                  )}`}
                />
              )
            })}
          </View>
        )}
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Tính từ các đợt thu đã xác nhận của {scope}; đợt đã xoá hoặc còn chờ xác nhận không tính. Một lần thu là các loại yến cùng khu vực, cùng ngày.',
            {
              scope: scopeName,
            },
          )}
        </Text>
      </Card>
      {/* Danh sách lần thu của nhà: ghi, sửa lần thu (SF-04) — chuyên gia chỉ xem */}
      {showRunsLink && house && (
        <Button
          label={t('Các lần thu')}
          variant="secondary"
          trailingIcon={ListBulletsIcon}
          onPress={() => router.push({ pathname: '/harvests', params: { houseId: house._id } })}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.md },
  header: { gap: Spacing.xs },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  yearStepper: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.full, padding: Spacing.xs },
  yearText: { minWidth: YEAR_TEXT_MIN_WIDTH, textAlign: 'center' },
  flex: { flex: 1 },
  stats: { gap: Spacing.sm },
})
