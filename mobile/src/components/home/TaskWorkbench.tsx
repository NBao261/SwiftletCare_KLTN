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
import { BlurTargetView } from 'expo-blur'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { ClipboardTextIcon, ScalesIcon, SealCheckIcon, WarningCircleIcon } from 'phosphor-react-native'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ExpertCalendar } from '@/components/home/ExpertCalendar'
import { HomeGlowTop } from '@/components/home/HomeGlowTop'
import { HomeSection } from '@/components/home/HomeSection'
import { QuickApprovalCarousel } from '@/components/home/QuickApprovalCarousel'
import { QuickStatTile } from '@/components/home/QuickStatTile'
import { RecommendationTasksCard } from '@/components/home/RecommendationTasksCard'
import { WorkOrderTasksCard } from '@/components/home/WorkOrderTasksCard'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { StatusBarGlass } from '@/components/layout/StatusBarGlass'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useActiveAlertCount } from '@/hooks/alert/useActiveAlertCount'
import { usePendingWork } from '@/hooks/expert-activity/usePendingWork'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { ExpertQueueKind } from '@/types'
import type { VerdictFilter } from '@/utils/alertList.utils'
import { RETURN_TO_HOME } from '@/utils/navigation.utils'
import { t } from '@/utils/i18n.utils'
import { QUEUE_GROUP_FILTERS, getKindsOfGroups, type PendingSummary, type QueueGroupFilter } from '@/utils/pendingWork.utils'

const BODY_SKELETON_HEIGHT = 96
// Chữ "Đang tải lại" của Android nằm ngay dưới vòng tải (cùng số đo Trang chủ của chủ trại)
const ANDROID_REFRESH_LABEL_OFFSET = 56
const APPROVE_KINDS = getKindsOfGroups(QUEUE_GROUP_FILTERS.approve)
const CLOSING_KINDS = getKindsOfGroups(QUEUE_GROUP_FILTERS.closing)

// Tổng việc của các loại
const sumKinds = (summary: PendingSummary, kinds: readonly ExpertQueueKind[]) =>
  kinds.reduce((total, kind) => total + (summary.totalsByKind.get(kind) ?? 0), 0)

/** Trang chủ của chuyên gia (user, 02/12/2026): đọc một lần là biết hôm nay có gì, gộp mọi farm chuyên gia thuộc về — không có hàng
 * chọn farm / nhà (user bỏ, 02/12/2026); muốn xem riêng một farm, một nhà thì vào tab Trang trại hoặc mở danh sách từ ô số. Từ trên
 * xuống: đầu trang (avatar, tên, chuông); 4 ô số (cảnh báo đang mở, chờ kết luận, cần duyệt, cần chốt số liệu — chạm mở tab Cảnh báo
 * đã lọc hoặc màn Việc chờ chỉ nhóm đó); lịch (hạn bảo trì, lịch đếm); duyệt nhanh; theo dõi vận hành (phiếu công việc, khuyến nghị —
 * chỉ xem). Danh sách việc chờ đầy đủ nằm ở màn Việc chờ. Mọi số việc từ usePendingWork, cùng nguồn với tab Trang trại và chuông */
export function TaskWorkbench() {
  const palette = usePalette()
  // Đổi ngôn ngữ thì dựng lại cả trang (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ ngay, như các màn khác
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const [isScrolled, setScrolled] = useState(false)
  // Android chỉ làm nhoè được nội dung nằm trong BlurTargetView này
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null)
  // Rời đầu trang thì hiện kính mờ vùng giờ/pin như Trang chủ chủ trại (user, 05/12/2026); React bỏ qua khi giá trị không đổi
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setScrolled(event.nativeEvent.contentOffset.y > 0)
  }
  const queryClient = useQueryClient()
  const { userId } = useFarmPrefs()
  const setAlertsPrefs = useFarmPrefsStore(state => state.setAlertsPrefs)
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  // Mọi farm chuyên gia thuộc về; thuộc từ 2 farm thì nơi của mỗi lịch, mỗi thẻ ghi kèm tên farm
  const farmIds = farmQuery.farms.map(item => item._id)
  const hasMultipleFarms = farmQuery.hasMultipleFarms
  const toast = useToastMessage()
  const [isRefreshing, setRefreshing] = useState(false)
  const pendingWork = usePendingWork()
  const directory = useZoneDirectory()
  // Cảnh báo đang mở của mọi farm (ACTIVE + ACKNOWLEDGED, đếm theo meta.total)
  const alertCountQuery = useActiveAlertCount(null)
  // Phạm vi mở tab Cảnh báo / màn Việc chờ: mọi farm, thuộc một farm thì chính farm đó
  const scopeParams: Record<string, string> = hasMultipleFarms ? { allFarms: '1' } : farm ? { farmId: farm._id } : {}

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const summary = pendingWork.summarize()

  // Ô cảnh báo: tab Cảnh báo mở phần đang hiệu lực của mọi farm, bỏ lọc mức và loại; phán quyết theo ô (null = không lọc, 'pending'
  // = chờ quyết định)
  const openAlerts = (verdict: VerdictFilter | null) => {
    if (userId) setAlertsPrefs(userId, { segment: 'active', type: null, severity: null, verdict })
    router.navigate({ pathname: '/(tabs)/alerts', params: { ...scopeParams, returnTo: RETURN_TO_HOME } })
  }

  // Ô "Cần duyệt" / "Cần chốt số liệu": màn Việc chờ chỉ nhóm đó, mọi farm (đổi farm ở tiêu đề màn đó)
  const openGroup = (group: QueueGroupFilter) => router.push({ pathname: '/pending-tasks', params: { group, ...scopeParams } })

  // Dòng phụ của khối ô số: số trên các ô gộp mọi trang trại và nhà yến chuyên gia đang quản lý (user, 02/12/2026)
  const houseCount = directory.isLoading
    ? '_'
    : String([...directory.houseById.values()].filter(house => farmIds.includes(house.farm_id)).length)
  const scopeCaption = hasMultipleFarms
    ? t('{farms} trang trại · {houses} nhà yến bạn đang quản lý', { farms: farmIds.length, houses: houseCount })
    : t('{farm} · {houses} nhà yến bạn đang quản lý', { farm: farm?.name ?? '_', houses: houseCount })

  // 4 ô số 2×2 (user, 02/12/2026): số > 0 tô cam, chạm mở danh sách đầy đủ để thao tác
  const renderStats = () => {
    const workCount = (kinds: readonly ExpertQueueKind[]) => (pendingWork.isError ? undefined : sumKinds(summary, kinds))
    return (
      <HomeSection title={t('Tổng quan')} caption={scopeCaption}>
        <View style={styles.statGrid}>
          <View style={styles.statRow}>
            <View style={styles.statCell}>
              <QuickStatTile
                icon={WarningCircleIcon}
                label={t('Cảnh báo chưa xử lý')}
                count={alertCountQuery.data}
                isLoading={alertCountQuery.isLoading}
                onPress={() => openAlerts(null)}
                accessibilityHint={t('Mở tab Cảnh báo, phần đang hiệu lực')}
              />
            </View>
            <View style={styles.statCell}>
              <QuickStatTile
                icon={ScalesIcon}
                label={t('Chờ kết luận')}
                count={workCount(['alert_verdict'])}
                isLoading={pendingWork.isLoading}
                onPress={() => openAlerts('pending')}
                accessibilityHint={t('Mở tab Cảnh báo, lọc cảnh báo chờ quyết định')}
              />
            </View>
          </View>
          <View style={styles.statRow}>
            <View style={styles.statCell}>
              <QuickStatTile
                icon={SealCheckIcon}
                label={t('Cần duyệt')}
                count={workCount(APPROVE_KINDS)}
                isLoading={pendingWork.isLoading}
                onPress={() => openGroup('approve')}
                accessibilityHint={t('Mở danh sách việc cần duyệt')}
              />
            </View>
            <View style={styles.statCell}>
              <QuickStatTile
                icon={ClipboardTextIcon}
                label={t('Cần chốt số liệu')}
                count={workCount(CLOSING_KINDS)}
                isLoading={pendingWork.isLoading}
                onPress={() => openGroup('closing')}
                accessibilityHint={t('Mở danh sách báo cáo, ngày lệch và mùa vụ chờ kết luận')}
              />
            </View>
          </View>
        </View>
      </HomeSection>
    )
  }

  // Khối đầu tiên, nằm trên dải loang của đầu trang: ô số khi đã có farm, còn lại trạng thái tải / lỗi / chưa có farm
  const renderFirstBlock = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={BODY_SKELETON_HEIGHT} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!farm) return <EmptyState message={t('Bạn chưa được mời vào farm nào')} />
    return renderStats()
  }

  // Các khối sau ô số, chỉ khi đã có farm
  const renderBody = () => {
    if (!farm) return null
    return (
      <>
        <ExpertCalendar farmIds={farmIds} showsFarmName={hasMultipleFarms} />
        <QuickApprovalCarousel
          farmIds={farmIds}
          showsFarmName={hasMultipleFarms}
          onDone={toast.show}
          onOpenAll={() => openGroup('approve')}
        />
        {/* Vận hành chỉ xem (Report 3 §2.4): phiếu công việc và khuyến nghị của mọi nhà — thay sheet "Theo dõi chung" (user, 02/12/2026);
            bảo trì đã có ở Lịch */}
        <HomeSection title={t('Theo dõi vận hành')} caption={t('Phiếu công việc và khuyến nghị của mọi nhà, chỉ xem')}>
          <View style={styles.followList}>
            <WorkOrderTasksCard />
            <RecommendationTasksCard />
          </View>
        </HomeSection>
      </>
    )
  }

  return (
    <View key={language} style={styles.screen}>
      <BlurTargetView ref={blurTargetRef} style={[styles.screen, { backgroundColor: palette.background }]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: TAB_BAR_OVERLAP + Spacing.lg }}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={palette.textSecondary}
              colors={[palette.text]}
              // iOS: chữ dưới vòng tải khi đang tải; Android: vòng tải hiện ngay dưới vùng giờ/pin, không bị che (như Trang chủ chủ trại)
              title={isRefreshing ? t('Đang tải lại') : undefined}
              titleColor={palette.textSecondary}
              progressViewOffset={insets.top}
            />
          }
        >
          {/* Dải loang Lime + đầu trang, kéo tới ngang nửa khối ô số (như Trang chủ chủ trại, user 05/12/2026) */}
          <HomeGlowTop>{renderFirstBlock()}</HomeGlowTop>
          <View style={styles.content}>{renderBody()}</View>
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
      {toast.message && <Toast message={toast.message} bottomOffset={TAB_BAR_OVERLAP + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  refreshLabel: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  // Cách khối ô số bằng khoảng giữa các khối
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    gap: Spacing.xl,
  },
  // Khoảng hở giữa các ô số bằng lưới việc của chủ trại và kỹ thuật viên (user, 05/12/2026)
  statGrid: { gap: Spacing.sm },
  statRow: { flexDirection: 'row', gap: Spacing.sm },
  statCell: { flex: 1 },
  followList: { gap: Spacing.sm },
})
