import { Pressable, StyleSheet, View } from 'react-native'
import { PlayIcon, SpeakerHighIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RecordedSegment } from '@/types'
import { formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

// Một hàng đủ vùng chạm 44
const ROW_MIN_HEIGHT = 48

interface ReplaySegmentListProps {
  segments: RecordedSegment[]
  // Giờ bắt đầu (ms) của đoạn đang phát; null là chưa phát
  playingStart: number | null
  onPlay: (segment: RecordedSegment) => void
}

// Danh sách các đoạn 10 phút đã lên kho của phiên, theo giờ: chạm một hàng để phát từ đầu đoạn đó; đoạn đang phát chữ đậm
export function ReplaySegmentList({ segments, playingStart, onPlay }: ReplaySegmentListProps) {
  const palette = usePalette()
  return (
    <View style={styles.wrap}>
      <Text variant="body" weight="semiBold" accessibilityRole="header">
        {t('Các đoạn đã ghi ({count})', { count: segments.length })}
      </Text>
      <Card style={styles.card}>
        {segments.map((segment, index) => {
          const isPlaying = playingStart === Date.parse(segment.start)
          const label = `${formatVietnamTime(segment.start)} – ${formatVietnamTime(segment.end)}`
          const RowIcon = isPlaying ? SpeakerHighIcon : PlayIcon
          return (
            <Pressable
              key={segment.start}
              onPress={() => onPlay(segment)}
              style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.border }]}
              accessibilityRole="button"
              accessibilityState={{ selected: isPlaying }}
              accessibilityLabel={t('Phát đoạn {time}', { time: label })}
            >
              <Text variant="body" weight={isPlaying ? 'semiBold' : undefined} style={styles.flex}>
                {label}
              </Text>
              <RowIcon size={20} color={isPlaying ? palette.text : palette.secondary} weight={isPlaying ? 'fill' : 'regular'} />
            </Pressable>
          )
        })}
      </Card>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  card: { paddingVertical: 0, gap: 0 },
  row: { minHeight: ROW_MIN_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
})
