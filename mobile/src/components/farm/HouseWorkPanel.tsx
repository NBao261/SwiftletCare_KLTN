import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon, PackageIcon } from 'phosphor-react-native'
import { useQueryClient } from '@tanstack/react-query'
import { HouseYieldRow } from '@/components/farm/HouseYieldRow'
import { ZoneAlertRow } from '@/components/farm/ZoneAlertRow'
import { HealthDayRow } from '@/components/health/HealthDayRow'
import { HomeLinkRow } from '@/components/home/HomeLinkRow'
import { HomeSection } from '@/components/home/HomeSection'
import { MaintenancePlanRow } from '@/components/maintenance/MaintenancePlanRow'
import { RecommendationRow } from '@/components/recommendation/RecommendationRow'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useHouseWorkSummary } from '@/hooks/farm/useHouseWorkSummary'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useInstallationPlans } from '@/hooks/installation/useInstallationPlans'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { House } from '@/types'
import { sortAlerts } from '@/utils/alertList.utils'
import { t } from '@/utils/i18n.utils'
import { getPlanProgress, getPlanStatusLabel, splitPlans } from '@/utils/installationPlan.utils'
import { buildHouseReturnTo } from '@/utils/navigation.utils'
import { canPerform } from '@/utils/permission.utils'

// Số dòng mỗi khối hiện ngay trên màn nhà (như màn nhà của kỹ thuật viên); nhiều hơn thì "Xem tất cả" mở danh sách đầy đủ
const VISIBLE_ROWS = 3
const BLOCK_SKELETON_HEIGHT = 96

interface HouseWorkPanelProps {
  house: House
}

interface WorkBlockProps {
  isLoading: boolean
  isError: boolean
  errorText: string
  onRetry: () => void
  isEmpty: boolean
  emptyText: string
  children: ReactNode
}

// Phần thân một khối: khung xương lúc tải, lỗi kèm Thử lại, câu "Không có…" khi trống, còn lại các dòng
function WorkBlock({ isLoading, isError, errorText, onRetry, isEmpty, emptyText, children }: WorkBlockProps) {
  const palette = usePalette()
  if (isLoading) return <Skeleton width="100%" height={BLOCK_SKELETON_HEIGHT} radius={Radius.lg} />
  if (isError) return <EmptyState message={errorText} actionLabel={t('Thử lại')} onAction={onRetry} />
  if (isEmpty) {
    return (
      <Card>
        <Text variant="small" color={palette.textSecondary}>
          {emptyText}
        </Text>
      </Card>
    )
  }
  return <>{children}</>
}

// Tiêu đề khối kèm số; chưa tải được thì chỉ tên
function titleWithCount(title: string, total: number | undefined): string {
  return total === undefined ? title : `${title} (${total})`
}

// Tab "Việc & cảnh báo" ở màn nhà của chủ trại (user, 05/12/2026): mọi việc của chủ trại ở nhà này, xếp theo mức ưu tiên — sự cố
// đang xảy ra (cảnh báo), quyết định đang chờ (kiểm chứng cảnh báo khi farm chưa có chuyên gia, khuyến nghị), việc cần làm (phiếu
// công việc + tạo phiếu, bảo trì đến hạn), rồi việc ghi nhận (ngày chờ chấm, lần thu nháp chờ xác nhận). Mỗi khối vài dòng, "Xem tất
// cả" mở danh sách đầy đủ
export function HouseWorkPanel({ house }: HouseWorkPanelProps) {
  const palette = usePalette()
  const queryClient = useQueryClient()
  const user = useAuthStore(state => state.user)
  const work = useHouseWorkSummary(house._id, house.farm_id)
  const canCreateWorkOrder = canPerform(user, 'createWorkOrder')
  const canDecideRecommendation = canPerform(user, 'decideRecommendation')
  // Kế hoạch lắp đặt chưa xong của nhà (FARM-FR-016…021): khối đầu tab. Nhà chưa có kế hoạch đang mở mà cũng chưa có thiết bị nào
  // (nhà mới) thì khối mời lập kế hoạch, mở thẳng form; nhà đã có thiết bị mà không có kế hoạch thì không hiện khối
  const canManageInstallation = canPerform(user, 'manageInstallationPlan')
  const plansQuery = useInstallationPlans(canManageInstallation ? house._id : '')
  const openPlan = splitPlans(plansQuery.data ?? []).open
  const planProgress = openPlan ? getPlanProgress(openPlan) : null
  const { zoneById, isLoading: isZonesLoading } = useZoneDirectory()
  const houseZoneIds = [...zoneById.values()].filter(zone => zone.house_id === house._id).map(zone => zone._id)
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const hasNoDevice =
    sensorNodesQuery.isSuccess &&
    cameraNodesQuery.isSuccess &&
    !sensorNodesQuery.data.data.some(node => zoneById.get(node.zone_id)?.house_id === house._id) &&
    !cameraNodesQuery.data.data.some(camera => camera.house_id === house._id)
  const isNewHouse = canManageInstallation && plansQuery.isSuccess && !openPlan && hasNoDevice

  const openAllAlerts = () =>
    router.navigate({
      pathname: '/(tabs)/alerts',
      params: { houseId: house._id, zoneId: '', returnTo: buildHouseReturnTo(house._id) },
    })
  // "Xem tất cả" mở danh sách lọc sẵn đúng nhà này, khớp số trên tiêu đề khối (review PR, 07/12/2026)
  const houseScope = { farmId: house.farm_id, houseId: house._id }
  const openRecommendations = () => router.push({ pathname: '/recommendations', params: houseScope })
  const retryAlerts = () => queryClient.invalidateQueries({ queryKey: ['alerts'] })

  // Hai khối cảnh báo chỉ là một dòng tổng, màu theo mức cao nhất (user, 05/12/2026): chạm mở danh sách cảnh báo, không liệt kê từng cái
  const highestAlert = sortAlerts(work.houseAlerts?.alerts ?? [])[0]
  const highestVerdictAlert = sortAlerts(work.verdictsQuery.data?.alerts ?? [])[0]
  const recommendations = work.recommendations.slice(0, VISIBLE_ROWS)
  const workOrders = work.workOrders.slice(0, VISIBLE_ROWS)
  const plans = (work.maintenanceQuery.data ?? []).slice(0, VISIBLE_ROWS)
  const pendingDays = work.pendingDays.slice(0, VISIBLE_ROWS)
  const draftCount = work.totals.draftHarvests ?? 0

  return (
    <View style={styles.panel}>
      {/* 0. Lắp đặt đang dở: trạng thái kế hoạch và số máy đã nhận, chạm mở trang kế hoạch */}
      {openPlan && planProgress && (
        <HomeSection title={t('Lắp đặt')}>
          <Card style={styles.installationCard}>
            <HomeLinkRow
              icon={PackageIcon}
              title={getPlanStatusLabel(openPlan.status)}
              summary={t('Đã nhận {received}/{total} thiết bị · {commissioned} đang vận hành', planProgress)}
              onPress={() => router.push({ pathname: '/installation/[houseId]', params: { houseId: house._id } })}
              accessibilityHint={t('Mở kế hoạch lắp đặt của nhà')}
            />
          </Card>
        </HomeSection>
      )}
      {isNewHouse && (
        <HomeSection title={t('Lắp đặt')}>
          <Card style={styles.installationCard}>
            <HomeLinkRow
              icon={PackageIcon}
              title={t('Nhà chưa có thiết bị')}
              summary={t('Lập kế hoạch lắp đặt: số bộ điều khiển cho từng Zone và camera đếm chim')}
              onPress={() => router.push({ pathname: '/installation/[houseId]', params: { houseId: house._id, create: '1' } })}
              accessibilityHint={t('Mở form lập kế hoạch lắp đặt của nhà')}
            />
          </Card>
        </HomeSection>
      )}
      {/* 1. Sự cố đang xảy ra: một dòng tổng số cảnh báo của nhà, chạm mở tab Cảnh báo lọc sẵn nhà này */}
      <HomeSection title={t('Cảnh báo chưa xử lý')}>
        <WorkBlock
          isLoading={work.alertsQuery.isLoading}
          isError={!work.alertsQuery.isLoading && !work.houseAlerts}
          errorText={t('Không tải được cảnh báo')}
          onRetry={retryAlerts}
          isEmpty={!highestAlert}
          emptyText={t('Không có cảnh báo chưa xử lý ở nhà này')}
        >
          {highestAlert && (
            // Nền cam loang như dòng cảnh báo ở màn nhà kỹ thuật viên và chuyên gia (user, 05/12/2026)
            <ZoneAlertRow count={work.totals.alerts ?? 0} severity={highestAlert.severity} onPress={openAllAlerts} isGradient />
          )}
        </WorkBlock>
      </HomeSection>

      {/* 2. Quyết định đang chờ: kiểm chứng cảnh báo suy luận (farm chưa có chuyên gia, BR-22), khuyến nghị */}
      {work.canSetVerdict && (
        <HomeSection title={t('Cảnh báo chờ kiểm chứng')}>
          <WorkBlock
            isLoading={work.verdictsQuery.isLoading}
            isError={work.verdictsQuery.isError}
            errorText={t('Không tải được cảnh báo')}
            onRetry={() => work.verdictsQuery.refetch()}
            isEmpty={!highestVerdictAlert}
            emptyText={t('Không có cảnh báo chờ kiểm chứng ở nhà này')}
          >
            {highestVerdictAlert && (
              <ZoneAlertRow
                count={work.totals.verdicts ?? 0}
                label={t('{count} cảnh báo chờ kiểm chứng', { count: work.totals.verdicts ?? 0 })}
                severity={highestVerdictAlert.severity}
                onPress={() => router.push({ pathname: '/alert-verdicts', params: houseScope })}
              />
            )}
          </WorkBlock>
        </HomeSection>
      )}
      <HomeSection
        title={titleWithCount(t('Khuyến nghị chờ quyết định'), work.totals.recommendations)}
        actionLabel={(work.totals.recommendations ?? 0) > VISIBLE_ROWS ? t('Xem tất cả') : undefined}
        onAction={openRecommendations}
        hasChevron
      >
        <WorkBlock
          isLoading={work.recommendationsQuery.isLoading}
          isError={work.recommendationsQuery.isError}
          errorText={t('Không tải được khuyến nghị')}
          onRetry={() => work.recommendationsQuery.refetch()}
          isEmpty={work.totals.recommendations === 0}
          emptyText={t('Không có khuyến nghị chờ quyết định ở nhà này')}
        >
          <Card>
            {recommendations.map((recommendation, index) => (
              <RecommendationRow
                key={recommendation._id}
                recommendation={recommendation}
                houseName={house.name}
                hasDivider={index < recommendations.length - 1}
                canDecide={canDecideRecommendation}
                // Mở thẳng khuyến nghị này để chấp nhận / từ chối (user, 05/12/2026)
                onPress={() =>
                  router.push({
                    pathname: '/recommendations',
                    params: { farmId: house.farm_id, houseId: house._id, recommendationId: recommendation._id },
                  })
                }
              />
            ))}
          </Card>
        </WorkBlock>
      </HomeSection>

      {/* 3. Việc cần làm: phiếu công việc (+ tạo phiếu cho nhà này), bảo trì đến hạn */}
      <HomeSection
        title={titleWithCount(t('Phiếu công việc đang mở'), work.totals.workOrders)}
        actionLabel={(work.totals.workOrders ?? 0) > VISIBLE_ROWS ? t('Xem tất cả') : undefined}
        onAction={() => router.push({ pathname: '/work-orders', params: houseScope })}
        hasChevron
      >
        <WorkBlock
          isLoading={work.workOrdersQuery.isLoading}
          isError={work.workOrdersQuery.isError}
          errorText={t('Không tải được phiếu công việc')}
          onRetry={() => work.workOrdersQuery.refetch()}
          isEmpty={work.totals.workOrders === 0}
          emptyText={t('Không có phiếu nào đang mở ở nhà này')}
        >
          <Card>
            {workOrders.map((workOrder, index) => (
              <WorkOrderRow
                key={workOrder._id}
                workOrder={workOrder}
                houseName={house.name}
                hasDivider={index < workOrders.length - 1}
                onPress={() => router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId: workOrder._id } })}
              />
            ))}
          </Card>
        </WorkBlock>
        {canCreateWorkOrder && (
          <Button
            variant="outline"
            size="sm"
            label={t('Tạo phiếu công việc')}
            onPress={() => router.push({ pathname: '/work-orders', params: { create: '1', houseId: house._id } })}
          />
        )}
      </HomeSection>
      <HomeSection
        title={titleWithCount(t('Bảo trì đến hạn'), work.totals.maintenance)}
        actionLabel={(work.totals.maintenance ?? 0) > VISIBLE_ROWS ? t('Xem tất cả') : undefined}
        onAction={() => router.push({ pathname: '/maintenance', params: houseScope })}
        hasChevron
      >
        <WorkBlock
          isLoading={work.maintenanceQuery.isLoading}
          isError={work.maintenanceQuery.isError}
          errorText={t('Không tải được kế hoạch bảo trì')}
          onRetry={() => work.maintenanceQuery.refetch()}
          isEmpty={work.totals.maintenance === 0}
          emptyText={t('Không có kế hoạch bảo trì đến hạn ở nhà này')}
        >
          <Card>
            {plans.map((plan, index) => (
              <MaintenancePlanRow
                key={plan._id}
                plan={plan}
                houseName={house.name}
                usage={null}
                hasDivider={index < plans.length - 1}
                // Mở thẳng kế hoạch này trên màn Bảo trì, lọc sẵn nhà (user, 05/12/2026)
                onPress={() =>
                  router.push({
                    pathname: '/maintenance',
                    params: { farmId: house.farm_id, houseId: house._id, planId: plan._id },
                  })
                }
              />
            ))}
          </Card>
        </WorkBlock>
      </HomeSection>

      {/* 4. Việc ghi nhận: chấm ngày (BR-31), xác nhận lần thu nháp của kỹ thuật viên (HARVEST-FR-006) */}
      {work.canRate && (
        <HomeSection
          title={titleWithCount(t('Ngày chờ đánh giá'), work.totals.pendingDays)}
          actionLabel={(work.totals.pendingDays ?? 0) > VISIBLE_ROWS ? t('Xem tất cả') : undefined}
          onAction={() => router.push('/pending-tasks')}
          hasChevron
        >
          <WorkBlock
            isLoading={work.pendingDaysQuery.isLoading}
            isError={work.pendingDaysQuery.isError}
            errorText={t('Không tải được ngày chờ đánh giá')}
            onRetry={() => queryClient.invalidateQueries({ queryKey: ['health-days', 'pending'] })}
            isEmpty={work.totals.pendingDays === 0}
            emptyText={t('Không có ngày nào chờ bạn đánh giá ở nhà này')}
          >
            <Card>
              {pendingDays.map((day, index) => (
                <HealthDayRow
                  key={day._id}
                  day={day}
                  hasDivider={index < pendingDays.length - 1}
                  onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day._id } })}
                />
              ))}
            </Card>
          </WorkBlock>
        </HomeSection>
      )}
      {work.canConfirmHarvest && (
        <HomeSection title={titleWithCount(t('Lần thu chờ xác nhận'), work.totals.draftHarvests)}>
          <WorkBlock
            isLoading={work.isHarvestLoading}
            isError={work.isHarvestError}
            errorText={t('Không tải được thu hoạch')}
            onRetry={() => queryClient.invalidateQueries({ queryKey: ['harvests'] })}
            isEmpty={draftCount === 0}
            emptyText={t('Không có lần thu nào chờ bạn xác nhận ở nhà này')}
          >
            <Card
              style={styles.linkCard}
              onPress={() => router.push({ pathname: '/harvests', params: { houseId: house._id } })}
              accessibilityHint={t('Mở màn thu hoạch')}
            >
              <Text variant="body" weight="semiBold" color={palette.alert} style={styles.flex}>
                {t('{count} lô thu hoạch kỹ thuật viên ghi đang chờ bạn xác nhận', { count: draftCount })}
              </Text>
              <CaretRightIcon size={16} color={palette.textSecondary} />
            </Card>
          </WorkBlock>
        </HomeSection>
      )}
      {/* Sản lượng tháng này của nhà, chạm mở các lần thu (HARVEST-FR-001) */}
      {!isZonesLoading && <HouseYieldRow farmId={house.farm_id} houseId={house._id} zoneIds={houseZoneIds} />}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.xl },
  linkCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  installationCard: { padding: 0, overflow: 'hidden' },
  flex: { flex: 1 },
})
