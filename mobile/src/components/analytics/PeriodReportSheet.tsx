import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CaretLeftIcon, CaretRightIcon } from 'phosphor-react-native'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { ChoiceChip } from '@/components/ui/choice-chip'
import { DateField } from '@/components/ui/date-field'
import { FormMessage } from '@/components/ui/form-message'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useFindPeriodReport } from '@/hooks/analytics/useFindPeriodReport'
import { usePalette } from '@/hooks/theme/usePalette'
import type { HouseHealthReportKind, HouseHealthReportSummary } from '@/types'
import { getIsoWeekNumber, getVietnamDate } from '@/utils/date.utils'
import { shiftDate } from '@/utils/healthDay.utils'
import { getReportKindLabel, getReportPeriodOf } from '@/utils/healthReport.utils'
import { t } from '@/utils/i18n.utils'

export type PeriodReportKind = Exclude<HouseHealthReportKind, 'CUSTOM'>

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)

interface PeriodReportSheetProps {
  kind: PeriodReportKind | null
  houseId: string
  onClose: () => void
  // Tìm thấy báo cáo của kỳ đã chọn: trang Báo cáo mở bản xem trước
  onFound: (report: HouseHealthReportSummary) => void
}

// 'YYYY-MM-DD' → 'dd/MM/yyyy', 'dd/MM'
const formatFullDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
const formatDayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`

// Ngày mặc định của từng loại: kỳ gần nhất đã kết thúc (báo cáo ngày, tuần, tháng do hệ thống tạo sau khi kỳ kết thúc)
function getDefaultDate(kind: PeriodReportKind, today: string): string {
  if (kind === 'DAILY') return shiftDate(today, -1)
  if (kind === 'WEEKLY') return shiftDate(today, -7)
  return shiftDate(`${today.slice(0, 7)}-01`, -1)
}

// Popup riêng theo loại báo cáo, mở từ "Tạo báo cáo" (user, 01/12/2026): Ngày — ô lịch chọn ngày; Tuần — chọn một ngày, kỳ là thứ Hai
// tới Chủ nhật của tuần đó; Tháng — ‹ năm › và 12 ô tháng. Dưới là kỳ sẽ xem; "Xem báo cáo" tìm báo cáo của kỳ (hệ thống tự tạo) rồi
// mở bản xem trước, kỳ chưa có báo cáo thì báo ngay trong popup
export function PeriodReportSheet({ kind, houseId, onClose, onFound }: PeriodReportSheetProps) {
  const palette = usePalette()
  const today = getVietnamDate()
  const [date, setDate] = useState(() => getDefaultDate(kind ?? 'DAILY', today))
  const findReport = useFindPeriodReport()
  const [notFound, setNotFound] = useState(false)

  if (!kind) return null
  const period = getReportPeriodOf(kind, date)
  const selectedYear = Number(date.slice(0, 4))
  const selectedMonth = Number(date.slice(5, 7))
  const currentYear = Number(today.slice(0, 4))
  const currentMonth = Number(today.slice(5, 7))

  let periodText = formatFullDate(period.start)
  if (kind === 'WEEKLY') {
    periodText = `${t('Tuần {week}', { week: getIsoWeekNumber(`${period.start}T00:00:00.000Z`) })} · ${formatDayMonth(period.start)} – ${formatFullDate(period.end)}`
  }
  if (kind === 'MONTHLY') periodText = t('Tháng {month}/{year}', { month: date.slice(5, 7), year: date.slice(0, 4) })

  const changeDate = (nextDate: string) => {
    setNotFound(false)
    setDate(nextDate)
  }
  // Chọn tháng: lấy ngày 1 của tháng đó
  const pickMonth = (year: number, month: number) => changeDate(`${year}-${String(month).padStart(2, '0')}-01`)

  const handleFind = () => {
    findReport.mutate(
      { houseId, kind, start: period.start, end: period.end },
      {
        onSuccess: report => {
          if (report) onFound(report)
          else setNotFound(true)
        },
      },
    )
  }

  const renderPicker = () => {
    if (kind === 'MONTHLY') {
      return (
        <View style={styles.monthPicker}>
          <View style={styles.yearRow}>
            <IconButton icon={CaretLeftIcon} label={t('Năm trước')} onPress={() => pickMonth(selectedYear - 1, selectedMonth)} />
            <Text variant="body" weight="bold">
              {String(selectedYear)}
            </Text>
            <View style={selectedYear >= currentYear && styles.disabled}>
              <IconButton
                icon={CaretRightIcon}
                label={t('Năm sau')}
                onPress={
                  selectedYear < currentYear
                    ? () =>
                        pickMonth(selectedYear + 1, Math.min(selectedMonth, selectedYear + 1 === currentYear ? currentMonth : 12))
                    : undefined
                }
              />
            </View>
          </View>
          <View style={styles.monthGrid}>
            {MONTHS.map(month => (
              <View key={month} style={styles.monthCell}>
                <ChoiceChip
                  label={t('Th{month}', { month })}
                  isSelected={month === selectedMonth}
                  onPress={() => pickMonth(selectedYear, month)}
                  // Tháng sau tháng hiện tại chưa có báo cáo
                  disabled={selectedYear === currentYear && month > currentMonth}
                  accessibilityLabel={t('Tháng {month}, {year}', { month, year: selectedYear })}
                />
              </View>
            ))}
          </View>
        </View>
      )
    }
    return (
      <DateField
        label={kind === 'WEEKLY' ? t('Chọn một ngày trong tuần') : t('Chọn ngày')}
        value={date}
        onChange={changeDate}
        maxDate={today}
      />
    )
  }

  return (
    <BottomSheet visible onClose={onClose}>
      <Text variant="title">{t('Báo cáo {kind}', { kind: getReportKindLabel(kind).toLowerCase() })}</Text>
      {renderPicker()}
      <View style={[styles.periodBox, { backgroundColor: palette.surfaceStrong }]}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Kỳ báo cáo')}
        </Text>
        <Text variant="body" weight="semiBold">
          {periodText}
        </Text>
      </View>
      <FormMessage
        message={
          notFound
            ? t('Kỳ này chưa có báo cáo. Báo cáo ngày, tuần, tháng do hệ thống tạo sau khi kỳ kết thúc.')
            : findReport.isError
              ? t('Không tải được báo cáo')
              : null
        }
      />
      <Button label={t('Xem báo cáo')} onPress={handleFind} loading={findReport.isPending} />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  monthPicker: { gap: Spacing.sm },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm },
  // 3 ô mỗi hàng
  monthCell: { width: '33.33%', paddingHorizontal: Spacing.xs },
  periodBox: { gap: Spacing.xs, padding: Spacing.md, borderRadius: Radius.md },
  disabled: { opacity: 0.35 },
})
