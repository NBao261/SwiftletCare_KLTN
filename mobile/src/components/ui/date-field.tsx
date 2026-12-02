import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CalendarBlankIcon, CaretDownIcon, CaretLeftIcon, CaretRightIcon, CaretUpIcon } from 'phosphor-react-native'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import {
  getMonthGrid,
  getMonthOf,
  isDateInRange,
  isMonthSelectable,
  shiftMonth,
  type CalendarMonth,
} from '@/utils/calendar.utils'
import { getVietnamDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

// Ô ngày tròn 40 (cộng khoảng cách hàng đủ vùng chạm), ô tháng cao 44
const DAY_CELL_SIZE = 40
const MONTH_CELL_HEIGHT = 44
const FIELD_MIN_HEIGHT = 48
const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)

interface DateFieldProps {
  label: string
  // 'YYYY-MM-DD'
  value: string
  onChange: (date: string) => void
  minDate?: string
  maxDate?: string
}

// 'YYYY-MM-DD' → 'dd/MM/yyyy'
const formatFullDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`

// Ô chọn ngày dùng chung (user, 01/12/2026, thay nút ‹ › từng ngày): chạm ô thì lịch mở ngay bên dưới (không mở thêm cửa sổ chồng lên
// sheet đang mở); ‹ › đổi tháng, chạm tiêu đề "Tháng 11, 2026" để chọn nhanh tháng và năm, nút "Hôm nay"; ngày ngoài khoảng cho phép
// mờ và không chọn được; chọn một ngày thì lịch đóng lại
export function DateField({ label, value, onChange, minDate, maxDate }: DateFieldProps) {
  const palette = usePalette()
  const today = getVietnamDate()
  const [isOpen, setOpen] = useState(false)
  const [mode, setMode] = useState<'days' | 'months'>('days')
  const [viewMonth, setViewMonth] = useState<CalendarMonth>(() => getMonthOf(value))
  const canPickToday = isDateInRange(today, minDate, maxDate)
  const previousMonth = shiftMonth(viewMonth, -1)
  const nextMonth = shiftMonth(viewMonth, 1)

  const toggleOpen = () => {
    // Mở lại thì về đúng tháng của ngày đang chọn
    if (!isOpen) {
      setViewMonth(getMonthOf(value))
      setMode('days')
    }
    setOpen(current => !current)
  }

  const pickDate = (date: string) => {
    onChange(date)
    setOpen(false)
  }

  const renderDays = () => (
    <>
      <View style={styles.weekRow}>
        {WEEKDAY_LABELS.map(weekday => (
          <Text key={weekday} variant="small" weight="semiBold" color={palette.textSecondary} center style={styles.weekCell}>
            {t(weekday)}
          </Text>
        ))}
      </View>
      {getMonthGrid(viewMonth).map((week, weekIndex) => (
        <View key={weekIndex} style={styles.weekRow}>
          {week.map((date, dayIndex) => {
            if (!date) return <View key={dayIndex} style={styles.weekCell} />
            const isSelected = date === value
            const isToday = date === today
            const isEnabled = isDateInRange(date, minDate, maxDate)
            return (
              <View key={date} style={styles.weekCell}>
                <Pressable
                  onPress={() => pickDate(date)}
                  disabled={!isEnabled}
                  style={[
                    styles.dayCell,
                    isSelected && { backgroundColor: palette.inverse },
                    isToday && !isSelected && { borderWidth: BorderWidth.strong, borderColor: palette.inverse },
                    !isEnabled && styles.disabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected, disabled: !isEnabled }}
                  accessibilityLabel={formatFullDate(date)}
                >
                  <Text
                    variant="body"
                    weight={isSelected ? 'bold' : 'regular'}
                    color={isSelected ? palette.onInverse : palette.text}
                  >
                    {Number(date.slice(8, 10))}
                  </Text>
                </Pressable>
              </View>
            )
          })}
        </View>
      ))}
    </>
  )

  // Chọn nhanh tháng và năm: ‹ năm › ở trên, 12 ô tháng bên dưới; tháng không có ngày chọn được thì mờ
  const renderMonths = () => (
    <View style={styles.monthGrid}>
      {MONTHS.map(month => {
        const candidate = { year: viewMonth.year, month }
        const isSelected = month === viewMonth.month
        const isEnabled = isMonthSelectable(candidate, minDate, maxDate)
        return (
          <Pressable
            key={month}
            onPress={() => {
              setViewMonth(candidate)
              setMode('days')
            }}
            disabled={!isEnabled}
            style={[
              styles.monthCell,
              { backgroundColor: isSelected ? palette.inverse : palette.surfaceStrong },
              !isEnabled && styles.disabled,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected, disabled: !isEnabled }}
            accessibilityLabel={t('Tháng {month}, {year}', { month, year: viewMonth.year })}
          >
            <Text variant="body" weight="semiBold" color={isSelected ? palette.onInverse : palette.text}>
              {t('Th{month}', { month })}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )

  const isMonthsMode = mode === 'months'
  // Ở chế độ chọn tháng thì ‹ › đổi năm, ở chế độ ngày thì đổi tháng
  const previousTarget = isMonthsMode ? { year: viewMonth.year - 1, month: 12 } : previousMonth
  const nextTarget = isMonthsMode ? { year: viewMonth.year + 1, month: 1 } : nextMonth
  const canGoPrevious = isMonthSelectable(previousTarget, minDate, maxDate)
  const canGoNext = isMonthSelectable(nextTarget, minDate, maxDate)

  return (
    <View style={styles.field}>
      <Text variant="small" weight="semiBold" color={palette.textSecondary}>
        {label}
      </Text>
      <Pressable
        onPress={toggleOpen}
        style={[styles.valueRow, { backgroundColor: palette.surfaceStrong }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={`${label}, ${formatFullDate(value)}`}
        accessibilityHint={t('Mở lịch để chọn ngày')}
      >
        <CalendarBlankIcon size={20} color={palette.text} />
        <Text variant="body" weight="semiBold" style={styles.flex}>
          {value === today ? t('{date} · Hôm nay', { date: formatFullDate(value) }) : formatFullDate(value)}
        </Text>
        {isOpen ? (
          <CaretUpIcon size={16} color={palette.text} weight="bold" />
        ) : (
          <CaretDownIcon size={16} color={palette.text} weight="bold" />
        )}
      </Pressable>

      {isOpen && (
        <View style={[styles.calendar, { borderColor: palette.border, backgroundColor: palette.surface }]}>
          <View style={styles.header}>
            <View style={!canGoPrevious && styles.disabled}>
              <IconButton
                icon={CaretLeftIcon}
                label={isMonthsMode ? t('Năm trước') : t('Tháng trước')}
                onPress={
                  canGoPrevious
                    ? () => setViewMonth(isMonthsMode ? { ...viewMonth, year: viewMonth.year - 1 } : previousMonth)
                    : undefined
                }
              />
            </View>
            <Pressable
              onPress={() => setMode(isMonthsMode ? 'days' : 'months')}
              style={styles.headerTitle}
              hitSlop={Spacing.xs}
              accessibilityRole="button"
              accessibilityLabel={t('Chọn tháng và năm')}
            >
              <Text variant="body" weight="bold">
                {isMonthsMode
                  ? String(viewMonth.year)
                  : t('Tháng {month}, {year}', { month: viewMonth.month, year: viewMonth.year })}
              </Text>
              {isMonthsMode ? (
                <CaretUpIcon size={14} color={palette.text} weight="bold" />
              ) : (
                <CaretDownIcon size={14} color={palette.text} weight="bold" />
              )}
            </Pressable>
            <View style={!canGoNext && styles.disabled}>
              <IconButton
                icon={CaretRightIcon}
                label={isMonthsMode ? t('Năm sau') : t('Tháng sau')}
                onPress={
                  canGoNext
                    ? () => setViewMonth(isMonthsMode ? { ...viewMonth, year: viewMonth.year + 1 } : nextMonth)
                    : undefined
                }
              />
            </View>
          </View>
          {isMonthsMode ? renderMonths() : renderDays()}
          {canPickToday && !isMonthsMode && (
            <Button label={t('Hôm nay')} variant="link" size="sm" onPress={() => pickDate(today)} />
          )}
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
  calendar: {
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  weekRow: { flexDirection: 'row' },
  weekCell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: DAY_CELL_SIZE + Spacing.xs },
  dayCell: {
    width: DAY_CELL_SIZE,
    height: DAY_CELL_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, paddingVertical: Spacing.xs },
  monthCell: {
    width: '30%',
    flexGrow: 1,
    minHeight: MONTH_CELL_HEIGHT,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
})
