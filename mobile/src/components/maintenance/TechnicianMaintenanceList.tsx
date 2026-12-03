import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { MaintenancePlanRow } from '@/components/maintenance/MaintenancePlanRow'
import { MaintenancePlanSheet } from '@/components/maintenance/MaintenancePlanSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useDueMaintenance } from '@/hooks/maintenance/useDueMaintenance'
import { useMaintenancePlanContext } from '@/hooks/maintenance/useMaintenancePlanContext'
import { useMaintenancePlans } from '@/hooks/maintenance/useMaintenancePlans'
import { usePalette } from '@/hooks/theme/usePalette'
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
  // Mở từ "Xem kế hoạch bảo trì" của chi tiết phiếu: mở sẵn kế hoạch này khi danh sách đã có; đóng sheet thì báo để xoá tham số
  planId?: string
  onPlanClosed?: () => void
}

export function TechnicianMaintenanceList({ bottomPadding, houseId, planId, onPlanClosed }: TechnicianMaintenanceListProps) {
  const palette = usePalette()
  const [openPlan, setOpenPlan] = useState<MaintenancePlan | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const scope = houseId ? { houseId } : {}
  const dueQuery = useDueMaintenance(true, scope)
  // Mọi kế hoạch chưa xoá của các nhà được giao (backend chỉ trả nhà được giao)
  const plansQuery = useMaintenancePlans(scope)
  const { getHouseName, getUsage } = useMaintenancePlanContext()
  const duePlans = dueQuery.data ?? []
  // Kế hoạch đã nằm ở phần đến hạn thì không lặp lại ở phần dưới
  const dueIds = new Set(duePlans.map(plan => plan._id))
  const otherPlans = (plansQuery.data?.pages.flatMap(page => page.data) ?? []).filter(plan => !dueIds.has(plan._id))
  // Kế hoạch được yêu cầu mở (tìm trong hai nhóm đã tải) hiện khi chưa mở kế hoạch nào khác
  const requestedPlan = planId ? [...duePlans, ...otherPlans].find(plan => plan._id === planId) : undefined
  const shownPlan = openPlan ?? requestedPlan ?? null
  // Đóng sheet: bỏ cả tham số planId để sheet không tự mở lại
  const closePlan = () => {
    setOpenPlan(null)
    if (planId) onPlanClosed?.()
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([dueQuery.refetch(), plansQuery.refetch()])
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
        onPress={() => setOpenPlan(plan)}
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
    </>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, gap: Spacing.lg },
  section: { gap: Spacing.sm },
  more: { alignSelf: 'center' },
})
