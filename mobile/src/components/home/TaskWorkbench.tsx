import { useRef, useState } from 'react'
import { Platform, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { VerdictQueueRow } from '@/components/alert/VerdictQueueRow'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { KpiTile } from '@/components/analytics/KpiTile'
import { CappedList } from '@/components/common/CappedList'
import { RetryLine } from '@/components/common/RetryLine'
import { HomeHeader } from '@/components/home/HomeHeader'
import { HomeSection } from '@/components/home/HomeSection'
import { MaintenanceDueCard } from '@/components/home/MaintenanceDueCard'
import { RecommendationTasksCard } from '@/components/home/RecommendationTasksCard'
import { WorkOrderTasksCard } from '@/components/home/WorkOrderTasksCard'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { ExpertQueueSections } from '@/components/review/ExpertQueueSections'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useAlertLocations } from '@/hooks/alert/useAlertLocations'
import { useAllFarmsPendingVerdicts } from '@/hooks/alert/useAllFarmsPendingVerdicts'
import { useFarmPendingVerdicts } from '@/hooks/alert/useFarmPendingVerdicts'
import { useExpertQueue } from '@/hooks/expert-activity/useExpertQueue'
import { useExpertQueues } from '@/hooks/expert-activity/useExpertQueues'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { Alert, ExpertQueueKind } from '@/types'
import { findQueueGroup, mergeQueueGroups } from '@/utils/expertQueue.utils'
import { RETURN_TO_HOME } from '@/utils/navigation.utils'
import { t } from '@/utils/i18n.utils'

const ROW_SKELETON_HEIGHT = 96
// Chữ "Đang tải lại" của Android nằm ngay dưới vòng tải (cùng số đo Trang chủ của chủ trại)
const ANDROID_REFRESH_LABEL_OFFSET = 56
// Số thẻ cảnh báo chờ kết luận hiện tối đa trước khi khung cuộn (user, 30/11/2026)
const VERDICT_VISIBLE_ROWS = 3
// Giá trị chip "Tất cả trang trại"
const ALL_FARMS = '__all__'
const SKELETON_ROWS = 2

// Bốn ô đếm ở đầu trang: việc kết luận, duyệt, báo cáo, ngày lệch — chạm để tới phần đó
const KPI_KINDS: { kind: ExpertQueueKind; label: string }[] = [
  { kind: 'alert_verdict', label: 'Chờ kết luận' },
  { kind: 'parameter_review', label: 'Thay đổi chờ duyệt' },
  { kind: 'report_conclusion', label: 'Báo cáo chờ kết luận' },
  { kind: 'disagreeing_day', label: 'Ngày lệch' },
]

/** Trang chủ của chuyên gia — bàn làm việc, không phải bảng vận hành của chủ trại: mở app là thấy việc chờ của farm đang xem và làm
 * ngay; thuộc từ 2 farm thì chip "Tất cả trang trại" gộp việc của mọi farm (4 ô đếm cộng dồn, cảnh báo ghi kèm tên farm, mỗi nhóm việc
 * khác một danh sách chung của mọi farm). Đầu trang 4 ô đếm; rồi cảnh báo suy luận chờ kết luận kèm kết quả kiểm tra tại chỗ của thợ (MF-04, EXPERT-FR-003, 021) —
 * chạm mở bằng chứng và hai nút kết luận, xác nhận đúng có thể kèm "Cần thợ tới nhà" (mở phiếu công việc); rồi thay đổi của chủ trại
 * chờ duyệt, gợi ý hệ số, đề xuất luật thời tiết (quyết định ngay trong sheet), báo cáo chờ kết luận và ngày lệch (BR-22); cuối trang
 * là phiếu công việc, bảo trì, khuyến nghị để theo dõi (chỉ đọc). Không có
 * thẻ farm, carousel nhà, camera hay số đo — các phần đó ở tab Trang trại */
export function TaskWorkbench() {
  const palette = usePalette()
  // Đổi ngôn ngữ thì dựng lại cả trang (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ ngay, như các màn khác
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const { userId } = useFarmPrefs()
  const setCurrentFarm = useFarmPrefsStore(state => state.setCurrentFarm)
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  // Chip "Tất cả trang trại" chỉ có khi thuộc từ 2 farm, và là lựa chọn mặc định mỗi lần mở Trang chủ (user, 30/11/2026); chọn một farm
  // thì farm đó thành farm mở mặc định của các màn khác
  const [isAllFarmsPicked, setAllFarmsPicked] = useState(true)
  const showsAllFarms = isAllFarmsPicked && farmQuery.hasMultipleFarms
  const farmIds = farmQuery.farms.map(item => item._id)
  const farmQueueQuery = useExpertQueue(farm?._id, !showsAllFarms)
  const farmVerdictsQuery = useFarmPendingVerdicts(farm?._id, !showsAllFarms)
  const allQueuesQuery = useExpertQueues(farmIds, showsAllFarms)
  const allVerdictsQuery = useAllFarmsPendingVerdicts(farmIds, showsAllFarms)
  const verdictsQuery = showsAllFarms ? allVerdictsQuery : farmVerdictsQuery
  const queueState = showsAllFarms
    ? {
        isLoading: allQueuesQuery.isLoading,
        isError: allQueuesQuery.isError,
        groups: mergeQueueGroups([...allQueuesQuery.groupsByFarmId.values()]),
      }
    : { isLoading: farmQueueQuery.isLoading, isError: farmQueueQuery.isError, groups: farmQueueQuery.data?.groups ?? [] }
  const { locate } = useAlertLocations()
  const toast = useToastMessage()
  const [isRefreshing, setRefreshing] = useState(false)
  const scrollRef = useRef<ScrollViewInstance>(null)
  const alertsY = useRef(0)
  const queueY = useRef(0)

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const openAlert = (alert: Alert) => router.push({ pathname: '/alert/[alertId]', params: { alertId: alert._id } })
  const scrollTo = (kind: ExpertQueueKind) =>
    scrollRef.current?.scrollTo({ y: kind === 'alert_verdict' ? alertsY.current : queueY.current, animated: true })

  const groups = queueState.groups
  // Xem tất cả trang trại thì nơi của cảnh báo ghi kèm tên farm
  const getLocationText = (alert: Alert) => {
    const location = locate(alert)
    return showsAllFarms && location.farmName ? `${location.farmName} › ${location.text}` : location.text
  }

  const renderVerdicts = () => {
    if (verdictsQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (verdictsQuery.isError || !verdictsQuery.data) {
      return <RetryLine message={t('Không tải được cảnh báo chờ kết luận')} onRetry={() => void verdictsQuery.refetch()} />
    }
    const { alerts, total } = verdictsQuery.data
    return (
      <>
        <CappedList
          gap={Spacing.sm}
          // Thẻ cảnh báo cao (kèm kết quả kiểm tại chỗ) nên khung tối đa 3 thẻ rồi cuộn; các khung khác giữ 5 dòng
          visibleRows={VERDICT_VISIBLE_ROWS}
          emptyText={t('Không có cảnh báo nào chờ bạn kết luận')}
          rows={alerts.map(alert => (
            <VerdictQueueRow key={alert._id} alert={alert} locationText={getLocationText(alert)} onPress={openAlert} />
          ))}
        />
        {total > alerts.length && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Đang hiện {shown}/{total}, phần còn lại xem ở tab Cảnh báo', { shown: alerts.length, total })}
          </Text>
        )}
      </>
    )
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!farm) return <EmptyState message={t('Bạn chưa được mời vào farm nào')} />
    return (
      <>
        {farmQuery.hasMultipleFarms && (
          <ChoiceChips
            isFullBleed
            options={[
              { id: ALL_FARMS, label: t('Tất cả trang trại') },
              ...farmQuery.farms.map(item => ({ id: item._id, label: item.name })),
            ]}
            selectedId={showsAllFarms ? ALL_FARMS : farm._id}
            onSelect={farmId => {
              setAllFarmsPicked(farmId === ALL_FARMS)
              if (farmId !== ALL_FARMS && userId) setCurrentFarm(userId, farmId)
            }}
            accessibilityLabel={t('Chọn trang trại')}
          />
        )}
        <View style={styles.kpiGrid}>
          {KPI_KINDS.map(({ kind, label }) => {
            const total = findQueueGroup(groups, kind)?.total
            return (
              <View key={kind} style={styles.kpiCell}>
                <KpiTile
                  label={t(label)}
                  value={queueState.isError || total === undefined ? '_' : String(total)}
                  isLoading={queueState.isLoading}
                  onPress={() => scrollTo(kind)}
                  accessibilityHint={t('Tới phần này')}
                />
              </View>
            )
          })}
        </View>
        <View onLayout={event => (alertsY.current = event.nativeEvent.layout.y)}>
          <HomeSection
            title={
              verdictsQuery.data
                ? t('Cảnh báo chờ kết luận ({count})', { count: verdictsQuery.data.total })
                : t('Cảnh báo chờ kết luận')
            }
            actionLabel={t('Xem tất cả')}
            hasChevron
            onAction={() => router.navigate({ pathname: '/(tabs)/alerts', params: { returnTo: RETURN_TO_HOME } })}
          >
            <View style={styles.list}>{renderVerdicts()}</View>
          </HomeSection>
        </View>
        <View onLayout={event => (queueY.current = event.nativeEvent.layout.y)}>
          {/* Tất cả trang trại: việc của mọi farm gộp chung từng nhóm, không tách khung theo farm */}
          <ExpertQueueSections
            key={showsAllFarms ? 'all-farms' : farm._id}
            farmIds={showsAllFarms ? farmIds : [farm._id]}
            onDone={toast.show}
            hidesAlertGroup
            returnTo={RETURN_TO_HOME}
          />
        </View>
        {/* Chuyên gia chỉ đọc phiếu công việc, bảo trì, khuyến nghị (Report 3 §2.4): để cuối, sau các việc cần làm */}
        <HomeSection title={t('Theo dõi')}>
          <View style={styles.list}>
            <WorkOrderTasksCard />
            <MaintenanceDueCard />
            <RecommendationTasksCard />
          </View>
        </HomeSection>
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: TAB_BAR_OVERLAP + Spacing.lg }}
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
        <HomeHeader />
        <View style={styles.content}>{renderBody()}</View>
      </ScrollView>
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
  refreshLabel: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  // Cách thanh avatar một khoảng để hàng chip farm không dính sát tên người dùng
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, gap: Spacing.xl },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  kpiCell: { flexBasis: '40%', flexGrow: 1 },
  list: { gap: Spacing.sm },
})
