import { useState } from 'react'
import { Alert as NativeAlert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams, useNavigation } from 'expo-router'
import { Image } from 'expo-image'
import { InfoIcon } from 'phosphor-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatRow } from '@/components/analytics/StatRow'
import { PhotoViewerModal } from '@/components/common/PhotoViewerModal'
import { AppHeader } from '@/components/layout/AppHeader'
import { ChecklistSection } from '@/components/work-order/ChecklistSection'
import { TechnicianInstallationDeviceCard } from '@/components/work-order/TechnicianInstallationDeviceCard'
import { TechnicianReplacementCard } from '@/components/work-order/TechnicianReplacementCard'
import { TechnicianWorkOrderOutcomeCard } from '@/components/work-order/TechnicianWorkOrderOutcomeCard'
import { WorkOrderDoneSheet } from '@/components/work-order/WorkOrderDoneSheet'
import { WorkOrderStatusLabel } from '@/components/work-order/WorkOrderStatusLabel'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePushOrBack } from '@/hooks/navigation/usePushOrBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useStartWorkOrder } from '@/hooks/work-order/useStartWorkOrder'
import { useWorkOrderDetail } from '@/hooks/work-order/useWorkOrderDetail'
import { useAuthStore } from '@/stores/authStore'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { formatDateTime } from '@/utils/date.utils'
import {
  getAlertTypeLabel,
  getSiteCauseLabel,
  getWorkOrderOriginLabel,
  getWorkOrderResultLabel,
  getWorkOrderStatusLabel,
} from '@/utils/label.utils'
import { getChecklistProgress } from '@/utils/maintenance.utils'
import { t } from '@/utils/i18n.utils'
import { buildWorkOrderReturnTo, findHouseScreenBelow } from '@/utils/navigation.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'
import {
  getDeviceLeftLabel,
  getTechnicianStepHint,
  getWorkOrderActions,
  getWorkOrderMilestones,
  getWorkOrderPersonNames,
  getWorkOrderTitle,
  hasChecklist,
  needsDeviceRegistration,
} from '@/utils/workOrder.utils'

const DETAIL_SKELETON_HEIGHT = 240
const PHOTO_SIZE = 96

/** Chi tiết phiếu công việc của kỹ thuật viên (OPS-FR-002, ALERT-FR-018): đầu màn là bước tiếp theo, rồi nhà, người tạo, cảnh báo
 * gốc, các mốc, thiết bị của phiếu lắp đặt (MF-09), checklist (phiếu phòng ngừa, lắp đặt), kết cục và thiết bị thay từ kho (quét nhãn
 * nhận máy, OPS-FR-010, 011), kết quả tại chỗ (nguyên nhân, kết quả, lý do huỷ, ảnh — chạm để xem lớn) và lịch sử có
 * tên người làm, như chi tiết phiếu của web; thanh dưới chỉ có "Bắt đầu làm" hoặc "Báo đã làm xong". Không có duyệt, mở lại, huỷ,
 * giao lại — việc của chủ trại (OPS-FR-004). Sang nhà yến, kế hoạch bảo trì bằng dismissTo: quay về màn đã có, không chồng thêm một
 * bộ tab. Màn riêng của kỹ thuật viên */
export function TechnicianWorkOrderDetail() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const pushOrBack = usePushOrBack()
  const navigation = useNavigation()
  const toast = useToastMessage()
  const { workOrderId = '' } = useLocalSearchParams<{ workOrderId?: string }>()
  const detailQuery = useWorkOrderDetail(workOrderId)
  const startWorkOrder = useStartWorkOrder()
  const { houseById } = useZoneDirectory()
  const [isDoneOpen, setDoneOpen] = useState(false)
  // Ảnh tại chỗ đang xem cỡ lớn; null là đóng
  const [photoIndex, setPhotoIndex] = useState<number | null>(null)
  const user = useAuthStore(state => state.user)
  const [isRefreshing, setRefreshing] = useState(false)
  const workOrder = detailQuery.data ?? null
  // Kỹ thuật viên chỉ có một việc mỗi trạng thái: bắt đầu (mới mở) hoặc báo xong (đang làm)
  const action = workOrder ? (getWorkOrderActions(workOrder, 'technician')[0] ?? null) : null
  // Phiếu phòng ngừa, lắp đặt chỉ báo xong khi mọi mục checklist đã có kết quả (BR-41, backend 422 nếu thiếu)
  const checklistProgress = getChecklistProgress(workOrder?.checklist)
  // Phiếu lắp đặt chưa thiết lập thiết bị thì chưa báo xong được (FARM-FR-019, backend 422)
  const isDeviceMissing = workOrder ? needsDeviceRegistration(workOrder) : false
  const stepHint = workOrder ? getTechnicianStepHint(workOrder) : null

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await detailQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const start = () => {
    if (!workOrder) return
    startWorkOrder.mutate(workOrder._id, {
      onSuccess: () => toast.show(t('Đã bắt đầu làm')),
      // Hook đã tải lại phiếu khi gặp 409; ở đây chỉ báo
      onError: error => {
        if (readApiError(error).status === 409) {
          toast.show(t('Phiếu công việc đã đổi trạng thái, đã tải lại'))
          return
        }
        NativeAlert.alert(
          t('Không bắt đầu được'),
          getSettingsErrorMessage(error, { 403: t('Chỉ kỹ thuật viên được giao nhà này hoặc chủ trại mới làm được') }),
        )
      },
    })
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
    const house = houseById.get(workOrder.house_id)
    const photoUrls = workOrder.photo_urls ?? []
    const isCancelled = workOrder.status === 'CANCELLED'
    // Tên người cho diễn biến: kỹ thuật viên chỉ đọc được bản ghi thành viên của chính mình (GET /farms/{id}), nên lấy tên mình,
    // người được giao và người tạo của phiếu; người khác không có tên thì "_"
    const personNames = getWorkOrderPersonNames(workOrder, user ? [{ user_id: user._id, full_name: user.full_name }] : [])
    return (
      <>
        <View style={styles.titleBlock}>
          <WorkOrderStatusLabel status={workOrder.status} />
          <Text variant="title" weight="semiBold">
            {getWorkOrderTitle(workOrder)}
          </Text>
          <Text variant="body" color={palette.textSecondary}>
            {getWorkOrderOriginLabel(workOrder.origin)}
          </Text>
        </View>

        {/* Bước tiếp theo của thợ, để mở phiếu là biết phải làm gì */}
        {stepHint && (
          <Card style={styles.hint}>
            <InfoIcon size={20} color={palette.text} />
            <Text variant="small" style={styles.flex}>
              {t(stepHint)}
            </Text>
          </Card>
        )}

        <Card>
          <StatRow label={t('Nhà yến')} value={house?.name ?? '_'} />
          <StatRow label={t('Người được giao')} value={workOrder.assignee?.full_name ?? t('Chủ trại xử lý')} />
          <StatRow label={t('Người tạo')} value={workOrder.opened_by?.full_name ?? t('Hệ thống')} />
          {workOrder.alert_type && <StatRow label={t('Cảnh báo')} value={getAlertTypeLabel(workOrder.alert_type)} />}
          {getWorkOrderMilestones(workOrder).map(item => (
            <StatRow key={item.label} label={item.label} value={formatDateTime(item.time)} />
          ))}
          {workOrder.escalated_at && (
            <StatRow label={t('Đã báo chủ trại')} value={formatDateTime(workOrder.escalated_at)} isWarning />
          )}
          {workOrder.device_left && (
            <StatRow label={getDeviceLeftLabel(workOrder) ?? ''} value={formatDateTime(workOrder.device_left.at)} isWarning />
          )}
        </Card>

        {/* Phiếu lắp đặt: thiết bị của phiếu, kiểm tra vận hành (MF-09) */}
        {workOrder.kind === 'INSTALLATION' && <TechnicianInstallationDeviceCard workOrder={workOrder} />}

        {/* Phiếu phòng ngừa và lắp đặt: checklist ghi từng mục khi đang làm; lắp đặt đã có thiết bị thì chỉ có Đạt */}
        {hasChecklist(workOrder) && (workOrder.checklist?.length ?? 0) > 0 && (
          <ChecklistSection
            workOrderId={workOrder._id}
            checklist={workOrder.checklist ?? []}
            isEditable={workOrder.status === 'IN_PROGRESS'}
            onMessage={toast.show}
            isInstallation={workOrder.kind === 'INSTALLATION'}
            isOkOnly={workOrder.kind === 'INSTALLATION' && Boolean(workOrder.node_id)}
          />
        )}

        {/* Kết cục đã báo và thiết bị thay từ kho (OPS-FR-010, 011): quét nhãn nhận máy ngay trên phiếu */}
        <TechnicianWorkOrderOutcomeCard workOrder={workOrder} />
        <TechnicianReplacementCard workOrder={workOrder} onMessage={toast.show} />

        {workOrder.description ? (
          <Card>
            <Text variant="body">{translateNotificationText(workOrder.description)}</Text>
          </Card>
        ) : null}

        {(workOrder.cause || workOrder.work_note || photoUrls.length > 0 || workOrder.result || isCancelled) && (
          <Card style={styles.gap}>
            <Text variant="body" weight="semiBold">
              {t('Kết quả tại chỗ')}
            </Text>
            {isCancelled && (
              <StatRow
                label={t('Lý do huỷ')}
                value={workOrder.cancel_reason ? translateNotificationText(workOrder.cancel_reason) : '_'}
              />
            )}
            {workOrder.result && <StatRow label={t('Kết quả')} value={getWorkOrderResultLabel(workOrder.result)} />}
            {workOrder.cause && <StatRow label={t('Nguyên nhân')} value={getSiteCauseLabel(workOrder.cause)} />}
            {workOrder.work_note ? (
              <Text variant="small" color={palette.textSecondary}>
                {workOrder.work_note}
              </Text>
            ) : null}
            {photoUrls.length > 0 && (
              <View style={styles.photos}>
                {photoUrls.map((url, index) => (
                  <Pressable
                    key={url}
                    onPress={() => setPhotoIndex(index)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={t('Ảnh {n}', { n: index + 1 })}
                    accessibilityHint={t('Xem ảnh cỡ lớn')}
                  >
                    <Image
                      source={{ uri: url }}
                      style={[styles.photo, { backgroundColor: palette.surfaceStrong }]}
                      contentFit="cover"
                    />
                  </Pressable>
                ))}
              </View>
            )}
          </Card>
        )}

        {/* Lối sang nhà yến (thiết bị, relay), cảnh báo gốc và kế hoạch bảo trì của phiếu */}
        <View style={styles.links}>
          {house && (
            <Button
              label={t('Mở nhà yến')}
              variant="secondary"
              // Mở từ màn nhà này thì quay lại đúng màn đó, không mở thêm một màn nhà; mở từ chỗ khác (tab Công việc, chuông) thì mở màn
              // nhà với ‹ về lại phiếu này, không rơi về danh sách nhà
              onPress={() => {
                const houseBelow = findHouseScreenBelow(navigation.getState(), house._id)
                if (houseBelow)
                  router.dismissTo({ pathname: '/(tabs)/farms/[houseId]', params: { ...houseBelow, houseId: house._id } })
                else
                  router.navigate({
                    pathname: '/(tabs)/farms/[houseId]',
                    params: { houseId: house._id, returnTo: buildWorkOrderReturnTo(workOrder._id) },
                  })
              }}
            />
          )}
          {workOrder.alert_id && (
            <Button
              label={t('Xem cảnh báo gốc')}
              variant="secondary"
              // Mở từ chi tiết cảnh báo này thì quay lại cảnh báo, không mở chồng (tránh vòng phiếu ↔ cảnh báo)
              onPress={() => pushOrBack({ pathname: '/alert/[alertId]', params: { alertId: workOrder.alert_id as string } })}
            />
          )}
          {workOrder.plan_id && (
            <Button
              label={t('Xem kế hoạch bảo trì')}
              variant="secondary"
              // Về tab Công việc, phần Bảo trì định kỳ lọc nhà của phiếu, mở sẵn kế hoạch của phiếu
              onPress={() =>
                router.dismissTo({
                  pathname: '/(tabs)/work',
                  params: { tab: 'maintenance', planId: workOrder.plan_id as string, houseId: workOrder.house_id },
                })
              }
            />
          )}
        </View>

        {(workOrder.history?.length ?? 0) > 0 && (
          <Card style={styles.gap}>
            <Text variant="body" weight="semiBold">
              {t('Lịch sử')}
            </Text>
            {[...(workOrder.history ?? [])].reverse().map((entry, index) => (
              <View
                key={`${entry.at}-${entry.to}`}
                style={[
                  styles.historyRow,
                  index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider },
                ]}
              >
                <Text variant="small" weight="semiBold">
                  {entry.from === entry.to ? t('Giao lại') : getWorkOrderStatusLabel(entry.to)}
                </Text>
                <Text variant="small" color={palette.textSecondary}>
                  {`${formatDateTime(entry.at)} · ${entry.by ? (personNames.get(entry.by) ?? '_') : t('Hệ thống')}`}
                </Text>
                {entry.note ? (
                  <Text variant="small" color={palette.textSecondary}>
                    {translateNotificationText(entry.note)}
                  </Text>
                ) : null}
              </View>
            ))}
          </Card>
        )}
      </>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background, paddingBottom: insets.bottom }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={t('Chi tiết phiếu công việc')} onBack={goBack} />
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
        {action && (
          <View style={[styles.actions, { backgroundColor: palette.background, borderTopColor: palette.divider }]}>
            {action === 'start' ? (
              <Button label={t('Bắt đầu làm')} onPress={start} loading={startWorkOrder.isPending} />
            ) : (
              <Button
                label={
                  isDeviceMissing
                    ? t('Thiết lập thiết bị để báo xong')
                    : checklistProgress.isComplete
                      ? t('Báo đã làm xong')
                      : t('Ghi đủ checklist để báo xong ({done}/{total})', {
                          done: checklistProgress.done,
                          total: checklistProgress.total,
                        })
                }
                onPress={() => setDoneOpen(true)}
                disabled={isDeviceMissing || !checklistProgress.isComplete}
              />
            )}
          </View>
        )}
      </View>
      {isDoneOpen && (
        <WorkOrderDoneSheet
          workOrder={workOrder}
          onClose={() => setDoneOpen(false)}
          onDone={message => {
            setDoneOpen(false)
            toast.show(message)
          }}
        />
      )}
      <PhotoViewerModal photoUrls={detailQuery.data?.photo_urls ?? []} index={photoIndex} onClose={() => setPhotoIndex(null)} />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.xxl * 2} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  titleBlock: { gap: Spacing.sm, alignItems: 'flex-start' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  gap: { gap: Spacing.sm },
  links: { gap: Spacing.sm },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: Radius.sm },
  historyRow: { gap: Spacing.xs, paddingTop: Spacing.sm },
  actions: { padding: Spacing.lg, borderTopWidth: BorderWidth.hairline },
  flex: { flex: 1 },
})
