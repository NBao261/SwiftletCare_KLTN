import { useRef, useState, type ComponentRef } from 'react'
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BlurTargetView } from 'expo-blur'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { HomeExpertActivityCard } from '@/components/home/HomeExpertActivityCard'
import { HomeFollowUpCard } from '@/components/home/HomeFollowUpCard'
import { HomeSection } from '@/components/home/HomeSection'
import { HomeTaskGrid } from '@/components/home/HomeTaskGrid'
import { HomeGlowTop } from '@/components/home/HomeGlowTop'
import { HomeOverviewCard } from '@/components/home/HomeOverviewCard'
import { TaskWorkbench } from '@/components/home/TaskWorkbench'
import { TechnicianHome } from '@/components/home/TechnicianHome'
import { RelayOverrideStrip } from '@/components/home/RelayOverrideStrip'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { StatusBarGlass } from '@/components/layout/StatusBarGlass'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useZoneTelemetryStream } from '@/hooks/telemetry/useZoneTelemetryStream'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'
import { useLanguage } from '@/hooks/i18n/useLanguage'

// Vòng tải của Android cao khoảng 40 và nằm dưới vùng giờ/pin (progressViewOffset): chữ đặt ngay bên dưới
const ANDROID_REFRESH_LABEL_OFFSET = 56

/** Trang chủ: chủ trại (thiết kế lại 05/12/2026) xem đầu trang chung (ảnh, tên, chuông — như hai vai trò kia), thẻ Tổng quan nền loang Lime, lưới Việc cần làm, relay đang chạy tay, rồi khung Theo
 * dõi — Sức khoẻ và báo cáo, Thu hoạch (chạm mở màn chi tiết, chọn trang trại · nhà ở đó); chuyên gia — người chủ trại giao kiểm và chỉnh nhà yến — vào thẳng bàn làm việc (TaskWorkbench); kỹ thuật viên
 * có Trang chủ riêng (ca trực, việc cần làm, nhà cần xử lý — TechnicianHome). Camera, cảm biến, nhà yến ở tab Trang trại; cảnh báo ở
 * tab Cảnh báo */
export default function HomeScreen() {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'viewExpertQueue')) return <TaskWorkbench />
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianHome />
  return <OperationsHome />
}

// Bảng vận hành của chủ trại; khối riêng mỗi role quyết bằng canPerform, các khối xếp từ trên xuống
function OperationsHome() {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const { zoneById } = useZoneDirectory()
  // Số đo của mọi tầng cập nhật realtime qua socket (ENV-FR-005) cho các khối dùng số đo trên trang
  useZoneTelemetryStream([...zoneById.keys()])
  const [isRefreshing, setRefreshing] = useState(false)
  const [isScrolled, setScrolled] = useState(false)
  // Android chỉ làm nhoè được nội dung nằm trong BlurTargetView này
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null)
  // Chỉ chừa phần thanh tab đè lên đáy màn (MOBILE_GUIDE 3.5); vùng an toàn dưới đã nằm trong thanh tab,
  // và khối nội dung đã có lề dưới Spacing.lg
  const bottomPadding = TAB_BAR_OVERLAP

  // Kéo đầu trang xuống: tải lại mọi query của các khối đang hiện trên màn (load lại cả trang)
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  // Rời đầu trang thì hiện đường kẻ dưới kính mờ vùng giờ/pin; React bỏ qua khi giá trị không đổi
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setScrolled(event.nativeEvent.contentOffset.y > 0)
  }

  return (
    <View key={language} style={styles.screen}>
      <BlurTargetView ref={blurTargetRef} style={[styles.screen, { backgroundColor: palette.background }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: bottomPadding }}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={palette.textSecondary}
              colors={[palette.text]}
              // iOS: chỉ khi đã kéo đủ và đang tải mới hiện chữ dưới vòng tải
              title={isRefreshing ? t('Đang tải lại') : undefined}
              titleColor={palette.textSecondary}
              // Android: vòng tải hiện ngay dưới vùng giờ/pin, không bị kính mờ che
              progressViewOffset={insets.top}
            />
          }
        >
          {/* Phần đầu trang (ảnh, tên, chuông) không ghim — cuộn đi cùng các khối bên dưới */}
          {/* Dải loang Lime + đầu trang + thẻ Tổng quan đè nửa dưới dải */}
          <HomeGlowTop>
            <HomeOverviewCard />
          </HomeGlowTop>
          <View style={styles.content}>
            {/* Việc chờ chủ trại: phiếu công việc (G-21), bảo trì đến hạn (G-22), khuyến nghị (MF-08), kiểm chứng cảnh báo (MF-04) */}
            <HomeSection title={t('Việc cần làm')}>
              <HomeTaskGrid />
            </HomeSection>
            {/* Hoạt động chuyên gia (EXPERT-FR-009): thay đổi chờ duyệt và vài quyết định mới nhất (dời từ trang Tài khoản, 05/12/2026) */}
            {canPerform(user, 'viewExpertActivity') && <HomeExpertActivityCard />}
            <RelayOverrideStrip />
            <HomeSection title={t('Theo dõi')}>
              <HomeFollowUpCard />
            </HomeSection>
          </View>
        </ScrollView>
      </BlurTargetView>
      <StatusBarGlass blurTarget={blurTargetRef} isScrolled={isScrolled} />
      {/* Android không có chữ dưới vòng tải: tự hiện "Đang tải lại" ngay dưới vòng tải khi đang tải */}
      {isRefreshing && Platform.OS === 'android' && (
        <View style={[styles.refreshLabel, { top: insets.top + ANDROID_REFRESH_LABEL_OFFSET }]} pointerEvents="none">
          <Text variant="small" color={palette.textSecondary}>
            {t('Đang tải lại')}
          </Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Cách thẻ Tổng quan bằng khoảng giữa các khối
  content: { padding: Spacing.lg, paddingTop: Spacing.xl, gap: Spacing.xl },
  refreshLabel: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
})
