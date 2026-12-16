import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { router, useNavigation } from 'expo-router'
import { Image } from 'expo-image'
import { AcknowledgeSheet } from '@/components/alert/AcknowledgeSheet'
import { AlertEvidence } from '@/components/alert/AlertEvidence'
import { AlertForecastCard } from '@/components/alert/AlertForecastCard'
import { AlertStatusLabel } from '@/components/alert/AlertStatusLabel'
import { AlertTimeline } from '@/components/alert/AlertTimeline'
import { ExpertVerdictCard } from '@/components/alert/ExpertVerdictCard'
import { OnsiteCheckCard } from '@/components/alert/OnsiteCheckCard'
import { OnsiteCheckSheet } from '@/components/alert/OnsiteCheckSheet'
import { SeverityLabel } from '@/components/alert/SeverityLabel'
import { VerdictSheet } from '@/components/alert/VerdictSheet'
import { StatRow } from '@/components/analytics/StatRow'
import { RemindExpertButton } from '@/components/common/RemindExpertButton'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { RelayControlSheet } from '@/components/farm/RelayControlSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { AlertWorkOrderCard } from '@/components/work-order/AlertWorkOrderCard'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useAlertDetail } from '@/hooks/alert/useAlertDetail'
import { useAlertLocations } from '@/hooks/alert/useAlertLocations'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { findHouseScreenBelow, getBirdTrendTarget } from '@/utils/navigation.utils'
import type { Alert, RelayName } from '@/types'
import {
  buildAlertTimeline,
  describeAlertDetail,
  getAutoCloseText,
  getForecastOutcome,
  getForecastOutcomeLabel,
  isEnvironmentAlert,
} from '@/utils/alertDetail.utils'
import { isInferredAlert } from '@/utils/alertList.utils'
import { formatDateTime } from '@/utils/date.utils'
import { withSimulatedLabel } from '@/utils/device.utils'
import { getAlertTypeLabel, getRelayLabel, getSeverityLabel, getSiteCauseLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { getPendingOnsiteCheck } from '@/utils/workOrder.utils'
import { t } from '@/utils/i18n.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'

const RELAYS: RelayName[] = ['misting', 'ventilation', 'speaker']
const DETAIL_SKELETON_HEIGHT = 240
const PHOTO_SIZE = 96

interface AlertDetailContentProps {
  alertId: string
  // Hàng đã có trong danh sách: hiện ngay trong lúc tải bản mới nhất
  initialAlert?: Alert | null
  // Bằng chứng chỉ tải sau khi sheet mở xong
  isReady: boolean
  // Trước khi chuyển màn (đi tới tầng): sheet đóng trước
  onLeave?: () => void
  // Thông báo ngắn sau khi xác nhận, phán quyết
  onMessage?: (message: string) => void
  // Màn tầng / phân tích mở từ đây có nút ‹ quay về đây: route chi tiết hoặc tab Cảnh báo (sheet)
  returnTo: string
}

// Nội dung chi tiết một cảnh báo (đặc tả §3), dùng chung cho sheet ở tab Cảnh báo và route alert/[alertId]:
// phần chung, nội dung riêng theo loại, bằng chứng (loại suy luận), lịch sử xác nhận và phán quyết, nút đáy theo quyền
export function AlertDetailContent({ alertId, initialAlert, isReady, onLeave, onMessage, returnTo }: AlertDetailContentProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const navigation = useNavigation()
  const detailQuery = useAlertDetail(alertId)
  const alert = detailQuery.data ?? initialAlert ?? null
  const { locate } = useAlertLocations()
  const location = alert ? locate(alert) : null
  const houseId = location?.houseId ?? null
  // Theo has_active_expert của GET /farms (GET /farms/{id} không có cờ này, chuyên gia bị khoá không tính)
  const farmHasActiveExpert = useFarmHasExpert(alert?.farm_id ?? '')
  const sensorNodesQuery = useSensorNodes()
  const [isAcknowledgeOpen, setAcknowledgeOpen] = useState(false)
  const [isOnsiteCheckOpen, setOnsiteCheckOpen] = useState(false)
  const [verdictResult, setVerdictResult] = useState<'CONFIRMED' | 'REJECTED' | null>(null)
  const [isRelayPickerOpen, setRelayPickerOpen] = useState(false)
  const [relaySelection, setRelaySelection] = useState<{ controllerId: string; relay: RelayName } | null>(null)

  if (!alert) {
    if (detailQuery.isLoading) return <Skeleton width="100%" height={DETAIL_SKELETON_HEIGHT} />
    return <EmptyState message={t('Không tải được cảnh báo')} actionLabel={t('Thử lại')} onAction={() => detailQuery.refetch()} />
  }

  const isInferred = isInferredAlert(alert)
  const canAcknowledge = canPerform(user, 'acknowledgeAlert') && alert.status === 'ACTIVE'
  // Yêu cầu kiểm tra tại chỗ còn chờ: chỉ thợ được giao nhà trả lời (EXPERT-FR-021); backend tạo một yêu cầu mỗi cảnh báo suy luận
  const onsiteCheck = alert.onsite_checks?.[0] ?? null
  // Chuyên gia đọc kết quả kiểm tại chỗ trước bằng chứng để kết luận nhanh; chủ trại, kỹ thuật viên giữ thứ tự cũ
  const isOnsiteFirst = canPerform(user, 'viewExpertQueue')
  const canAnswerOnsiteCheck = canPerform(user, 'answerOnsiteCheck') && getPendingOnsiteCheck(alert) !== null
  // Chuyên gia phán quyết; farm chưa có chuyên gia thì chủ trại phán quyết thay (BR-22). Cảnh báo đã hết (RESOLVED) thì
  // không kết luận nữa; bị bác bỏ (DISMISSED) vẫn đổi lại "Đúng" được
  const canVerdict =
    isInferred && alert.status !== 'RESOLVED' && canPerform(user, 'setAlertVerdict', { farmHasExpert: farmHasActiveExpert })
  // Farm có chuyên gia: chủ trại không kết luận mà nhắc chuyên gia, mỗi cảnh báo một lần (BR-22 nhóm C)
  const canRemindExpert =
    isInferred && alert.status !== 'RESOLVED' && canPerform(user, 'remindExpert', { farmHasExpert: farmHasActiveExpert })
  // Chỉ controller ONLINE mới nhận được lệnh điều khiển tay
  const controllers = (sensorNodesQuery.data?.data ?? []).filter(
    node => node.zone_id === alert.zone_id && node.status === 'ONLINE',
  )
  const canControl = canPerform(user, 'controlRelay') && isEnvironmentAlert(alert) && controllers.length > 0
  const selectedController = controllers.find(node => node._id === relaySelection?.controllerId) ?? null
  const detailLines = describeAlertDetail(alert)
  // Cảnh báo "Sắp vượt ngưỡng" đã tự đóng: số đo cho biết dự báo trúng hay trượt (ALERT-FR-011, G-41)
  const forecastOutcome = getForecastOutcome(alert)
  const occurrences = alert.occurrence_count ?? 1
  const lastSeen = alert.last_seen_at ?? alert.created_at
  const verdict = alert.expert_verdict
  const typeLabel = getAlertTypeLabel(alert.type)
  const alertTitle = alert.title ? translateNotificationText(alert.title) : ''
  // Vị trí như web: "Nhà › Khu vực" (cảnh báo cả nhà chỉ có tên nhà); thiết bị ở dòng riêng
  const placeText = [location?.houseName, location?.zoneName].filter(Boolean).join(' › ') || '_'

  // Đi tới chỗ gây cảnh báo: tỉ lệ về tổ mở chỗ xem đàn chim (getBirdTrendTarget), còn lại mở màn Farm đúng nhà, đúng tầng
  const goToSource = () => {
    if (!houseId) return
    onLeave?.()
    if (alert.type === 'LOW_RETURN_RATE') {
      router.navigate(getBirdTrendTarget(user, houseId, returnTo))
      return
    }
    // Màn của chính nhà này đang nằm dưới (nhà → phiếu → cảnh báo): gỡ các màn phía trên và đổi tầng ở màn cũ, giữ tham số cũ
    // của nó (returnTo), không chồng thêm một bản màn nhà để ‹ phải lùi qua cảnh báo, phiếu rồi lại gặp nhà đó
    const houseBelow = findHouseScreenBelow(navigation.getState(), houseId)
    if (houseBelow) {
      router.dismissTo({ pathname: '/(tabs)/farms/[houseId]', params: { ...houseBelow, houseId, zoneId: alert.zone_id ?? '' } })
      return
    }
    router.navigate({ pathname: '/(tabs)/farms/[houseId]', params: { houseId, zoneId: alert.zone_id ?? '', returnTo } })
  }

  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Tên loại là tiêu đề như khung chi tiết của web; ngay dưới là mức và trạng thái */}
        <View style={styles.titleBlock}>
          <Text variant="title" weight="semiBold">
            {typeLabel}
          </Text>
          <View style={styles.badgeRow}>
            <SeverityLabel severity={alert.severity} />
            <AlertStatusLabel status={alert.status} />
          </View>
        </View>

        {/* Kết luận của chuyên gia nổi ở đầu: chủ trại đọc hướng dẫn trước khi xác nhận */}
        {verdict && <ExpertVerdictCard verdict={verdict} />}

        {/* Chuyên gia kết luận dựa trên điều thợ thấy tại nhà (MF-04): đặt kết quả kiểm tại chỗ ngay dưới tiêu đề */}
        {onsiteCheck && isOnsiteFirst && <OnsiteCheckCard check={onsiteCheck} />}

        {/* Các dòng nhãn: giá trị như web (mức, trạng thái, lúc tạo, vị trí, thiết bị), thêm lần gần nhất, tự đóng, lúc đóng */}
        <Card>
          <StatRow label={t('Mức độ')} value={getSeverityLabel(alert.severity)} />
          <StatRow label={t('Tạo lúc')} value={formatDateTime(alert.created_at)} />
          {(occurrences > 1 || (alert.last_seen_at && alert.last_seen_at !== alert.created_at)) && (
            <StatRow
              label={t('Gần nhất')}
              value={
                occurrences > 1
                  ? t('{time} · lặp {count} lần', { time: formatDateTime(lastSeen), count: occurrences })
                  : formatDateTime(lastSeen)
              }
            />
          )}
          <StatRow label={t('Vị trí')} value={placeText} />
          {location?.deviceName && <StatRow label={t('Thiết bị')} value={location.deviceName} />}
          <StatRow label={t('Tự đóng')} value={getAutoCloseText(alert.type)} />
          {forecastOutcome && (
            <StatRow
              label={t('Kết quả dự báo')}
              value={getForecastOutcomeLabel(forecastOutcome)}
              isWarning={forecastOutcome === 'REACHED'}
            />
          )}
          {alert.resolved_at && <StatRow label={t('Đã đóng lúc')} value={formatDateTime(alert.resolved_at)} />}
          {alert.escalated_at && <StatRow label={t('Đã báo chủ trại')} value={formatDateTime(alert.escalated_at)} isWarning />}
        </Card>

        {/* Nội dung như mục "Nội dung" của web: tiêu đề cảnh báo, lời nhắn, số vượt ngưỡng / dòng điện / lý do khởi động lại */}
        <Card style={styles.section}>
          <Text variant="body" weight="semiBold">
            {t('Nội dung')}
          </Text>
          {alertTitle && alertTitle !== typeLabel ? (
            <Text variant="body" weight="semiBold">
              {alertTitle}
            </Text>
          ) : null}
          <Text variant="body" color={palette.textSecondary}>
            {translateNotificationText(alert.message)}
          </Text>
          {detailLines.map(line => (
            <Text key={line} variant="small">
              {line}
            </Text>
          ))}
        </Card>

        {/* Cảnh báo "Sắp vượt ngưỡng" còn mở: dự báo mới nhất của Zone; đã đóng thì chỉ còn dòng "Kết quả dự báo" ở trên */}
        {alert.type === 'FORECAST_BREACH' && alert.status !== 'RESOLVED' && alert.zone_id && (
          <AlertForecastCard alert={alert} enabled={isReady} />
        )}

        {/* Nguyên nhân tìm thấy tại chỗ, khi xác nhận hoặc khi phiếu công việc làm xong (ALERT-FR-018), kèm ảnh như web */}
        {alert.site_cause && (
          <Card style={styles.section}>
            <Text variant="body" weight="semiBold">
              {t('Nguyên nhân tại nhà')}
            </Text>
            <Text variant="body" weight="semiBold">
              {getSiteCauseLabel(alert.site_cause.cause)}
            </Text>
            {alert.site_cause.at && (
              <Text variant="small" color={palette.textSecondary}>
                {t('Ghi lúc {time}', { time: formatDateTime(alert.site_cause.at) })}
              </Text>
            )}
            {(alert.site_cause.photo_urls?.length ?? 0) > 0 && (
              <View style={styles.photos}>
                {alert.site_cause.photo_urls?.map((url, index) => (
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
          </Card>
        )}

        {isInferred && canPerform(user, 'viewAlertEvidence') && (
          <Card>
            <AlertEvidence alert={alert} enabled={isReady} />
          </Card>
        )}

        {onsiteCheck && !isOnsiteFirst && <OnsiteCheckCard check={onsiteCheck} />}

        {canPerform(user, 'viewWorkOrders') && (
          <AlertWorkOrderCard
            alertId={alert._id}
            houseName={location?.houseName ?? '_'}
            enabled={isReady}
            onLeave={onLeave}
            // Chủ trại mở phiếu bằng tay cho cảnh báo còn hiệu lực mà chưa có phiếu (OPS-FR-001)
            createPrefill={
              houseId && canPerform(user, 'createWorkOrder') && (alert.status === 'ACTIVE' || alert.status === 'ACKNOWLEDGED')
                ? { houseId, title: getAlertTypeLabel(alert.type) }
                : undefined
            }
          />
        )}

        <AlertTimeline
          entries={buildAlertTimeline(alert)}
          footer={
            isInferred && !verdict ? (
              <View style={styles.pendingVerdict}>
                <StatRow label={t('Phán quyết')} value={t('Chờ phán quyết')} isWarning />
                {canRemindExpert && <RemindExpertButton kind="alert" id={alert._id} remindedAt={alert.expert_reminded_at} />}
              </View>
            ) : undefined
          }
        />
      </ScrollView>

      <View style={[styles.actions, { backgroundColor: palette.background, borderTopColor: palette.divider }]}>
        {houseId && (
          <Button
            label={alert.type === 'LOW_RETURN_RATE' ? t('Xem đàn chim') : t('Đi tới khu vực')}
            variant="secondary"
            size="md"
            onPress={goToSource}
            style={styles.action}
          />
        )}
        {canControl && (
          <Button
            label={t('Điều khiển tay')}
            variant="secondary"
            size="md"
            onPress={() => setRelayPickerOpen(true)}
            style={styles.action}
          />
        )}
        {canAnswerOnsiteCheck && (
          <Button
            label={t('Trả lời kiểm tra tại chỗ')}
            size="md"
            onPress={() => setOnsiteCheckOpen(true)}
            style={styles.action}
          />
        )}
        {canAcknowledge && (
          <Button label={t('Xác nhận')} size="md" onPress={() => setAcknowledgeOpen(true)} style={styles.action} />
        )}
        {canVerdict && (
          <>
            <Button
              label={t('Bác bỏ')}
              variant="secondary"
              size="md"
              onPress={() => setVerdictResult('REJECTED')}
              style={styles.action}
            />
            <Button label={t('Xác nhận đúng')} size="md" onPress={() => setVerdictResult('CONFIRMED')} style={styles.action} />
          </>
        )}
      </View>

      {/* Chỉ mount khi mở: mỗi lần mở ghi chú và nguyên nhân bắt đầu trống, không mang lựa chọn cũ sang lần sau */}
      {isAcknowledgeOpen && (
        <AcknowledgeSheet
          alert={alert}
          onClose={() => setAcknowledgeOpen(false)}
          onDone={message => {
            setAcknowledgeOpen(false)
            onMessage?.(message)
          }}
        />
      )}
      {isOnsiteCheckOpen && (
        <OnsiteCheckSheet
          alert={alert}
          onClose={() => setOnsiteCheckOpen(false)}
          onDone={message => {
            setOnsiteCheckOpen(false)
            onMessage?.(message)
          }}
        />
      )}
      <VerdictSheet
        // Key khác key của RelayControlSheet: hai sheet cùng đóng thì không trùng key
        key={verdictResult ?? 'verdict-closed'}
        alertId={alert._id}
        result={verdictResult}
        // Mở lại cùng kết luận thì ghi chú cũ có sẵn để sửa, như web
        initialNote={verdict && verdict.result === verdictResult ? (verdict.note ?? '') : ''}
        // Đổi bác bỏ sang đúng: cảnh báo trở lại trạng thái trước khi bị bác bỏ, như web
        restoreStatus={alert.status === 'DISMISSED' && verdictResult === 'CONFIRMED' ? (alert.previous_status ?? 'ACTIVE') : null}
        onClose={() => setVerdictResult(null)}
        onDone={needsVisit => {
          setVerdictResult(null)
          onMessage?.(needsVisit ? t('Đã lưu phán quyết và mở phiếu công việc cho thợ') : t('Đã lưu phán quyết'))
        }}
      />
      <OptionSheet
        visible={isRelayPickerOpen}
        title={t('Điều khiển tay')}
        options={controllers.flatMap(controller =>
          RELAYS.map(relay => ({
            id: `${controller._id}|${relay}`,
            label: getRelayLabel(relay),
            caption: controllers.length > 1 ? withSimulatedLabel(controller.device_id, controller.simulated) : undefined,
          })),
        )}
        onSelect={id => {
          const [controllerId, relay] = id.split('|')
          setRelayPickerOpen(false)
          setRelaySelection({ controllerId, relay: relay as RelayName })
        }}
        onClose={() => setRelayPickerOpen(false)}
      />
      <RelayControlSheet
        key={relaySelection ? `${relaySelection.controllerId}-${relaySelection.relay}` : 'relay-closed'}
        controller={selectedController}
        relay={relaySelection?.relay ?? null}
        onClose={() => setRelaySelection(null)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  titleBlock: { gap: Spacing.sm },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.lg },
  section: { gap: Spacing.sm },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: Radius.sm },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderTopWidth: BorderWidth.hairline,
  },
  action: { flexGrow: 1 },
  pendingVerdict: { gap: Spacing.sm },
})
