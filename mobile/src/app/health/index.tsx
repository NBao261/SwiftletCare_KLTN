import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { ExpertHealthScreen } from '@/components/health/ExpertHealthScreen'
import { TechnicianHealthScreen } from '@/components/health/TechnicianHealthScreen'
import { refetchVisibleQueries } from '@/config/queryClient'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { HealthReportsPanel, isHealthTab, type HealthTab } from '@/components/health/HealthReportsPanel'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Spacing } from '@/constants/theme'
import { useFarmHouseScope } from '@/hooks/farm/useFarmHouseScope'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

const SKELETON_HEIGHT = 168

/** Màn "Sức khoẻ và báo cáo" (MF-06), như trang cùng tên của web: hàng lọc Trang trại ▾ · Nhà ▾ (có Tất cả nhà) rồi nội dung của nhà
 * đang chọn hoặc mọi nhà của trang trại
 * (HealthReportsPanel: trạng thái ngày, báo cáo, ngày lệch). Mở từ thẻ ở Trang chủ, từ Tài khoản; tham số houseId (mở đúng nhà)
 * và tab (mở sẵn một tab) */
function HealthOperationsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const user = useAuthStore(state => state.user)
  const params = useLocalSearchParams<{ houseId?: string; tab?: string }>()
  const scope = useFarmHouseScope(params.houseId)
  const [isRefreshing, setRefreshing] = useState(false)
  // "Tất cả nhà" ở hàng lọc: xem mọi nhà của trang trại, như web; chỉ trên màn này, không đổi nhà nhớ chung với tab Trang trại
  const [isAllHouses, setAllHouses] = useState(false)
  // Tab đang xem giữ ở màn: đổi nhà hoặc chọn "Tất cả nhà" dựng lại panel nhưng vẫn ở đúng tab (mở sẵn theo tham số tab)
  const [tab, setTab] = useState<HealthTab | undefined>(isHealthTab(params.tab) ? params.tab : undefined)
  const farm = scope.farm
  const house = isAllHouses ? null : scope.house

  // Kéo xuống: tải lại mọi khối đang hiện của tab
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (scope.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (scope.isError) return <EmptyState message={t('Không tải được')} />
    if (!farm) {
      return (
        <EmptyState
          message={canPerform(user, 'limitedToAssignedHouses') ? t('Bạn chưa thuộc trang trại nào. Hãy nhờ chủ trại mời bạn') : t('Bạn chưa có trang trại nào')}
        />
      )
    }
    return (
      <>
        <FarmHouseFilterBar
          farms={scope.farms}
          farm={farm}
          onSelectFarm={farmId => {
            setAllHouses(false)
            scope.selectFarm(farmId)
          }}
          houses={scope.houses}
          house={house}
          onSelectHouse={houseId => {
            setAllHouses(false)
            scope.selectHouse(houseId)
          }}
          allHouses={{ label: t('Tất cả nhà'), onSelect: () => setAllHouses(true) }}
        />
        {house || (isAllHouses && scope.houses.length > 0) ? (
          // key = nhà: đổi nhà thì tab và bộ lọc về mặc định
          <HealthReportsPanel
            key={house?._id ?? 'all-houses'}
            house={house}
            farm={farm}
            initialTab={tab}
            onTabChange={setTab}
          />
        ) : (
          <EmptyState
            message={canPerform(user, 'limitedToAssignedHouses') ? t('Bạn chưa được giao nhà nào') : t('Farm chưa có nhà yến')}
          />
        )}
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Sức khoẻ và báo cáo')} onBack={() => router.back()} />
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
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})

/** Chuyên gia mở màn riêng theo nghiệp vụ của mình (ExpertHealthScreen); chủ trại và kỹ thuật viên mở màn trên */
export default function HealthAndReportsScreen() {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'viewExpertQueue')) return <ExpertHealthScreen />
  // Kỹ thuật viên: màn riêng — mọi nhà được giao, nhắc ngày chờ chấm
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianHealthScreen />
  return <HealthOperationsScreen />
}
