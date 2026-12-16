import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { CpuIcon, PlusIcon } from 'phosphor-react-native'
import { BellButton } from '@/components/common/BellButton'
import { FARM_CARD_HEIGHT, FarmCard } from '@/components/farm/FarmCard'
import { HouseCheckBoard } from '@/components/farm/HouseCheckBoard'
import { TechnicianHouseList } from '@/components/farm/TechnicianHouseList'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spacing } from '@/constants/theme'
import { useFarms } from '@/hooks/farm/useFarms'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_CARD_COUNT = 2

/** Màn A – các trang trại (FARM-FR-001, 002): mỗi farm một thẻ; bấm thẻ mở danh sách nhà yến của farm (mỗi nhà một thẻ), bánh răng
 * mở Cài đặt trang trại */
export default function FarmsScreen() {
  const user = useAuthStore(state => state.user)
  // Chuyên gia kiểm và chỉnh nhà yến, không quản lý farm: tab này là danh sách nhà để làm nhanh (HouseCheckBoard)
  if (canPerform(user, 'viewExpertQueue')) return <HouseCheckBoard />
  // Kỹ thuật viên: tab Nhà được giao, màn riêng (tình trạng từng nhà, ca của tôi)
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianHouseList />
  return <FarmListScreen />
}

// Màn A của chủ trại
function FarmListScreen() {
  const palette = usePalette()
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const queryClient = useQueryClient()
  // Mở từ lối tắt ở Trang chủ thì có nút ‹ quay về
  const returnBack = useReturnBack()
  const user = useAuthStore(state => state.user)
  const canCreateFarm = canPerform(user, 'createFarm')
  // Bánh răng mở Cài đặt trang trại (việc của farm): người sửa được farm
  const canOpenSettings = canPerform(user, 'editFarm')
  // Kỹ thuật viên chỉ thấy farm có nhà được giao (AUTH-FR-013): danh sách trống là chưa được giao, không phải chưa có farm
  const isAssignedHousesOnly = canPerform(user, 'limitedToAssignedHouses')
  const farmsQuery = useFarms()
  const farms = farmsQuery.data?.data ?? []
  const [isRefreshing, setRefreshing] = useState(false)

  const openFarmHouses = (farmId: string) => router.push({ pathname: '/(tabs)/farms/houses/[farmId]', params: { farmId } })
  const openFarmSettings = (farmId: string) => router.push({ pathname: '/(tabs)/farms/farm-settings', params: { farmId } })
  const openFarmCreate = () => router.push('/(tabs)/farms/farm-create')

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
    if (farmsQuery.isLoading) {
      return Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <Skeleton key={index} width="100%" height={FARM_CARD_HEIGHT} delayMs={index * 75} />
      ))
    }
    if (farmsQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmsQuery.refetch()} />
    }
    if (farms.length === 0) {
      return (
        <EmptyState
          message={
            isAssignedHousesOnly ? t('Bạn chưa thuộc trang trại nào. Hãy nhờ chủ trại mời bạn') : t('Bạn chưa có trang trại nào')
          }
          actionLabel={canCreateFarm ? t('Tạo trang trại') : undefined}
          onAction={canCreateFarm ? openFarmCreate : undefined}
        />
      )
    }
    return farms.map(farm => (
      <FarmCard
        key={farm._id}
        farm={farm}
        onOpen={() => openFarmHouses(farm._id)}
        onOpenSettings={canOpenSettings ? () => openFarmSettings(farm._id) : undefined}
      />
    ))
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        isTinted
        onBack={returnBack}
        title={t('Trang trại')}
        right={
          <View style={styles.headerActions}>
            {canCreateFarm && farms.length > 0 && (
              <IconButton icon={PlusIcon} label={t('Tạo trang trại')} onPress={openFarmCreate} />
            )}
            {/* Mọi thiết bị của mọi nhà, còn kết nối hay lỗi (G-36) */}
            <IconButton icon={CpuIcon} label={t('Thiết bị')} onPress={() => router.push('/devices')} />
            <BellButton />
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
