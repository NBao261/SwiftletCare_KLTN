import { useState } from 'react'
import { Alert as NativeAlert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect } from 'expo-router'
import { ChatCircleTextIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from 'phosphor-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { ExpertMaintenanceScreen } from '@/components/maintenance/ExpertMaintenanceScreen'
import { TechnicianWorkScreen } from '@/components/work-order/TechnicianWorkScreen'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { ActionMenuSheet, type MenuAction } from '@/components/farm/ActionMenuSheet'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { MaintenancePlanFormSheet } from '@/components/maintenance/MaintenancePlanFormSheet'
import { MaintenancePlanRow } from '@/components/maintenance/MaintenancePlanRow'
import { MaintenancePlanSheet } from '@/components/maintenance/MaintenancePlanSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useCommentMaintenancePlan } from '@/hooks/maintenance/useCommentMaintenancePlan'
import { useDueMaintenance } from '@/hooks/maintenance/useDueMaintenance'
import { useMaintenancePlanContext } from '@/hooks/maintenance/useMaintenancePlanContext'
import { useMaintenancePlans } from '@/hooks/maintenance/useMaintenancePlans'
import { useRetireMaintenancePlan } from '@/hooks/maintenance/useRetireMaintenancePlan'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { MaintenancePlan } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getMaintenanceEquipmentLabel } from '@/utils/label.utils'
import { MAINTENANCE_TABS, getMaintenanceTabState, type MaintenanceTab } from '@/utils/maintenance.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 88

// Tên tab, cùng web
const TAB_LABELS: Record<MaintenanceTab, string> = {
  due: 'Cần bảo trì',
  SCHEDULED: 'Đã lên lịch',
  active: 'Tất cả kế hoạch',
  RETIRED: 'Đã xoá',
}

// Bảng đang mở trên màn: chi tiết, form tạo / sửa, bảng ⋯, góp ý
type OpenSheet =
  | { kind: 'detail'; plan: MaintenancePlan }
  | { kind: 'form'; plan: MaintenancePlan | null; key: number }
  | { kind: 'menu'; plan: MaintenancePlan }
  | { kind: 'comment'; plan: MaintenancePlan; key: number }

/** Bảo trì định kỳ (OPS-FR-005…008, G-22), như trang Bảo trì định kỳ của web: hàng lọc Trang trại ▾ · Nhà ▾ (có Tất cả nhà), tab Cần
 * bảo trì (kèm số) · Đã lên lịch · Tất cả kế hoạch · Đã xoá. Chủ trại tạo kế hoạch cho nhà đang lọc (nút + ẩn khi xem tất cả nhà),
 * sửa, xoá ở nút ⋯; chuyên gia góp ý; kỹ thuật viên chỉ xem, làm checklist trong phiếu công việc phòng ngừa. Màn riêng ở stack gốc */
function MaintenanceOperationsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const user = useAuthStore(state => state.user)
  const canView = canPerform(user, 'viewMaintenance')
  const canManage = canPerform(user, 'manageMaintenancePlans')
  const canComment = canPerform(user, 'commentMaintenancePlan')
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const { rememberFarm } = useRememberFarmChoice()
  const houses = useOrderedHouses(farm?._id ?? '').houses
  // Nhà đang lọc; null là tất cả nhà của trang trại (như web)
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  // Trang trại chỉ có một nhà thì "tất cả nhà" chính là nhà đó: chọn luôn để nút + tạo kế hoạch hiện ngay
  const house = houses.find(item => item._id === pickedHouseId) ?? (houses.length === 1 ? houses[0] : null)
  const [tab, setTab] = useState<MaintenanceTab>('due')
  const [sheet, setSheet] = useState<OpenSheet | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const scope = house ? { houseId: house._id } : farm ? { farmId: farm._id } : {}
  const hasScope = canView && Boolean(farm)
  const dueQuery = useDueMaintenance(hasScope, scope)
  const plansQuery = useMaintenancePlans(
    { ...scope, state: tab === 'due' ? undefined : getMaintenanceTabState(tab) },
    hasScope && tab !== 'due',
  )
  const retirePlan = useRetireMaintenancePlan()
  const commentPlan = useCommentMaintenancePlan()
  const { getHouseName, getUsage } = useMaintenancePlanContext()
  const plans = tab === 'due' ? (dueQuery.data ?? []) : (plansQuery.data?.pages.flatMap(page => page.data) ?? [])
  const activeQuery = tab === 'due' ? dueQuery : plansQuery

  if (!canView) return <Redirect href="/(tabs)/home" />

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  // Xoá không hoàn tác: hỏi lại, nêu rõ kế hoạch và nhà
  const confirmRetire = (plan: MaintenancePlan) =>
    NativeAlert.alert(
      t('Xoá kế hoạch bảo trì'),
      `${getMaintenanceEquipmentLabel(plan.equipment)} · ${getHouseName(plan)}\n${t(
        'Kế hoạch sẽ không đến hạn nữa. Lịch sử bảo trì được giữ lại. Phiếu công việc phòng ngừa chưa báo xong bị huỷ; phiếu đã báo xong vẫn chờ bạn duyệt.',
      )}`,
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Xoá kế hoạch'),
          style: 'destructive',
          onPress: () =>
            retirePlan.mutate(plan._id, {
              onSuccess: () => toast.show(t('Đã xoá kế hoạch bảo trì')),
              onError: error => NativeAlert.alert(t('Không xoá được'), getSettingsErrorMessage(error)),
            }),
        },
      ],
    )

  const openForm = (plan: MaintenancePlan | null) => setSheet(current => ({ kind: 'form', plan, key: (current?.kind === 'form' ? current.key : 0) + 1 }))
  const openComment = (plan: MaintenancePlan) => {
    commentPlan.reset()
    setSheet(current => ({ kind: 'comment', plan, key: (current?.kind === 'comment' ? current.key : 0) + 1 }))
  }

  // Thao tác ngoài "Xem", như menu ⋯ của web: sửa, xoá (chủ trại), góp ý (chuyên gia); kế hoạch đã xoá thì không còn
  const getMenuActions = (plan: MaintenancePlan): MenuAction[] => {
    if (plan.state === 'RETIRED') return []
    const actions: MenuAction[] = []
    if (canManage) {
      actions.push({ icon: PencilSimpleIcon, label: t('Sửa kế hoạch'), caption: t('Chu kỳ, danh sách kiểm, nguồn, ghi chú'), onPress: () => openForm(plan) })
      actions.push({ icon: TrashIcon, label: t('Xoá kế hoạch'), caption: t('Kế hoạch không đến hạn nữa'), onPress: () => confirmRetire(plan) })
    }
    if (canComment) {
      actions.push({ icon: ChatCircleTextIcon, label: t('Góp ý'), caption: t('Chủ trại nhận thông báo trong ứng dụng'), onPress: () => openComment(plan) })
    }
    return actions
  }

  const emptyTitle = tab === 'due' ? t('Không có kế hoạch nào đến hạn') : t('Chưa có kế hoạch bảo trì')
  const emptyHint =
    tab === 'due'
      ? t('Kế hoạch hiện ở đây khi đến số giờ chạy, số lần bật tắt hoặc ngày đã đặt.')
      : t('Tạo kế hoạch cho từng nhà: hệ thống báo đến hạn và giao phiếu công việc cho kỹ thuật viên.')
  const helpText =
    tab === 'due'
      ? t('Kế hoạch đã đến hạn hoặc quá hạn. Hệ thống đã tạo phiếu công việc phòng ngừa cho kỹ thuật viên của nhà.')
      : canManage
        ? t('Chu kỳ bảo trì của bơm, quạt, cảm biến và béc phun theo từng nhà. Bạn nhập chu kỳ theo khuyến cáo của nhà sản xuất hoặc kinh nghiệm nuôi.')
        : canComment
          ? t('Chu kỳ bảo trì do chủ trại đặt. Bạn góp ý chu kỳ hoặc danh sách kiểm; chủ trại quyết định sửa.')
          : t('Chu kỳ bảo trì do chủ trại đặt cho các nhà bạn được giao. Đến hạn, hệ thống mở phiếu công việc phòng ngừa ở màn Phiếu công việc.')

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
          message={tab === 'due' ? t('Không tải được kế hoạch đến hạn') : t('Không tải được kế hoạch bảo trì')}
          actionLabel={t('Thử lại')}
          onAction={() => activeQuery.refetch()}
        />
      )
    }
    if (plans.length === 0) {
      return (
        <View style={styles.empty}>
          <Text variant="body" weight="semiBold">
            {emptyTitle}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {emptyHint}
          </Text>
        </View>
      )
    }
    return plans.map((plan, index) => {
      const menuActions = getMenuActions(plan)
      return (
        <MaintenancePlanRow
          key={plan._id}
          plan={plan}
          houseName={getHouseName(plan)}
          usage={getUsage(plan)}
          hasDivider={index < plans.length - 1}
          onPress={() => setSheet({ kind: 'detail', plan })}
          onOpenMenu={menuActions.length > 0 ? () => setSheet({ kind: 'menu', plan }) : undefined}
        />
      )
    })
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 2} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!farm) {
      return (
        <EmptyState
          message={canPerform(user, 'limitedToAssignedHouses') ? t('Bạn chưa được giao nhà nào') : t('Bạn chưa có trang trại nào')}
        />
      )
    }
    const dueCount = dueQuery.data?.length ?? 0
    return (
      <>
        <FarmHouseFilterBar
          farms={farmQuery.farms}
          farm={farm}
          onSelectFarm={farmId => {
            setPickedHouseId(null)
            rememberFarm(farmId)
          }}
          houses={houses}
          house={house}
          onSelectHouse={setPickedHouseId}
          allHouses={{ label: t('Tất cả nhà'), onSelect: () => setPickedHouseId(null) }}
        />
        <Card>
          <ChoiceChips
            placement="card"
            options={MAINTENANCE_TABS.map(id => ({
              id,
              label: id === 'due' && dueCount > 0 ? `${t(TAB_LABELS[id])} (${dueCount})` : t(TAB_LABELS[id]),
            }))}
            selectedId={tab}
            onSelect={setTab}
            accessibilityLabel={t('Lọc kế hoạch bảo trì')}
          />
          {/* Như web: tạo kế hoạch cần một nhà, đang xem tất cả nhà thì nhắc chọn nhà (nút + ở tiêu đề hiện khi đã chọn) */}
          {canManage && !house && (
            <Text variant="small" color={palette.textSecondary}>
              {t('Chọn một nhà ở hàng lọc để tạo kế hoạch')}
            </Text>
          )}
          <View style={[styles.list, { borderTopColor: palette.divider }]}>{renderList()}</View>
        </Card>
        {tab !== 'due' && plansQuery.hasNextPage && (
          <Button
            variant="link"
            label={t('Xem thêm')}
            onPress={() => plansQuery.fetchNextPage()}
            loading={plansQuery.isFetchingNextPage}
            style={styles.more}
          />
        )}
        <Text variant="small" color={palette.textSecondary}>
          {helpText}
        </Text>
      </>
    )
  }

  const menuPlan = sheet?.kind === 'menu' ? sheet.plan : null

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        title={t('Bảo trì định kỳ')}
        onBack={goBack}
        right={
          // Như web, kế hoạch tạo cho nhà đang lọc: đang xem "Tất cả nhà" thì ẩn nút
          canManage && house ? (
            <IconButton icon={PlusIcon} label={t('Tạo kế hoạch cho {house}', { house: house.name })} onPress={() => openForm(null)} />
          ) : undefined
        }
      />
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
      {sheet?.kind === 'detail' && (
        <MaintenancePlanSheet
          plan={sheet.plan}
          houseName={getHouseName(sheet.plan)}
          usage={getUsage(sheet.plan)}
          onClose={() => setSheet(null)}
          footerAction={
            sheet.plan.state === 'RETIRED'
              ? undefined
              : canManage
                ? { label: t('Sửa kế hoạch'), onPress: () => openForm(sheet.plan) }
                : canComment
                  ? { label: t('Góp ý'), onPress: () => openComment(sheet.plan) }
                  : undefined
          }
        />
      )}
      {sheet?.kind === 'form' && (house || sheet.plan) && (
        <MaintenancePlanFormSheet
          key={sheet.key}
          // Tạo dùng nhà đang lọc, sửa dùng nhà của kế hoạch
          house={
            sheet.plan
              ? { id: sheet.plan.house_id, name: getHouseName(sheet.plan) }
              : { id: house?._id ?? '', name: house?.name ?? '' }
          }
          plan={sheet.plan}
          onSaved={message => {
            setSheet(null)
            toast.show(message)
          }}
          onClose={() => setSheet(null)}
        />
      )}
      <ActionMenuSheet
        visible={menuPlan !== null}
        title={menuPlan ? `${getMaintenanceEquipmentLabel(menuPlan.equipment)} · ${getHouseName(menuPlan)}` : ''}
        actions={menuPlan ? getMenuActions(menuPlan) : []}
        onClose={() => setSheet(current => (current?.kind === 'menu' ? null : current))}
      />
      {sheet?.kind === 'comment' && (
        <ReasonSheet
          key={sheet.key}
          visible
          title={t('Góp ý kế hoạch bảo trì')}
          description={t('Chủ trại nhận thông báo trong ứng dụng. Góp ý không sửa kế hoạch.')}
          placeholder={t('VD: bơm chạy nhiều mùa khô, nên rút chu kỳ còn 400 giờ')}
          submitLabel={t('Gửi góp ý')}
          isSubmitting={commentPlan.isPending}
          error={commentPlan.error ? getSettingsErrorMessage(commentPlan.error) : null}
          onSubmit={text =>
            commentPlan.mutate(
              { planId: sheet.plan._id, text },
              {
                onSuccess: () => {
                  setSheet(null)
                  toast.show(t('Đã gửi góp ý'))
                },
              },
            )
          }
          onClose={() => setSheet(null)}
        />
      )}
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  list: { borderTopWidth: BorderWidth.hairline },
  empty: { gap: Spacing.xs, paddingVertical: Spacing.lg },
  more: { alignSelf: 'center' },
})

/** Chuyên gia mở màn riêng theo nghiệp vụ của mình (ExpertMaintenanceScreen); chủ trại và kỹ thuật viên mở màn trên */
export default function MaintenanceScreen() {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'viewExpertQueue')) return <ExpertMaintenanceScreen />
  // Kỹ thuật viên: màn Công việc của mình mở sẵn phần bảo trì định kỳ (có nút ‹)
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianWorkScreen isStacked defaultSection="maintenance" />
  return <MaintenanceOperationsScreen />
}
