import { useRef, useState, type ComponentRef } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BlurTargetView } from 'expo-blur'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { HomeHeader } from '@/components/home/HomeHeader'
import { HomeSection } from '@/components/home/HomeSection'
import { RelayOverrideStrip } from '@/components/home/RelayOverrideStrip'
import { TechnicianHousesToCheck } from '@/components/home/TechnicianHousesToCheck'
import { TechnicianShiftCard } from '@/components/home/TechnicianShiftCard'
import { TechnicianTaskTiles } from '@/components/home/TechnicianTaskTiles'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { StatusBarGlass } from '@/components/layout/StatusBarGlass'
import { Spacing } from '@/constants/theme'
import { useTechnicianHouseRows } from '@/hooks/farm/useTechnicianHouseRows'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

/** Trang chủ của kỹ thuật viên — mở app là biết hôm nay làm gì, chỉ việc hôm nay: ca trực hôm nay, 4 ô việc cần làm (cảnh báo chờ
 * xác nhận, phiếu giao cho tôi, bảo trì đến hạn, ngày chờ đánh giá), relay đang điều khiển tay, nhà cần xử lý. Không có hàng lối
 * tắt (user, 03/12/2026): thu hoạch, sức khoẻ, khuyến nghị theo nhà nằm ở tab Lịch sử của màn nhà. Màn riêng của kỹ thuật viên,
 * không dùng chung với Trang chủ của chủ trại */
export function TechnicianHome() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const houseRows = useTechnicianHouseRows()
  const [isRefreshing, setRefreshing] = useState(false)
  const [isScrolled, setScrolled] = useState(false)
  // Android chỉ làm nhoè được nội dung nằm trong BlurTargetView này
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null)

  // Kéo đầu trang xuống: tải lại mọi khối đang hiện
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  // Rời đầu trang thì hiện đường kẻ dưới kính mờ vùng giờ/pin
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setScrolled(event.nativeEvent.contentOffset.y > 0)
  }

  return (
    <View key={language} style={styles.screen}>
      <BlurTargetView ref={blurTargetRef} style={[styles.screen, { backgroundColor: palette.background }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: TAB_BAR_OVERLAP }}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={palette.textSecondary}
              colors={[palette.text]}
              title={isRefreshing ? t('Đang tải lại') : undefined}
              titleColor={palette.textSecondary}
              progressViewOffset={insets.top}
            />
          }
        >
          <HomeHeader />
          <View style={styles.content}>
            <HomeSection title={t('Ca trực hôm nay')}>
              <TechnicianShiftCard
                houses={houseRows.houses}
                isLoading={houseRows.isLoading}
                isError={houseRows.isError}
                onRetry={handleRefresh}
              />
            </HomeSection>
            <HomeSection title={t('Việc cần làm')}>
              <TechnicianTaskTiles />
            </HomeSection>
            {/* Chỉ hiện khi có relay đang điều khiển tay */}
            <RelayOverrideStrip />
            <HomeSection
              title={t('Nhà cần xử lý')}
              actionLabel={t('Xem tất cả')}
              onAction={() => router.navigate('/(tabs)/farms')}
              hasChevron
            >
              <TechnicianHousesToCheck
                rows={houseRows.rows}
                isLoading={houseRows.isLoading || houseRows.isDetailLoading}
                isError={houseRows.isError || houseRows.isDetailError}
                onRetry={handleRefresh}
              />
            </HomeSection>
          </View>
        </ScrollView>
      </BlurTargetView>
      <StatusBarGlass blurTarget={blurTargetRef} isScrolled={isScrolled} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.xl },
})
