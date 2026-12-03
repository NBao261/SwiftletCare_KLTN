import type { Alert, AlertType, LocalPhoto, MaintenanceEquipment, OnsiteCheck, SiteCause, WorkOrder, WorkOrderStatus } from '@/types'
import { getCurrentLanguage, t } from '@/utils/i18n.utils'
import { getAlertTypeLabel, getMaintenanceEquipmentLabel } from '@/utils/label.utils'

// Loại cảnh báo thiết bị phải ghi nguyên nhân tại chỗ khi đóng Work Order (ALERT-FR-018, backend 422 nếu thiếu) — cũng là loại
// hiện ô chọn nguyên nhân khi xác nhận cảnh báo
const CAUSE_ALERT_TYPES: ReadonlySet<AlertType> = new Set([
  'MISTING_INEFFECTIVE',
  'ACTUATOR_FAULT',
  'SENSOR_FAULT',
  'RS485_BUS_FAILURE',
  'SPEAKER_FAILURE',
])

// Các nguyên nhân tại chỗ theo thứ tự hiện trên form (ALERT-FR-018)
export const SITE_CAUSES: readonly SiteCause[] = ['WATER', 'NOZZLE', 'PUMP', 'FAN', 'DOOR', 'SENSOR', 'SPEAKER', 'OTHER']

// Cảnh báo thiết bị cần nguyên nhân tại chỗ (null: Work Order không gắn cảnh báo)
export function isCauseAlertType(alertType: AlertType | null | undefined): boolean {
  return alertType ? CAUSE_ALERT_TYPES.has(alertType) : false
}

// Work Order còn mở: chưa đóng, chưa huỷ (khớp ?open=true của backend)
const OPEN_STATUSES: ReadonlySet<WorkOrderStatus> = new Set(['OPEN', 'IN_PROGRESS', 'VERIFYING', 'AWAITING_APPROVAL'])

export function isWorkOrderOpen(status: WorkOrderStatus): boolean {
  return OPEN_STATUSES.has(status)
}

// Bước tiếp theo người làm bấm được trên mobile (OPS-FR-002): OPEN → bắt đầu, IN_PROGRESS → báo xong; duyệt, mở lại, huỷ, giao
// lại là việc của Farm Owner trên web (OPS-FR-004)
export type WorkOrderAction = 'start' | 'done'

export function getWorkOrderAction(status: WorkOrderStatus): WorkOrderAction | null {
  if (status === 'OPEN') return 'start'
  if (status === 'IN_PROGRESS') return 'done'
  return null
}

// Câu nhắc bước tiếp theo của kỹ thuật viên trên chi tiết phiếu (OPS-FR-002, BR-39…41); phiếu đã đóng hoặc huỷ thì không nhắc
export function getTechnicianStepHint(workOrder: Pick<WorkOrder, 'status' | 'kind'>): string | null {
  switch (workOrder.status) {
    case 'OPEN':
      return 'Tới nhà thì bấm Bắt đầu làm.'
    case 'IN_PROGRESS':
      return workOrder.kind === 'PREVENTIVE'
        ? 'Ghi từng mục checklist, đủ mục thì báo đã làm xong.'
        : 'Làm xong thì báo kèm nguyên nhân và ảnh.'
    case 'VERIFYING':
      return 'Đã báo xong. Hệ thống đang chờ dữ liệu phục hồi.'
    case 'AWAITING_APPROVAL':
      return 'Đã báo xong. Đang chờ chủ trại duyệt.'
    default:
      return null
  }
}

// Quyết định của chủ trại trên một phiếu (OPS-FR-004), theo đúng trạng thái backend nhận: duyệt, mở lại khi chờ duyệt; huỷ phiếu
// sửa chữa khi mới mở, đang làm, đang kiểm phục hồi (phiếu phòng ngừa thì xoá kế hoạch ở web); giao lại khi mới mở, đang làm
export type OwnerWorkOrderAction = 'approve' | 'reopen' | 'cancel' | 'reassign'

export function getOwnerWorkOrderActions(workOrder: Pick<WorkOrder, 'status' | 'kind'>): OwnerWorkOrderAction[] {
  const { status, kind } = workOrder
  if (status === 'AWAITING_APPROVAL') return ['approve', 'reopen']
  const actions: OwnerWorkOrderAction[] = []
  if (kind === 'REPAIR' && (status === 'OPEN' || status === 'IN_PROGRESS' || status === 'VERIFYING')) actions.push('cancel')
  if (status === 'OPEN' || status === 'IN_PROGRESS') actions.push('reassign')
  return actions
}

// Phiếu sửa chữa chờ duyệt mà hệ thống không kiểm phục hồi bằng dữ liệu (BR-41): chủ trại phải kiểm tại nhà trước khi duyệt.
// Không dựa vào verified_at: backend đặt mốc đó cả khi chuyển chờ duyệt mà không kiểm được. Phiếu phòng ngừa kiểm bằng checklist
export function isApprovalUnverified(
  workOrder: Pick<WorkOrder, 'status' | 'kind' | 'alert_id' | 'alert_type' | 'device_left'>,
): boolean {
  return workOrder.status === 'AWAITING_APPROVAL' && workOrder.kind !== 'PREVENTIVE' && !hasRecoveryCheck(workOrder)
}

// Người nhận được khi giao lại: kỹ thuật viên của nhà trừ người đang giữ phiếu (backend 400 với người không phải thợ của nhà)
export function getReassignCandidates<Candidate extends { userId: string }>(
  technicians: Candidate[],
  currentAssigneeId: string | undefined,
): Candidate[] {
  return technicians.filter(technician => technician.userId !== currentAssigneeId)
}

// Yêu cầu kiểm tra tại chỗ đã được trả lời: có điều quan sát hoặc lúc trả lời. Spec ghi observation null khi chưa trả lời, nhưng
// bản ghi cũ có thể thiếu hẳn khoá (undefined) — cả hai đều là chưa trả lời
export function isOnsiteCheckAnswered(check: OnsiteCheck): boolean {
  return check.observation != null || check.answered_at != null
}

// Yêu cầu kiểm tra tại chỗ còn chờ thợ trả lời (EXPERT-FR-021): backend tạo đúng một yêu cầu mỗi cảnh báo suy luận
export function getPendingOnsiteCheck(alert: Pick<Alert, 'onsite_checks'>): OnsiteCheck | null {
  return alert.onsite_checks?.find(check => !isOnsiteCheckAnswered(check)) ?? null
}

// Loại cảnh báo backend chưa có dữ liệu để kiểm phục hồi sau khi báo xong (BR-41, UNVERIFIABLE_RECOVERY của workOrder.service):
// chuyển chờ duyệt kèm ghi chú để chủ trại kiểm tại chỗ
const UNVERIFIABLE_RECOVERY_TYPES: ReadonlySet<AlertType> = new Set(['ACTUATOR_FAULT', 'SPEAKER_FAILURE', 'UNEXPECTED_RESTART'])

// Số phút dữ liệu phải giữ phục hồi sau khi báo xong (Report 3 BR-41, recovery_verify_min ở §4.5; backend RECOVERY_VERIFY_MIN)
export const RECOVERY_VERIFY_MINUTES = 10

// Báo xong có được hệ thống kiểm dữ liệu phục hồi không (BR-41): chỉ Work Order gắn cảnh báo, trừ loại chưa có dữ liệu để kiểm
// và phiếu có thiết bị đã bị gỡ, thay, dời (cảnh báo đóng theo việc đó chứ không theo dữ liệu)
export function hasRecoveryCheck(workOrder: Pick<WorkOrder, 'alert_id' | 'alert_type' | 'device_left'>): boolean {
  if (!workOrder.alert_id || workOrder.device_left) return false
  return !workOrder.alert_type || !UNVERIFIABLE_RECOVERY_TYPES.has(workOrder.alert_type)
}

// Các mốc của Work Order đã xảy ra, theo thứ tự vòng đời (SM-19): mở, bắt đầu, báo xong, chuyển chờ duyệt, đóng. Mốc chờ duyệt
// chỉ gọi là "dữ liệu đã phục hồi" khi hệ thống thật sự kiểm được dữ liệu
export function getWorkOrderMilestones(workOrder: WorkOrder): { label: string; time: string }[] {
  const milestones = [
    { label: t('Mở lúc'), time: workOrder.opened_at },
    { label: t('Bắt đầu'), time: workOrder.started_at },
    { label: t('Báo xong'), time: workOrder.done_at },
    // Phiếu phòng ngừa được kiểm bằng checklist đủ, chuyển chờ duyệt ngay lúc báo xong (BR-41); phiếu sửa chữa chỉ gọi
    // là dữ liệu đã phục hồi khi hệ thống kiểm được dữ liệu của loại sự cố đó
    {
      label: workOrder.kind !== 'PREVENTIVE' && hasRecoveryCheck(workOrder) ? t('Dữ liệu đã phục hồi') : t('Chuyển chờ duyệt'),
      time: workOrder.verified_at,
    },
    { label: t('Đóng lúc'), time: workOrder.closed_at },
  ]
  return milestones.flatMap(item => (item.time ? [{ label: item.label, time: item.time }] : []))
}

// Dòng báo thiết bị đã rời chỗ ở chi tiết phiếu; null khi thiết bị còn ở chỗ
export function getDeviceLeftLabel(workOrder: Pick<WorkOrder, 'device_left'>): string | null {
  if (!workOrder.device_left) return null
  if (workOrder.device_left.kind === 'REMOVED') return t('Thiết bị đã bị gỡ')
  if (workOrder.device_left.kind === 'REPLACED') return t('Thiết bị đã được thay')
  return t('Thiết bị đã được dời Zone')
}

// Kiểu ảnh theo đuôi file; backend nhận JPEG/PNG/WebP, camera trả JPEG
function getPhotoType(uri: string): string {
  const extension = uri.split('?')[0].split('.').pop()?.toLowerCase()
  if (extension === 'png') return 'image/png'
  if (extension === 'webp') return 'image/webp'
  return 'image/jpeg'
}

// Một phần file của multipart/form-data trong React Native: { uri, name, type }
export function buildPhotoPart(photo: LocalPhoto, name: string): { uri: string; name: string; type: string } {
  const type = getPhotoType(photo.uri)
  const extension = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'
  return { uri: photo.uri, name: `${name}.${extension}`, type }
}

// Số ảnh tối đa gửi kèm khi báo xong Work Order (api-spec: tối đa 5 ảnh, mỗi ảnh ≤ 5 MB)
export const WORK_ORDER_MAX_PHOTOS = 5

// Số ảnh còn chụp thêm được khi báo xong: giới hạn tính cho cả Work Order, ảnh của lần báo xong trước (trước khi bị mở lại) vẫn giữ
export function getRemainingPhotoSlots(workOrder: Pick<WorkOrder, 'photo_urls'>): number {
  return Math.max(0, WORK_ORDER_MAX_PHOTOS - (workOrder.photo_urls?.length ?? 0))
}

// Từ khoá tên thiết bị trong tiêu đề phiếu phòng ngừa backend ghép (maintenance.service, relayUsage.service: "Đến hạn [bảo trì]
// {thiết bị} · {nơi}"), xét theo thứ tự này: "vệ sinh cảm biến" phải khớp trước "hiệu chuẩn cảm biến"
const EQUIPMENT_KEYWORDS: readonly [string, MaintenanceEquipment][] = [
  ['hiệu chuẩn', 'CALIBRATION'],
  ['béc phun', 'NOZZLE'],
  ['cảm biến', 'SENSOR'],
  ['bơm', 'PUMP'],
  ['quạt', 'FAN'],
]
const REPAIR_PREFIX = 'Sửa chữa: '
const DUE_PATTERN = /^Đến hạn (?:bảo trì )?(.+?) · (.+)$/

// Tiêu đề phiếu theo ngôn ngữ của app. Backend lưu tiêu đề tiếng Việt ghép sẵn ("Sửa chữa: {tiêu đề cảnh báo}", "Đến hạn
// {thiết bị} · {nơi}"), nên ở tiếng Anh app dựng lại phần do hệ thống viết từ loại cảnh báo / thiết bị; chữ người dùng gõ (tên
// nhà, mục checklist, tiêu đề phiếu tự mở hay của luật khuyến nghị) giữ nguyên
export function getWorkOrderTitle(workOrder: Pick<WorkOrder, 'title' | 'kind' | 'alert_type'>): string {
  const { title } = workOrder
  if (getCurrentLanguage() === 'vi') return title
  if (workOrder.kind === 'REPAIR' && workOrder.alert_type) return t('Sửa chữa: {name}', { name: getAlertTypeLabel(workOrder.alert_type) })
  if (title.startsWith(REPAIR_PREFIX)) return t('Sửa chữa: {name}', { name: title.slice(REPAIR_PREFIX.length) })
  const due = DUE_PATTERN.exec(title)
  if (!due) return title
  const equipmentText = due[1].toLowerCase()
  const equipment = EQUIPMENT_KEYWORDS.find(([keyword]) => equipmentText.includes(keyword))?.[1]
  if (!equipment) return title
  return t('Đến hạn {equipment} · {place}', { equipment: getMaintenanceEquipmentLabel(equipment), place: due[2] })
}
