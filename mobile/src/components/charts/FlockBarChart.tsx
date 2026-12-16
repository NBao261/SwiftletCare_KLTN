import { StyleSheet, View } from 'react-native'
import { BarChart } from 'react-native-gifted-charts'
import { ChartTimeAxis, TIME_AXIS_HEIGHT } from '@/components/charts/ChartTimeAxis'
import { Spacing, Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { getNiceMax, getYAxisLabelWidth } from '@/utils/chart.utils'
import { formatDecimal } from '@/utils/number.utils'

const NO_OF_SECTIONS = 4
const MIN_BAR_WIDTH = 4
const MAX_BAR_WIDTH = 32
// Phần bề ngang mỗi kỳ dành cho cột, còn lại là khoảng cách
const BAR_RATIO = 0.5

interface FlockBarChartProps {
  width: number
  height: number
  // Mốc của từng kỳ: ngày đầu tuần hoặc tháng
  periods: string[]
  values: number[]
  formatPeriod: (period: string) => string
}

// Số chim ra buổi sáng trung bình mỗi kỳ (ANALYTICS-FR-002): một cột mỗi kỳ, cùng màu với cột Ra của BirdBarChart; trục từ 0
export function FlockBarChart({ width, height, periods, values, formatPeriod }: FlockBarChartProps) {
  const palette = usePalette()
  const maxValue = getNiceMax(Math.max(...values, 0))
  const yAxisWidth = getYAxisLabelWidth(maxValue)
  const plotWidth = Math.max(width - yAxisWidth - Spacing.sm, 1)
  const slotWidth = plotWidth / Math.max(periods.length, 1)
  const barWidth = Math.max(MIN_BAR_WIDTH, Math.min(MAX_BAR_WIDTH, slotWidth * BAR_RATIO))
  const spacing = slotWidth - barWidth

  return (
    <View>
      <BarChart
        data={values.map(value => ({ value }))}
        frontColor={palette.houseHealthy}
        width={plotWidth}
        height={height - TIME_AXIS_HEIGHT - Spacing.sm}
        barWidth={barWidth}
        spacing={spacing}
        initialSpacing={spacing / 2}
        endSpacing={0}
        maxValue={maxValue}
        noOfSections={NO_OF_SECTIONS}
        formatYLabel={label => formatDecimal(Number(label))}
        yAxisLabelWidth={yAxisWidth}
        yAxisThickness={0}
        yAxisColor="transparent"
        xAxisColor={palette.border}
        xAxisThickness={1}
        rulesColor={palette.divider}
        rulesType="solid"
        yAxisTextStyle={[styles.axisText, { color: palette.textSecondary }]}
        xAxisLabelsHeight={0}
        disableScroll
        isAnimated={false}
      />
      <ChartTimeAxis
        width={width}
        offsetLeft={yAxisWidth}
        plotWidth={plotWidth}
        times={periods}
        formatTime={formatPeriod}
        // Tâm cột thứ index
        positionOf={index => yAxisWidth + slotWidth * (index + 0.5)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  axisText: { fontFamily: Typography.small.fontFamily, fontSize: Typography.small.fontSize },
})
