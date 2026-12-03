import { useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChartLineIcon } from 'phosphor-react-native'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { HarvestRunsPanel } from '@/components/harvest/HarvestRunsPanel'
import { TechnicianHarvestScreen } from '@/components/harvest/TechnicianHarvestScreen'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useHarvestCycle } from '@/hooks/harvest/useHarvestCycle'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'
import { buildHouseReturnTo, getAnalyticsPathname } from '@/utils/navigation.utils'

const SKELETON_HEIGHT = 192

// Thu hoạch: kỹ thuật viên có màn riêng (mở sẵn nhà đang trong ca, lần thu chờ chủ trại xác nhận); chủ trại và chuyên gia dùng
// màn bên dưới
export default function HarvestsRoute() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewTechnicianWork') ? <TechnicianHarvestScreen /> : <HarvestsScreen />
}

/** Các lần thu của một nhà (SF-04, HARVEST-FR-001…006) — cùng nội dung với tab Thu hoạch ở Trang chủ (HarvestRunsPanel). Màn riêng
 * ở stack gốc, mở từ tab Sản lượng của Phân tích và lời nhắc kết luận mùa vụ (cycleId: mở sẵn Chu kỳ thu) */
function HarvestsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  // source=analytics: mở từ tab Sản lượng của Phân tích, nên không có nút sang thống kê (‹ là về đó)
  // cycleId: mở từ lời nhắc kết luận mùa vụ hoặc hàng việc chờ chuyên gia, nhà lấy theo chu kỳ
  const params = useLocalSearchParams<{ houseId?: string; source?: string; cycleId?: string }>()
  const linkedCycle = useHarvestCycle(params.houseId ? undefined : params.cycleId)
  const allHouses = useAllHouses()
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const { lastHouseId, rememberHouse } = useRememberFarmChoice()
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const toast = useToastMessage()
  // Nhà: chọn trên màn → tham số route (hoặc nhà của chu kỳ được nhắc) → nhà chọn lần cuối → nhà đầu tiên
  const house =
    allHouses.houses.find(
      item => item._id === (pickedHouseId ?? params.houseId ?? linkedCycle.data?.house_id ?? (params.cycleId ? undefined : lastHouseId)),
    ) ??
    allHouses.houses[0] ??
    null

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const openStatistics = () => {
    if (!house) return
    router.navigate({
      pathname: getAnalyticsPathname(user),
      params: { houseId: house._id, tab: 'harvest', returnTo: buildHouseReturnTo(house._id) },
    })
  }

  const renderBody = () => {
    if (allHouses.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (allHouses.isError) return <EmptyState message={t('Không tải được')} />
    if (!house) {
      return (
        <EmptyState
          message={canPerform(user, 'limitedToAssignedHouses') ? t('Bạn chưa được giao nhà nào') : t('Chưa có nhà yến')}
        />
      )
    }
    // key = nhà: đổi nhà thì tab về mặc định, sheet đóng
    return (
      <HarvestRunsPanel
        key={house._id}
        house={house}
        onDone={toast.show}
        initialTab={params.cycleId && !pickedHouseId ? 'cycles' : 'runs'}
      />
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={goBack}
        leading={
          <HeaderPicker
            title={house ? house.name : t('Thu hoạch')}
            onPress={allHouses.houses.length > 1 ? () => setHouseSheetOpen(true) : undefined}
            accessibilityLabel={t('Chọn nhà yến')}
          />
        }
        right={
          house && params.source !== 'analytics' ? (
            <IconButton icon={ChartLineIcon} label={t('Mở thống kê thu hoạch')} onPress={openStatistics} />
          ) : undefined
        }
      />
      {/* Ô kết luận mùa vụ trên thẻ chu kỳ: ô đang nhập tự cuộn lên trên bàn phím */}
      <KeyboardAwareScrollView
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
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
      </KeyboardAwareScrollView>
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
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
