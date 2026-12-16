import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import {
  BasketIcon,
  CalendarCheckIcon,
  ClipboardTextIcon,
  LightbulbIcon,
  ShieldCheckIcon,
  WrenchIcon,
} from 'phosphor-react-native'
import { HomeTaskTile } from '@/components/home/HomeTaskTile'
import { Spacing } from '@/constants/theme'
import { useVerdictCountsByDecider } from '@/hooks/alert/useVerdictCountsByDecider'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useDraftHarvests } from '@/hooks/harvest/useDraftHarvests'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useDueMaintenance } from '@/hooks/maintenance/useDueMaintenance'
import { useOpenRecommendationCount } from '@/hooks/recommendation/useOpenRecommendationCount'
import { useOpenWorkOrderCount } from '@/hooks/work-order/useOpenWorkOrderCount'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Phiếu công việc còn mở ở mọi farm (G-21, OPS-FR-001…004); chạm mở danh sách ở "Tất cả trang trại" · "Tất cả nhà" để thấy đủ số
// phiếu ô vừa đếm, người dùng tự lọc lại trên hàng lọc (user 06/12/2026)
function WorkOrderTile() {
  const countQuery = useOpenWorkOrderCount(false, true)
  const count = countQuery.isError ? undefined : countQuery.data
  return (
    <HomeTaskTile
      icon={ClipboardTextIcon}
      label={t('Phiếu công việc')}
      caption={count === undefined ? t('Không tải được') : count > 0 ? t('Đang mở') : t('Không có phiếu đang mở')}
      count={count}
      isLoading={countQuery.isLoading}
      onPress={() => router.push({ pathname: '/work-orders', params: { allFarms: '1' } })}
      accessibilityHint={t('Mở danh sách phiếu công việc')}
    />
  )
}

// Kế hoạch bảo trì đến hạn hoặc quá hạn ở mọi nhà (G-22, OPS-FR-006), ghi rõ số quá hạn; chạm mở màn Bảo trì ở "Tất cả trang trại"
// · "Tất cả nhà", cùng lý do với ô phiếu công việc
function MaintenanceTile() {
  const dueQuery = useDueMaintenance()
  const plans = dueQuery.isError ? undefined : dueQuery.data
  const overdue = (plans ?? []).filter(plan => plan.state === 'OVERDUE').length
  const caption =
    plans === undefined
      ? t('Không tải được')
      : overdue > 0
        ? t('{overdue} quá hạn', { overdue })
        : plans.length > 0
          ? t('Đến hạn')
          : t('Không có kế hoạch đến hạn')
  return (
    <HomeTaskTile
      icon={WrenchIcon}
      label={t('Bảo trì')}
      caption={caption}
      count={plans?.length}
      isCaptionAlert={overdue > 0}
      isLoading={dueQuery.isLoading}
      onPress={() => router.push({ pathname: '/maintenance', params: { allFarms: '1' } })}
      accessibilityHint={t('Mở màn bảo trì')}
    />
  )
}

// Khuyến nghị chờ chủ trại quyết định ở mọi farm (MF-08, EXPERT-FR-018); chạm mở danh sách ở farm đầu tiên còn khuyến nghị mở.
// Backend không báo khi có khuyến nghị mới nên ô này là lối vào chính
function RecommendationTile() {
  const openQuery = useOpenRecommendationCount()
  const count = openQuery.isError ? undefined : openQuery.count
  return (
    <HomeTaskTile
      icon={LightbulbIcon}
      label={t('Khuyến nghị')}
      caption={count === undefined ? t('Không tải được') : count > 0 ? t('Chờ bạn quyết định') : t('Không có khuyến nghị chờ')}
      count={count}
      isLoading={openQuery.isLoading}
      onPress={() =>
        router.push(
          openQuery.firstOpenFarmId
            ? { pathname: '/recommendations', params: { farmId: openQuery.firstOpenFarmId } }
            : '/recommendations',
        )
      }
      accessibilityHint={t('Mở danh sách khuyến nghị')}
    />
  )
}

// Cảnh báo suy luận chờ kiểm chứng ở mọi farm (MF-04, EXPERT-FR-003; user 05/12/2026): số lớn là tổng, dưới tên ô tách phần bạn kết
// luận (farm chưa có chuyên gia, cam khi > 0) và phần chuyên gia kết luận (farm có chuyên gia, BR-22). Số lớn chỉ cam khi có phần của
// bạn. Chạm mở màn Kiểm chứng cảnh báo ở farm đang có cảnh báo chờ (ưu tiên phần của bạn), đổi farm ở hàng lọc của màn đó
function AlertVerdictTile() {
  const counts = useVerdictCountsByDecider(true)
  const isMissing = counts.isError
  const mineText = t('Bạn kết luận: {count}', { count: counts.mine })
  const expertText = t('Chuyên gia kết luận: {count}', { count: counts.expert })
  return (
    <HomeTaskTile
      icon={ShieldCheckIcon}
      label={t('Kiểm chứng cảnh báo')}
      // Câu đầy đủ cho trình đọc màn hình; trên ô hiện thành hai dòng
      caption={isMissing ? t('Không tải được') : `${mineText}, ${expertText}`}
      captionLines={isMissing ? undefined : [{ text: mineText, isAlert: counts.mine > 0 }, { text: expertText }]}
      count={isMissing ? undefined : counts.total}
      isCountAlert={!isMissing && counts.mine > 0}
      isLoading={counts.isLoading}
      onPress={() =>
        router.push(
          counts.firstFarmId ? { pathname: '/alert-verdicts', params: { farmId: counts.firstFarmId } } : '/alert-verdicts',
        )
      }
      accessibilityHint={t('Mở màn kiểm chứng cảnh báo')}
    />
  )
}

// Ngày chờ chủ trại chấm ở mọi farm (BR-31, I3); chạm mở màn Đánh giá ngày
function PendingDaysTile() {
  const pendingDays = usePendingHealthDays(true)
  const count = pendingDays.isError ? undefined : pendingDays.data.length
  return (
    <HomeTaskTile
      icon={CalendarCheckIcon}
      label={t('Ngày chờ đánh giá')}
      caption={count === undefined ? t('Không tải được') : count > 0 ? t('Chờ bạn chấm') : t('Không có ngày chờ chấm')}
      count={count}
      isLoading={pendingDays.isLoading}
      onPress={() => router.push('/pending-tasks')}
      accessibilityHint={t('Mở màn đánh giá ngày')}
    />
  )
}

// Lô thu hoạch kỹ thuật viên ghi đang chờ chủ trại xác nhận ở mọi farm (HARVEST-FR-006, J4); chạm mở màn Thu hoạch ở nhà của lô nháp
// đầu tiên (xác nhận trong bảng lần thu ở đó)
function DraftHarvestTile() {
  const draftQuery = useDraftHarvests(true)
  const { zoneById } = useZoneDirectory()
  const count = draftQuery.isError ? undefined : draftQuery.drafts.length
  const firstDraftHouseId = draftQuery.drafts[0] ? zoneById.get(draftQuery.drafts[0].zone_id)?.house_id : undefined
  return (
    <HomeTaskTile
      icon={BasketIcon}
      label={t('Lần thu chờ xác nhận')}
      caption={
        count === undefined ? t('Không tải được') : count > 0 ? t('Kỹ thuật viên đã ghi') : t('Không có lần thu chờ xác nhận')
      }
      count={count}
      isLoading={draftQuery.isLoading}
      onPress={() =>
        router.push(firstDraftHouseId ? { pathname: '/harvests', params: { houseId: firstDraftHouseId } } : '/harvests')
      }
      accessibilityHint={t('Mở màn thu hoạch')}
    />
  )
}

// Lưới "Việc cần làm" ở Trang chủ chủ trại (user, 05/12/2026): các ô việc theo quyền, hai ô một hàng; số lẻ thì ô cuối rộng cả hàng
export function HomeTaskGrid() {
  const user = useAuthStore(state => state.user)
  const canViewWorkOrders = canPerform(user, 'viewWorkOrders')
  const tiles = [
    canViewWorkOrders && <WorkOrderTile key="work-orders" />,
    canViewWorkOrders && canPerform(user, 'viewMaintenance') && <MaintenanceTile key="maintenance" />,
    canPerform(user, 'decideRecommendation') && <RecommendationTile key="recommendations" />,
    canPerform(user, 'viewAlertVerdicts') && <AlertVerdictTile key="alert-verdicts" />,
    canPerform(user, 'viewPendingRatings') && <PendingDaysTile key="pending-days" />,
    canPerform(user, 'confirmHarvest') && <DraftHarvestTile key="draft-harvests" />,
  ].filter(Boolean)
  const rows = Array.from({ length: Math.ceil(tiles.length / 2) }, (_, index) => tiles.slice(index * 2, index * 2 + 2))

  return (
    <View style={styles.grid}>
      {rows.map((row, index) => (
        <View key={index} style={styles.row}>
          {row}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { gap: Spacing.sm },
  row: { flexDirection: 'row', gap: Spacing.sm },
})
