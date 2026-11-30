import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BellButton } from '@/components/common/BellButton'
import { HealthStatusBadge } from '@/components/health/HealthStatusBadge'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useAlertLocations } from '@/hooks/alert/useAlertLocations'
import { useFarmPendingVerdicts } from '@/hooks/alert/useFarmPendingVerdicts'
import { useFarmsPendingDecisions } from '@/hooks/expert-activity/useFarmsPendingDecisions'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmOverviews } from '@/hooks/farm/useFarmOverviews'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { House } from '@/types'
import { getHouseStageLabel } from '@/utils/label.utils'
import { formatPercentValue } from '@/utils/number.utils'
import { RETURN_TO_FARMS } from '@/utils/navigation.utils'
import { t } from '@/utils/i18n.utils'

const CARD_SKELETON_HEIGHT = 168
const SKELETON_CARDS = 3

// Đếm theo nhà: mỗi id nhà một số, không có thì 0
function countByHouse(houseIds: (string | null | undefined)[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const houseId of houseIds) if (houseId) counts.set(houseId, (counts.get(houseId) ?? 0) + 1)
  return counts
}

/** Tab Trang trại của chuyên gia — danh sách nhà yến để kiểm và chỉnh nhanh, không phải màn quản lý farm của chủ trại (không tạo farm,
 * nhà, không ghim, không thiết bị). Mỗi nhà một thẻ: trạng thái ngày (BR-29), giai đoạn, cảnh báo đang mở, tỷ lệ về tổ gần nhất
 * (ANALYTICS-FR-015), số việc chờ chuyên gia ở nhà đó (kết luận cảnh báo, duyệt thay đổi); hai nút "Chỉnh tham số" (Cài đặt nhà:
 * ngưỡng, hệ số, tham số phát hiện, mức giảm, lịch đếm, mức chỉ số, luật thời tiết) và "Xem nhà" (camera, vòng đếm, số đo, ngày) */
export function HouseCheckBoard() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const { userId } = useFarmPrefs()
  const setCurrentFarm = useFarmPrefsStore(state => state.setCurrentFarm)
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const farmId = farm?._id ?? ''
  const housesQuery = useOrderedHouses(farmId)
  const overviewByHouse = useFarmOverviews()
  const verdictsQuery = useFarmPendingVerdicts(farmId, true)
  // Đếm trên đủ mọi trang thay đổi chờ duyệt của farm, không chỉ trang đầu
  const pendingDecisions = useFarmsPendingDecisions(farmId ? [farmId] : [], Boolean(farmId))
  const directory = useZoneDirectory()
  const { locate } = useAlertLocations()
  const [isRefreshing, setRefreshing] = useState(false)

  const verdictsByHouse = countByHouse((verdictsQuery.data?.alerts ?? []).map(alert => locate(alert).houseId))
  const reviewsByHouse = countByHouse(
    pendingDecisions.reviews.map(
      review => review.house_id ?? (review.zone_id ? directory.zoneById.get(review.zone_id)?.house_id : undefined),
    ),
  )

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const openSettings = (house: House) =>
    router.push({ pathname: '/(tabs)/farms/[houseId]/settings', params: { houseId: house._id, returnTo: RETURN_TO_FARMS } })
  const openHouse = (house: House) => router.push({ pathname: '/(tabs)/farms/[houseId]', params: { houseId: house._id } })

  const renderHouse = (house: House) => {
    const overview = overviewByHouse.get(house._id)
    const pendingVerdicts = verdictsByHouse.get(house._id) ?? 0
    const pendingReviews = reviewsByHouse.get(house._id) ?? 0
    const facts = [
      house.stage ? getHouseStageLabel(house.stage) : null,
      overview ? t('{count} cảnh báo đang mở', { count: overview.open_alerts }) : null,
      overview?.latest_return_rate
        ? t('Tỷ lệ về tổ {value}', { value: formatPercentValue(overview.latest_return_rate.value) })
        : t('Tỷ lệ về tổ _'),
    ].filter(Boolean)
    const tasks = [
      pendingVerdicts > 0 ? t('{count} chờ kết luận', { count: pendingVerdicts }) : null,
      pendingReviews > 0 ? t('{count} thay đổi chờ duyệt', { count: pendingReviews }) : null,
    ].filter(Boolean)

    return (
      <Card key={house._id} onPress={() => openHouse(house)} accessibilityHint={t('Mở màn nhà yến')}>
        <View style={styles.titleRow}>
          <Text variant="heading" numberOfLines={1} style={styles.flex}>
            {house.name}
          </Text>
          {overview?.status ? (
            <HealthStatusBadge status={overview.status} />
          ) : (
            <Text variant="small" color={palette.textSecondary}>
              {t('Chưa có trạng thái ngày')}
            </Text>
          )}
        </View>
        <Text variant="small" color={palette.textSecondary}>
          {facts.join(' · ')}
        </Text>
        {tasks.length > 0 && (
          <View style={[styles.tasks, { backgroundColor: palette.inverse }]}>
            <Text variant="small" weight="semiBold" color={palette.primary}>
              {t('Chờ bạn: {tasks}', { tasks: tasks.join(' · ') })}
            </Text>
          </View>
        )}
        <View style={styles.actions}>
          <Button label={t('Xem nhà')} variant="outline" size="sm" onPress={() => openHouse(house)} style={styles.flex} />
          <Button label={t('Chỉnh tham số')} size="sm" onPress={() => openSettings(house)} style={styles.flex} />
        </View>
      </Card>
    )
  }

  const renderBody = () => {
    if (farmQuery.isLoading || housesQuery.isLoading) {
      return Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <Skeleton key={index} width="100%" height={CARD_SKELETON_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (farmQuery.isError || housesQuery.isError) {
      return <EmptyState message={t('Không tải được nhà yến')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    if (!farm) return <EmptyState message={t('Bạn chưa được mời vào farm nào')} />
    if (housesQuery.houses.length === 0) return <EmptyState message={t('Chưa có nhà yến')} />
    return housesQuery.houses.map(renderHouse)
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Nhà yến')} right={<BellButton />} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_OVERLAP + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {farmQuery.hasMultipleFarms && farm && (
          <ChoiceChips
            isFullBleed
            options={farmQuery.farms.map(item => ({ id: item._id, label: item.name }))}
            selectedId={farm._id}
            onSelect={nextFarmId => {
              if (userId) setCurrentFarm(userId, nextFarmId)
            }}
            accessibilityLabel={t('Chọn trang trại')}
          />
        )}
        {/* Số nhà của farm đang xem, giữa hàng chip và các thẻ nhà, để chuyên gia biết farm có bao nhiêu nhà cần theo dõi */}
        {farm && !housesQuery.isLoading && !housesQuery.isError && housesQuery.houses.length > 0 && (
          <Text variant="body" weight="semiBold">
            {t('{count} nhà yến', { count: housesQuery.houses.length })}
          </Text>
        )}
        {renderBody()}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  tasks: { alignSelf: 'flex-start', borderRadius: Radius.md, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  actions: { flexDirection: 'row', gap: Spacing.sm },
})
