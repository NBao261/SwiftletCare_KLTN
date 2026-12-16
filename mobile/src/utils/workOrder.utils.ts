import type {
  Alert,
  AlertType,
  LocalPhoto,
  MaintenanceEquipment,
  OnsiteCheck,
  SiteCause,
  WorkOrder,
  WorkOrderStatus,
} from '@/types'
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

// Việc sửa chữa hay gặp khi chủ trại mở phiếu, như danh sách của web (repairJobs.ts): theo nhóm nguyên nhân tại chỗ, việc hay gặp
// lên đầu. Tiêu đề lưu vào phiếu và kỹ thuật viên đọc luôn là câu tiếng Việt, không đổi theo ngôn ngữ của người tạo
export const REPAIR_JOB_CAUSES = [
  'NOZZLE',
  'PUMP',
  'FAN',
  'SENSOR',
  'SPEAKER',
  'WATER',
  'DOOR',
] as const satisfies readonly SiteCause[]
export type RepairJobCause = (typeof REPAIR_JOB_CAUSES)[number]

export const REPAIR_JOB_TITLES: Record<RepairJobCause, string> = {
  NOZZLE: 'Kiểm tra và sửa béc phun',
  PUMP: 'Kiểm tra và sửa bơm phun sương',
  FAN: 'Kiểm tra và sửa quạt thông gió',
  SENSOR: 'Kiểm tra và sửa cảm biến',
  SPEAKER: 'Kiểm tra và sửa loa dẫn dụ',
  WATER: 'Kiểm tra nước và đường ống',
  DOOR: 'Kiểm tra cửa ra vào',
}

// '' = chưa chọn; OTHER = việc khác, người tạo tự nhập
export type RepairJobChoice = RepairJobCause | 'OTHER' | ''

// Tiêu đề phiếu từ việc đã chọn; rỗng khi chưa chọn hoặc "Việc khác" chưa nhập
export function getRepairJobTitle(choice: RepairJobChoice, otherTitle: string): string {
  if (choice === '') return ''
  if (choice === 'OTHER') return otherTitle.trim()
  return REPAIR_JOB_TITLES[choice]
}

// Lựa chọn ban đầu khi mở từ cảnh báo có tiêu đề điền sẵn: trùng một việc trong danh sách thì chọn việc đó, khác thì là "Việc khác"
// với đúng tiêu đề ấy để người tạo sửa
export function getRepairJobChoice(title: string | undefined): { choice: RepairJobChoice; otherTitle: string } {
  const trimmed = title?.trim() ?? ''
  if (!trimmed) return { choice: '', otherTitle: '' }
  const cause = REPAIR_JOB_CAUSES.find(item => REPAIR_JOB_TITLES[item] === trimmed)
  return cause ? { choice: cause, otherTitle: '' } : { choice: 'OTHER', otherTitle: trimmed }
}

// Cảnh báo thiết bị cần nguyên nhân tại chỗ (null: Work Order không gắn cảnh báo)
export function isCauseAlertType(alertType: AlertType | null | undefined): boolean {
  return alertType ? CAUSE_ALERT_TYPES.has(alertType) : false
}

// Work Order còn mở: chưa đóng, chưa huỷ (khớp ?open=true của backend)
const OPEN_STATUSES: ReadonlySet<WorkOrderStatus> = new Set([
  'OPEN',
  'IN_PROGRESS',
  'WAITING_PARTS',
  'VERIFYING',
  'AWAITING_APPROVAL',
])

export function isWorkOrderOpen(status: WorkOrderStatus): boolean {
  return OPEN_STATUSES.has(status)
}

// Ai thao tác trên phiếu, như web: chủ trại mọi việc, kỹ thuật viên bắt đầu và báo xong phiếu của nhà được giao, chuyên gia chỉ đọc
export type WorkOrderActor = 'owner' | 'technician' | 'reader'

// Thao tác trên một phiếu (OPS-FR-002, 004), cùng tên với web
export type WorkOrderAction = 'start' | 'done' | 'approve' | 'reopen' | 'reassign' | 'cancel'

// Việc chính, hiện thành nút trên dòng danh sách; các việc còn lại nằm trong nút ⋯ (như bảng của web)
export const PRIMARY_WORK_ORDER_ACTIONS: readonly WorkOrderAction[] = ['start', 'done', 'approve']

// Thao tác theo trạng thái và người xem, đúng trạng thái backend nhận (cùng workOrderActions của web): chờ duyệt thì duyệt, mở lại;
// mới mở thì bắt đầu, giao lại, huỷ; đang làm thì báo xong, giao lại, huỷ; đang kiểm phục hồi chỉ huỷ. Phiếu phòng ngừa không huỷ
// được (backend 409, xoá kế hoạch ở web). Kỹ thuật viên chỉ bắt đầu và báo xong
export function getWorkOrderActions(
  workOrder: Pick<WorkOrder, 'status' | 'kind'> & Partial<Pick<WorkOrder, 'node_id'>>,
  actor: WorkOrderActor,
): WorkOrderAction[] {
  const { status } = workOrder
  if (actor === 'reader') return []
  // Phiếu lắp đặt chưa đăng ký thiết bị: chưa báo xong được (backend 422), như web
  const withoutBlocked = (actions: WorkOrderAction[]) =>
    needsDeviceRegistration(workOrder) ? actions.filter(action => action !== 'done') : actions
  if (actor === 'technician') {
    if (status === 'OPEN') return ['start']
    return withoutBlocked(status === 'IN_PROGRESS' ? ['done'] : [])
  }
  let actions: WorkOrderAction[] = []
  if (status === 'AWAITING_APPROVAL') actions = ['approve', 'reopen']
  if (status === 'OPEN') actions = ['start', 'reassign', 'cancel']
  if (status === 'IN_PROGRESS') actions = ['done', 'reassign', 'cancel']
  // Chờ máy thay (OPS-FR-011): nhận máy ở thẻ Máy thay của chi tiết phiếu
  if (status === 'WAITING_PARTS') actions = ['reassign', 'cancel']
  if (status === 'VERIFYING') actions = ['cancel']
  // Phiếu phòng ngừa và lắp đặt không huỷ riêng được (backend 409): xoá kế hoạch bảo trì, huỷ kế hoạch lắp đặt
  return withoutBlocked(hasChecklist(workOrder) ? actions.filter(action => action !== 'cancel') : actions)
}

// Phiếu kiểm bằng checklist: phòng ngừa và lắp đặt
export function hasChecklist(workOrder: Pick<WorkOrder, 'kind'>): boolean {
  return workOrder.kind !== 'REPAIR'
}

// Phiếu lắp đặt chưa đăng ký thiết bị (FARM-FR-019): đăng ký bằng luồng thêm thiết bị trước khi báo xong
export function needsDeviceRegistration(workOrder: Pick<WorkOrder, 'kind'> & Partial<Pick<WorkOrder, 'node_id'>>): boolean {
  return workOrder.kind === 'INSTALLATION' && !workOrder.node_id
}

// Quản trị viên đã cấp máy thay mà chưa ai nhận (OPS-FR-011)
export function canReceiveReplacement(workOrder: Pick<WorkOrder, 'status' | 'replacement'>): boolean {
  return (
    workOrder.status === 'WAITING_PARTS' && Boolean(workOrder.replacement?.allocated_at) && !workOrder.replacement?.received_at
  )
}

// Câu nhắc bước tiếp theo của kỹ thuật viên trên chi tiết phiếu (OPS-FR-002, BR-39…41); phiếu đã đóng hoặc huỷ thì không nhắc
export function getTechnicianStepHint(
  workOrder: Pick<WorkOrder, 'status' | 'kind'> & Partial<Pick<WorkOrder, 'replacement' | 'node_id'>>,
): string | null {
  switch (workOrder.status) {
    case 'OPEN':
      return 'Tới nhà thì bấm Bắt đầu làm.'
    case 'IN_PROGRESS':
      if (workOrder.kind === 'INSTALLATION') {
        return workOrder.node_id
          ? 'Ghi từng mục checklist lắp đặt, đủ mục thì báo đã làm xong.'
          : 'Thiết lập thiết bị của phiếu, ghi checklist lắp đặt rồi báo đã làm xong.'
      }
      return workOrder.kind === 'PREVENTIVE'
        ? 'Ghi từng mục checklist, đủ mục thì báo đã làm xong.'
        : 'Làm xong thì báo kèm nguyên nhân và ảnh.'
    // Chờ thiết bị thay (OPS-FR-011): Quản trị viên cấp xong thì quét nhãn nhận máy ngay trên phiếu
    case 'WAITING_PARTS':
      return workOrder.replacement?.allocated_at && !workOrder.replacement.received_at
        ? 'Quản trị viên đã cấp thiết bị thay: quét nhãn nhận máy ở khối Thiết bị thay từ kho.'
        : 'Đang chờ Quản trị viên cấp thiết bị thay.'
    case 'VERIFYING':
      return workOrder.kind === 'INSTALLATION'
        ? 'Đã báo xong. Hệ thống đang chờ thiết bị gửi đủ dữ liệu.'
        : 'Đã báo xong. Hệ thống đang chờ dữ liệu phục hồi.'
    case 'AWAITING_APPROVAL':
      return 'Đã báo xong. Đang chờ chủ trại duyệt.'
    default:
      return null
  }
}

// Lọc trạng thái như tab của web: 'open' = chưa đóng, chưa huỷ (mặc định); 'all' = mọi phiếu; hoặc một trạng thái
export type WorkOrderStatusFilter = 'open' | 'all' | WorkOrderStatus

// Thứ tự tab như web: việc còn làm trước, đã đóng sau; đang kiểm dữ liệu và đã huỷ xem ở "Tất cả"
export const WORK_ORDER_STATUS_FILTERS: readonly WorkOrderStatusFilter[] = [
  'open',
  'OPEN',
  'IN_PROGRESS',
  'WAITING_PARTS',
  'AWAITING_APPROVAL',
  'CLOSED',
  'all',
]

// Tên tab trạng thái, cùng web (khoá dịch của t)
export const WORK_ORDER_STATUS_FILTER_LABELS: Record<WorkOrderStatusFilter, string> = {
  open: 'Chưa đóng',
  OPEN: 'Chưa bắt đầu',
  IN_PROGRESS: 'Đang làm',
  WAITING_PARTS: 'Chờ thiết bị thay',
  VERIFYING: 'Đang kiểm dữ liệu',
  AWAITING_APPROVAL: 'Chờ duyệt',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã huỷ',
  all: 'Tất cả',
}

// Tham số GET /work-orders của một tab
export function getStatusFilterQuery(filter: WorkOrderStatusFilter): { status?: WorkOrderStatus; open?: 'true' } {
  if (filter === 'open') return { open: 'true' }
  if (filter === 'all') return {}
  return { status: filter }
}

// Phiếu sửa chữa chờ duyệt mà hệ thống không kiểm phục hồi bằng dữ liệu (BR-41): chủ trại phải kiểm tại nhà trước khi duyệt.
// Không dựa vào verified_at: backend đặt mốc đó cả khi chuyển chờ duyệt mà không kiểm được. Phiếu phòng ngừa kiểm bằng checklist,
// phiếu lắp đặt chỉ tới chờ duyệt khi hệ thống đã kiểm vận hành xong (FARM-FR-019, như approve.descInstallation của web)
export function isApprovalUnverified(
  workOrder: Pick<WorkOrder, 'status' | 'kind' | 'alert_id' | 'alert_type' | 'device_left' | 'outcome'>,
): boolean {
  if (workOrder.kind === 'PREVENTIVE' || workOrder.kind === 'INSTALLATION') return false
  return workOrder.status === 'AWAITING_APPROVAL' && !hasRecoveryCheck(workOrder)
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

// Báo xong có được hệ thống kiểm dữ liệu phục hồi không (BR-41): chỉ Work Order gắn cảnh báo, trừ loại chưa có dữ liệu để kiểm,
// phiếu có thiết bị đã bị gỡ, thay, dời (cảnh báo đóng theo việc đó chứ không theo dữ liệu) và phiếu kết luận báo động giả (OPS-FR-010:
// không có gì để phục hồi, như isRecoveryUnverified của web)
export function hasRecoveryCheck(
  workOrder: Pick<WorkOrder, 'alert_id' | 'alert_type' | 'device_left'> & Partial<Pick<WorkOrder, 'outcome'>>,
): boolean {
  if (!workOrder.alert_id || workOrder.device_left || workOrder.outcome === 'FALSE_ALERT') return false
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

// Kiểu ảnh backend nhận (JPEG/PNG/WebP) và dung lượng tối đa mỗi ảnh (api-spec, 5 MB như web)
const ACCEPTED_PHOTO_TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024

// Kiểu ảnh theo đuôi file; đuôi lạ thì null
function getPhotoTypeFromExtension(uri: string): string | null {
  const extension = uri.split('?')[0].split('.').pop()?.toLowerCase()
  if (extension === 'png') return 'image/png'
  if (extension === 'webp') return 'image/webp'
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg'
  return null
}

// Kiểu ảnh gửi đi: kiểu thư viện báo, rồi theo đuôi file; camera trả JPEG
function getPhotoType(photo: LocalPhoto): string {
  if (photo.type && ACCEPTED_PHOTO_TYPES.has(photo.type)) return photo.type
  return getPhotoTypeFromExtension(photo.uri) ?? 'image/jpeg'
}

// Một ảnh thư viện trả về: đường dẫn, kiểu và dung lượng (máy có thể không báo hai thứ sau)
export interface PickedPhoto {
  uri: string
  mimeType?: string | null
  fileSize?: number | null
}

// Tách ảnh chọn từ thư viện: nhận JPEG/PNG/WebP tối đa 5 MB như ô chọn file của web; ảnh khác kiểu (HEIC…) hoặc quá lớn thì bỏ
// và đếm để báo. Máy không báo dung lượng thì vẫn nhận, backend kiểm lại
export function splitPickedPhotos(picked: PickedPhoto[]): { accepted: LocalPhoto[]; rejectedCount: number } {
  const accepted: LocalPhoto[] = []
  for (const photo of picked) {
    const type = photo.mimeType ?? getPhotoTypeFromExtension(photo.uri)
    const isTooLarge = typeof photo.fileSize === 'number' && photo.fileSize > PHOTO_MAX_BYTES
    if (type && ACCEPTED_PHOTO_TYPES.has(type) && !isTooLarge) accepted.push({ uri: photo.uri, type })
  }
  return { accepted, rejectedCount: picked.length - accepted.length }
}

// Phiếu bảo trì, lắp đặt phải có ít nhất 1 ảnh bằng chứng khi báo xong (OPS-FR-008, FARM-FR-019; backend MIN_PREVENTIVE_PHOTOS):
// ảnh của phiếu, ảnh một mục checklist hoặc ảnh chọn lần này — như missingMaintenancePhoto của web
export const MIN_EVIDENCE_PHOTOS = 1
export function isEvidencePhotoMissing(
  workOrder: Pick<WorkOrder, 'kind' | 'photo_urls' | 'checklist'>,
  newPhotoCount: number,
): boolean {
  if (workOrder.kind === 'REPAIR') return false
  return getSavedEvidencePhotoCount(workOrder) + newPhotoCount < MIN_EVIDENCE_PHOTOS
}

// Số ảnh bằng chứng phiếu đã có: ảnh của phiếu cộng ảnh các mục checklist
export function getSavedEvidencePhotoCount(workOrder: Pick<WorkOrder, 'photo_urls' | 'checklist'>): number {
  return (workOrder.photo_urls?.length ?? 0) + (workOrder.checklist ?? []).filter(item => item.photo_url).length
}

// Một phần file của multipart/form-data trong React Native: { uri, name, type }
export function buildPhotoPart(photo: LocalPhoto, name: string): { uri: string; name: string; type: string } {
  const type = getPhotoType(photo)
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
  if (workOrder.kind === 'REPAIR' && workOrder.alert_type)
    return t('Sửa chữa: {name}', { name: getAlertTypeLabel(workOrder.alert_type) })
  if (title.startsWith(REPAIR_PREFIX)) return t('Sửa chữa: {name}', { name: title.slice(REPAIR_PREFIX.length) })
  const due = DUE_PATTERN.exec(title)
  if (!due) return title
  const equipmentText = due[1].toLowerCase()
  const equipment = EQUIPMENT_KEYWORDS.find(([keyword]) => equipmentText.includes(keyword))?.[1]
  if (!equipment) return title
  return t('Đến hạn {equipment} · {place}', { equipment: getMaintenanceEquipmentLabel(equipment), place: due[2] })
}

// Tên người theo id cho diễn biến của phiếu, như web: thành viên farm (GET /farms/{id}), rồi người làm, người tạo của chính phiếu —
// để kỹ thuật viên (không đọc được tên thành viên khác) vẫn thấy tên những người này
export function getWorkOrderPersonNames(
  workOrder: Pick<WorkOrder, 'assignee' | 'opened_by'>,
  members: { user_id: string; full_name?: string }[],
): Map<string, string> {
  const names = new Map<string, string>()
  for (const member of members) {
    if (member.full_name) names.set(member.user_id, member.full_name)
  }
  for (const person of [workOrder.assignee, workOrder.opened_by]) {
    if (person?.full_name && !names.has(person._id)) names.set(person._id, person.full_name)
  }
  return names
}
