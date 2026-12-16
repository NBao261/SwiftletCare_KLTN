import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReportTab } from '@/components/analytics/ReportTab'
import { SegmentedTabs } from '@/components/common/SegmentedTabs'
import { DisagreementsPanel } from '@/components/health/DisagreementsPanel'
import { HealthDayRow } from '@/components/health/HealthDayRow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useShareHealthDays } from '@/hooks/analytics/useShareHealthReport'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useHealthDays } from '@/hooks/health/useHealthDays'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { Farm, House } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'
import { formatHealthDate, getPendingRatingRange, shiftDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

// Ba tab như trang "Sức khoẻ & báo cáo" của web: trạng thái ngày, báo cáo, ngày lệch
export type HealthTab = 'days' | 'reports' | 'disagreements'
// Lọc các ngày: còn chờ chấm, hoặc 7 / 14 / 30 ngày gần nhất (backend nhận tối đa 31 ngày)
type DayFilter = 'pending' | '7' | '14' | '30'
const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 56

export function isHealthTab(value: string | undefined): value is HealthTab {
  return value === 'days' || value === 'reports' || value === 'disagreements'
}

interface HealthReportsPanelProps {
  // null: "Tất cả nhà" — các ngày, báo cáo, ngày lệch của mọi nhà trong farm, như web
  house: House | null
  farm: Farm | null
  // Tab mở sẵn (tham số route của màn /health); không có thì Trạng thái ngày
  initialTab?: HealthTab
  // Báo tab vừa chọn cho màn: màn dựng lại panel khi đổi nhà (key = nhà) và truyền tab này vào initialTab để không mất tab đang xem
  onTabChange?: (tab: HealthTab) => void
}

/** Nội dung "Sức khoẻ và báo cáo" của một nhà (MF-06), như trang cùng tên của web, ở màn /health dưới hàng lọc Trang trại · Nhà.
 * Ba tab (khung xám, khác hẳn các chip lọc bên trong): trạng thái ngày — các ngày, luôn kèm trạng thái kể cả ngày chờ chấm
 * (ANALYTICS-FR-012, BR-31), bộ lọc ngày nằm trong thẻ danh sách; báo cáo — mọi báo cáo ngày / tuần / tháng (EXPERT-FR-005/006);
 * ngày lệch — ngày người đánh giá khác hệ thống và độ khớp (EXPERT-FR-022, ANALYTICS-FR-014), cho chủ trại dù farm có chuyên gia
 * hay không, và chuyên gia */
export function HealthReportsPanel({ house, farm, initialTab, onTabChange }: HealthReportsPanelProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const [pickedTab, setPickedTab] = useState<HealthTab | null>(null)
  const [filter, setFilter] = useState<DayFilter>('7')
  const hasExpert = useFarmHasExpert(house?.farm_id ?? farm?._id ?? '')
  const canViewDisagreements = canPerform(user, 'viewDisagreements')
  const canViewLevels = canPerform(user, 'viewHealthLevels')
  const tabs: { id: HealthTab; label: string }[] = [
    { id: 'days', label: t('Trạng thái ngày') },
    { id: 'reports', label: t('Báo cáo') },
    ...(canViewDisagreements ? [{ id: 'disagreements' as const, label: t('Ngày lệch') }] : []),
  ]
  const requestedTab = pickedTab ?? initialTab ?? 'days'
  const tab = tabs.some(item => item.id === requestedTab) ? requestedTab : 'days'
  const today = getVietnamDate()
  const range = filter === 'pending' ? getPendingRatingRange() : { from: shiftDate(today, 1 - Number(filter)), to: today }
  const scope = house ? { houseId: house._id } : { farmId: farm?._id }
  const daysQuery = useHealthDays(tab === 'days' ? scope : {}, range.from, range.to, filter === 'pending' ? 'PENDING' : undefined)
  const days = daysQuery.data ?? []
  const shareDays = useShareHealthDays()
  // Phạm vi xuất CSV: nhà đang xem hoặc mọi nhà của trang trại
  const exportScope = house ? { houseId: house._id } : farm ? { farmId: farm._id } : null

  // Mức chỉ số của nhà nằm ở Cài đặt nhà; người sửa được thì mở sẵn chế độ sửa. Ngày lệch của cả trang trại mở đúng nhà của ngày đó
  const openHealthLevels = (houseId: string) =>
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: {
        houseId,
        section: 'health-levels',
        edit: canPerform(user, 'editHealthLevels', { farmHasExpert: hasExpert }) ? '1' : undefined,
      },
    })

  const renderSkeletons = () =>
    Array.from({ length: SKELETON_ROWS }, (_, index) => (
      <Skeleton
        key={index}
        width="100%"
        height={ROW_SKELETON_HEIGHT}
        radius={Radius.md}
        color={palette.surfaceStrong}
        delayMs={index * 75}
      />
    ))

  const renderDays = () => {
    if (daysQuery.isLoading) return renderSkeletons()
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
        // Xem mọi nhà thì mỗi dòng ghi thêm tên nhà
        showsHouse={!house}
        hasDivider={index < days.length - 1}
        onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day._id } })}
      />
    ))
  }

  const renderTab = () => {
    // Như tab Báo cáo của web: chỉ danh sách báo cáo theo loại kỳ, mở từng báo cáo tại chỗ
    if (tab === 'reports') return <ReportTab farm={farm} house={house} />
    if (tab === 'disagreements') return <DisagreementsPanel farm={farm} house={house} onOpenLevels={openHealthLevels} />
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
            onSelect={nextFilter => {
              shareDays.reset()
              setFilter(nextFilter)
            }}
            accessibilityLabel={t('Lọc các ngày')}
          />
          <View style={[styles.list, { borderTopColor: palette.divider }]}>{renderDays()}</View>
          {/* Xuất mọi ngày của khoảng đang xem (EXPERT-FR-013), như web; "Cần đánh giá" chỉ là việc còn chờ nên không có nút */}
          {filter !== 'pending' && days.length > 0 && exportScope && (
            <>
              <Button
                label={t('Chia sẻ CSV')}
                variant="outline"
                size="md"
                onPress={() => shareDays.mutate({ ...exportScope, from: range.from, to: range.to })}
                loading={shareDays.isPending}
              />
              <FormMessage message={shareDays.isError ? t('Chưa chia sẻ được, thử lại') : null} />
            </>
          )}
        </Card>
        {/* Mức chỉ số do chủ trại và chuyên gia đặt; kỹ thuật viên không đọc được (backend 403), như web */}
        {canViewLevels && house && (
          <Button label={t('Mức chỉ số của nhà')} variant="secondary" onPress={() => openHealthLevels(house._id)} />
        )}
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Mỗi ngày hệ thống tính trạng thái của nhà từ môi trường, không khí, đàn chim và tiếng ồn. Bạn xem trạng thái rồi xác nhận hoặc sửa theo quan sát tại nhà yến. Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.',
          )}
        </Text>
      </>
    )
  }

  return (
    <>
      <SegmentedTabs
        options={tabs}
        selectedId={tab}
        onSelect={nextTab => {
          setPickedTab(nextTab)
          onTabChange?.(nextTab)
        }}
        accessibilityLabel={t('Chọn mục sức khoẻ và báo cáo')}
      />
      {renderTab()}
    </>
  )
}

const styles = StyleSheet.create({
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  list: { borderTopWidth: BorderWidth.hairline, paddingTop: Spacing.xs },
})
