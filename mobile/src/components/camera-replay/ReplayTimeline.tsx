import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RecordedSession } from '@/types'
import { formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getPositionPct, getTimeAtPct, getTimelineParts } from '@/utils/recording.utils'

const BAR_HEIGHT = 16
const MARKER_WIDTH = 2
const LEGEND_DOT = 8
// Vùng chạm cao hơn thanh để dễ chạm bằng ngón tay (44, MOBILE_GUIDE 3.7)
const TOUCH_SLOP = { top: 14, bottom: 14 }

interface ReplayTimelineProps {
  session: RecordedSession
  positionMs: number | null
  // Chạm một chỗ trên thanh: phát từ mốc đó
  onSeek: (atMs: number) => void
}

// Thanh thời gian của phiên: khoảng có hình (nền chấm online) xen chỗ camera mất hình (Paper), vạch Ink ở mốc đang xem;
// dưới thanh là giờ đầu, chú thích, mốc đang xem và giờ cuối khung
export function ReplayTimeline({ session, positionMs, onSeek }: ReplayTimelineProps) {
  const palette = usePalette()
  const [barWidth, setBarWidth] = useState(0)
  const parts = getTimelineParts(session)

  return (
    <View style={styles.wrap}>
      <Pressable
        onLayout={event => setBarWidth(event.nativeEvent.layout.width)}
        onPress={event => {
          if (barWidth > 0) onSeek(getTimeAtPct(session, (event.nativeEvent.locationX / barWidth) * 100))
        }}
        hitSlop={TOUCH_SLOP}
        style={[styles.bar, { backgroundColor: palette.surfaceStrong }]}
        accessibilityRole="adjustable"
        accessibilityLabel={t('Chạm thanh thời gian để tua')}
      >
        {parts.map(part => (
          <View
            key={part.leftPct}
            pointerEvents="none"
            style={[
              styles.part,
              {
                left: `${part.leftPct}%`,
                width: `${part.widthPct}%`,
                backgroundColor: part.isRecorded ? palette.deviceOnline : palette.surfaceStrong,
              },
            ]}
          />
        ))}
        {positionMs !== null && (
          <View
            pointerEvents="none"
            style={[styles.marker, { left: `${getPositionPct(session, positionMs)}%`, backgroundColor: palette.text }]}
          />
        )}
      </Pressable>
      <View style={styles.legendRow}>
        <Text variant="small" color={palette.textSecondary}>
          {formatVietnamTime(session.start)}
        </Text>
        <View style={styles.legend}>
          <View style={[styles.legendDot, { backgroundColor: palette.deviceOnline }]} />
          <Text variant="small" color={palette.textSecondary}>
            {t('Có hình')}
          </Text>
          <View style={[styles.legendDot, styles.gapDot, { backgroundColor: palette.surfaceStrong, borderColor: palette.border }]} />
          <Text variant="small" color={palette.textSecondary}>
            {t('Mất hình')}
          </Text>
          {positionMs !== null && (
            <Text variant="small" weight="semiBold">
              {formatVietnamTime(new Date(positionMs).toISOString())}
            </Text>
          )}
        </View>
        <Text variant="small" color={palette.textSecondary}>
          {formatVietnamTime(session.end)}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  bar: { height: BAR_HEIGHT, borderRadius: Radius.full, overflow: 'hidden' },
  part: { position: 'absolute', top: 0, bottom: 0 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: MARKER_WIDTH },
  legendRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  legend: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, flexShrink: 1 },
  legendDot: { width: LEGEND_DOT, height: LEGEND_DOT, borderRadius: Radius.full },
  gapDot: { borderWidth: 1, marginLeft: Spacing.xs },
})
