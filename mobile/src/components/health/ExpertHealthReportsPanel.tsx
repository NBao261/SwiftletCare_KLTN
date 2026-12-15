import { useState } from 'react'
import { router } from 'expo-router'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReportTab } from '@/components/analytics/ReportTab'
import { DisagreementDayRow } from '@/components/health/DisagreementDayRow'
import { HealthEvaluationCard } from '@/components/health/HealthEvaluationCard'
import { HealthDayRow } from '@/components/health/HealthDayRow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius } from '@/constants/theme'
import { useShareHealthDays } from '@/hooks/analytics/useShareHealthReport'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useHealthDisagreements } from '@/hooks/health/useHealthDisagreements'
import { useHealthDays } from '@/hooks/health/useHealthDays'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { Farm, House } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'
import { shiftDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

// Ba tab như trang "Sức khoẻ & báo cáo" của web: trạng thái ngày, báo cáo, ngày lệch
export type HealthTab = 'days' | 'reports' | 'disagreements'
// Lọc các ngày: 7 / 14 / 30 ngày gần nhất (backend nhận tối đa 31 ngày). Không có "Cần đánh giá": chuyên gia không chấm ngày
// (Report 3 §2.4, BR-31) mà xem ngày người chấm khác hệ thống ở tab Ngày lệch
type DayFilter = '7' | '14' | '30'
// Ngày lệch xem trong 30 ngày gần nhất
// Khoảng xem ngày lệch của chuyên gia, như web (DisagreementsSection: 7 / 14 / 30 / 90 ngày; backend nhận tới 366 ngày); mặc định 14
type DisagreementRange = '7' | '14' | '30' | '90'
const DISAGREEMENT_RANGES: readonly DisagreementRange[] = ['7', '14', '30', '90']
const DEFAULT_DISAGREEMENT_RANGE: DisagreementRange = '14'
const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 56

export function isHealthTab(value: string | undefined): value is HealthTab {
  return value === 'days' || value === 'reports' || value === 'disagreements'
}

interface HealthReportsPanelProps {
  house: House
  farm: Farm | null
  // Tab mở sẵn (tham số route của màn /health); không có thì Trạng thái ngày
  initialTab?: HealthTab
}

/** Nội dung "Sức khoẻ và báo cáo" của một nhà (MF-06), như trang cùng tên của web; dùng ở Trang chủ (theo hàng lọc Trang trại ·
 * Nhà) và màn /health. Ba tab: trạng thái ngày — các ngày, luôn kèm trạng thái kể cả ngày chờ chấm (ANALYTICS-FR-012, BR-31);
 * báo cáo — mọi báo cáo ngày / tuần / tháng (EXPERT-FR-005/006); ngày lệch — ngày người chấm khác hệ thống, cho chuyên gia hoặc chủ
 * trại khi farm chưa có chuyên gia (EXPERT-FR-022, BR-22) */
export function ExpertHealthReportsPanel({ house, farm, initialTab }: HealthReportsPanelProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const [pickedTab, setPickedTab] = useState<HealthTab | null>(null)
  const [filter, setFilter] = useState<DayFilter>('7')
  const [disagreementRange, setDisagreementRange] = useState<DisagreementRange>(DEFAULT_DISAGREEMENT_RANGE)
  const hasExpert = useFarmHasExpert(house.farm_id)
  const canReviewDisagreements = canPerform(user, 'viewDisagreements')
  const canViewLevels = canPerform(user, 'viewHealthLevels')
  const tabs: { id: HealthTab; label: string }[] = [
    { id: 'days', label: t('Trạng thái ngày') },
    { id: 'reports', label: t('Báo cáo') },
    ...(canReviewDisagreements ? [{ id: 'disagreements' as const, label: t('Ngày lệch') }] : []),
  ]
  const requestedTab = pickedTab ?? initialTab ?? 'days'
  const tab = tabs.some(item => item.id === requestedTab) ? requestedTab : 'days'
  const today = getVietnamDate()
  const range =
    tab === 'disagreements'
      ? { from: shiftDate(today, 1 - Number(disagreementRange)), to: today }
      : { from: shiftDate(today, 1 - Number(filter)), to: today }
  const daysQuery = useHealthDays(tab === 'days' ? { houseId: house._id } : {}, range.from, range.to)
  const days = daysQuery.data ?? []
  const shareDays = useShareHealthDays()
  const disagreementsQuery = useHealthDisagreements(house._id, range.from, range.to, tab === 'disagreements')

  // Mức chỉ số của nhà nằm ở Cài đặt nhà; người sửa được thì mở sẵn chế độ sửa
  const openHealthLevels = () =>
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: {
        houseId: house._id,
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
          {t('Chưa có trạng thái ngày trong khoảng này')}
        </Text>
      )
    }
    return days.map((day, index) => (
      <HealthDayRow
        key={day._id}
        day={day}
        hasDivider={index < days.length - 1}
        onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day._id } })}
      />
    ))
  }

  const renderDisagreements = () => {
    if (disagreementsQuery.isLoading) return renderSkeletons()
    if (disagreementsQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => disagreementsQuery.refetch()} />
    }
    const disagreementDays = disagreementsQuery.data ?? []
    if (disagreementDays.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có ngày nào người chấm khác hệ thống trong {days} ngày qua', { days: disagreementRange })}
        </Text>
      )
    }
    return disagreementDays.map((day, index) => (
      <DisagreementDayRow
        key={day.day_id}
        day={day}
        hasDivider={index < disagreementDays.length - 1}
        onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day.day_id } })}
      />
    ))
  }

  const renderTab = () => {
    // Như tab Báo cáo của web: chỉ danh sách báo cáo theo loại kỳ, mở từng báo cáo tại chỗ
    if (tab === 'reports') return <ReportTab farm={farm} house={house} />
    if (tab === 'disagreements') {
      return (
        <>
          {/* Chuyên gia: chọn khoảng 7 / 14 / 30 / 90 ngày và thẻ "Độ khớp với người chấm" (ANALYTICS-FR-014, NFR-14) như web */}
          <ChoiceChips
            isFullBleed
            options={DISAGREEMENT_RANGES.map(value => ({ id: value, label: t('{days} ngày', { days: value }) }))}
            selectedId={disagreementRange}
            onSelect={setDisagreementRange}
            accessibilityLabel={t('Chọn khoảng xem ngày lệch')}
          />
          {canPerform(user, 'viewHealthEvaluation') && (
            <HealthEvaluationCard houseId={house._id} from={range.from} to={range.to} />
          )}
          <Card>{renderDisagreements()}</Card>
          <Button label={t('Chỉnh mức chỉ số của nhà')} variant="secondary" onPress={openHealthLevels} />
        </>
      )
    }
    return (
      <>
        <ChoiceChips
          isFullBleed
          options={[
            { id: '7', label: t('7 ngày') },
            { id: '14', label: t('14 ngày') },
            { id: '30', label: t('30 ngày') },
          ]}
          selectedId={filter}
          onSelect={next => {
            shareDays.reset()
            setFilter(next)
          }}
          accessibilityLabel={t('Lọc các ngày')}
        />
        <Card>
          {renderDays()}
          {/* Xuất mọi ngày của khoảng đang xem (EXPERT-FR-013), như nút tải CSV của web */}
          {days.length > 0 && (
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
        {/* Mức chỉ số do chủ trại và chuyên gia đặt; kỹ thuật viên không đọc được (backend 403), như web */}
        {canViewLevels && <Button label={t('Mức chỉ số của nhà')} variant="secondary" onPress={openHealthLevels} />}
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Mỗi ngày hệ thống tính trạng thái của nhà từ môi trường, không khí, đàn chim và tiếng ồn; chủ trại và kỹ thuật viên xác nhận hoặc sửa theo quan sát tại nhà yến. Ngày họ chấm khác hệ thống nằm ở tab Ngày lệch. Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.',
          )}
        </Text>
      </>
    )
  }

  return (
    <>
      <ChoiceChips
        isFullBleed
        options={tabs}
        selectedId={tab}
        onSelect={setPickedTab}
        accessibilityLabel={t('Chọn mục sức khoẻ và báo cáo')}
      />
      {renderTab()}
    </>
  )
}
