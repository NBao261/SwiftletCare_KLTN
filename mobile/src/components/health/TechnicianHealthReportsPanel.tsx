import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReportTab } from '@/components/analytics/ReportTab'
import { HealthDayRow } from '@/components/health/HealthDayRow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useShareHealthDays } from '@/hooks/analytics/useShareHealthReport'
import { useHealthDays } from '@/hooks/health/useHealthDays'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Farm, House } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'
import { formatHealthDate, getPendingRatingRange, shiftDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'

// Hai tab của kỹ thuật viên: trạng thái ngày và báo cáo; không có ngày lệch (việc của chuyên gia)
export type TechnicianHealthTab = 'days' | 'reports'
// Lọc các ngày: còn chờ chấm, hoặc 7 / 14 / 30 ngày gần nhất (backend nhận tối đa 31 ngày)
type DayFilter = 'pending' | '7' | '14' | '30'
const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 56

export function isTechnicianHealthTab(value: string | undefined): value is TechnicianHealthTab {
  return value === 'days' || value === 'reports'
}

interface TechnicianHealthReportsPanelProps {
  house: House
  farm: Farm | null
  // Tab do màn chọn: thanh tab nằm ở màn, ngoài vùng cuộn
  tab: TechnicianHealthTab
}

/** Bản riêng của kỹ thuật viên, chép từ HealthReportsPanel (05/12/2026): thanh tab chuyển lên màn (TechnicianHealthScreen) nên
 * panel chỉ dựng nội dung của tab đang chọn — các ngày của nhà kèm trạng thái (ANALYTICS-FR-012, BR-31) hoặc báo cáo
 * (EXPERT-FR-005). Không có mức chỉ số của nhà (backend 403 với kỹ thuật viên). Sửa bản của chủ trại không đổi bản này */
export function TechnicianHealthReportsPanel({ house, farm, tab }: TechnicianHealthReportsPanelProps) {
  const palette = usePalette()
  const [filter, setFilter] = useState<DayFilter>('7')
  const today = getVietnamDate()
  const range = filter === 'pending' ? getPendingRatingRange() : { from: shiftDate(today, 1 - Number(filter)), to: today }
  const daysQuery = useHealthDays(
    tab === 'days' ? { houseId: house._id } : {},
    range.from,
    range.to,
    filter === 'pending' ? 'PENDING' : undefined,
  )
  const days = daysQuery.data ?? []
  const shareDays = useShareHealthDays()

  if (tab === 'reports') return <ReportTab farm={farm} house={house} />

  const renderDays = () => {
    if (daysQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton
          key={index}
          width="100%"
          height={ROW_SKELETON_HEIGHT}
          radius={Radius.md}
          color={palette.surfaceStrong}
          delayMs={index * 75}
        />
      ))
    }
    if (daysQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => daysQuery.refetch()} />
    }
    if (days.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {filter === 'pending' ? t('Không có ngày nào chờ bạn đánh giá') : t('Chưa có trạng thái ngày trong khoảng này')}
        </Text>
      )
    }
    return days.map((day, index) => (
      <HealthDayRow
        key={day._id}
        day={day}
        showsHouse={false}
        hasDivider={index < days.length - 1}
        onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day._id } })}
      />
    ))
  }

  return (
    <>
      {/* Bộ lọc ngày nằm trong thẻ danh sách nó lọc, như web */}
      <Card>
        <View style={styles.cardHeader}>
          <Text variant="body" weight="semiBold" style={styles.flex}>
            {t('Các ngày')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {`${formatHealthDate(range.from)} – ${formatHealthDate(range.to)}`}
          </Text>
        </View>
        <ChoiceChips
          placement="card"
          options={[
            { id: '7', label: t('7 ngày') },
            { id: '14', label: t('14 ngày') },
            { id: '30', label: t('30 ngày') },
            // Lọc ngày cần đánh giá đứng cuối: chip đầu "7 ngày" là chip chọn sẵn (user, 06/12/2026)
            { id: 'pending', label: t('Cần đánh giá') },
          ]}
          selectedId={filter}
          onSelect={next => {
            shareDays.reset()
            setFilter(next)
          }}
          accessibilityLabel={t('Lọc các ngày')}
        />
        <View style={[styles.list, { borderTopColor: palette.divider }]}>{renderDays()}</View>
        {/* Xuất mọi ngày của khoảng đang xem; lọc "Cần đánh giá" chỉ là việc còn chờ nên không xuất */}
        {filter !== 'pending' && days.length > 0 && (
          <>
            <Button
              label={t('Chia sẻ CSV')}
              variant="outline"
              size="md"
              onPress={() => shareDays.mutate({ houseId: house._id, from: range.from, to: range.to })}
              loading={shareDays.isPending}
            />
            <FormMessage message={shareDays.isError ? t('Chưa chia sẻ được, thử lại') : null} />
          </>
        )}
      </Card>
      <Text variant="small" color={palette.textSecondary}>
        {t(
          'Mỗi ngày hệ thống tính trạng thái của nhà từ môi trường, không khí, đàn chim và tiếng ồn. Bạn xem trạng thái rồi xác nhận hoặc sửa theo quan sát tại nhà yến. Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.',
        )}
      </Text>
    </>
  )
}

const styles = StyleSheet.create({
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  list: { borderTopWidth: BorderWidth.hairline, paddingTop: Spacing.xs },
})
