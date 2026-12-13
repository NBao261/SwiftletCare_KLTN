import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { DotsThreeVerticalIcon, WarningIcon } from 'phosphor-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatRow } from '@/components/analytics/StatRow'
import { AppHeader } from '@/components/layout/AppHeader'
import { ChecklistSection } from '@/components/work-order/ChecklistSection'
import { TechnicianWorkOrderDetail } from '@/components/work-order/TechnicianWorkOrderDetail'
import { WorkOrderActionSheets } from '@/components/work-order/WorkOrderActionSheets'
import { WorkOrderOutcomeCard } from '@/components/work-order/WorkOrderOutcomeCard'
import { WorkOrderReplacementCard } from '@/components/work-order/WorkOrderReplacementCard'
import { WorkOrderStatusLabel } from '@/components/work-order/WorkOrderStatusLabel'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useInstallationPlans } from '@/hooks/installation/useInstallationPlans'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePushOrBack } from '@/hooks/navigation/usePushOrBack'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useWorkOrderActionFlow } from '@/hooks/work-order/useWorkOrderActionFlow'
import { useWorkOrderActor } from '@/hooks/work-order/useWorkOrderActor'
import { useWorkOrderDetail } from '@/hooks/work-order/useWorkOrderDetail'
import { useAuthStore } from '@/stores/authStore'
import type { WorkOrder } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import {
  getAlertTypeLabel,
  getSiteCauseLabel,
  getWorkOrderOriginLabel,
  getWorkOrderResultLabel,
  getWorkOrderStatusLabel,
} from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { getInstallationDeviceId } from '@/utils/installationPlan.utils'
import { getChecklistProgress } from '@/utils/maintenance.utils'
import { buildWorkOrderReturnTo } from '@/utils/navigation.utils'
import {
  getDeviceLeftLabel,
  getWorkOrderActions,
  getWorkOrderMilestones,
  getWorkOrderPersonNames,
  getWorkOrderTitle,
  hasChecklist,
  isApprovalUnverified,
  needsDeviceRegistration,
  type WorkOrderAction,
} from '@/utils/workOrder.utils'
import { t } from '@/utils/i18n.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'

const DETAIL_SKELETON_HEIGHT = 240
const PHOTO_SIZE = 96

// Nút ở thanh dưới, như khung chi tiết của web: việc chính; chờ duyệt thì "Mở lại" đứng cạnh "Duyệt và đóng". Còn lại ở nút ⋮
const BAR_ACTIONS: readonly WorkOrderAction[] = ['reopen', 'start', 'done', 'approve']

/** Chi tiết một Work Order (OPS-FR-001…004, ALERT-FR-018), như khung chi tiết của web: việc, trạng thái, mô tả; nhà, nguồn, cảnh báo,
 * người làm, người tạo, các mốc; checklist của phiếu phòng ngừa (G-22); kết quả tại nhà (nguyên nhân, kết quả, việc đã làm, ảnh;
 * phiếu huỷ thì lý do huỷ); diễn biến từ cũ đến mới kèm người làm. Thanh dưới có việc chính theo trạng thái và người xem, cùng web
 * (getWorkOrderActions); giao lại, huỷ ở nút ⋮. Tham số action=done (từ nút "Báo xong" của danh sách) mở sẵn bảng báo xong */
// Chi tiết phiếu công việc: kỹ thuật viên có màn riêng (bước tiếp theo, Bắt đầu / Báo xong), chủ trại và chuyên gia dùng màn bên dưới
export default function WorkOrderDetailRoute() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewTechnicianWork') ? <TechnicianWorkOrderDetail /> : <WorkOrderDetailScreen />
}

function WorkOrderDetailScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const pushOrBack = usePushOrBack()
  const toast = useToastMessage()
  const { workOrderId = '', action: linkedAction } = useLocalSearchParams<{ workOrderId?: string; action?: string }>()
  const user = useAuthStore(state => state.user)
  const actor = useWorkOrderActor()
  const detailQuery = useWorkOrderDetail(workOrderId)
  const { houseById } = useZoneDirectory()
  const [isRefreshing, setRefreshing] = useState(false)
  const flow = useWorkOrderActionFlow(toast.show)
  const workOrder = detailQuery.data ?? null
  // Tên người trong diễn biến từ thành viên farm; kỹ thuật viên không đọc được farm (backend 403) nên chỉ có tên của chính phiếu
  const farmQuery = useFarmDetail(workOrder && actor !== 'technician' ? workOrder.farm_id : '')
  // Phiếu lắp đặt: mã trên nhãn của máy phải lắp nằm ở dòng kế hoạch, điền sẵn vào bảng thêm thiết bị. Người chỉ xem (chuyên gia)
  // không thiết lập thiết bị và không đọc được kế hoạch (backend 403) nên không tải
  const plansQuery = useInstallationPlans(workOrder?.kind === 'INSTALLATION' && actor !== 'reader' ? workOrder.house_id : '')
  const installationDeviceId = workOrder ? getInstallationDeviceId(plansQuery.data ?? [], workOrder) : ''
  const actions = workOrder ? getWorkOrderActions(workOrder, actor) : []
  // Phiếu phòng ngừa chỉ báo xong khi mọi mục checklist đã có kết quả (BR-41, backend 422 nếu thiếu)
  const checklistProgress = getChecklistProgress(workOrder?.checklist)
  const canReportDone = actions.includes('done') && checklistProgress.isComplete
  // Mở bảng báo xong một lần cho link action=done, khi phiếu đã tải và còn báo xong được
  const [handledLinkFor, setHandledLinkFor] = useState<string | null>(null)
  if (workOrder && linkedAction === 'done' && handledLinkFor !== workOrder._id) {
    setHandledLinkFor(workOrder._id)
    if (canReportDone) flow.request('done', workOrder)
  }

  if (!canPerform(user, 'viewWorkOrders')) return <Redirect href="/(tabs)/home" />

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await detailQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const renderRecord = (item: WorkOrder) => {
    if (item.status === 'CANCELLED') {
      return <StatRow label={t('Lý do huỷ')} value={item.cancel_reason ? translateNotificationText(item.cancel_reason) : '_'} />
    }
    if (!item.done_at && !item.result) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Kỹ thuật viên chưa báo xong.')}
        </Text>
      )
    }
    return (
      <>
        {/* Lắp đặt không có nguyên nhân hỏng; kết quả chỉ có khi đã duyệt, như web */}
        {item.kind === 'INSTALLATION' ? (
          item.result && <StatRow label={t('Kết quả')} value={t('Đã lắp đặt')} />
        ) : (
          <>
            <StatRow label={t('Nguyên nhân')} value={item.cause ? getSiteCauseLabel(item.cause) : '_'} />
            <StatRow label={t('Kết quả')} value={item.result ? getWorkOrderResultLabel(item.result) : '_'} />
          </>
        )}
        {item.work_note ? (
          <View style={styles.note}>
            <Text variant="small" color={palette.textSecondary}>
              {t('Việc đã làm')}
            </Text>
            <Text variant="small">{item.work_note}</Text>
          </View>
        ) : null}
        {(item.photo_urls?.length ?? 0) > 0 && (
          <View style={styles.photos}>
            {item.photo_urls?.map((url, index) => (
              <Image
                key={url}
                source={{ uri: url }}
                style={[styles.photo, { backgroundColor: palette.surfaceStrong }]}
                contentFit="cover"
                accessibilityLabel={t('Ảnh {n}', { n: index + 1 })}
              />
            ))}
          </View>
        )}
      </>
    )
  }

  const renderHistory = (item: WorkOrder) => {
    const personNames = getWorkOrderPersonNames(item, farmQuery.data?.data.members ?? [])
    // Cũ trước, như web
    return (item.history ?? []).map((entry, index) => {
      // Trạng thái không đổi là một lần giao lại; ghi chú chỉ hiện khi do người bấm, không hiện câu hệ thống
      const isReassign = entry.from === entry.to
      const note = entry.by && !isReassign ? entry.note : null
      const who = entry.by ? (personNames.get(entry.by) ?? '_') : t('Hệ thống')
      return (
        <View
          key={`${entry.at}-${entry.to}-${index}`}
          style={[styles.historyRow, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
        >
          <Text variant="small" weight="semiBold">
            {isReassign ? t('Giao lại') : getWorkOrderStatusLabel(entry.to)}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {`${formatDateTime(entry.at)} · ${who}`}
          </Text>
          {note ? (
            <Text variant="small" color={palette.textSecondary}>
              {t('Ghi chú: {note}', { note: translateNotificationText(note) })}
            </Text>
          ) : null}
        </View>
      )
    })
  }

  // Phiếu lắp đặt (FARM-FR-019): thiết bị đã đăng ký chưa, nút mở bảng thêm thiết bị ở Cài đặt nhà; đang kiểm tra vận hành thì các
  // điều còn thiếu hệ thống báo (commission_check), như khối Thiết bị của web
  const renderInstallationDevice = (item: WorkOrder) => {
    const canSetUp =
      needsDeviceRegistration(item) && actor !== 'reader' && (item.status === 'OPEN' || item.status === 'IN_PROGRESS')
    const missing = item.commission_check?.missing ?? []
    // Cài đặt nhà nằm trong tab, phiếu ở stack gốc: returnTo để ‹ gỡ bộ tab vừa mở và về đúng phiếu này, không về Trang chủ
    const openSetup = () =>
      router.push({
        pathname: '/(tabs)/farms/[houseId]/settings',
        params: {
          houseId: item.house_id,
          zoneId: item.zone_id ?? '',
          setup: item.zone_id ? 'controller' : 'camera',
          deviceId: installationDeviceId,
          returnTo: buildWorkOrderReturnTo(item._id),
        },
      })
    return (
      <Card style={styles.gap}>
        <Text variant="body" weight="semiBold">
          {t('Thiết bị')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {item.node_id
            ? t('Đã thiết lập thiết bị cho phiếu này.')
            : t('Chưa thiết lập thiết bị. Thiết lập thiết bị trước khi báo xong.')}
        </Text>
        {canSetUp && <Button variant="outline" size="sm" label={t('Thiết lập thiết bị')} onPress={openSetup} />}
        {item.status === 'VERIFYING' && (
          <View style={[styles.commission, { borderTopColor: palette.divider }]}>
            <Text variant="small" weight="semiBold">
              {t('Kiểm tra vận hành')}
            </Text>
            {item.commission_check && missing.length > 0 && (
              <>
                <Text variant="small" color={palette.textSecondary}>
                  {t('Kiểm lần gần nhất lúc {time}. Còn thiếu:', { time: formatDateTime(item.commission_check.checked_at) })}
                </Text>
                {missing.map(text => (
                  <Text key={text} variant="small">
                    {`• ${translateNotificationText(text)}`}
                  </Text>
                ))}
              </>
            )}
            <Text variant="small" color={palette.textSecondary}>
              {t('Hệ thống kiểm mỗi phút. Hết thiếu thì phiếu chuyển sang Chờ duyệt.')}
            </Text>
          </View>
        )}
      </Card>
    )
  }

  const renderBody = () => {
    if (!workOrder) {
      if (detailQuery.isLoading) return <Skeleton width="100%" height={DETAIL_SKELETON_HEIGHT} radius={Radius.md} />
      return (
        <EmptyState
          message={t('Không tải được phiếu công việc')}
          actionLabel={t('Thử lại')}
          onAction={() => detailQuery.refetch()}
        />
      )
    }
    const houseName = houseById.get(workOrder.house_id)?.name ?? '_'
    return (
      <>
        {/* Chờ duyệt mà dữ liệu chưa xác nhận phục hồi (BR-41): chủ trại kiểm tại nhà trước khi duyệt */}
        {actor === 'owner' && isApprovalUnverified(workOrder) && (
          <Card style={styles.warning}>
            <WarningIcon size={20} color={palette.alert} weight="fill" />
            <Text variant="small" style={styles.flex}>
              {t('Chưa xác minh bằng dữ liệu: kiểm tại nhà trước khi duyệt.')}
            </Text>
          </Card>
        )}
        <View style={styles.titleBlock}>
          <WorkOrderStatusLabel status={workOrder.status} />
          <Text variant="title" weight="semiBold">
            {getWorkOrderTitle(workOrder)}
          </Text>
          {workOrder.description ? (
            <Text variant="body" color={palette.textSecondary}>
              {translateNotificationText(workOrder.description)}
            </Text>
          ) : null}
        </View>

        <Card>
          <StatRow label={t('Nhà yến')} value={houseName} />
          <StatRow label={t('Nguồn')} value={getWorkOrderOriginLabel(workOrder.origin)} />
          {workOrder.alert_type && <StatRow label={t('Cảnh báo')} value={getAlertTypeLabel(workOrder.alert_type)} />}
          <StatRow label={t('Người làm')} value={workOrder.assignee?.full_name ?? t('Chưa giao')} />
          <StatRow label={t('Người tạo')} value={workOrder.opened_by?.full_name ?? t('Hệ thống')} />
          {getWorkOrderMilestones(workOrder).map(item => (
            <StatRow key={item.label} label={item.label} value={formatDateTime(item.time)} />
          ))}
          {workOrder.escalated_at && (
            <StatRow label={t('Đã báo chủ trại lúc')} value={formatDateTime(workOrder.escalated_at)} isWarning />
          )}
        </Card>

        {/* Thiết bị đã rời chỗ: chủ trại kiểm tại nhà yến rồi duyệt hoặc huỷ */}
        {workOrder.device_left && (
          <Card style={styles.gap}>
            <StatRow label={getDeviceLeftLabel(workOrder) ?? ''} value={formatDateTime(workOrder.device_left.at)} isWarning />
            {/* Câu hướng dẫn duyệt / huỷ chỉ cho chủ trại; chuyên gia chỉ đọc phiếu (X4) */}
            {actor === 'owner' && (
              <Text variant="small" color={palette.textSecondary}>
                {t(
                  'Hệ thống không còn tự kiểm phục hồi bằng dữ liệu. Kiểm tại nhà yến rồi duyệt, hoặc huỷ phiếu nếu không cần sửa nữa.',
                )}
              </Text>
            )}
          </Card>
        )}

        {/* Kết cục lần tới nhà và máy thay từ kho (OPS-FR-010, 011) */}
        <WorkOrderOutcomeCard workOrder={workOrder} onMessage={toast.show} />
        <WorkOrderReplacementCard workOrder={workOrder} canAct={actor !== 'reader'} onMessage={toast.show} />

        {workOrder.kind === 'INSTALLATION' && renderInstallationDevice(workOrder)}

        {/* Work Order phòng ngừa (G-22) và lắp đặt: checklist chép từ kế hoạch, ghi từng mục khi đang làm */}
        {hasChecklist(workOrder) && (workOrder.checklist?.length ?? 0) > 0 && (
          <ChecklistSection
            workOrderId={workOrder._id}
            checklist={workOrder.checklist ?? []}
            isEditable={workOrder.status === 'IN_PROGRESS' && actor !== 'reader'}
            onMessage={toast.show}
            isInstallation={workOrder.kind === 'INSTALLATION'}
            isOkOnly={workOrder.kind === 'INSTALLATION' && Boolean(workOrder.node_id)}
          />
        )}

        <Card style={styles.gap}>
          <Text variant="body" weight="semiBold">
            {t('Kết quả tại nhà')}
          </Text>
          {renderRecord(workOrder)}
        </Card>

        {(workOrder.history?.length ?? 0) > 0 && (
          <Card style={styles.gap}>
            <Text variant="body" weight="semiBold">
              {t('Diễn biến')}
            </Text>
            {renderHistory(workOrder)}
          </Card>
        )}

        {/* Phiếu bảo trì chưa đóng không huỷ được: chỉ chủ trại xoá kế hoạch nên chỉ họ thấy lối này, như web */}
        {actor === 'owner' &&
          workOrder.kind === 'PREVENTIVE' &&
          (workOrder.status === 'OPEN' || workOrder.status === 'IN_PROGRESS') && (
            <Text variant="small" color={palette.textSecondary}>
              {t('Phiếu bảo trì không huỷ được. Nếu không cần bảo trì nữa, hãy xoá kế hoạch ở màn Bảo trì.')}
            </Text>
          )}

        {/* Phiếu lắp đặt không huỷ riêng: câu hướng dẫn thay nút huỷ, chỉ cho chủ trại, như web */}
        {actor === 'owner' &&
          workOrder.kind === 'INSTALLATION' &&
          (workOrder.status === 'OPEN' || workOrder.status === 'IN_PROGRESS' || workOrder.status === 'WAITING_PARTS') && (
            <Text variant="small" color={palette.textSecondary}>
              {workOrder.node_id
                ? t(
                    'Phiếu lắp đặt không huỷ riêng được. Thiết bị đã thiết lập mà hỏng thì thay thiết bị ở Cài đặt nhà; không lắp nữa thì huỷ kế hoạch lắp đặt.',
                  )
                : t(
                    'Phiếu lắp đặt không huỷ riêng được. Thiết bị hỏng thì ghi Hỏng ở một mục checklist; không lắp nữa thì huỷ kế hoạch lắp đặt.',
                  )}
            </Text>
          )}

        {workOrder.installation_plan_id && canPerform(user, 'manageInstallationPlan') && (
          <Button
            label={t('Xem kế hoạch lắp đặt')}
            variant="secondary"
            // Trang kế hoạch đúng là màn ngay trước (kế hoạch → phiếu) thì quay lại, không mở chồng thêm một trang kế hoạch
            onPress={() => pushOrBack({ pathname: '/installation/[houseId]', params: { houseId: workOrder.house_id } })}
          />
        )}

        {workOrder.plan_id && (
          <Button label={t('Xem kế hoạch bảo trì')} variant="secondary" onPress={() => router.push('/maintenance')} />
        )}

        {workOrder.alert_id && (
          <Button
            label={t('Xem cảnh báo gốc')}
            variant="secondary"
            // Mở từ chi tiết cảnh báo này thì quay lại cảnh báo, không mở chồng (tránh vòng phiếu ↔ cảnh báo)
            onPress={() => pushOrBack({ pathname: '/alert/[alertId]', params: { alertId: workOrder.alert_id as string } })}
          />
        )}
      </>
    )
  }

  const barActions = actions.filter(action => BAR_ACTIONS.includes(action))
  const menuActions = actions.filter(action => !BAR_ACTIONS.includes(action))

  const renderBarButton = (action: WorkOrderAction, item: WorkOrder) => {
    if (action === 'reopen') {
      return (
        <Button
          key={action}
          label={t('Mở lại')}
          variant="secondary"
          onPress={() => flow.request('reopen', item)}
          disabled={flow.isPending('approve')}
          style={styles.flex}
        />
      )
    }
    if (action === 'done') {
      return (
        <Button
          key={action}
          label={
            checklistProgress.isComplete
              ? t('Báo xong')
              : t('Ghi đủ checklist để báo xong ({done}/{total})', {
                  done: checklistProgress.done,
                  total: checklistProgress.total,
                })
          }
          onPress={() => flow.request('done', item)}
          disabled={!checklistProgress.isComplete}
          style={styles.flex}
        />
      )
    }
    return (
      <Button
        key={action}
        label={action === 'start' ? t('Bắt đầu làm') : t('Duyệt và đóng')}
        onPress={() => flow.request(action, item)}
        loading={flow.isPending(action)}
        style={styles.flex}
      />
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background, paddingBottom: insets.bottom }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          title={t('Chi tiết phiếu công việc')}
          onBack={goBack}
          right={
            workOrder && menuActions.length > 0 ? (
              <IconButton
                icon={DotsThreeVerticalIcon}
                label={t('Thao tác khác')}
                onPress={() => flow.openMenu(workOrder, menuActions)}
              />
            ) : undefined
          }
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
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
        {workOrder && barActions.length > 0 && (
          <View style={[styles.actions, { backgroundColor: palette.background, borderTopColor: palette.divider }]}>
            {barActions.map(action => renderBarButton(action, workOrder))}
          </View>
        )}
      </View>
      <WorkOrderActionSheets flow={flow} />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.xxl * 2} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  titleBlock: { gap: Spacing.sm, alignItems: 'flex-start' },
  gap: { gap: Spacing.sm },
  note: { gap: Spacing.xs },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: Radius.sm },
  historyRow: { gap: Spacing.xs, paddingTop: Spacing.sm },
  commission: { gap: Spacing.xs, paddingTop: Spacing.sm, borderTopWidth: BorderWidth.hairline },
  actions: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.lg, borderTopWidth: BorderWidth.hairline },
  flex: { flex: 1 },
  warning: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
})
