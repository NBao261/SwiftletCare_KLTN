import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Chiều cao cố định của vùng biểu đồ dọc để đổi bộ lọc không làm giật bố cục (đặc tả §8)
export const CHART_HEIGHT = 220
const LEGEND_SWATCH_WIDTH = 14
const LEGEND_SWATCH_HEIGHT = 3
// Khung rỗng: 4 vạch ngang chia đều, vạch cuối là đường đáy
const EMPTY_FRAME_LINES = 4

// Số lớn ở đầu khung (user, 01/12/2026, như ảnh mẫu "Weight trend"): số mới nhất + đơn vị nhỏ, câu ngắn góc phải (mức đổi so với
// đầu kỳ)
export interface ChartHero {
  value: string
  unit?: string
  caption?: string
}

export interface ChartLegendItem {
  label: string
  color: string
  // Nét đứt (dự báo)
  isDashed?: boolean
  // Chạm chú thích để ẩn/hiện chuỗi (so sánh tầng)
  isHidden?: boolean
  onPress?: () => void
}

interface ChartFrameProps {
  title?: string
  // Câu tóm tắt cho trình đọc màn hình, ví dụ "Độ ẩm 7 ngày, thấp nhất 72%, cao nhất 93%"
  summary: string
  height?: number
  isLoading: boolean
  isError: boolean
  isEmpty: boolean
  // Đang tải lại khi đổi bộ lọc: giữ biểu đồ cũ mờ đi, không nháy về khung xương
  isFetching?: boolean
  onRetry: () => void
  // Rỗng: nút gợi ý xem khoảng dài hơn
  emptyAction?: { label: string; onPress: () => void }
  emptyMessage?: string
  legend?: ChartLegendItem[]
  headerRight?: ReactNode
  hero?: ChartHero
  // Vẽ biểu đồ theo chiều rộng đo được của khung
  children: (width: number) => ReactNode
}

// Khung một biểu đồ của màn Phân tích: tiêu đề, chú thích, vùng vẽ cao cố định và bốn trạng thái
// (đang tải, rỗng, lỗi kèm Thử lại, có dữ liệu). Thư viện biểu đồ chỉ dùng trong components/charts
export function ChartFrame({
  title,
  summary,
  height = CHART_HEIGHT,
  isLoading,
  isError,
  isEmpty,
  isFetching = false,
  onRetry,
  emptyAction,
  emptyMessage,
  legend,
  headerRight,
  hero,
  children,
}: ChartFrameProps) {
  const palette = usePalette()
  const [width, setWidth] = useState(0)

  const handleLayout = (event: LayoutChangeEvent) => setWidth(Math.floor(event.nativeEvent.layout.width))

  const renderBody = () => {
    if (isLoading) return <Skeleton width="100%" height={height} radius={Radius.md} />
    if (isError) {
      return (
        <View style={[styles.message, { height }]}>
          <Text variant="small" color={palette.textSecondary} center>
            {t('Không tải được biểu đồ')}
          </Text>
          <Button label={t('Thử lại')} variant="link" onPress={onRetry} />
        </View>
      )
    }
    if (isEmpty) {
      // Không có số đo vẫn giữ khung biểu đồ (user, 01/12/2026, như web): vài vạch ngang mờ và đường đáy, chữ xám ở giữa khung
      return (
        <View style={[styles.emptyFrame, { height }]}>
          {Array.from({ length: EMPTY_FRAME_LINES }, (_, index) => (
            <View
              key={index}
              style={[styles.emptyLine, { borderColor: index === EMPTY_FRAME_LINES - 1 ? palette.border : palette.divider }]}
            />
          ))}
          <View style={styles.emptyOverlay} pointerEvents="box-none">
            <Text variant="small" color={palette.textSecondary} center>
              {emptyMessage ?? t('Chưa có dữ liệu trong khoảng này')}
            </Text>
            {emptyAction && <Button label={emptyAction.label} variant="link" onPress={emptyAction.onPress} />}
          </View>
        </View>
      )
    }
    return (
      <View style={[{ height }, isFetching && styles.fetching]} accessible accessibilityRole="image" accessibilityLabel={summary}>
        {width > 0 ? children(width) : null}
      </View>
    )
  }

  return (
    <View style={styles.frame}>
      {(title || headerRight || hero?.caption) && (
        <View style={styles.header}>
          {title ? (
            // Có số lớn thì tiêu đề nhỏ màu xám phía trên số, như ảnh mẫu
            <Text
              variant={hero ? 'small' : 'body'}
              weight={hero ? 'regular' : 'semiBold'}
              color={hero ? palette.textSecondary : palette.text}
              style={styles.flex}
            >
              {title}
            </Text>
          ) : (
            <View style={styles.flex} />
          )}
          {headerRight ??
            (hero?.caption ? (
              <Text variant="small" color={palette.textSecondary} numberOfLines={1} style={styles.caption}>
                {hero.caption}
              </Text>
            ) : null)}
        </View>
      )}
      {hero && !isLoading && !isError && !isEmpty && (
        <View style={styles.hero} accessible accessibilityLabel={[hero.value, hero.unit, hero.caption].filter(Boolean).join(' ')}>
          <Text variant="title" weight="semiBold">
            {hero.value}
          </Text>
          {hero.unit && (
            <Text variant="body" color={palette.textSecondary}>
              {hero.unit}
            </Text>
          )}
        </View>
      )}
      {legend && legend.length > 0 && (
        <View style={styles.legend}>
          {legend.map(item => (
            <Pressable
              key={item.label}
              style={[styles.legendItem, item.isHidden && styles.legendHidden]}
              onPress={item.onPress}
              disabled={!item.onPress}
              hitSlop={Spacing.sm}
              accessibilityRole={item.onPress ? 'button' : 'text'}
              accessibilityState={item.onPress ? { selected: !item.isHidden } : undefined}
              accessibilityLabel={item.label}
            >
              <View
                style={[
                  styles.swatch,
                  item.isDashed
                    ? { borderTopWidth: LEGEND_SWATCH_HEIGHT, borderStyle: 'dashed', borderColor: item.color }
                    : { backgroundColor: item.color },
                ]}
              />
              <Text variant="small" color={palette.textSecondary} style={styles.legendLabel}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <View onLayout={handleLayout}>{renderBody()}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { gap: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  caption: { flexShrink: 1 },
  // Số lớn + đơn vị nhỏ canh theo đường chân chữ
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.xs },
  flex: { flex: 1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.md, rowGap: Spacing.xs },
  // Tên khu vực dài trong chú giải xuống dòng trong bề ngang của biểu đồ
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, maxWidth: '100%' },
  legendLabel: { flexShrink: 1 },
  legendHidden: { opacity: 0.4 },
  swatch: { width: LEGEND_SWATCH_WIDTH, height: LEGEND_SWATCH_HEIGHT, borderRadius: BorderWidth.strong },
  message: { alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, paddingHorizontal: Spacing.lg },
  fetching: { opacity: 0.5 },
  // Khung rỗng: các vạch chia đều chiều cao, chữ nằm giữa đè lên
  emptyFrame: { justifyContent: 'space-between', paddingTop: Spacing.sm },
  emptyLine: { borderTopWidth: BorderWidth.regular },
  emptyOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
  },
})
