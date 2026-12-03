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
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { t } from '@/utils/i18n.utils'
import { buildHouseReturnTo } from '@/utils/navigation.utils'
import { findCurrentAndNextShift } from '@/utils/roster.utils'

// Ca đổi theo phút: nhà đang trong ca là nhà mở sẵn
const CLOCK_INTERVAL_MS = 60 * 1000
const SKELETON_HEIGHT = 192

/** Thu hoạch của kỹ thuật viên (SF-06, HARVEST-FR-001…006): ghi lần thu ở nhà được giao — lần thu chờ chủ trại xác nhận (DRAFT),
 * sửa hoặc xoá được lần chờ xác nhận của chính mình; chu kỳ thu chỉ xem. Mở sẵn nhà đang trong ca (nơi thợ đang đứng), rồi nhà chọn
 * lần cuối. Bảng chọn gồm mọi nhà được giao. Nút ở góc mở thống kê thu hoạch của nhà (Phân tích ngoài tab). Màn riêng của kỹ thuật
 * viên, dùng chung khối HarvestRunsPanel */
export function TechnicianHarvestScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const now = useNow(CLOCK_INTERVAL_MS)
  // source=analytics: mở từ tab Sản lượng của Phân tích, nên không có nút sang thống kê (‹ là về đó)
  const params = useLocalSearchParams<{ houseId?: string; source?: string }>()
  const allHouses = useAllHouses()
  const farmsQuery = useFarms()
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const { lastHouseId, rememberHouse } = useRememberFarmChoice()
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const toast = useToastMessage()
  const onShiftHouseId = findCurrentAndNextShift(allHouses.houses, now).current?.house._id
  // Nhà: chọn trên màn → tham số route → nhà đang trong ca → nhà chọn lần cuối → nhà đầu tiên
  const house =
    allHouses.houses.find(item => item._id === (pickedHouseId ?? params.houseId ?? onShiftHouseId ?? lastHouseId)) ??
    allHouses.houses[0] ??
    null
  const farmNameById = new Map((farmsQuery.data?.data ?? []).map(item => [item._id, item.name]))
  const hasOtherFarms = new Set(allHouses.houses.map(item => item.farm_id)).size > 1

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  // Kỹ thuật viên không có tab Phân tích: thống kê thu hoạch mở ở màn Phân tích ngoài tab
  const openStatistics = () => {
    if (!house) return
    router.navigate({
      pathname: '/house-analytics',
      params: { houseId: house._id, tab: 'harvest', returnTo: buildHouseReturnTo(house._id) },
    })
  }

  const renderBody = () => {
    if (allHouses.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (allHouses.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    if (!house) return <EmptyState message={t('Bạn chưa được giao nhà nào')} />
    return (
      <>
        <Text variant="small" color={palette.textSecondary}>
          {house._id === onShiftHouseId
            ? t('Bạn đang trong ca ở nhà này. Lần thu bạn ghi chờ chủ trại xác nhận.')
            : t('Lần thu bạn ghi chờ chủ trại xác nhận; chưa xác nhận thì bạn còn sửa hoặc xoá được.')}
        </Text>
        {/* key = nhà: đổi nhà thì tab về mặc định, sheet đóng */}
        <HarvestRunsPanel key={house._id} house={house} onDone={toast.show} />
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={goBack}
        leading={
          <HeaderPicker
            title={house ? house.name : t('Thu hoạch')}
            caption={house ? t('Thu hoạch') : undefined}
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
        options={allHouses.houses.map(item => {
          const caption = [
            hasOtherFarms ? farmNameById.get(item.farm_id) : undefined,
            item._id === onShiftHouseId ? t('Đang trong ca') : undefined,
          ]
            .filter(Boolean)
            .join(' · ')
          return { id: item._id, label: item.name, caption: caption || undefined }
        })}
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
