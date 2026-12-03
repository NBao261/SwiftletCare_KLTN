import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { HealthReportsPanel, isHealthTab } from '@/components/health/HealthReportsPanel'
import { TechnicianHealthScreen } from '@/components/health/TechnicianHealthScreen'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

const SKELETON_HEIGHT = 168

// Sức khoẻ và báo cáo: kỹ thuật viên có màn riêng (mọi nhà được giao, nhắc ngày chờ chấm); chủ trại và chuyên gia dùng màn bên dưới
export default function HealthRoute() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewTechnicianWork') ? <TechnicianHealthScreen /> : <HealthAndReportsScreen />
}

/** Màn "Sức khoẻ và báo cáo" của một nhà — cùng nội dung với tab ở Trang chủ (HealthReportsPanel), mở từ Tài khoản và thông báo
 * (tham số houseId, tab). Bộ chọn nhà ở đầu màn chỉ gồm các nhà của trang trại đang xem */
function HealthAndReportsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<{ houseId?: string; tab?: string }>()
  const allHouses = useAllHouses()
  const farmsQuery = useFarms()
  const pendingDays = usePendingHealthDays()
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const { lastHouseId, rememberHouse } = useRememberFarmChoice()
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  // Nhà: chọn trên màn → tham số route → nhà chọn lần cuối → nhà đầu tiên còn ngày chờ chấm → nhà đầu tiên
  const house =
    allHouses.houses.find(item => item._id === (pickedHouseId ?? params.houseId ?? lastHouseId)) ??
    allHouses.houses.find(item => pendingDays.data.some(day => day.house_id === item._id)) ??
    allHouses.houses[0] ??
    null
  const farm = (farmsQuery.data?.data ?? []).find(item => item._id === house?.farm_id) ?? null
  // Bộ chọn nhà theo trang trại đang xem: chỉ các nhà của farm đó, nhà ghim lên đầu
  const farmHouses = useOrderedHouses(house?.farm_id ?? '').houses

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
    if (allHouses.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (allHouses.isError) return <EmptyState message={t('Không tải được')} />
    if (!house) return <EmptyState message={t('Chưa có nhà yến')} />
    // key = nhà: đổi nhà thì tab và bộ lọc về mặc định
    return (
      <HealthReportsPanel
        key={house._id}
        house={house}
        farm={farm}
        initialTab={isHealthTab(params.tab) ? params.tab : undefined}
      />
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={() => router.back()}
        leading={
          <HeaderPicker
            title={house ? house.name : t('Sức khoẻ và báo cáo')}
            caption={house ? (farm ? `${farm.name} · ${t('Sức khoẻ và báo cáo')}` : t('Sức khoẻ và báo cáo')) : undefined}
            onPress={farmHouses.length > 1 ? () => setHouseSheetOpen(true) : undefined}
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
        options={farmHouses.map(item => ({ id: item._id, label: item.name }))}
        selectedId={house?._id}
        onSelect={id => {
          setPickedHouseId(id)
          setHouseSheetOpen(false)
          const picked = farmHouses.find(item => item._id === id)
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
