import type {
  InstallationLineState,
  InstallationPlan,
  InstallationPlanInput,
  InstallationPlanLine,
  InstallationPlanStatus,
  InstallationProblem,
  SkipChecklist,
} from '@/types'
import { t } from '@/utils/i18n.utils'

// Giới hạn form, khớp validator của backend (api-spec InstallationPlanInput); mỗi Zone một Bộ điều khiển
export const MAX_CAMERAS_PER_HOUSE = 2
export const PLAN_NOTE_MAX_LENGTH = 1000
export const MAX_EXTRA_CHECKLIST = 10
export const EXTRA_CHECKLIST_MAX_LENGTH = 200
export const CANCEL_REASON_MAX_LENGTH = 1000

const CLOSED_STATUSES: readonly InstallationPlanStatus[] = ['COMMISSIONED', 'CANCELLED']

// Các bước của kế hoạch theo thứ tự (CANCELLED không phải một bước)
export const PLAN_STEPS: readonly InstallationPlanStatus[] = ['DRAFT', 'SUBMITTED', 'ALLOCATED', 'INSTALLING', 'COMMISSIONED']

// Danh sách backend trả mới cập nhật trước: kế hoạch chưa xong (mỗi nhà tối đa một) và kế hoạch đã xong gần nhất
export function splitPlans(plans: readonly InstallationPlan[]): {
  open: InstallationPlan | null
  lastClosed: InstallationPlan | null
} {
  return {
    open: plans.find(plan => !CLOSED_STATUSES.includes(plan.status)) ?? null,
    lastClosed: plans.find(plan => CLOSED_STATUSES.includes(plan.status)) ?? null,
  }
}

// Thiết bị của dòng đã lắp rồi bị gỡ khỏi nhà: không còn vận hành, máy kho thôi bị kế hoạch giữ
export function isLineRemoved(line: Pick<InstallationPlanLine, 'node'>): boolean {
  return Boolean(line.node?.decommissioned_at)
}

// Số thiết bị đã nhận, đang vận hành trên tổng số dòng; máy đã gỡ khỏi nhà không còn tính vào kế hoạch, như web và như lúc
// backend đóng kế hoạch
export function getPlanProgress(plan: Pick<InstallationPlan, 'devices'>): {
  commissioned: number
  received: number
  total: number
} {
  const lines = plan.devices.filter(line => !isLineRemoved(line))
  return {
    commissioned: lines.filter(line => line.state === 'COMMISSIONED').length,
    received: lines.filter(line => Boolean(line.received_at)).length,
    total: lines.length,
  }
}

export type PlanAction = 'edit' | 'submit' | 'cancel' | 'receive'

// Nút của cả kế hoạch theo trạng thái, như web: chủ trại sửa, gửi, huỷ khi chưa nhận máy; nhận máy khi đã cấp
export function getPlanActions(status: InstallationPlanStatus): PlanAction[] {
  if (status === 'DRAFT') return ['edit', 'submit', 'cancel']
  if (status === 'SUBMITTED') return ['cancel']
  if (status === 'ALLOCATED') return ['receive', 'cancel']
  if (status === 'INSTALLING') return ['receive']
  return []
}

// Kỹ thuật viên của nhà (FARM-FR-018, 019): không lập, sửa, gửi, huỷ; chỉ nhận máy khi đã cấp và báo thiếu hay hỏng từng dòng
export function getTechnicianPlanActions(status: InstallationPlanStatus): PlanAction[] {
  return status === 'ALLOCATED' || status === 'INSTALLING' ? ['receive'] : []
}

// Kế hoạch kỹ thuật viên cần biết: đã gửi trở đi (bản nháp còn là việc của chủ trại)
export function isPlanShownToTechnician(plan: Pick<InstallationPlan, 'status'> | null): plan is InstallationPlan {
  return plan !== null && plan.status !== 'DRAFT'
}

// Báo thiếu hay hỏng: dòng đã cấp máy mà máy chưa đăng ký, kế hoạch đang nhận máy (máy đã đăng ký thì đi luồng thay thiết bị)
export function canReportLine(line: Pick<InstallationPlanLine, 'state'>, status: InstallationPlanStatus): boolean {
  return (status === 'ALLOCATED' || status === 'INSTALLING') && (line.state === 'ALLOCATED' || line.state === 'RECEIVED')
}

// Nút "Đã nhận" của một dòng, như web: máy đã cấp mà chưa nhận (kể cả đã đăng ký trước), hoặc đã nhận mà lỗi mở phiếu lắp đặt; phải
// biết mã để đối chiếu với nhãn trên máy
export function canReceiveLine(
  line: Pick<InstallationPlanLine, 'device_id' | 'received_at' | 'work_order' | 'node'>,
  status: InstallationPlanStatus,
): boolean {
  const isWaiting = (!line.received_at || !line.work_order) && !isLineRemoved(line)
  return (status === 'ALLOCATED' || status === 'INSTALLING') && isWaiting && Boolean(line.device_id)
}

const PLAN_STATUS_LABELS: Record<InstallationPlanStatus, string> = {
  DRAFT: 'Nháp',
  SUBMITTED: 'Chờ cấp thiết bị',
  ALLOCATED: 'Đã cấp thiết bị',
  INSTALLING: 'Đang lắp đặt',
  COMMISSIONED: 'Đã đưa vào vận hành',
  CANCELLED: 'Đã huỷ',
}

const LINE_STATE_LABELS: Record<InstallationLineState, string> = {
  PLANNED: 'Chờ cấp thiết bị',
  ALLOCATED: 'Đã cấp, chờ nhận',
  RECEIVED: 'Đã nhận, chờ lắp',
  REPLACEMENT_REQUESTED: 'Chờ thiết bị thay',
  INSTALLED: 'Đã lắp, đang kiểm tra',
  COMMISSIONED: 'Đang vận hành',
}

const PROBLEM_LABELS: Record<InstallationProblem, string> = {
  MISSING: 'Không có trong hàng nhận',
  DEFECTIVE: 'Hỏng khi nhận',
}

// Chữ trạng thái kế hoạch, dòng thiết bị và vấn đề khi nhận, cùng web (enumLabels.i18n.ts)
export function getPlanStatusLabel(status: InstallationPlanStatus): string {
  return t(PLAN_STATUS_LABELS[status])
}

export function getLineStateLabel(state: InstallationLineState): string {
  return t(LINE_STATE_LABELS[state])
}

// Chữ trạng thái của một dòng: máy đã gỡ khỏi nhà thì nói vậy thay cho "Đang vận hành"
export function getLineLabel(line: Pick<InstallationPlanLine, 'state' | 'node'>): string {
  return isLineRemoved(line) ? t('Đã gỡ khỏi nhà') : getLineStateLabel(line.state)
}

export function getProblemLabel(problem: InstallationProblem): string {
  return t(PROBLEM_LABELS[problem])
}

// Mã trên nhãn của máy mà một phiếu lắp đặt phải lắp: phiếu chỉ giữ id kế hoạch và id dòng, mã nằm ở dòng của kế hoạch. Không tìm
// thấy (kế hoạch chưa tải, dòng chưa cấp máy) thì chuỗi rỗng — sheet thêm thiết bị bắt đầu trống như mở từ danh sách thiết bị
export function getInstallationDeviceId(
  plans: readonly Pick<InstallationPlan, '_id' | 'devices'>[],
  workOrder: { installation_plan_id?: string | null; installation_line_id?: string | null },
): string {
  const plan = plans.find(item => item._id === workOrder.installation_plan_id)
  return plan?.devices.find(line => line._id === workOrder.installation_line_id)?.device_id ?? ''
}

// Dòng thiết bị cần người dùng làm tiếp (nhận máy, lắp, chờ máy thay): hiện cam; dòng đang vận hành hay chờ cấp thì xám
export function isLineWaitingForUser(state: InstallationLineState): boolean {
  return state === 'ALLOCATED' || state === 'RECEIVED' || state === 'REPLACEMENT_REQUESTED'
}

// Form lập hoặc sửa kế hoạch: Zone nào lắp Bộ điều khiển, số camera, ghi chú, mục checklist thêm, mục có sẵn bị bỏ chọn
export interface PlanForm {
  controllerZoneIds: string[]
  cameras: number
  note: string
  extraChecklist: string[]
  skipChecklist: SkipChecklist
}

export const EMPTY_PLAN_FORM: PlanForm = {
  controllerZoneIds: [],
  cameras: 0,
  note: '',
  extraChecklist: [],
  skipChecklist: { SENSOR: [], CAMERA: [] },
}

// Mục checklist có sẵn của mỗi loại máy, đúng chữ và thứ tự của backend (skip_checklist gửi số thứ tự) và web; dịch qua t() khi hiện
export const DEFAULT_CHECKLIST_ITEMS: Record<keyof SkipChecklist, readonly string[]> = {
  SENSOR: ['Ảnh vị trí lắp Bộ điều khiển', 'Ảnh dây và nguồn', 'Mọi cảm biến đã nối và có số đo', 'Nhãn thiết bị còn đọc được'],
  CAMERA: ['Ảnh vị trí Camera đếm chim', 'Camera thấy rõ lỗ ra vào', 'Nhãn thiết bị còn đọc được'],
}

// Loại máy kế hoạch đang lắp: chỉ hiện mục kiểm của loại có trong kế hoạch
export function getPlannedKinds(form: Pick<PlanForm, 'controllerZoneIds' | 'cameras'>): (keyof SkipChecklist)[] {
  const kinds: (keyof SkipChecklist)[] = []
  if (form.controllerZoneIds.length > 0) kinds.push('SENSOR')
  if (form.cameras > 0) kinds.push('CAMERA')
  return kinds
}

// Bỏ hay chọn lại một mục có sẵn
export function toggleSkippedItem(skipped: SkipChecklist, kind: keyof SkipChecklist, index: number): SkipChecklist {
  const items = skipped[kind]
  return {
    ...skipped,
    [kind]: items.includes(index)
      ? items.filter(item => item !== index)
      : [...items, index].sort((first, second) => first - second),
  }
}

// Số mục kỹ thuật viên thấy trên một phiếu của loại máy đó, như web: mục có sẵn còn chọn cộng mục thêm, không lặp
export function getChecklistCount(form: PlanForm, kind: keyof SkipChecklist): number {
  const kept = DEFAULT_CHECKLIST_ITEMS[kind].filter((_, index) => !form.skipChecklist[kind].includes(index))
  const extras = form.extraChecklist.map(item => item.trim()).filter(Boolean)
  return new Set([...kept, ...extras]).size
}

// Mục checklist soạn sẵn, cùng chữ với web (frontend/src/constants/installation.i18n.ts preset.1…11, lấy từ
// docs/hardware/components-guide.md mục 1–9, 14); dịch qua t() khi hiện
export const PRESET_CHECKLIST_ITEMS = [
  'Đủ 5 cảm biến (âm thanh, CO2, NH3, ánh sáng, nhiệt-ẩm) nối chung một đường dây, cảm biến nhiệt-ẩm ở cuối',
  'Công tắc DIP chân 5 của cảm biến nhiệt-ẩm đã bật ON',
  'Dây A, B của cảm biến không đảo; cảm biến nhiệt-ẩm có màu dây khác (dây B màu xanh lá)',
  'Đo bằng đồng hồ: 12V ở cầu đấu nguồn, 5V ở hai mạch hạ áp',
  'Phun sương 5V, quạt 12V: mỗi thiết bị lấy đúng nguồn của nó',
  'Bật thử phun sương ở Điều khiển tay, thấy ra sương',
  'Đĩa phun sương ngập 3–5 mm mặt dưới, mạch phun sương đặt chỗ khô',
  'Bật thử quạt ở Điều khiển tay, quạt quay',
  'Thẻ nhớ loa ru có file âm thanh, bật thử thấy loa phát',
  'Độ ồn đo được tăng lên khi loa phát',
  'Bộ điều khiển bắt vít chắc vào đế và hộp',
] as const

// Gợi ý cho ô "Thêm mục" như web (checklistSuggestions): mục đã dùng ở các kế hoạch trước (dùng nhiều đứng trước), rồi mục
// soạn sẵn; bỏ mục đã có trong form, không phân biệt hoa thường
export function getChecklistSuggestions(
  plans: readonly Pick<InstallationPlan, 'extra_checklist'>[],
  chosen: readonly string[],
  presets: readonly string[],
): string[] {
  const seen = new Set(chosen.map(item => item.trim().toLowerCase()))
  const counts = new Map<string, number>()
  for (const plan of plans) {
    for (const item of plan.extra_checklist) {
      const text = item.trim()
      if (text && !seen.has(text.toLowerCase())) counts.set(text, (counts.get(text) ?? 0) + 1)
    }
  }
  const used = [...counts.entries()]
    .sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0], 'vi'))
    .map(([text]) => text)
  used.forEach(text => seen.add(text.toLowerCase()))
  return [...used, ...presets.filter(text => !seen.has(text.trim().toLowerCase()))]
}

// Điền form từ kế hoạch nháp; Zone đã có Bộ điều khiển (đăng ký sau khi lập nháp) bỏ chọn vì không lắp thêm được
export function getFormFromPlan(plan: InstallationPlan, takenZoneIds: ReadonlySet<string>): PlanForm {
  return {
    controllerZoneIds: plan.devices
      .filter(line => line.kind === 'SENSOR' && line.zone_id && !takenZoneIds.has(line.zone_id))
      .map(line => line.zone_id as string),
    cameras: plan.devices.filter(line => line.kind === 'CAMERA').length,
    note: plan.note ?? '',
    extraChecklist: [...plan.extra_checklist],
    skipChecklist: { SENSOR: [...(plan.skip_checklist?.SENSOR ?? [])], CAMERA: [...(plan.skip_checklist?.CAMERA ?? [])] },
  }
}

// Lỗi của form: câu hiện cho người dùng; null là hợp lệ
export function validatePlanForm(form: PlanForm): string | null {
  const extras = form.extraChecklist.map(item => item.trim()).filter(Boolean)
  if (form.controllerZoneIds.length + form.cameras === 0) return t('Kế hoạch cần ít nhất một thiết bị')
  if (form.cameras < 0 || form.cameras > MAX_CAMERAS_PER_HOUSE) return t('Số camera ngoài khoảng cho phép')
  if (form.note.length > PLAN_NOTE_MAX_LENGTH) return t('Ghi chú quá dài')
  if (extras.length > MAX_EXTRA_CHECKLIST) return t('Tối đa 10 mục checklist thêm')
  if (extras.some(item => item.length > EXTRA_CHECKLIST_MAX_LENGTH)) return t('Mục checklist quá dài')
  return null
}

// Dữ liệu gửi: chỉ Zone có Bộ điều khiển, bỏ dòng checklist trống, giữ nguyên mục mặc định đã bỏ chọn
export function toPlanInput(form: PlanForm): InstallationPlanInput {
  const note = form.note.trim()
  return {
    zones: form.controllerZoneIds.map(zoneId => ({ zone_id: zoneId, controllers: 1 })),
    cameras: form.cameras,
    ...(note ? { note } : {}),
    extra_checklist: form.extraChecklist.map(item => item.trim()).filter(Boolean),
    skip_checklist: form.skipChecklist,
  }
}
