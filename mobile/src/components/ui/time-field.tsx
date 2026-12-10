import { useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native'
import { CaretDownIcon, CaretUpIcon, ClockIcon } from 'phosphor-react-native'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'
import { type DayPeriod, formatTime12, fromTime12, toTime12, type Time12 } from '@/utils/timeInput.utils'

const FIELD_MIN_HEIGHT = 48
// Mỗi dòng của cột cao 44 (đủ vùng chạm), cột cao đúng 6 dòng rồi cuộn
const ROW_HEIGHT = 44
const VISIBLE_ROWS = 6
// Giờ xếp như ô giờ của trình duyệt: 12 đứng đầu rồi 01…11
const HOURS = [12, ...Array.from({ length: 11 }, (_, index) => index + 1)]
const MINUTES = Array.from({ length: 60 }, (_, index) => index)
const PERIODS: readonly DayPeriod[] = ['AM', 'PM']
// Chọn một cột khi các cột khác chưa có giá trị: lấy 12, 00, AM cho cột thiếu để ô luôn có giờ đủ
const DEFAULT_TIME: Time12 = { hour: 12, minute: 0, period: 'AM' }

const formatTwoDigits = (value: number) => String(value).padStart(2, '0')

interface TimeFieldProps {
  label: string
  // 'HH:mm' 24 giờ (dạng backend lưu); chuỗi rỗng khi chưa chọn
  value: string
  onChange: (time: string) => void
}

interface WheelColumnProps<Value extends string | number> {
  label: string
  values: readonly Value[]
  selected: Value | null
  format: (value: Value) => string
  onPick: (value: Value) => void
}

// Một cột cuộn của bảng chọn giờ: dòng đang chọn nền Ink chữ trắng; mở bảng thì cột cuộn sẵn tới dòng đang chọn
function WheelColumn<Value extends string | number>({ label, values, selected, format, onPick }: WheelColumnProps<Value>) {
  const palette = usePalette()
  const scrollRef = useRef<ScrollViewInstance>(null)
  const selectedIndex = selected === null ? -1 : values.indexOf(selected)

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.column}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      onLayout={() => {
        if (selectedIndex > 0) scrollRef.current?.scrollTo({ y: selectedIndex * ROW_HEIGHT, animated: false })
      }}
      accessibilityLabel={label}
    >
      {values.map(value => {
        const isSelected = value === selected
        return (
          <Pressable
            key={value}
            onPress={() => onPick(value)}
            style={[styles.row, isSelected && { backgroundColor: palette.inverse }]}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${label} ${format(value)}`}
          >
            <Text variant="body" weight={isSelected ? 'bold' : 'regular'} color={isSelected ? palette.onInverse : palette.text}>
              {format(value)}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

// Ô chọn giờ dùng chung (user, 10/12/2026, thay ô gõ HH:mm): chạm ô thì bảng mở ngay bên dưới (không mở cửa sổ chồng lên sheet),
// ba cột cuộn như ô giờ của trình duyệt — giờ 12, 01…11 · phút 00…59 · AM / PM; chạm một dòng là báo ngay giá trị HH:mm 24 giờ lên,
// "Xong" hoặc chạm lại ô thì bảng đóng
export function TimeField({ label, value, onChange }: TimeFieldProps) {
  const palette = usePalette()
  const [isOpen, setOpen] = useState(false)
  const current = toTime12(value)
  const display = formatTime12(value)

  const pick = (part: Partial<Time12>) => onChange(fromTime12({ ...(current ?? DEFAULT_TIME), ...part }))

  return (
    <View style={styles.field}>
      <Text variant="small" weight="semiBold" color={palette.textSecondary}>
        {label}
      </Text>
      <Pressable
        onPress={() => setOpen(open => !open)}
        style={[styles.valueRow, { backgroundColor: palette.surfaceStrong }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={`${label}, ${display || t('Chưa chọn giờ')}`}
        accessibilityHint={t('Mở bảng để chọn giờ')}
      >
        <ClockIcon size={20} color={palette.text} />
        <Text
          variant="body"
          weight={display ? 'semiBold' : 'regular'}
          color={display ? palette.text : palette.textSecondary}
          style={styles.flex}
        >
          {display || t('Chọn giờ')}
        </Text>
        {isOpen ? (
          <CaretUpIcon size={16} color={palette.text} weight="bold" />
        ) : (
          <CaretDownIcon size={16} color={palette.text} weight="bold" />
        )}
      </Pressable>

      {isOpen && (
        <View style={[styles.panel, { borderColor: palette.border, backgroundColor: palette.surface }]}>
          <View style={styles.columns}>
            <WheelColumn
              label={t('Giờ')}
              values={HOURS}
              selected={current?.hour ?? null}
              format={formatTwoDigits}
              onPick={hour => pick({ hour })}
            />
            <WheelColumn
              label={t('Phút')}
              values={MINUTES}
              selected={current?.minute ?? null}
              format={formatTwoDigits}
              onPick={minute => pick({ minute })}
            />
            <WheelColumn
              label={t('Buổi')}
              values={PERIODS}
              selected={current?.period ?? null}
              format={period => period}
              onPick={period => pick({ period })}
            />
          </View>
          <Button label={t('Xong')} variant="link" size="sm" onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: Spacing.xs },
  flex: { flex: 1 },
  valueRow: {
    minHeight: FIELD_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
  },
  panel: {
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  columns: { flexDirection: 'row', gap: Spacing.sm },
  column: { flex: 1, height: ROW_HEIGHT * VISIBLE_ROWS },
  row: { height: ROW_HEIGHT, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
})
