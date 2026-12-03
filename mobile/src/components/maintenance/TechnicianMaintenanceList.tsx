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

/** Bảo trì định kỳ của kỹ thuật viên (OPS-FR-005…008), chỉ xem: một danh sách, kế hoạch đến hạn hoặc quá hạn ở trên, các kế hoạch
 * còn lại bên dưới — không chồng thêm một tầng tab. Chạm một kế hoạch để xem chu kỳ, checklist mẫu, lịch sử ghi bảo trì */
interface TechnicianMaintenanceListProps {
  // Khoảng đệm cuối danh sách: chừa thanh tab nổi (trong tab) hoặc vùng an toàn (stack gốc)
  bottomPadding: number
}

export function TechnicianMaintenanceList({ bottomPadding }: TechnicianMaintenanceListProps) {
  const palette = usePalette()
  const [openPlan, setOpenPlan] = useState<MaintenancePlan | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const dueQuery = useDueMaintenance()
  // Mọi kế hoạch chưa xoá của các nhà được giao (backend chỉ trả nhà được giao)
  const plansQuery = useMaintenancePlans({})
  const { getHouseName, getUsage } = useMaintenancePlanContext()
  const duePlans = dueQuery.data ?? []
  // Kế hoạch đã nằm ở phần đến hạn thì không lặp lại ở phần dưới
  const dueIds = new Set(duePlans.map(plan => plan._id))
  const otherPlans = (plansQuery.data?.pages.flatMap(page => page.data) ?? []).filter(plan => !dueIds.has(plan._id))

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
          {t('Không còn kế hoạch nào khác')}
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
            {t('Các kế hoạch khác')}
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
      {openPlan && (
        <MaintenancePlanSheet
          plan={openPlan}
          houseName={getHouseName(openPlan)}
          usage={getUsage(openPlan)}
          onClose={() => setOpenPlan(null)}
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
