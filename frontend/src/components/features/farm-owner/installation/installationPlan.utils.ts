// Logic thuần của kế hoạch lắp đặt ở trang nhà: kế hoạch đang mở, tiến độ, nút nào hiện, form lập kế hoạch
import type { InstallationPlanInput } from '@/apis/shared/installationPlans.api'
import type { InstallationPlan, InstallationPlanLine, InstallationPlanStatus } from '@/types'

// Giới hạn form, khớp validator của backend
export const MAX_CONTROLLERS_PER_ZONE = 4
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
  return { commissioned: plan.devices.filter(line => line.state === 'COMMISSIONED').length, total: plan.devices.length }
}

export type PlanActor = 'owner' | 'technician'
export type PlanAction = 'edit' | 'submit' | 'cancel' | 'receive'

// Nút của cả kế hoạch: Chủ nhà yến lập, sửa, gửi, huỷ; ai của nhà cũng nhận máy khi đã cấp
export function planActions(status: InstallationPlanStatus, actor: PlanActor): PlanAction[] {
  const receive: PlanAction[] = status === 'ALLOCATED' || status === 'INSTALLING' ? ['receive'] : []
  if (actor === 'technician') return receive
  if (status === 'DRAFT') return ['edit', 'submit', 'cancel']
  if (status === 'SUBMITTED') return ['cancel']
  if (status === 'ALLOCATED') return ['receive', 'cancel']
  return receive
}

// Báo thiếu hay hỏng: dòng đã cấp máy mà máy chưa đăng ký, kế hoạch đang nhận máy
export function canReportLine(line: Pick<InstallationPlanLine, 'state'>, status: InstallationPlanStatus): boolean {
  return (status === 'ALLOCATED' || status === 'INSTALLING') && (line.state === 'ALLOCATED' || line.state === 'RECEIVED')
}

// Giá trị form đang gõ (chuỗi)
export interface PlanForm {
  // zone_id → số Bộ điều khiển
  controllers: Record<string, string>
  cameras: string
  note: string
  extraChecklist: string[]
}

export type PlanFormErrorCode = 'range' | 'length' | 'empty' | 'tooMany'

export interface PlanFormErrors {
  controllers: Record<string, PlanFormErrorCode>
  cameras?: PlanFormErrorCode
  note?: PlanFormErrorCode
  extraChecklist: Record<number, PlanFormErrorCode>
  // Kế hoạch không có máy nào
  total?: PlanFormErrorCode
}

export function emptyPlanForm(zoneIds: string[]): PlanForm {
  return { controllers: Object.fromEntries(zoneIds.map(id => [id, '0'])), cameras: '0', note: '', extraChecklist: [] }
}

// Điền form từ kế hoạch nháp: đếm Bộ điều khiển theo Zone, camera của nhà
export function formFromPlan(plan: InstallationPlan, zoneIds: string[]): PlanForm {
  const form = emptyPlanForm(zoneIds)
  const counts = new Map<string, number>()
  for (const line of plan.devices) {
    if (line.kind === 'SENSOR' && line.zone_id) counts.set(line.zone_id, (counts.get(line.zone_id) ?? 0) + 1)
  }
  for (const [zoneId, count] of counts) form.controllers[zoneId] = String(count)
  form.cameras = String(plan.devices.filter(line => line.kind === 'CAMERA').length)
  form.note = plan.note ?? ''
  form.extraChecklist = [...plan.extra_checklist]
  return form
}

// Ô trống là 0; không phải số nguyên thì NaN
function countOf(raw: string): number {
  const trimmed = raw.trim()
  if (trimmed === '') return 0
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
}

export function validatePlanForm(form: PlanForm): PlanFormErrors {
  const errors: PlanFormErrors = { controllers: {}, extraChecklist: {} }
  let total = 0
  for (const [zoneId, raw] of Object.entries(form.controllers)) {
    const count = countOf(raw)
    if (Number.isNaN(count) || count > MAX_CONTROLLERS_PER_ZONE) errors.controllers[zoneId] = 'range'
    else total += count
  }
  const cameras = countOf(form.cameras)
  if (Number.isNaN(cameras) || cameras > MAX_CAMERAS_PER_HOUSE) errors.cameras = 'range'
  else total += cameras
  if (form.note.length > PLAN_NOTE_MAX_LENGTH) errors.note = 'length'
  const extras = form.extraChecklist.filter(item => item.trim() !== '')
  if (extras.length > MAX_EXTRA_CHECKLIST) errors.total = 'tooMany'
  form.extraChecklist.forEach((item, index) => {
    if (item.trim().length > EXTRA_CHECKLIST_MAX_LENGTH) errors.extraChecklist[index] = 'length'
  })
  if (total === 0 && Object.keys(errors.controllers).length === 0 && !errors.cameras) errors.total = 'empty'
  return errors
}

export function hasPlanFormErrors(errors: PlanFormErrors): boolean {
  return Object.keys(errors.controllers).length > 0 || Object.keys(errors.extraChecklist).length > 0
    || Boolean(errors.cameras || errors.note || errors.total)
}

// Dữ liệu gửi: chỉ Zone có Bộ điều khiển, bỏ dòng checklist trống
export function toPlanBody(form: PlanForm): InstallationPlanInput {
  const zones = Object.entries(form.controllers)
    .map(([zone_id, raw]) => ({ zone_id, controllers: countOf(raw) }))
    .filter(zone => zone.controllers > 0)
  const note = form.note.trim()
  return {
    zones,
    cameras: countOf(form.cameras),
    ...(note && { note }),
    extra_checklist: form.extraChecklist.map(item => item.trim()).filter(Boolean),
  }
}
