import { useRef, useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller'
import { router } from 'expo-router'
import { FileTextIcon } from 'phosphor-react-native'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { AnalyticsFilterBar } from '@/components/analytics/AnalyticsFilterBar'
import { AnalyticsRangeChips } from '@/components/analytics/AnalyticsRangeChips'
import { ExpertAnalyticsTabs } from '@/components/analytics/ExpertAnalyticsTabs'
import { VerdictStatsTab } from '@/components/analytics/VerdictStatsTab'
import { ExpertBirdTab } from '@/components/analytics/ExpertBirdTab'
import { ExpertControlTab } from '@/components/analytics/ExpertControlTab'
import { EnvironmentTab } from '@/components/analytics/EnvironmentTab'
import { ExpertHarvestTab } from '@/components/analytics/ExpertHarvestTab'
import { KpiGrid } from '@/components/analytics/KpiGrid'
import { KPI_TILE_HEIGHT } from '@/components/analytics/KpiTile'

import { FarmHousePickerSheet } from '@/components/common/FarmHousePickerSheet'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Radius, Spacing } from '@/constants/theme'
import { useAnalyticsKpis } from '@/hooks/analytics/useAnalyticsKpis'
import { useExpertAnalyticsScope } from '@/hooks/analytics/useExpertAnalyticsScope'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useAuthStore } from '@/stores/authStore'
import type { AnalyticsTab } from '@/stores/farmPrefsStore'
import { getVietnamDate } from '@/utils/date.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'
import { RETURN_TO_ANALYTICS } from '@/utils/navigation.utils'

// Qua ngày mới thì số đàn chim theo ngày tải lại
const CLOCK_INTERVAL_MS = 60 * 1000
const SKELETON_TILE_COUNT = 4

/** Phân tích – một màn, bộ lọc chung (nhà, tầng, khoảng), 4 ô tổng quan, 4 tab nội bộ: Đàn chim · Môi trường ·
 * Điều khiển · Sản lượng (chuyên gia thêm Kiểm chứng); Báo cáo mở bằng nút ở góc phải thanh trên
 * (ANALYTICS-FR-001…011, EXPERT-FR-005/006, đặc tả "Menu Phân tích") */
export function ExpertAnalyticsView() {
  const palette = usePalette()
  // Mở từ lối tắt (Trang chủ, màn nhà, Tài khoản…) thì có nút ‹ quay về
  const returnBack = useReturnBack()
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const today = getVietnamDate(now)
  const scope = useExpertAnalyticsScope()
  const kpis = useAnalyticsKpis(scope, today)
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  // Vị trí hàng tab trong vùng cuộn: chạm ô KPI thì cuộn tới đó
  const tabsY = useRef(0)
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  // Farm có nhà đang liệt kê trong sheet chọn nhà: chip farm ở đầu sheet, chạm chip đổi danh sách nhà ngay trong sheet
  const [isRefreshing, setRefreshing] = useState(false)
  const house = scope.house
  const canViewReports = canPerform(
    useAuthStore(state => state.user),
    'viewHealthReports',
  )

  const openTab = (tab: AnalyticsTab) => {
    scope.selectTab(tab)
    scrollRef.current?.scrollTo({ y: tabsY.current, animated: true })
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderTabContent = () => {
    if (scope.tab === 'verdicts') return <VerdictStatsTab scope={scope} />
    if (scope.tab === 'birds') return <ExpertBirdTab scope={scope} today={today} />

    if (scope.zones.length === 0) return <EmptyState message={t('Nhà chưa có khu vực')} />
    if (scope.tab === 'env') return <EnvironmentTab scope={scope} />
    if (scope.tab === 'control') return <ExpertControlTab scope={scope} />
    return <ExpertHarvestTab scope={scope} today={today} />
  }

  const renderBody = () => {
    if (scope.isLoading) {
      return (
        <View style={styles.content}>
          {Array.from({ length: SKELETON_TILE_COUNT }, (_, index) => (
            <Skeleton key={index} width="100%" height={KPI_TILE_HEIGHT} radius={Radius.md} delayMs={index * 75} />
          ))}
        </View>
      )
    }
    if (scope.isError) {
      return (
        <View style={styles.content}>
          <EmptyState
            message={t('Không tải được')}
            actionLabel={t('Thử lại')}
            onAction={() => refetchVisibleQueries(queryClient)}
          />
        </View>
      )
    }
    if (!scope.farm) {
      return (
        <View style={styles.content}>
          <EmptyState message={t('Bạn chưa có trang trại nào')} />
        </View>
      )
    }
    if (!house) {
      return (
        <View style={styles.content}>
          <EmptyState message={t('Farm chưa có nhà yến')} />
        </View>
      )
    }

    return (
      // Ô kết luận của báo cáo (tab Báo cáo): ô đang nhập tự cuộn lên trên bàn phím
      <KeyboardAwareScrollView
        ref={scrollRef}
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // Hàng tab nội bộ (phần tử thứ 3) dính đầu màn khi cuộn
        stickyHeaderIndices={[2]}
        contentContainerStyle={{ paddingBottom: TAB_BAR_OVERLAP + Spacing.lg }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {/* Luôn giữ phần tử này (kể cả nhà một tầng) để hàng tab vẫn là phần tử thứ 3 dính đầu màn */}
        <View style={scope.zones.length > 1 ? styles.section : undefined}>
          <AnalyticsFilterBar scope={scope} />
        </View>
        <View style={styles.section}>
          <KpiGrid
            kpis={kpis}
            isAllZones={scope.selectedZoneId === null}
            onSelectTab={openTab}
            // Tab Cảnh báo lọc sẵn nhà đang xem
            onOpenAlerts={() =>
              router.navigate({
                pathname: '/(tabs)/alerts',
                params: { houseId: house?._id ?? '', returnTo: RETURN_TO_ANALYTICS },
              })
            }
          />
        </View>
        <View
          onLayout={event => {
            tabsY.current = event.nativeEvent.layout.y
          }}
        >
          <ExpertAnalyticsTabs selected={scope.tab} onSelect={scope.selectTab} />
          <View style={[styles.rangeRow, { backgroundColor: palette.background }]}>
            <AnalyticsRangeChips scope={scope} />
          </View>
        </View>
        <View style={styles.section}>{renderTabContent()}</View>
      </KeyboardAwareScrollView>
    )
  }

  // Bảng chọn nhà dùng chung với tab Cảnh báo (FarmHousePickerSheet), mở ở farm của nhà đang xem
  const openHouseSheet = () => setHouseSheetOpen(true)

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      {/* Tên nhà ▾, thuộc từ 2 farm thì tên farm thành dòng nhỏ phía trên (không ghép một dòng rồi bị cắt); bên phải là nút Báo cáo */}
      <AppHeader
        onBack={returnBack}
        leading={
          <HeaderPicker
            title={house?.name ?? t('Phân tích')}
            caption={house && scope.hasMultipleFarms ? scope.farm?.name : undefined}
            onPress={scope.houseChoices.length > 1 ? openHouseSheet : undefined}
            accessibilityLabel={
              house && scope.houseChoices.length > 1
                ? t('{house}, bấm để đổi nhà', { house: house.name })
                : (house?.name ?? t('Phân tích'))
            }
          />
        }
        right={
          house && canViewReports ? (
            // Mở trang con Báo cáo sức khỏe của nhà đang xem
            <Button
              label={t('Báo cáo')}
              size="sm"
              variant="secondary"
              trailingIcon={FileTextIcon}
              // Báo cáo là trang con riêng có nút ‹ (user, 01/12/2026), không còn là một tab của Phân tích
              onPress={() => router.push({ pathname: '/reports', params: { houseId: house._id } })}
              accessibilityLabel={t('Báo cáo sức khỏe của nhà')}
            />
          ) : undefined
        }
      />
      {renderBody()}
      {/* Một sheet dùng chung với tab Cảnh báo: chip farm ở đầu (cùng kiểu tab Trang trại), danh sách nhà của farm đó bên dưới */}
      <FarmHousePickerSheet
        visible={isHouseSheetOpen}
        onClose={() => setHouseSheetOpen(false)}
        farms={scope.farms}
        houseChoices={scope.houseChoices}
        selectedFarmId={scope.farm?._id ?? null}
        selectedHouseId={house?._id ?? null}
        onSelect={(_farmId, houseId) => {
          if (houseId) scope.selectHouse(houseId)
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  section: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  // Chip khoảng thời gian dưới hàng tab, cùng lề với hàng tab
  rangeRow: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.sm },
})
