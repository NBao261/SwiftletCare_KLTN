import { describe, expect, it } from 'vitest'
import {
  EXTRA_CHECKLIST_MAX_LENGTH, PRESET_CHECKLIST_KEYS, canReceiveLine, canReportLine, checklistCount, checklistSuggestions, emptyPlanForm, formFromPlan, hasPlanFormErrors, planActions, planProgress, splitPlans, toPlanBody, validatePlanForm,
} from '@/components/features/farm-owner/installation/installationPlan.utils'
import { installationDict } from '@/constants/installation.i18n'
import type { InstallationPlan, InstallationPlanLine } from '@/types'

const line = (overrides: Partial<InstallationPlanLine>): InstallationPlanLine => ({
  index: 0, _id: 'l0', kind: 'SENSOR', state: 'PLANNED', zone_id: 'z1', zone_name: 'Tầng 1', provisioned_device_id: null,
  device_id: null, received_at: null, work_order: null, node: null, problem: null, replacement_requested_at: null, commissioned_at: null,
  ...overrides,
})

const plan = (overrides: Partial<InstallationPlan>): InstallationPlan => ({
  _id: 'p1', farm_id: 'f1', farm_name: null, house_id: 'h1', house_name: null, status: 'DRAFT', note: null, return_reason: null,
  cancel_reason: null, extra_checklist: [], created_at: '2026-12-01T00:00:00.000Z', submitted_at: null, allocated_at: null,
  commissioned_at: null, devices: [], ...overrides,
})

describe('kế hoạch đang mở và tiến độ', () => {
  it('lấy kế hoạch chưa xong và kế hoạch đã xong gần nhất', () => {
    const plans = [plan({ _id: 'a', status: 'INSTALLING' }), plan({ _id: 'b', status: 'CANCELLED' }), plan({ _id: 'c', status: 'COMMISSIONED' })]
    expect(splitPlans(plans)).toMatchObject({ open: { _id: 'a' }, lastClosed: { _id: 'b' } })
    expect(splitPlans([]).open).toBeNull()
  })

  it('đếm máy đang vận hành trên tổng số máy', () => {
    expect(planProgress(plan({ devices: [line({ state: 'COMMISSIONED' }), line({ state: 'INSTALLED' })] }))).toEqual({ commissioned: 1, total: 2 })
    const removed = line({ state: 'COMMISSIONED', node: { _id: 'n1', device_id: 'node_1', status: 'OFFLINE', first_seen: null, decommissioned_at: '2026-12-10T00:00:00Z' } })
    expect(planProgress(plan({ devices: [removed, line({ state: 'COMMISSIONED' })] }))).toEqual({ commissioned: 1, total: 1 })
  })
})

describe('nút theo trạng thái và người xem', () => {
  it('Chủ nhà yến sửa, gửi, huỷ khi nháp; hết huỷ khi đang lắp', () => {
    expect(planActions('DRAFT', 'owner')).toEqual(['edit', 'submit', 'cancel'])
    expect(planActions('ALLOCATED', 'owner')).toEqual(['cancel'])
    expect(planActions('INSTALLING', 'owner')).toEqual([])
    expect(planActions('COMMISSIONED', 'owner')).toEqual([])
  })

  it('Kỹ thuật viên không có nút của cả kế hoạch; báo thiếu hay hỏng chỉ ở dòng đã cấp hoặc đã nhận', () => {
    expect(planActions('DRAFT', 'technician')).toEqual([])
    expect(planActions('INSTALLING', 'technician')).toEqual([])
    expect(canReportLine(line({ state: 'RECEIVED' }), 'INSTALLING')).toBe(true)
    expect(canReportLine(line({ state: 'INSTALLED' }), 'INSTALLING')).toBe(false)
    expect(canReportLine(line({ state: 'ALLOCATED' }), 'SUBMITTED')).toBe(false)
  })
})

describe('form lập kế hoạch', () => {
  it('khoá khi không có máy nào; báo ô ngoài khoảng', () => {
    expect(validatePlanForm(emptyPlanForm(['z1'])).total).toBe('empty')
    expect(validatePlanForm({ ...emptyPlanForm(['z1']), controllers: { z1: true } }).total).toBeUndefined()
    const errors = validatePlanForm({ controllers: { z1: false }, cameras: '3', note: '', extraChecklist: [], skipped: { SENSOR: [], CAMERA: [] } })
    expect(errors.cameras).toBe('range')
    expect(errors.total).toBeUndefined()
  })

  it('mục checklist quá dài bị báo; quá 10 mục bị chặn', () => {
    const form = { ...emptyPlanForm(['z1']), cameras: '1', extraChecklist: ['x'.repeat(201)] }
    expect(validatePlanForm(form).extraChecklist).toEqual({ 0: 'length' })
    expect(validatePlanForm({ ...form, extraChecklist: Array.from({ length: 11 }, () => 'Kiểm ống') }).total).toBe('tooMany')
    expect(hasPlanFormErrors(validatePlanForm({ ...form, extraChecklist: ['Kiểm ống'] }))).toBe(false)
  })

  it('chỉ gửi Zone có Bộ điều khiển, bỏ dòng trống; điền lại form từ bản nháp', () => {
    const body = toPlanBody({ controllers: { z1: true, z2: false }, cameras: '1', note: '  ', extraChecklist: [' Kiểm ống ', ''], skipped: { SENSOR: [], CAMERA: [] } })
    expect(body).toEqual({ zones: [{ zone_id: 'z1', controllers: 1 }], cameras: 1, extra_checklist: ['Kiểm ống'] })
    const draft = plan({ devices: [line({}), line({ index: 2, kind: 'CAMERA', zone_id: null })], extra_checklist: ['Kiểm ống'] })
    expect(formFromPlan(draft, ['z1', 'z2'])).toEqual({ controllers: { z1: true, z2: false }, cameras: '1', note: '', extraChecklist: ['Kiểm ống'], skipped: { SENSOR: [], CAMERA: [] } })
  })

  it('gợi ý checklist lấy từ kế hoạch trước, dùng nhiều đứng trước, không lặp mục đã chọn', () => {
    const plans = [
      plan({ extra_checklist: ['Kiểm ống', 'Dán tem'] }),
      plan({ extra_checklist: ['Dán tem', ' Ảnh tủ điện '] }),
    ]
    expect(checklistSuggestions(plans, [])).toEqual(['Dán tem', 'Ảnh tủ điện', 'Kiểm ống'])
    expect(checklistSuggestions(plans, ['dán tem '])).toEqual(['Ảnh tủ điện', 'Kiểm ống'])
    expect(checklistSuggestions([], [])).toEqual([])
    // Mục soạn sẵn đứng sau mục đã dùng, không lặp lại mục đã dùng hay đã chọn
    expect(checklistSuggestions(plans, ['Đo nguồn'], ['Đo nguồn', 'dán tem', 'Bật thử quạt'])).toEqual(['Dán tem', 'Ảnh tủ điện', 'Kiểm ống', 'Bật thử quạt'])
  })

  it('mỗi mục soạn sẵn có chữ ở cả hai ngôn ngữ và vừa giới hạn độ dài', () => {
    for (const key of PRESET_CHECKLIST_KEYS) {
      for (const lang of ['vi', 'en'] as const) {
        const text = installationDict[lang][key]
        expect(text).toBeTruthy()
        expect(text.length).toBeLessThanOrEqual(EXTRA_CHECKLIST_MAX_LENGTH)
      }
    }
  })

  it('Zone đã có Bộ điều khiển (đăng ký sau khi lập nháp) bị bỏ chọn khi sửa bản nháp', () => {
    const draft = plan({ devices: [line({})] })
    expect(formFromPlan(draft, ['z1', 'z2'], new Set(['z1'])).controllers).toEqual({ z1: false, z2: false })
  })
})

describe('nút Đã nhận', () => {
  it('chỉ hiện ở dòng đã cấp máy, chưa nhận, khi kế hoạch đang nhận máy', () => {
    const allocated = line({ state: 'ALLOCATED', device_id: 'node_1' })
    const workOrder = { _id: 'w1', status: 'OPEN' as const, photos: 0, missing: [] }
    const node = { _id: 'n1', device_id: 'node_1', status: 'OFFLINE' as const, first_seen: null, decommissioned_at: null }
    expect(canReceiveLine(allocated, 'ALLOCATED')).toBe(true)
    expect(canReceiveLine(allocated, 'INSTALLING')).toBe(true)
    expect(canReceiveLine(allocated, 'SUBMITTED')).toBe(false)
    expect(canReceiveLine({ ...allocated, received_at: '2026-12-10T00:00:00Z', work_order: workOrder }, 'INSTALLING')).toBe(false)
    expect(canReceiveLine({ ...allocated, received_at: '2026-12-10T00:00:00Z' }, 'INSTALLING')).toBe(true)
    expect(canReceiveLine({ ...allocated, device_id: null }, 'ALLOCATED')).toBe(false)
    // Đăng ký trước khi nhận: dòng đã "đã lắp" mà vẫn phải nhận được; máy đã gỡ thì thôi
    const installed = line({ state: 'INSTALLED', device_id: 'node_1', node })
    expect(canReceiveLine(installed, 'INSTALLING')).toBe(true)
    expect(canReceiveLine({ ...installed, node: { ...node, decommissioned_at: '2026-12-10T00:00:00Z' } }, 'INSTALLING')).toBe(false)
  })
})

describe('mục kiểm Kỹ thuật viên sẽ thấy', () => {
  const defaults = ['Ảnh vị trí', 'Ảnh dây', 'Nhãn']
  const form = { ...emptyPlanForm(['z1']), skipped: { SENSOR: [1], CAMERA: [] }, extraChecklist: ['Thử quạt', ' ', 'Nhãn'] }

  it('đếm mục còn chọn cộng mục thêm, bỏ ô trống và mục trùng', () => {
    expect(checklistCount(form, defaults, 'SENSOR')).toBe(3)
    expect(checklistCount(form, defaults, 'CAMERA')).toBe(4)
  })
  it('chỉ gửi skip_checklist khi có mục bỏ chọn', () => {
    expect(toPlanBody(form).skip_checklist).toEqual({ SENSOR: [1], CAMERA: [] })
    expect(toPlanBody(emptyPlanForm(['z1'])).skip_checklist).toBeUndefined()
  })
})
