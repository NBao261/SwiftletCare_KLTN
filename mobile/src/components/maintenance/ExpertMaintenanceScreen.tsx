import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { MaintenancePlanRow } from '@/components/maintenance/MaintenancePlanRow'
import { MaintenancePlanSheet } from '@/components/maintenance/MaintenancePlanSheet'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useFarmHouseFilter } from '@/hooks/farm/useFarmHouseFilter'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useCommentMaintenancePlan } from '@/hooks/maintenance/useCommentMaintenancePlan'
import { useDueMaintenance } from '@/hooks/maintenance/useDueMaintenance'
import { useMaintenancePlanContext } from '@/hooks/maintenance/useMaintenancePlanContext'
import { useMaintenancePlans } from '@/hooks/maintenance/useMaintenancePlans'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { MaintenancePlan } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { MAINTENANCE_TAB_LABELS, MAINTENANCE_TABS, getMaintenanceTabState, type MaintenanceTab } from '@/utils/maintenance.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 72

function getEmptyText(tab: MaintenanceTab): string {
  if (tab === 'due') return t('Không có kế hoạch nào đến hạn')
  if (tab === 'RETIRED') return t('Không có kế hoạch nào đã xoá')
  if (tab === 'SCHEDULED') return t('Không có kế hoạch nào theo lịch')
  return t('Chưa có kế hoạch bảo trì nào')
}

/** Bảo trì phòng ngừa (OPS-FR-005…008, G-22): kế hoạch đến hạn / quá hạn kèm Work Order phòng ngừa đang mở, và mọi kế hoạch với
 * tiến độ giờ chạy hoặc hạn kế tiếp; chạm một kế hoạch để xem chu kỳ, checklist mẫu, lịch sử ghi bảo trì.
 * Chuyên gia chỉ đọc và góp ý (Report 3 §2.4, OPS-FR-005): nút "Góp ý" ở đáy sheet kế hoạch, chủ trại nhận thông báo trong ứng dụng và
 * quyết định sửa. Như web: hàng lọc Trang trại ▾ · Nhà ▾ và bốn tab Cần bảo trì · Đã lên lịch · Tất cả kế hoạch ·
 * Đã xoá. Màn riêng ở stack gốc, ngoài các tab */
export function ExpertMaintenanceScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const canView = canPerform(user, 'viewMaintenance')
  // tab=all: mở thẳng tab "Tất cả kế hoạch" (lịch ở Trang chủ chuyên gia mở kế hoạch chưa đến hạn, không có ở tab Cần bảo trì)
  const params = useLocalSearchParams<{ tab?: string; farmId?: string }>()
  const [tab, setTab] = useState<MaintenanceTab>(params.tab === 'all' ? 'active' : 'due')
  const { farmQuery, hasFarm, scope, getHouseName, filterBarProps } = useFarmHouseFilter({
    farmId: params.farmId,
    allowsAllFarms: true,
  })
  const hasScope = canView && hasFarm
  const [openPlan, setOpenPlan] = useState<MaintenancePlan | null>(null)
  // Kế hoạch đang góp ý; key mới mỗi lần mở để ô góp ý bắt đầu trống
  const [commentTarget, setCommentTarget] = useState<{ plan: MaintenancePlan; key: number } | null>(null)
  const commentPlan = useCommentMaintenancePlan()
  const toast = useToastMessage()
  const canComment = canPerform(user, 'commentMaintenancePlan')
  const [isRefreshing, setRefreshing] = useState(false)
  const dueQuery = useDueMaintenance(hasScope, scope)
  const plansQuery = useMaintenancePlans(
    { ...scope, state: tab === 'due' ? undefined : getMaintenanceTabState(tab) },
    hasScope && tab !== 'due',
  )
  // Hiện đủ danh sách, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp
  useLoadAllPages(plansQuery, hasScope && tab !== 'due')
  const { getUsage } = useMaintenancePlanContext()
  const plans = tab === 'due' ? (dueQuery.data ?? []) : (plansQuery.data?.pages.flatMap(page => page.data) ?? [])
  const activeQuery = tab === 'due' ? dueQuery : plansQuery

  if (!canView) return <Redirect href="/(tabs)/home" />

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await activeQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const renderList = () => {
    if (activeQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton
          key={index}
          width="100%"
          height={ROW_SKELETON_HEIGHT}
          radius={Radius.md}
          color={palette.surfaceStrong}
          delayMs={index * 75}
        />
      ))
    }
    if (activeQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được kế hoạch bảo trì')}
          actionLabel={t('Thử lại')}
          onAction={() => activeQuery.refetch()}
        />
      )
    }
    if (plans.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {getEmptyText(tab)}
        </Text>
      )
    }
    return plans.map((plan, index) => (
      <MaintenancePlanRow
        key={plan._id}
        plan={plan}
        houseName={getHouseName(plan.house_id)}
        usage={getUsage(plan)}
        hasDivider={index < plans.length - 1}
        onPress={() => setOpenPlan(plan)}
      />
    ))
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 2} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!hasFarm) return <EmptyState message={t('Bạn chưa được mời vào farm nào')} />
    return (
      <>
        <FarmHouseFilterBar {...filterBarProps} />
        <ChoiceChips
          isFullBleed
          options={MAINTENANCE_TABS.map(id => ({ id, label: t(MAINTENANCE_TAB_LABELS[id]) }))}
          selectedId={tab}
          onSelect={setTab}
          accessibilityLabel={t('Lọc kế hoạch bảo trì')}
        />
        <Card>{renderList()}</Card>
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Kế hoạch đến hạn thì hệ thống mở một phiếu công việc phòng ngừa cho kỹ thuật viên; làm checklist trong phiếu công việc đó. Chu kỳ do chủ trại nhập theo khuyến cáo của nhà sản xuất hoặc người nuôi.',
          )}
        </Text>
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Bảo trì')} onBack={goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {renderBody()}
      </ScrollView>
      {openPlan && (
        <MaintenancePlanSheet
          plan={openPlan}
          houseName={getHouseName(openPlan.house_id)}
          usage={getUsage(openPlan)}
          onClose={() => setOpenPlan(null)}
          footerAction={
            canComment && openPlan.state !== 'RETIRED'
              ? {
                  label: t('Góp ý'),
                  onPress: () => {
                    commentPlan.reset()
                    setCommentTarget({ plan: openPlan, key: Date.now() })
                    setOpenPlan(null)
                  },
                }
              : undefined
          }
        />
      )}
      {commentTarget && (
        <ReasonSheet
          key={commentTarget.key}
          visible
          title={t('Góp ý kế hoạch bảo trì')}
          description={t('Chủ trại nhận thông báo trong ứng dụng. Góp ý không sửa kế hoạch.')}
          placeholder={t('VD: bơm chạy nhiều mùa khô, nên rút chu kỳ còn 400 giờ')}
          submitLabel={t('Gửi góp ý')}
          isSubmitting={commentPlan.isPending}
          error={commentPlan.error ? getSettingsErrorMessage(commentPlan.error) : null}
          onSubmit={text =>
            commentPlan.mutate(
              { planId: commentTarget.plan._id, text },
              {
                onSuccess: () => {
                  setCommentTarget(null)
                  toast.show(t('Đã gửi góp ý'))
                },
              },
            )
          }
          onClose={() => setCommentTarget(null)}
        />
      )}
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
