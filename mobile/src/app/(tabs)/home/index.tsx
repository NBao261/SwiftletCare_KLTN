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
import { HomeHeader } from '@/components/home/HomeHeader'
import { AlertVerdictsCard } from '@/components/home/AlertVerdictsCard'
import { ExpertDecisionsCard } from '@/components/home/ExpertDecisionsCard'
import { HarvestCard } from '@/components/home/HarvestCard'
import { HealthReportsCard } from '@/components/home/HealthReportsCard'
import { OverviewStats } from '@/components/home/OverviewStats'
import { TaskWorkbench } from '@/components/home/TaskWorkbench'
import { TechnicianHome } from '@/components/home/TechnicianHome'
import { MaintenanceDueCard } from '@/components/home/MaintenanceDueCard'
import { WorkOrderTasksCard } from '@/components/home/WorkOrderTasksCard'
import { RecommendationTasksCard } from '@/components/home/RecommendationTasksCard'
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

/** Trang chủ: chủ trại xem tổng quan, việc cần làm, rồi hai mục Sức khoẻ và báo cáo, Thu hoạch (chạm mở màn chi tiết, chọn trang
 * trại · nhà ở đó); chuyên gia — người chủ trại giao kiểm và chỉnh nhà yến — vào thẳng bàn làm việc (TaskWorkbench); kỹ thuật viên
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
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const user = useAuthStore(state => state.user)
  const canViewWorkOrders = canPerform(user, 'viewWorkOrders')
  const canDecideRecommendations = canPerform(user, 'decideRecommendation')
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
          {/* Phần đầu trang (avatar, tên, icon) không ghim — cuộn đi cùng các khối bên dưới */}
          <HomeHeader />
          <View style={styles.content}>
            <OverviewStats />
            {/* Nhóm việc cần làm, xếp sát nhau (khoảng cách nhỏ hơn giữa các khối khác): Work Order sửa chữa (G-21: kỹ thuật
                viên — việc giao cho mình, chủ trại — việc còn mở của farm), bảo trì đến hạn (G-22), khuyến nghị chờ chủ trại quyết
                định (MF-08). Ngày chờ đánh giá và báo cáo xem ở mục Sức khoẻ và báo cáo bên dưới */}
            {(canViewWorkOrders || canDecideRecommendations) && (
              <View style={styles.taskGroup}>
                {canViewWorkOrders && <WorkOrderTasksCard />}
                {canViewWorkOrders && canPerform(user, 'viewMaintenance') && <MaintenanceDueCard />}
                {canDecideRecommendations && <RecommendationTasksCard />}
              </View>
            )}
            <RelayOverrideStrip />
            {/* Các mục mở màn chi tiết như các trang cùng tên của web, bố cục như khối Khuyến nghị; tóm tắt theo nhà, trang trại
                đang xem */}
            <View style={styles.taskGroup}>
              <HealthReportsCard />
              <HarvestCard />
              {/* Kiểm chứng cảnh báo suy luận như trang cùng tên của web: chủ trại (kết luận khi farm chưa có chuyên gia) */}
              {canPerform(user, 'viewAlertVerdicts') && <AlertVerdictsCard />}
              {/* Quyết định chuyên gia như hai trang Lịch sử quyết định, Duyệt & đề xuất của web (trước nằm ở tab Tài khoản) */}
              {canPerform(user, 'viewExpertActivity') && <ExpertDecisionsCard />}
            </View>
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
  content: { padding: Spacing.lg, gap: Spacing.xl },
  // Ba khối việc cần làm liền nhau như một nhóm
  taskGroup: { gap: Spacing.sm },
  refreshLabel: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
})
