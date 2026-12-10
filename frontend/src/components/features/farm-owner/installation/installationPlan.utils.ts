// Logic thuần của kế hoạch lắp đặt ở trang nhà: kế hoạch đang mở, tiến độ, nút nào hiện, form lập kế hoạch
import type { InstallationPlanInput } from '@/apis/shared/installationPlans.api'
import type { InstallationPlan, InstallationPlanLine, InstallationPlanStatus } from '@/types'

// Giới hạn form, khớp validator của backend; mỗi Zone một Bộ điều khiển
export const MAX_CAMERAS_PER_HOUSE = 2
export const PLAN_NOTE_MAX_LENGTH = 1000
export const MAX_EXTRA_CHECKLIST = 10
export const EXTRA_CHECKLIST_MAX_LENGTH = 200

const CLOSED_STATUSES: InstallationPlanStatus[] = ['COMMISSIONED', 'CANCELLED']

// Danh sách backend trả mới cập nhật trước: kế hoạch chưa xong (mỗi nhà tối đa một) và kế hoạch đã xong gần nhất
export function splitPlans(plans: InstallationPlan[]): { open: InstallationPlan | null; lastClosed: InstallationPlan | null } {
  return {
    open: plans.find(plan => !CLOSED_STATUSES.includes(plan.status)) ?? null,
    lastClosed: plans.find(plan => CLOSED_STATUSES.includes(plan.status)) ?? null,
  }
}

export function planProgress(plan: Pick<InstallationPlan, 'devices'>): { commissioned: number; total: number } {
  // Thiết bị đã gỡ khỏi nhà không còn tính vào kế hoạch, như lúc backend đóng kế hoạch
  const lines = plan.devices.filter(line => !line.node?.decommissioned_at)
  return { commissioned: lines.filter(line => line.state === 'COMMISSIONED').length, total: lines.length }
}

export type PlanActor = 'owner' | 'technician'
export type PlanAction = 'edit' | 'submit' | 'cancel'

// Nút của cả kế hoạch, chỉ Chủ nhà yến có; nhận máy nằm ở từng dòng
export function planActions(status: InstallationPlanStatus, actor: PlanActor): PlanAction[] {
  if (actor === 'technician') return []
  if (status === 'DRAFT') return ['edit', 'submit', 'cancel']
  return status === 'SUBMITTED' || status === 'ALLOCATED' ? ['cancel'] : []
}

// Báo thiếu hay hỏng: dòng đã cấp máy mà máy chưa đăng ký, kế hoạch đang nhận máy
export function canReportLine(line: Pick<InstallationPlanLine, 'state'>, status: InstallationPlanStatus): boolean {
  return (status === 'ALLOCATED' || status === 'INSTALLING') && (line.state === 'ALLOCATED' || line.state === 'RECEIVED')
}

// Nút "Đã nhận" của dòng: máy đã cấp mà chưa nhận (kể cả đã đăng ký trước, dòng đã thành "đã lắp"), hoặc đã nhận mà
// lỗi mở phiếu; biết mã để đối chiếu với nhãn
type ReceivableLine = Pick<InstallationPlanLine, 'device_id' | 'received_at' | 'work_order' | 'node'>

export function canReceiveLine(line: ReceivableLine, status: InstallationPlanStatus): boolean {
  const waiting = (!line.received_at || !line.work_order) && !line.node?.decommissioned_at
  return (status === 'ALLOCATED' || status === 'INSTALLING') && waiting && Boolean(line.device_id)
}

// Zone trong form; controllerId là Bộ điều khiển đang chạy ở đó (đã có thì không lắp thêm)
export interface PlanZone { _id: string; name: string; controllerId?: string }

// Giá trị form đang gõ (chuỗi)
export interface PlanForm {
  // zone_id → có lắp Bộ điều khiển không
  controllers: Record<string, boolean>
  cameras: string
  note: string
  extraChecklist: string[]
  // Chỉ số mục mặc định bỏ chọn
  skipped: { SENSOR: number[]; CAMERA: number[] }
}

export type PlanFormErrorCode = 'range' | 'length' | 'empty' | 'tooMany'

export interface PlanFormErrors {
  cameras?: PlanFormErrorCode
  note?: PlanFormErrorCode
  extraChecklist: Record<number, PlanFormErrorCode>
  // Kế hoạch không có máy nào
  total?: PlanFormErrorCode
}

export function emptyPlanForm(zoneIds: string[]): PlanForm {
  return { controllers: Object.fromEntries(zoneIds.map(id => [id, false])), cameras: '0', note: '', extraChecklist: [], skipped: { SENSOR: [], CAMERA: [] } }
}

// Điền form từ kế hoạch nháp. Zone đã có Bộ điều khiển (đăng ký sau khi lập nháp) bỏ chọn: không lắp thêm được
export function formFromPlan(plan: InstallationPlan, zoneIds: string[], takenZoneIds: ReadonlySet<string> = new Set()): PlanForm {
  const form = emptyPlanForm(zoneIds)
  for (const line of plan.devices) {
    if (line.kind === 'SENSOR' && line.zone_id && line.zone_id in form.controllers && !takenZoneIds.has(line.zone_id)) {
      form.controllers[line.zone_id] = true
    }
  }
  form.cameras = String(plan.devices.filter(line => line.kind === 'CAMERA').length)
  form.note = plan.note ?? ''
  form.extraChecklist = [...plan.extra_checklist]
  form.skipped = { SENSOR: [...(plan.skip_checklist?.SENSOR ?? [])], CAMERA: [...(plan.skip_checklist?.CAMERA ?? [])] }
  return form
}

// Ô trống là 0; không phải số nguyên thì NaN
function countOf(raw: string): number {
  const trimmed = raw.trim()
  if (trimmed === '') return 0
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
}

export function validatePlanForm(form: PlanForm): PlanFormErrors {
  const errors: PlanFormErrors = { extraChecklist: {} }
  let total = Object.values(form.controllers).filter(Boolean).length
  const cameras = countOf(form.cameras)
  if (Number.isNaN(cameras) || cameras > MAX_CAMERAS_PER_HOUSE) errors.cameras = 'range'
  else total += cameras
  if (form.note.length > PLAN_NOTE_MAX_LENGTH) errors.note = 'length'
  const extras = form.extraChecklist.filter(item => item.trim() !== '')
  if (extras.length > MAX_EXTRA_CHECKLIST) errors.total = 'tooMany'
  form.extraChecklist.forEach((item, index) => {
    if (item.trim().length > EXTRA_CHECKLIST_MAX_LENGTH) errors.extraChecklist[index] = 'length'
  })
  if (total === 0 && !errors.cameras) errors.total = 'empty'
  return errors
}

export function hasPlanFormErrors(errors: PlanFormErrors): boolean {
  return Object.keys(errors.extraChecklist).length > 0
    || Boolean(errors.cameras || errors.note || errors.total)
}

// Dữ liệu gửi: chỉ Zone có Bộ điều khiển, bỏ dòng checklist trống
export function toPlanBody(form: PlanForm): InstallationPlanInput {
  const zones = Object.entries(form.controllers)
    .filter(([, install]) => install)
    .map(([zone_id]) => ({ zone_id, controllers: 1 }))
  const note = form.note.trim()
  return {
    zones,
    cameras: countOf(form.cameras),
    ...(note && { note }),
    ...(form.skipped.SENSOR.length + form.skipped.CAMERA.length > 0 && { skip_checklist: form.skipped }),
    extra_checklist: form.extraChecklist.map(item => item.trim()).filter(Boolean),
  }
}

// Mục mặc định của phiếu lắp đặt, cùng thứ tự với INSTALLATION_CHECKLIST ở backend
export const DEFAULT_CHECKLIST_KEYS = {
  SENSOR: ['default.SENSOR.0', 'default.SENSOR.1', 'default.SENSOR.2', 'default.SENSOR.3'],
  CAMERA: ['default.CAMERA.0', 'default.CAMERA.1', 'default.CAMERA.2'],
} as const

// Số mục Kỹ thuật viên sẽ thấy trên một phiếu của loại thiết bị đó: mục còn chọn cộng mục thêm, không lặp
export function checklistCount(form: PlanForm, defaults: string[], kind: 'SENSOR' | 'CAMERA'): number {
  const kept = defaults.filter((_, index) => !form.skipped[kind].includes(index))
  const extras = form.extraChecklist.map(item => item.trim()).filter(Boolean)
  return new Set([...kept, ...extras]).size
}

// Mục soạn sẵn theo docs/hardware/components-guide.md (mục 1–9, 14): chữ ở installationDict
export const PRESET_CHECKLIST_KEYS = [
  'preset.1', 'preset.2', 'preset.3', 'preset.4', 'preset.5', 'preset.6', 'preset.7', 'preset.8', 'preset.9', 'preset.10', 'preset.11',
] as const

// Gợi ý cho ô chọn: mục đã dùng ở các kế hoạch trước (dùng nhiều đứng trước), rồi mục soạn sẵn; bỏ mục đã có trong form
export function checklistSuggestions(plans: Pick<InstallationPlan, 'extra_checklist'>[], chosen: string[], presets: string[] = []): string[] {
  const seen = new Set(chosen.map(item => item.trim().toLowerCase()))
  const counts = new Map<string, number>()
  for (const item of plans.flatMap(plan => plan.extra_checklist)) {
    const text = item.trim()
    if (text && !seen.has(text.toLowerCase())) counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  const used = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi')).map(([text]) => text)
  used.forEach(text => seen.add(text.toLowerCase()))
  return [...used, ...presets.filter(text => !seen.has(text.trim().toLowerCase()))]
}
