import { useEffect, useRef, useState } from 'react'
import { CaretDownIcon, CaretRightIcon } from 'phosphor-react-native'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { MaintenancePlanRow } from '@/components/maintenance/MaintenancePlanRow'
import { MaintenancePlanSheet } from '@/components/maintenance/MaintenancePlanSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useDueMaintenance } from '@/hooks/maintenance/useDueMaintenance'
import { useMaintenancePlanContext } from '@/hooks/maintenance/useMaintenancePlanContext'
import { useMaintenancePlans } from '@/hooks/maintenance/useMaintenancePlans'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import type { MaintenancePlan } from '@/types'
import { t } from '@/utils/i18n.utils'

const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 72

/** Bảo trì định kỳ của kỹ thuật viên (OPS-FR-005…008), chỉ xem: một danh sách theo nhà đang lọc, kế hoạch đến hạn hoặc quá hạn ở
 * trên, kế hoạch theo lịch bên dưới (hai nhóm như tab "Cần bảo trì", "Theo lịch" của web) — không chồng thêm một tầng tab. Chạm một kế
 * hoạch để xem chu kỳ, checklist mẫu, lịch sử ghi bảo trì, góp ý của chuyên gia */
interface TechnicianMaintenanceListProps {
  // Khoảng đệm cuối danh sách: chừa thanh tab nổi (trong tab) hoặc vùng an toàn (stack gốc)
  bottomPadding: number
  // Nhà đang lọc ở hàng lọc của tab Công việc; không có là mọi nhà được giao
  houseId?: string
  // Mở từ "Xem kế hoạch bảo trì" của chi tiết phiếu: mở sẵn kế hoạch này khi danh sách đã có; đóng sheet hoặc không tìm thấy kế
  // hoạch thì báo để xoá tham số
  planId?: string
  onPlanClosed?: () => void
}

export function TechnicianMaintenanceList({ bottomPadding, houseId, planId, onPlanClosed }: TechnicianMaintenanceListProps) {
  const palette = usePalette()
  // Giữ id thay vì cả bản ghi: danh sách tải lại thì sheet hiện bản mới nhất
  const [openPlanId, setOpenPlanId] = useState<string | null>(null)
  const [isRetiredOpen, setRetiredOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const scope = houseId ? { houseId } : {}
  const dueQuery = useDueMaintenance(true, scope)
  // Mọi kế hoạch chưa xoá của các nhà được giao (backend chỉ trả nhà được giao)
  const plansQuery = useMaintenancePlans(scope)
  // Kế hoạch chủ trại đã xoá, như tab "Đã xoá" của web: chỉ tải khi mở mục
  const retiredQuery = useMaintenancePlans({ ...scope, state: 'RETIRED' }, isRetiredOpen)
  const retiredPlans = retiredQuery.data?.pages.flatMap(page => page.data) ?? []
  const { getHouseName, getUsage } = useMaintenancePlanContext()
  const duePlans = dueQuery.data ?? []
  // Kế hoạch đã nằm ở phần đến hạn thì không lặp lại ở phần dưới
  const dueIds = new Set(duePlans.map(plan => plan._id))
  const otherPlans = (plansQuery.data?.pages.flatMap(page => page.data) ?? []).filter(plan => !dueIds.has(plan._id))
  const loadedPlans = [...duePlans, ...otherPlans, ...retiredPlans]
  // Kế hoạch được yêu cầu mở (tìm trong hai nhóm đã tải) hiện khi chưa mở kế hoạch nào khác
  const requestedPlan = planId ? loadedPlans.find(plan => plan._id === planId) : undefined
  const pickedPlan = openPlanId ? loadedPlans.find(plan => plan._id === openPlanId) : undefined
  const shownPlan = pickedPlan ?? requestedPlan ?? null
  const toast = useToastMessage()
  const showToast = toast.show
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = plansQuery
  const isListSettled = !dueQuery.isLoading && !plansQuery.isLoading && !dueQuery.isError && !plansQuery.isError
  // Kế hoạch đã báo không tìm thấy: mỗi planId chỉ báo một lần, kể cả khi effect chạy lại trước khi tham số được xoá
  const reportedMissingPlanId = useRef<string | null>(null)
  // Đóng sheet: bỏ cả tham số planId để sheet không tự mở lại
  const closePlan = () => {
    setOpenPlanId(null)
    if (planId) onPlanClosed?.()
  }

  // Backend không có GET một kế hoạch: chưa thấy kế hoạch được yêu cầu thì tải tiếp các trang; hết trang vẫn không thấy (đã ngừng,
  // không thuộc nhà được giao hoặc nhà đang lọc) thì báo và bỏ tham số planId. Tải lỗi thì để nút "Thử lại" của danh sách
  useEffect(() => {
    if (!planId || requestedPlan || !isListSettled || isFetchingNextPage) return
    if (hasNextPage) {
      void fetchNextPage()
      return
    }
    if (reportedMissingPlanId.current === planId) return
    reportedMissingPlanId.current = planId
    showToast(t('Không tìm thấy kế hoạch bảo trì này'))
    onPlanClosed?.()
  }, [planId, requestedPlan, isListSettled, isFetchingNextPage, hasNextPage, fetchNextPage, showToast, onPlanClosed])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([dueQuery.refetch(), plansQuery.refetch(), ...(isRetiredOpen ? [retiredQuery.refetch()] : [])])
    } finally {
      setRefreshing(false)
    }
  }

  const renderRows = (plans: MaintenancePlan[]) =>
    plans.map((plan, index) => (
      <MaintenancePlanRow
        key={plan._id}
        plan={plan}
        houseName={getHouseName(plan)}
        usage={getUsage(plan)}
        hasDivider={index < plans.length - 1}
        onPress={() => setOpenPlanId(plan._id)}
      />
    ))

  const renderSkeleton = () =>
    Array.from({ length: SKELETON_ROWS }, (_, index) => (
      <Skeleton
        key={index}
        width="100%"
        height={ROW_SKELETON_HEIGHT}
        radius={Radius.md}
        color={palette.surfaceStrong}
        delayMs={index * 75}
      />
    ))

  const renderDue = () => {
    if (dueQuery.isLoading) return renderSkeleton()
    if (dueQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được kế hoạch bảo trì')}
          actionLabel={t('Thử lại')}
          onAction={() => dueQuery.refetch()}
        />
      )
    }
    if (duePlans.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có kế hoạch nào đến hạn')}
        </Text>
      )
    }
    return renderRows(duePlans)
  }

  const renderOthers = () => {
    if (plansQuery.isLoading) return renderSkeleton()
    if (plansQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được kế hoạch bảo trì')}
          actionLabel={t('Thử lại')}
          onAction={() => plansQuery.refetch()}
        />
      )
    }
    if (otherPlans.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có kế hoạch nào theo lịch')}
        </Text>
      )
    }
    return renderRows(otherPlans)
  }

  const renderRetired = () => {
    if (retiredQuery.isLoading) return renderSkeleton()
    if (retiredQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được kế hoạch bảo trì')}
          actionLabel={t('Thử lại')}
          onAction={() => retiredQuery.refetch()}
        />
      )
    }
    if (retiredPlans.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có kế hoạch nào đã xoá')}
        </Text>
      )
    }
    return renderRows(retiredPlans)
  }
  const RetiredCaret = isRetiredOpen ? CaretDownIcon : CaretRightIcon

  return (
    <>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        <View style={styles.section}>
          <Text variant="body" weight="semiBold" accessibilityRole="header">
            {dueQuery.data ? t('Cần bảo trì ({count})', { count: duePlans.length }) : t('Cần bảo trì')}
          </Text>
          <Card>{renderDue()}</Card>
        </View>
        <View style={styles.section}>
          <Text variant="body" weight="semiBold" accessibilityRole="header">
            {t('Kế hoạch theo lịch')}
          </Text>
          <Card>{renderOthers()}</Card>
          {plansQuery.hasNextPage && (
            <Button
              variant="link"
              label={t('Xem thêm')}
              onPress={() => plansQuery.fetchNextPage()}
              loading={plansQuery.isFetchingNextPage}
              style={styles.more}
            />
          )}
        </View>
        <View style={styles.section}>
          <Pressable
            onPress={() => setRetiredOpen(current => !current)}
            style={styles.retiredHeader}
            accessibilityRole="button"
            accessibilityState={{ expanded: isRetiredOpen }}
            accessibilityLabel={t('Kế hoạch đã xoá')}
          >
            <RetiredCaret size={16} color={palette.text} weight="bold" />
            <Text variant="body" weight="semiBold">
              {t('Kế hoạch đã xoá')}
            </Text>
          </Pressable>
          {isRetiredOpen && <Card>{renderRetired()}</Card>}
          {isRetiredOpen && retiredQuery.hasNextPage && (
            <Button
              variant="link"
              label={t('Xem thêm')}
              onPress={() => retiredQuery.fetchNextPage()}
              loading={retiredQuery.isFetchingNextPage}
              style={styles.more}
            />
          )}
        </View>
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Kế hoạch đến hạn thì hệ thống mở một phiếu công việc phòng ngừa; làm checklist trong phiếu đó. Chủ trại đặt chu kỳ trên web.',
          )}
        </Text>
      </ScrollView>
      {shownPlan && (
        <MaintenancePlanSheet
          plan={shownPlan}
          houseName={getHouseName(shownPlan)}
          usage={getUsage(shownPlan)}
          onClose={closePlan}
        />
      )}
      {toast.message && <Toast message={toast.message} bottomOffset={bottomPadding} />}
    </>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, gap: Spacing.lg },
  section: { gap: Spacing.sm },
  retiredHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 44 },
  more: { alignSelf: 'center' },
})
