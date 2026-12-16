import { useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { HarvestTab } from '@/components/analytics/HarvestTab'
import { RetryLine } from '@/components/common/RetryLine'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { HarvestOverviewStrip } from '@/components/harvest/HarvestOverviewStrip'
import { HarvestRunsPanel } from '@/components/harvest/HarvestRunsPanel'
import { AppHeader } from '@/components/layout/AppHeader'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useFarmHouseScope } from '@/hooks/farm/useFarmHouseScope'
import { useZonesOfHouses } from '@/hooks/farm/useZonesOfHouses'
import { useHarvestCycle } from '@/hooks/harvest/useHarvestCycle'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { House } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'
import { TechnicianHarvestScreen } from '@/components/harvest/TechnicianHarvestScreen'

const SKELETON_HEIGHT = 192

interface HarvestContentProps {
  // Nhà đang xem, hoặc mọi nhà của farm khi chọn "Tất cả nhà"
  houses: House[]
  // Tên phạm vi ghi trên biểu đồ: tên nhà hoặc tên farm
  scopeLabel: string
  onDone: (message: string) => void
  // Mở từ lời nhắc kết luận mùa vụ của nhà này: mở sẵn tab Chu kỳ thu
  opensCycles: boolean
}

// Nội dung của một nhà hoặc mọi nhà, như trang Thu hoạch của web: dải số (đợt gần nhất, quý, năm), các lần thu và chu kỳ thu (ghi, sửa, xác nhận),
// biểu đồ sản lượng theo tháng / quý / năm và tỷ lệ từng loại tổ — đều cho cả phạm vi
function HarvestContent({ houses, scopeLabel, onDone, opensCycles }: HarvestContentProps) {
  const queryClient = useQueryClient()
  const zonesQuery = useZonesOfHouses(houses.map(house => house._id))
  const zoneIds = zonesQuery.zones.map(zone => zone._id)
  const farmId = houses[0].farm_id

  if (zonesQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
  // Thiếu danh sách Zone thì sản lượng sẽ ra 0 kg: báo lỗi và cho tải lại, như HarvestRunsPanel
  if (zonesQuery.isError) {
    return (
      <Card>
        <RetryLine
          message={t('Không tải được danh sách khu vực')}
          onRetry={() => queryClient.invalidateQueries({ queryKey: ['zones'] })}
        />
      </Card>
    )
  }
  return (
    <>
      <HarvestOverviewStrip farmId={farmId} zoneIds={zoneIds} />
      <HarvestRunsPanel houses={houses} showsRecordDetails onDone={onDone} initialTab={opensCycles ? 'cycles' : 'runs'} />
      <HarvestTab
        farmId={farmId}
        house={null}
        scopeLabel={scopeLabel}
        zoneIds={zoneIds}
        today={getVietnamDate()}
        showRunsLink={false}
      />
    </>
  )
}

/** Màn "Thu hoạch" (SF-06, HARVEST-FR-001…007), như trang Thu hoạch của web: hàng lọc Trang trại ▾ · Nhà ▾ (có Tất cả nhà) rồi nội
 * dung của nhà đang chọn hoặc mọi nhà của trang trại. Mở từ thẻ ở Trang chủ, nút "Các lần thu" của Phân tích (houseId) và lời nhắc kết luận mùa vụ hoặc hàng việc chờ chuyên gia
 * (cycleId: chọn nhà của chu kỳ, mở sẵn Chu kỳ thu) */
// Thu hoạch: kỹ thuật viên có màn riêng (mở sẵn nhà đang trong ca, lần thu chờ chủ trại xác nhận); chủ trại và chuyên gia dùng
// màn bên dưới
export default function HarvestsRoute() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewTechnicianWork') ? <TechnicianHarvestScreen /> : <HarvestsScreen />
}

function HarvestsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const params = useLocalSearchParams<{ houseId?: string; cycleId?: string }>()
  const linkedCycle = useHarvestCycle(params.houseId ? undefined : params.cycleId)
  const cycleHouseId = linkedCycle.data?.house_id
  const scope = useFarmHouseScope(params.houseId ?? cycleHouseId)
  const [isRefreshing, setRefreshing] = useState(false)
  // "Tất cả nhà" ở hàng lọc: chỉ trên màn này, không đổi nhà nhớ chung với tab Trang trại (như màn Sức khoẻ)
  const [isAllHouses, setAllHouses] = useState(false)
  const toast = useToastMessage()
  const { farm } = scope
  const house = isAllHouses ? null : scope.house
  const shownHouses = isAllHouses ? scope.houses : house ? [house] : []
  const isLoading = scope.isLoading || linkedCycle.isLoading

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (scope.isError) return <EmptyState message={t('Không tải được')} />
    if (!farm) {
      return (
        <EmptyState
          message={
            canPerform(user, 'limitedToAssignedHouses')
              ? t('Bạn chưa thuộc trang trại nào. Hãy nhờ chủ trại mời bạn')
              : t('Bạn chưa có trang trại nào')
          }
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
        {shownHouses.length > 0 ? (
          // key = phạm vi: đổi nhà thì tab về mặc định, sheet đóng
          <HarvestContent
            key={house?._id ?? `all-houses-${farm._id}`}
            houses={shownHouses}
            scopeLabel={house?.name ?? farm.name}
            onDone={toast.show}
            opensCycles={Boolean(params.cycleId) && house?._id === cycleHouseId}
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
      <AppHeader title={t('Thu hoạch')} onBack={goBack} />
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
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
