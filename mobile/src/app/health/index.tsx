import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReportTab } from '@/components/analytics/ReportTab'
import { WeeklyHealthCard } from '@/components/analytics/WeeklyHealthCard'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { DisagreementDayRow } from '@/components/health/DisagreementDayRow'
import { HealthDayRow } from '@/components/health/HealthDayRow'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useHealthDisagreements } from '@/hooks/health/useHealthDisagreements'
import { useHealthDays } from '@/hooks/health/useHealthDays'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { getVietnamDate } from '@/utils/date.utils'
import { getPendingRatingRange, shiftDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

// Ba tab như trang "Sức khoẻ & báo cáo" của web: trạng thái ngày, báo cáo, ngày lệch
type HealthTab = 'days' | 'reports' | 'disagreements'
// Lọc các ngày: còn chờ chấm, hoặc 7 / 14 / 30 ngày gần nhất (backend nhận tối đa 31 ngày)
type DayFilter = 'pending' | '7' | '14' | '30'
// Ngày lệch xem trong 30 ngày gần nhất
const DISAGREEMENT_DAYS = 30
const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 56

function isHealthTab(value: string | undefined): value is HealthTab {
  return value === 'days' || value === 'reports' || value === 'disagreements'
}

/** Sức khoẻ và báo cáo của một nhà (MF-06), như trang "Sức khoẻ & báo cáo" của web. Mở từ thẻ ở cuối màn nhà theo nhà và Zone
 * đang chọn ở hàng lọc (tham số houseId, zoneId). Ba tab: trạng thái ngày — các ngày, luôn kèm trạng thái kể cả ngày chờ chấm
 * (ANALYTICS-FR-012, BR-31); báo cáo — báo cáo tuần mới nhất và mọi báo cáo ngày / tuần / tháng (EXPERT-FR-005/006); ngày lệch
 * — ngày người chấm khác hệ thống, cho chuyên gia hoặc chủ trại khi farm chưa có chuyên gia (EXPERT-FR-022, BR-22) */
export default function HealthAndReportsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<{ houseId?: string; zoneId?: string; tab?: string }>()
  const allHouses = useAllHouses()
  const farmsQuery = useFarms()
  const pendingDays = usePendingHealthDays()
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const { lastHouseId, rememberHouse } = useRememberFarmChoice()
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  const [pickedTab, setPickedTab] = useState<HealthTab | null>(null)
  const [filter, setFilter] = useState<DayFilter>('7')
  const [isRefreshing, setRefreshing] = useState(false)
  const user = useAuthStore(state => state.user)
  // Nhà: chọn trên màn → tham số route (nhà đang chọn ở màn nhà) → nhà chọn lần cuối → nhà đầu tiên còn ngày chờ chấm → nhà đầu tiên
  const house =
    allHouses.houses.find(item => item._id === (pickedHouseId ?? params.houseId ?? lastHouseId)) ??
    allHouses.houses.find(item => pendingDays.data.some(day => day.house_id === item._id)) ??
    allHouses.houses[0] ??
    null
  const farm = (farmsQuery.data?.data ?? []).find(item => item._id === house?.farm_id) ?? null
  // Zone của báo cáo tuần: Zone đang chọn ở màn nhà; đổi nhà trên màn này thì Zone đầu của nhà đó
  const zonesQuery = useHouseZones(house?._id ?? '')
  const zones = zonesQuery.data ?? []
  const zone = (pickedHouseId ? undefined : zones.find(item => item._id === params.zoneId)) ?? zones[0] ?? null
  const hasExpert = useFarmHasExpert(house?.farm_id ?? '')
  const canReviewDisagreements = canPerform(user, 'reviewDisagreements', { farmHasExpert: hasExpert })
  const canViewLevels = canPerform(user, 'viewHealthLevels')
  const tabs: { id: HealthTab; label: string }[] = [
    { id: 'days', label: t('Trạng thái ngày') },
    { id: 'reports', label: t('Báo cáo') },
    ...(canReviewDisagreements ? [{ id: 'disagreements' as const, label: t('Ngày lệch') }] : []),
  ]
  const requestedTab = pickedTab ?? (isHealthTab(params.tab) ? params.tab : 'days')
  const tab = tabs.some(item => item.id === requestedTab) ? requestedTab : 'days'
  const today = getVietnamDate()
  const range =
    tab === 'disagreements'
      ? { from: shiftDate(today, 1 - DISAGREEMENT_DAYS), to: today }
      : filter === 'pending'
        ? getPendingRatingRange()
        : { from: shiftDate(today, 1 - Number(filter)), to: today }
  const daysQuery = useHealthDays(
    tab === 'days' ? (house?._id ?? '') : '',
    range.from,
    range.to,
    filter === 'pending' ? 'PENDING' : undefined,
  )
  const days = daysQuery.data ?? []
  const disagreementsQuery = useHealthDisagreements(house?._id ?? '', range.from, range.to, tab === 'disagreements')

  // Kéo xuống: tải lại mọi khối đang hiện của tab
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  // Mức chỉ số của nhà nằm ở Cài đặt nhà; người sửa được thì mở sẵn chế độ sửa
  const openHealthLevels = () => {
    if (!house) return
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: {
        houseId: house._id,
        section: 'health-levels',
        edit: canPerform(user, 'editHealthLevels', { farmHasExpert: hasExpert }) ? '1' : undefined,
      },
    })
  }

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
        hasDivider={index < days.length - 1}
        onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day._id } })}
      />
    ))
  }

  const renderDisagreements = () => {
    if (disagreementsQuery.isLoading) return renderSkeletons()
    if (disagreementsQuery.isError) {
      return (
        <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => disagreementsQuery.refetch()} />
      )
    }
    const disagreementDays = disagreementsQuery.data ?? []
    if (disagreementDays.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có ngày nào người chấm khác hệ thống trong {days} ngày qua', { days: DISAGREEMENT_DAYS })}
        </Text>
      )
    }
    return disagreementDays.map((day, index) => (
      <DisagreementDayRow key={day.day_id} day={day} hasDivider={index < disagreementDays.length - 1} />
    ))
  }

  const renderTab = () => {
    if (!house) return null
    if (tab === 'reports') {
      return (
        <>
          {zone ? (
            <WeeklyHealthCard houseId={house._id} zoneId={zone._id} />
          ) : zonesQuery.isLoading ? (
            <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 2} />
          ) : (
            <EmptyState message={t('Nhà chưa có khu vực')} />
          )}
          <ReportTab farm={farm} house={house} />
        </>
      )
    }
    if (tab === 'disagreements') {
      return (
        <>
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
            { id: 'pending', label: t('Cần đánh giá') },
            { id: '7', label: t('7 ngày') },
            { id: '14', label: t('14 ngày') },
            { id: '30', label: t('30 ngày') },
          ]}
          selectedId={filter}
          onSelect={setFilter}
          accessibilityLabel={t('Lọc các ngày')}
        />
        <Card>{renderDays()}</Card>
        {/* Mức chỉ số do chủ trại và chuyên gia đặt; kỹ thuật viên không đọc được (backend 403), như web */}
        {canViewLevels && <Button label={t('Mức chỉ số của nhà')} variant="secondary" onPress={openHealthLevels} />}
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Mỗi ngày hệ thống tính trạng thái của nhà từ môi trường, không khí, đàn chim và tiếng ồn. Bạn xem trạng thái rồi xác nhận hoặc sửa theo quan sát tại nhà yến. Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.',
          )}
        </Text>
      </>
    )
  }

  const renderBody = () => {
    if (allHouses.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 3} />
    if (allHouses.isError) return <EmptyState message={t('Không tải được')} />
    if (!house) return <EmptyState message={t('Chưa có nhà yến')} />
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

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={() => router.back()}
        leading={
          <HeaderPicker
            title={house ? house.name : t('Sức khoẻ và báo cáo')}
            caption={house ? t('Sức khoẻ và báo cáo') : undefined}
            onPress={allHouses.houses.length > 1 ? () => setHouseSheetOpen(true) : undefined}
            accessibilityLabel={t('Chọn nhà yến')}
          />
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {renderBody()}
      </ScrollView>
      <OptionSheet
        visible={isHouseSheetOpen}
        title={t('Chọn nhà yến')}
        options={allHouses.houses.map(item => ({ id: item._id, label: item.name }))}
        selectedId={house?._id}
        onSelect={id => {
          setPickedHouseId(id)
          setHouseSheetOpen(false)
          const picked = allHouses.houses.find(item => item._id === id)
          if (picked) rememberHouse(picked)
        }}
        onClose={() => setHouseSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
