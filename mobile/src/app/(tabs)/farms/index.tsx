import { useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { GearSixIcon, PlusIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BellButton } from '@/components/common/BellButton'
import { FarmSummaryStrip } from '@/components/farm/FarmSummaryStrip'
import { HOUSE_CARD_HEIGHT, HouseStatusCard } from '@/components/home/HouseStatusCard'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spacing } from '@/constants/theme'
import { useActiveAlertCountsBySeverity } from '@/hooks/alert/useActiveAlertCountsBySeverity'
import { useAutoOpenLastHouse } from '@/hooks/farm/useAutoOpenLastHouse'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarmHouseCards } from '@/hooks/farm/useFarmHouseCards'
import { useFarmSummary } from '@/hooks/farm/useFarmSummary'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useAuthStore } from '@/stores/authStore'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import { farmHasExpert } from '@/utils/farm.utils'
import { canPerform } from '@/utils/permission.utils'
import { HouseCheckBoard } from '@/components/farm/HouseCheckBoard'
import { t } from '@/utils/i18n.utils'
import { RETURN_TO_FARMS } from '@/utils/navigation.utils'

// Khung xương: 3 thẻ nhà đúng cỡ thẻ thật
const SKELETON_CARD_COUNT = 3
// Cập nhật thời gian "mất kết nối 14 phút", "còn 18 phút" trên thẻ mỗi 30 giây, như Trang chủ
const CLOCK_INTERVAL_MS = 30 * 1000
const SUMMARY_SKELETON_HEIGHT = 72

/** Màn A – nhà yến của một farm (FARM-FR-002, FARM-FR-005, ALERT-FR-007, VISION-FR-008/009). Thuộc từ 2 farm thì hàng chip
 * tên farm ở đầu danh sách (cùng kiểu tab Trang trại của chuyên gia), chạm chip để xem nhà của farm đó ngay bên dưới */
export default function FarmsScreen() {
  const user = useAuthStore(state => state.user)
  // Chuyên gia kiểm và chỉnh nhà yến, không quản lý farm: tab này là danh sách nhà để làm nhanh (HouseCheckBoard)
  return canPerform(user, 'viewExpertQueue') ? <HouseCheckBoard /> : <FarmManagementScreen />
}

// Màn A của chủ trại và kỹ thuật viên
function FarmManagementScreen() {
  const palette = usePalette()
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const queryClient = useQueryClient()
  const { width: windowWidth } = useWindowDimensions()
  const now = useNow(CLOCK_INTERVAL_MS)
  const { farmId: requestedFarmId } = useLocalSearchParams<{ farmId?: string }>()
  // Mở từ lối tắt ở Trang chủ thì có nút ‹ quay về, và hiện danh sách thay vì tự mở nhà xem gần nhất
  const returnBack = useReturnBack()
  const { userId, prefs } = useFarmPrefs()
  const user = useAuthStore(state => state.user)
  const canCreateFarm = canPerform(user, 'createFarm')
  const canCreateHouse = canPerform(user, 'createHouse')
  // Kỹ thuật viên chỉ thấy nhà được giao (AUTH-FR-013): danh sách trống là chưa được giao, không phải farm chưa có nhà
  const isAssignedHousesOnly = canPerform(user, 'limitedToAssignedHouses')
  const setCurrentFarm = useFarmPrefsStore(state => state.setCurrentFarm)
  const togglePinnedHouse = useFarmPrefsStore(state => state.togglePinnedHouse)
  // Farm truyền qua link (chip, Trang chủ) thắng; không thì farm đã nhớ, chưa có thì farm đầu tiên
  const farmQuery = useCurrentFarm(requestedFarmId)
  const farm = farmQuery.farm
  const farmId = farm?._id ?? ''
  const housesQuery = useFarmHouseCards(farmId, now)
  const summaryQuery = useFarmSummary(housesQuery.houses.map(house => house._id))
  const severityQuery = useActiveAlertCountsBySeverity(farmId)
  const [isRefreshing, setRefreshing] = useState(false)

  // Thuộc từ 2 farm thì giữ danh sách để thấy hàng chip chọn farm, như tab Trang trại của chuyên gia — không tự mở nhà
  useAutoOpenLastHouse({
    farmId,
    houses: housesQuery.houses,
    isReady: !housesQuery.isLoading && !housesQuery.isError,
    isFarmRequested: Boolean(requestedFarmId) || returnBack !== undefined || farmQuery.hasMultipleFarms,
  })

  // Farm đang xem thành farm mở mặc định cho lần sau
  useEffect(() => {
    if (userId && farmId) setCurrentFarm(userId, farmId)
  }, [userId, farmId, setCurrentFarm])

  const openHouse = (houseId: string) => router.push({ pathname: '/(tabs)/farms/[houseId]', params: { houseId } })

  const openFarmSettings = () => router.push({ pathname: '/(tabs)/farms/farm-settings', params: { farmId } })
  const openFarmCreate = () => router.push('/(tabs)/farms/farm-create')
  // Chạm chip farm: đặt farm vào param để thắng farm đã truyền qua link trước đó (và không tự mở nhà xem gần nhất)
  const selectFarm = (selectedFarmId: string) => router.setParams({ farmId: selectedFarmId })

  // Kéo xuống: tải lại mọi khối đang hiện
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (farmQuery.isLoading || (farm && housesQuery.isLoading)) {
      return (
        <>
          <Skeleton width="100%" height={SUMMARY_SKELETON_HEIGHT} />
          {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
            // Thẻ nhà nền lime nên khung xương cũng lime
            <Skeleton
              key={index}
              width="100%"
              height={HOUSE_CARD_HEIGHT}
              color={palette.primary}
              delayMs={(index + 1) * 75}
            />
          ))}
        </>
      )
    }
    if (farmQuery.isError || housesQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được')}
          actionLabel={t('Thử lại')}
          onAction={() => refetchVisibleQueries(queryClient)}
        />
      )
    }
    if (!farm) {
      return (
        <EmptyState
          message={isAssignedHousesOnly ? t('Bạn chưa thuộc trang trại nào. Hãy nhờ chủ trại mời bạn') : t('Bạn chưa có trang trại nào')}
          actionLabel={canCreateFarm ? t('Tạo trang trại') : undefined}
          onAction={canCreateFarm ? openFarmCreate : undefined}
        />
      )
    }
    if (housesQuery.cards.length === 0) {
      return (
        <EmptyState
          message={isAssignedHousesOnly ? t('Bạn chưa được giao nhà nào. Hãy nhờ chủ trại giao nhà cho bạn') : t('Farm chưa có nhà yến')}
          actionLabel={canCreateHouse ? t('Thêm nhà') : undefined}
          onAction={canCreateHouse ? openFarmSettings : undefined}
        />
      )
    }

    return (
      <>
        <FarmSummaryStrip
          summary={summaryQuery.summary}
          severityCounts={severityQuery.data ?? null}
          // GET /farms chỉ trả bản ghi thành viên của chính người gọi khi không phải Farm Owner (onlyOwnMembership): thợ, chuyên gia
          // không biết farm có chuyên gia hay không nên ẩn nhãn
          hasExpert={canPerform(user, 'viewFarmMembers') ? farmHasExpert(farm) : null}
          isDetailLoading={summaryQuery.isLoading}
          // Chưa có chuyên gia: mở Thành viên của đúng farm này để mời, ‹ quay về danh sách nhà
          onInviteExpert={
            canPerform(user, 'viewFarmMembers')
              ? () =>
                  router.push({ pathname: '/(tabs)/profile/members', params: { farmId, returnTo: RETURN_TO_FARMS } })
              : undefined
          }
        />
        {/* Cùng thẻ nhà của carousel Trang chủ; ở đây bấm thì mở Màn B của nhà */}
        {housesQuery.cards.map(card => (
          <HouseStatusCard
            key={card.house._id}
            data={card}
            width={windowWidth - Spacing.lg * 2}
            onPress={() => openHouse(card.house._id)}
            pin={{
              isPinned: prefs.pinnedHouseIds.includes(card.house._id),
              onToggle: () => userId && togglePinnedHouse(userId, card.house._id),
            }}
          />
        ))}
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={returnBack}
        // Thuộc 1 farm thì không có hàng chip nên tiêu đề là tên farm
        title={farmQuery.hasMultipleFarms ? t('Trang trại') : (farm?.name ?? t('Trang trại'))}
        right={
          <View style={styles.headerActions}>
            {canCreateFarm && farm && <IconButton icon={PlusIcon} label={t('Tạo trang trại')} onPress={openFarmCreate} />}
            <BellButton />
            {farm && <IconButton icon={GearSixIcon} label={t('Cài đặt trang trại')} onPress={openFarmSettings} />}
          </View>
        }
      />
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
            onSelect={selectFarm}
            accessibilityLabel={t('Chọn trang trại')}
          />
        )}
        {renderBody()}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
})
