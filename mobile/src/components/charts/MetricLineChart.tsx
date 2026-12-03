import { StyleSheet, View } from 'react-native'
import { LineChart, type DataSet, type LineSegment, type lineDataItem } from 'react-native-gifted-charts'
import { ChartTimeAxis, TIME_AXIS_HEIGHT } from '@/components/charts/ChartTimeAxis'
import { Text } from '@/components/ui/text'
import { Radius, Spacing, Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatDecimal } from '@/utils/number.utils'
import { getEdgeValues, getYAxisLabelWidth } from '@/utils/chart.utils'

const NO_OF_SECTIONS = 4
// Quá 48 điểm (hơn 2 ngày theo giờ) thì vẽ đường thẳng nối điểm: đường cong vọt qua lại giữa các điểm dày, nhìn như mạng nhện
const CURVE_MAX_POINTS = 48
// Điểm cuối nổi bật (user, 01/12/2026): chấm 5 px kèm số mới nhất ở bên trái điểm; ước bề ngang chữ 7 px mỗi ký tự cỡ 12
const LAST_POINT_RADIUS = 5
const LAST_LABEL_CHAR_WIDTH = 7
const LAST_LABEL_GAP = 8
const LAST_LABEL_SHIFT_Y = -10
const POINTER_LABEL_WIDTH = 140
const POINTER_LABEL_HEIGHT = 64
const DASH_PATTERN = [6, 4]
// Vùng tô dưới đường: đậm ở trên, nhạt dần gần như trong suốt ở trục (kiểu biểu đồ vùng loang)
const AREA_START_OPACITY = 0.3
// Nhiều chuỗi chồng nhau thì tô nhạt hơn để vẫn thấy đường phía sau
const AREA_START_OPACITY_MULTI = 0.15
const AREA_END_OPACITY = 0.02

export interface LineSeries {
  key: string
  label: string
  color: string
  // Cùng độ dài với times; null là khung không có số đo — vẽ khoảng trống, không nối
  values: (number | null)[]
  isDashed?: boolean
  // Điểm ngoài ngưỡng tô cam (chỉ dùng khi xem một chuỗi)
  outOfRange?: boolean[]
}

interface MetricLineChartProps {
  width: number
  height: number
  // Mốc thời gian (ISO) của từng điểm, dùng cho trục và nhãn khi chạm giữ
  times: string[]
  formatTime: (isoDate: string) => string
  series: LineSeries[]
  // Mức thấp, mức cao của zone: vẽ hai vạch nét đứt
  bounds?: { min?: number; max?: number }
  axis: { base: number; top: number }
  decimals: number
  unit: string
  // Ẩn nhãn trục thời gian khi biểu đồ nằm ngay dưới biểu đồ khác cùng trục
  hideTimeLabels?: boolean
  // Tô vùng loang dưới đường (mặc định có); đường nét đứt (dự báo) không tô
  fillArea?: boolean
  // Vạch dọc tại một thời điểm (lúc cảnh báo trong bằng chứng): đặt ở điểm đầu tiên từ mốc đó trở đi
  markerTime?: string
  // Chấm nổi và số mới nhất ở điểm cuối của chuỗi đầu tiên (xem một chuỗi chính, như ảnh mẫu); so sánh nhiều chuỗi thì không bật
  showLastValue?: boolean
}

// Các đoạn liên tiếp ngoài ngưỡng của một chuỗi, để tô cam riêng đoạn đó
function getOutOfRangeSegments(outOfRange: boolean[] | undefined, color: string): LineSegment[] {
  if (!outOfRange) return []
  const segments: LineSegment[] = []
  let start = -1
  outOfRange.forEach((isOut, index) => {
    if (isOut && start < 0) start = Math.max(0, index - 1)
    if (!isOut && start >= 0) {
      segments.push({ startIndex: start, endIndex: index, color })
      start = -1
    }
  })
  if (start >= 0) segments.push({ startIndex: start, endIndex: outOfRange.length - 1, color })
  return segments
}

// Biểu đồ đường theo thời gian (môi trường, dự báo, so sánh tầng, đếm 5 phút): đường cong mượt, vùng loang bên dưới, lưới nét
// đứt mảnh, trục Y vừa dữ liệu, khung thiếu số để trống, chạm giữ để xem giờ và giá trị từng chuỗi; nhãn thời gian tự vẽ đủ chữ,
// tuỳ chọn chấm nổi kèm số mới nhất ở điểm cuối (user, 01/12/2026)
export function MetricLineChart({
  width,
  height,
  times,
  formatTime,
  series,
  bounds,
  axis,
  decimals,
  unit,
  hideTimeLabels = false,
  fillArea = true,
  markerTime,
  showLastValue = false,
}: MetricLineChartProps) {
  const palette = usePalette()
  const pointCount = times.length
  const isCurved = pointCount <= CURVE_MAX_POINTS
  // Chỉ tô vùng loang khi có đúng một chuỗi liền (xem một khu vực): nhiều vùng chồng nhau làm rối biểu đồ
  const solidSeriesCount = series.filter(line => !line.isDashed).length
  const yAxisWidth = getYAxisLabelWidth(Math.max(Math.abs(axis.top), Math.abs(axis.base)), decimals)
  const plotWidth = Math.max(width - yAxisWidth - Spacing.sm, 1)
  const spacing = plotWidth / Math.max(pointCount - 1, 1)
  // Vùng vẽ chừa chỗ cho hàng nhãn thời gian tự vẽ bên dưới
  const plotHeight = height - Spacing.sm - (hideTimeLabels ? 0 : TIME_AXIS_HEIGHT)
  const formatValue = (value: number) => `${formatDecimal(value, decimals)}${unit}`
  const markerIndex = markerTime ? times.findIndex(time => time >= markerTime) : -1
  const lastEdge = showLastValue && series[0] && !series[0].isDashed ? getEdgeValues(series[0].values) : null

  // Điểm cuối của chuỗi đầu tiên: chấm nổi + số mới nhất bên trái điểm (điểm cuối sát mép phải nên chữ không đặt bên phải)
  const getLastPoint = (lineIndex: number, index: number, value: number): Partial<lineDataItem> => {
    if (!lastEdge || lineIndex !== 0 || index !== lastEdge.lastIndex) return {}
    const text = formatValue(value)
    return {
      hideDataPoint: false,
      dataPointRadius: LAST_POINT_RADIUS,
      dataPointColor: series[0].outOfRange?.[index] ? palette.alert : series[0].color,
      dataPointText: text,
      textColor: palette.text,
      textFontSize: Typography.small.fontSize,
      textShiftX: -(text.length * LAST_LABEL_CHAR_WIDTH + LAST_LABEL_GAP),
      textShiftY: LAST_LABEL_SHIFT_Y,
    }
  }

  // Vạch dọc đánh dấu chỉ đặt trên điểm của mốc thời gian
  const getMarker = (index: number): Partial<lineDataItem> =>
    index === markerIndex ? { showVerticalLine: true, verticalLineColor: palette.alert, verticalLineThickness: 1 } : {}

  const dataSet: DataSet[] = series.map((line, lineIndex) => ({
    data: line.values.map(
      (value, index): lineDataItem =>
        value === null
          ? { value: undefined, hideDataPoint: true, ...getMarker(index) }
          : {
              ...getMarker(index),
              value: value - axis.base,
              hideDataPoint: !line.outOfRange?.[index],
              dataPointColor: palette.alert,
              dataPointRadius: 3,
              ...getLastPoint(lineIndex, index, value),
            },
    ),
    color: line.color,
    thickness: 2,
    curved: isCurved,
    strokeDashArray: line.isDashed ? DASH_PATTERN : undefined,
    areaChart: fillArea && !line.isDashed && solidSeriesCount === 1,
    startFillColor: line.color,
    endFillColor: line.color,
    startOpacity: series.length > 1 ? AREA_START_OPACITY_MULTI : AREA_START_OPACITY,
    endOpacity: AREA_END_OPACITY,
    lineSegments: getOutOfRangeSegments(line.outOfRange, palette.alert),
  }))

  const referenceConfig = { color: palette.textSecondary, thickness: 1, dashWidth: 4, dashGap: 4 }

  return (
    <View>
      <LineChart
        dataSet={dataSet}
        curved={isCurved}
        width={plotWidth}
        height={plotHeight}
        spacing={spacing}
        initialSpacing={0}
        endSpacing={0}
        maxValue={axis.top - axis.base}
        noOfSections={NO_OF_SECTIONS}
        formatYLabel={label => formatDecimal(Number(label) + axis.base, Math.min(decimals, 1))}
        yAxisLabelWidth={yAxisWidth}
        yAxisThickness={0}
        yAxisColor="transparent"
        xAxisColor={palette.border}
        xAxisThickness={1}
        // Không kẻ lưới ngang (như ảnh mẫu): chỉ còn nhãn trục Y và đường đáy, biểu đồ đỡ rối
        hideRules
        yAxisTextStyle={[styles.axisText, { color: palette.textSecondary }]}
        // Nhãn trục thời gian tự vẽ bên dưới (ChartTimeAxis): thư viện không chừa chỗ cho nhãn
        xAxisLabelsHeight={0}
        interpolateMissingValues={false}
        disableScroll
        isAnimated={false}
        showReferenceLine1={bounds?.max !== undefined}
        referenceLine1Position={(bounds?.max ?? 0) - axis.base}
        referenceLine1Config={referenceConfig}
        showReferenceLine2={bounds?.min !== undefined}
        referenceLine2Position={(bounds?.min ?? 0) - axis.base}
        referenceLine2Config={referenceConfig}
        pointerConfig={{
          activatePointersOnLongPress: true,
          autoAdjustPointerLabelPosition: true,
          pointerStripColor: palette.textSecondary,
          pointerStripWidth: 1,
          pointerColorsForDataSet: series.map(line => line.color),
          radius: 4,
          pointerLabelWidth: POINTER_LABEL_WIDTH,
          pointerLabelHeight: POINTER_LABEL_HEIGHT,
          hidePointerForMissingValues: true,
          pointerLabelComponent: (_items: lineDataItem[], _secondary: unknown, pointerIndex: number) => (
            <View style={[styles.pointerLabel, { backgroundColor: palette.inverse }]}>
              <Text variant="small" color={palette.onInverseSecondary}>
                {times[pointerIndex] ? formatTime(times[pointerIndex]) : ''}
              </Text>
              {series.map(line => {
                const value = line.values[pointerIndex]
                return (
                  <Text key={line.key} variant="small" weight="semiBold" color={palette.onInverse} numberOfLines={1}>
                    {series.length > 1 ? `${line.label}: ` : ''}
                    {value === null || value === undefined ? '_' : formatValue(value)}
                  </Text>
                )
              })}
            </View>
          ),
        }}
      />
      {!hideTimeLabels && (
        <ChartTimeAxis width={width} offsetLeft={yAxisWidth} plotWidth={plotWidth} times={times} formatTime={formatTime} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  axisText: { fontFamily: Typography.small.fontFamily, fontSize: Typography.small.fontSize },
  pointerLabel: {
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
  },
})
