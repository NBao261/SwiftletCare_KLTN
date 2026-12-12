import { useState } from 'react'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { router, useNavigation } from 'expo-router'
import { Image } from 'expo-image'
import { AcknowledgeSheet } from '@/components/alert/AcknowledgeSheet'
import { ExpertAlertEvidence } from '@/components/alert/ExpertAlertEvidence'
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
import type { Alert, RelayName } from '@/types'
import {
  describeAlertDetail,
  getAutoCloseText,
  getForecastOutcome,
  getForecastOutcomeLabel,
  isEnvironmentAlert,
} from '@/utils/alertDetail.utils'
import { isInferredAlert } from '@/utils/alertList.utils'
import { formatDateTime } from '@/utils/date.utils'
import { withSimulatedLabel } from '@/utils/device.utils'
import { getAlertStatusLabel, getAlertTypeLabel, getRelayLabel, getSiteCauseLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { getPendingOnsiteCheck } from '@/utils/workOrder.utils'
import { t } from '@/utils/i18n.utils'
import { findHouseScreenBelow } from '@/utils/navigation.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'

const RELAYS: RelayName[] = ['misting', 'ventilation', 'speaker']
const DETAIL_SKELETON_HEIGHT = 240
// Ảnh nguyên nhân tại chỗ: 3 ảnh một hàng như web
const PHOTO_SIZE = 88

// Một mục có tiêu đề đậm, nội dung trong thẻ trắng — như DetailSection của chi tiết cảnh báo web
function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="body" weight="semiBold" accessibilityRole="header">
        {title}
      </Text>
      <Card style={styles.sectionCard}>{children}</Card>
    </View>
  )
}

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
  // Sheet kết luận mở sẵn khi vào trang (nút "Bác bỏ" / "Xác nhận" trên hàng của trang kiểm chứng); chỉ mở khi được kết luận
  initialVerdict?: 'CONFIRMED' | 'REJECTED' | null
  // Mở từ màn nhà này: không có nút "Đi tới khu vực" (dẫn về lại màn đó), chỉ còn ‹ ở trên (user, 03/12/2026)
  fromHouseId?: string
}

// Nội dung chi tiết một cảnh báo (đặc tả §3), dùng chung cho sheet ở tab Cảnh báo và route alert/[alertId]:
// phần chung, nội dung riêng theo loại, bằng chứng (loại suy luận), lịch sử xác nhận và phán quyết, nút đáy theo quyền
export function ExpertAlertDetailContent({
  alertId,
  initialAlert,
  isReady,
  onLeave,
  onMessage,
  returnTo,
  initialVerdict = null,
  fromHouseId,
}: AlertDetailContentProps) {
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
  const [verdictResult, setVerdictResult] = useState<'CONFIRMED' | 'REJECTED' | null>(initialVerdict)
  // Đã có kết luận: thanh đáy chỉ ghi kết quả (nút mờ) và "Đổi kết luận"; bấm "Đổi kết luận" mới hiện lại hai nút (user, 03/12/2026)
  const [isChangingVerdict, setChangingVerdict] = useState(false)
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
  // Chuyên gia phán quyết; farm chưa có chuyên gia thì chủ trại phán quyết thay (BR-22). Như web và backend, cảnh báo đã tự hết
  // (RESOLVED) vẫn kết luận được — trang kiểm chứng liệt kê cả cảnh báo đã đóng chưa kết luận; bị bác bỏ vẫn đổi lại "Đúng" được
  const canVerdict = isInferred && canPerform(user, 'setAlertVerdict', { farmHasExpert: farmHasActiveExpert })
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
  const verdict = alert.expert_verdict
  // Vị trí như web: nhà › tầng (mã thiết bị ở dòng Thiết bị riêng)
  const placeText = [location?.houseName, location?.zoneName].filter(Boolean).join(' › ')

  // Đi tới chỗ gây cảnh báo: tỉ lệ về tổ mở Phân tích › Đàn chim, còn lại mở màn Farm đúng nhà, đúng tầng
  const goToSource = () => {
    if (!houseId) return
    onLeave?.()
    if (alert.type === 'LOW_RETURN_RATE') {
      router.navigate({ pathname: '/(tabs)/analytics', params: { houseId, tab: 'birds', returnTo } })
      return
    }
    // Vừa đi từ màn nhà này tới (qua tab Cảnh báo lọc nhà): quay về màn nhà cũ, đổi tầng, không chồng thêm một bản
    const houseBelow = findHouseScreenBelow(navigation.getState(), houseId)
    if (houseBelow) {
      router.dismissTo({ pathname: '/(tabs)/farms/[houseId]', params: { ...houseBelow, houseId, zoneId: alert.zone_id ?? '' } })
      return
    }
    router.navigate({ pathname: '/(tabs)/farms/[houseId]', params: { houseId, zoneId: alert.zone_id ?? '', returnTo } })
  }

  const sourceLabel = alert.type === 'LOW_RETURN_RATE' ? t('Xem đàn chim') : t('Đi tới khu vực')
  // Có nơi để đi tới, trừ khi vừa mở từ chính màn nhà đó (tỉ lệ về tổ mở Phân tích nên vẫn giữ)
  const showsSourceLink = Boolean(houseId) && !(fromHouseId === houseId && alert.type !== 'LOW_RETURN_RATE')
  // Chuyên gia phán quyết (user, 01/12/2026): thanh đáy chỉ còn Bác bỏ / Xác nhận đúng cho bấm một tay, nút về nơi phát sinh lên dưới
  // tiêu đề. Chủ trại phán quyết thay (farm chưa có chuyên gia) vẫn cần "Xác nhận", "Điều khiển tay" nên giữ thanh đáy cũ
  const isVerdictBar = canVerdict && isOnsiteFirst

  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Thứ tự như chi tiết cảnh báo của web (user, 03/12/2026): tên loại → Mức, Trạng thái, Tạo lúc, Vị trí, Thiết bị → Nội dung →
            kiểm tra tại chỗ → Nguyên nhân tìm thấy tại chỗ → Xác nhận → Bác bỏ / kết luận; phần riêng của mobile (bằng chứng, phiếu công
            việc) xếp sau */}
        <View style={styles.titleBlock}>
          <Text variant="title" weight="semiBold">
            {getAlertTypeLabel(alert.type)}
          </Text>
          {isVerdictBar && showsSourceLink && <Button label={sourceLabel} variant="link" onPress={goToSource} />}
        </View>

        {/* Chuyên gia kết luận dựa trên điều thợ thấy tại nhà (MF-04): kết quả kiểm tại chỗ ngay dưới tiêu đề (user, 01/12/2026) */}
        {onsiteCheck && isOnsiteFirst && <OnsiteCheckCard check={onsiteCheck} />}

        <Card style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text variant="small" color={palette.textSecondary} style={styles.flex}>
              {t('Mức')}
            </Text>
            <SeverityLabel severity={alert.severity} isMuted={alert.status === 'RESOLVED' || alert.status === 'DISMISSED'} />
          </View>
          <StatRow label={t('Trạng thái')} value={getAlertStatusLabel(alert.status)} />
          <StatRow label={t('Tạo lúc')} value={formatDateTime(alert.created_at)} />
          <StatRow label={t('Vị trí')} value={location?.houseName || location?.zoneName ? placeText : '_'} />
          {location?.deviceName && <StatRow label={t('Thiết bị')} value={location.deviceName} />}
          {/* Thêm của mobile, sau các dòng của web: lặp lại (ALERT-FR-008), lúc đóng, lúc báo chủ trại (BR-40) */}
          {occurrences > 1 && (
            <StatRow
              label={t('Lặp lại')}
              value={t('{count} lần · gần nhất {time}', {
                count: occurrences,
                time: formatDateTime(alert.last_seen_at ?? alert.created_at),
              })}
            />
          )}
          {forecastOutcome && (
            <StatRow
              label={t('Kết quả dự báo')}
              value={getForecastOutcomeLabel(forecastOutcome)}
              isWarning={forecastOutcome === 'REACHED'}
            />
          )}
          {alert.resolved_at && <StatRow label={t('Đóng lúc')} value={formatDateTime(alert.resolved_at)} />}
          {alert.escalated_at && <StatRow label={t('Đã báo chủ trại')} value={formatDateTime(alert.escalated_at)} isWarning />}
        </Card>

        <DetailSection title={t('Nội dung')}>
          <Text variant="body" weight="semiBold">
            {translateNotificationText(alert.title)}
          </Text>
          <Text variant="body" color={palette.textSecondary}>
            {translateNotificationText(alert.message)}
          </Text>
          {detailLines.map(line => (
            <Text key={line} variant="small" weight="semiBold">
              {line}
            </Text>
          ))}
          <Text variant="small" color={palette.textSecondary}>
            {getAutoCloseText(alert.type)}
          </Text>
        </DetailSection>

        {onsiteCheck && !isOnsiteFirst && <OnsiteCheckCard check={onsiteCheck} />}

        {isInferred && canPerform(user, 'viewAlertEvidence') && (
          <Card>
            <ExpertAlertEvidence alert={alert} enabled={isReady} />
          </Card>
        )}

        {/* Nguyên nhân tìm thấy tại chỗ, khi xác nhận hoặc khi Work Order làm xong (ALERT-FR-018) */}
        {alert.site_cause && (
          <DetailSection title={t('Nguyên nhân tìm thấy tại chỗ')}>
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
                {alert.site_cause.photo_urls?.map(url => (
                  <Image
                    key={url}
                    source={{ uri: url }}
                    style={styles.photo}
                    contentFit="cover"
                    accessibilityLabel={t('Ảnh nguyên nhân tại chỗ')}
                  />
                ))}
              </View>
            )}
          </DetailSection>
        )}

        {alert.acknowledged_at && (
          <DetailSection title={t('Xác nhận')}>
            <Text variant="body">
              {t('{name} xác nhận lúc {time}', {
                name: alert.acknowledged_by?.full_name ?? t('Chủ trại'),
                time: formatDateTime(alert.acknowledged_at),
              })}
            </Text>
            {alert.acknowledgement_note ? (
              <Text variant="small" color={palette.textSecondary}>
                {t('Ghi chú: {note}', { note: translateNotificationText(alert.acknowledgement_note) })}
              </Text>
            ) : null}
          </DetailSection>
        )}

        {/* Hệ thống tự đóng mà chưa ai xác nhận: lý do đóng nằm trong acknowledgement_note */}
        {alert.status === 'RESOLVED' && !alert.acknowledged_at && alert.acknowledgement_note && (
          <DetailSection title={t('Đóng cảnh báo')}>
            <Text variant="small" color={palette.textSecondary}>
              {translateNotificationText(alert.acknowledgement_note)}
            </Text>
          </DetailSection>
        )}

        {/* Kết luận ở chỗ mục "Bác bỏ" của web; cảnh báo suy luận chưa có kết luận thì "Chờ quyết định" và nút nhắc chuyên gia */}
        {verdict ? (
          <ExpertVerdictCard verdict={verdict} />
        ) : (
          isInferred && (
            <Card style={styles.pendingVerdict}>
              <StatRow label={t('Phán quyết')} value={t('Chờ quyết định')} isWarning />
              {canRemindExpert && <RemindExpertButton kind="alert" id={alert._id} remindedAt={alert.expert_reminded_at} />}
            </Card>
          )
        )}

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
      </ScrollView>

      <View style={[styles.actions, { backgroundColor: palette.background, borderTopColor: palette.divider }]}>
        {showsSourceLink && !isVerdictBar && (
          <Button label={sourceLabel} variant="secondary" size="md" onPress={goToSource} style={styles.action} />
        )}
        {canControl && !isVerdictBar && (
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
        {canVerdict && verdict && !isChangingVerdict && (
          <>
            <Button
              label={verdict.result === 'CONFIRMED' ? t('Đã xác nhận') : t('Đã bác bỏ')}
              variant="secondary"
              size="md"
              onPress={() => undefined}
              disabled
              style={styles.action}
            />
            <Button label={t('Đổi kết luận')} variant="link" size="md" onPress={() => setChangingVerdict(true)} />
          </>
        )}
        {canVerdict && (!verdict || isChangingVerdict) && (
          <>
            <Button
              label={t('Bác bỏ')}
              variant="secondary"
              size="md"
              onPress={() => setVerdictResult('REJECTED')}
              style={styles.action}
            />
            <Button label={t('Xác nhận')} size="md" onPress={() => setVerdictResult('CONFIRMED')} style={styles.action} />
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
        // Người không được kết luận (mở bằng link có ?verdict) thì không mở sheet
        result={canVerdict ? verdictResult : null}
        // Mở lại cùng kết luận thì ghi chú cũ có sẵn để sửa, như web
        initialNote={verdict && verdict.result === verdictResult ? (verdict.note ?? '') : ''}
        // Đổi bác bỏ sang đúng: cảnh báo trở lại trạng thái trước khi bị bác bỏ và chủ trại được báo lại
        restoreStatus={alert.status === 'DISMISSED' && verdictResult === 'CONFIRMED' ? (alert.previous_status ?? 'ACTIVE') : null}
        onClose={() => setVerdictResult(null)}
        onDone={needsVisit => {
          setVerdictResult(null)
          setChangingVerdict(false)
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
  titleBlock: { gap: Spacing.sm, alignItems: 'flex-start' },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderTopWidth: BorderWidth.hairline,
  },
  action: { flexGrow: 1 },
  pendingVerdict: { gap: Spacing.sm },
  infoCard: { gap: Spacing.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  section: { gap: Spacing.sm },
  sectionCard: { gap: Spacing.xs },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.xs },
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: Radius.md },
})
