import { describe, expect, it } from '@jest/globals'
import type { InstallationPlan, InstallationPlanLine } from '@/types'
import {
  canReceiveLine,
  canReportLine,
  EMPTY_PLAN_FORM,
  getChecklistCount,
  getChecklistSuggestions,
  getFormFromPlan,
  getInstallationDeviceId,
  getLineLabel,
  getPlanActions,
  getPlannedKinds,
  getPlanProgress,
  getTechnicianPlanActions,
  isPlanShownToTechnician,
  splitPlans,
  toggleSkippedItem,
  toPlanInput,
  validatePlanForm,
} from '@/utils/installationPlan.utils'

function buildLine(index: number, overrides: Partial<InstallationPlanLine> = {}): InstallationPlanLine {
  return { index, _id: `line-${index}`, kind: 'SENSOR', state: 'PLANNED', zone_id: `zone-${index}`, ...overrides }
}

function buildPlan(id: string, overrides: Partial<InstallationPlan> = {}): InstallationPlan {
  return {
    _id: id,
    farm_id: 'farm',
    house_id: 'house',
    status: 'DRAFT',
    extra_checklist: [],
    created_at: '2026-12-08T01:00:00.000Z',
    devices: [],
    ...overrides,
  }
}

describe('splitPlans', () => {
  it('kế hoạch chưa xong và kế hoạch đã xong gần nhất', () => {
    const plans = [
      buildPlan('a', { status: 'CANCELLED' }),
      buildPlan('b', { status: 'INSTALLING' }),
      buildPlan('c', { status: 'COMMISSIONED' }),
    ]
    expect(splitPlans(plans).open?._id).toBe('b')
    expect(splitPlans(plans).lastClosed?._id).toBe('a')
    expect(splitPlans([])).toEqual({ open: null, lastClosed: null })
  })
})

describe('getPlanProgress', () => {
  it('đếm máy đang vận hành và máy đã nhận', () => {
    const plan = buildPlan('p', {
      devices: [
        buildLine(0, { state: 'COMMISSIONED', received_at: '2026-12-08T02:00:00.000Z' }),
        buildLine(1, { state: 'RECEIVED', received_at: '2026-12-08T02:00:00.000Z' }),
        buildLine(2, { kind: 'CAMERA', state: 'ALLOCATED' }),
      ],
    })
    expect(getPlanProgress(plan)).toEqual({ commissioned: 1, received: 2, total: 3 })
  })

  it('máy đã gỡ khỏi nhà không còn tính vào kế hoạch', () => {
    const removedNode = {
      _id: 'n1',
      device_id: 'node_1',
      status: 'OFFLINE' as const,
      decommissioned_at: '2026-12-10T00:00:00.000Z',
    }
    const plan = buildPlan('p', {
      devices: [buildLine(0, { state: 'COMMISSIONED', node: removedNode }), buildLine(1, { state: 'COMMISSIONED' })],
    })
    expect(getPlanProgress(plan)).toEqual({ commissioned: 1, received: 0, total: 1 })
  })
})

describe('getLineLabel', () => {
  it('dòng có máy đã gỡ ghi "Đã gỡ khỏi nhà", dòng khác theo trạng thái', () => {
    const removedNode = {
      _id: 'n1',
      device_id: 'node_1',
      status: 'OFFLINE' as const,
      decommissioned_at: '2026-12-10T00:00:00.000Z',
    }
    expect(getLineLabel(buildLine(0, { state: 'COMMISSIONED', node: removedNode }))).toBe('Đã gỡ khỏi nhà')
    expect(getLineLabel(buildLine(0, { state: 'COMMISSIONED' }))).toBe('Đang vận hành')
  })
})

describe('getPlanActions / canReportLine', () => {
  it('nút theo trạng thái như web', () => {
    expect(getPlanActions('DRAFT')).toEqual(['edit', 'submit', 'cancel'])
    expect(getPlanActions('SUBMITTED')).toEqual(['cancel'])
    expect(getPlanActions('ALLOCATED')).toEqual(['receive', 'cancel'])
    expect(getPlanActions('INSTALLING')).toEqual(['receive'])
    expect(getPlanActions('COMMISSIONED')).toEqual([])
  })

  it('báo thiếu hay hỏng khi máy đã cấp mà chưa đăng ký', () => {
    expect(canReportLine({ state: 'ALLOCATED' }, 'ALLOCATED')).toBe(true)
    expect(canReportLine({ state: 'RECEIVED' }, 'INSTALLING')).toBe(true)
    expect(canReportLine({ state: 'INSTALLED' }, 'INSTALLING')).toBe(false)
    expect(canReportLine({ state: 'ALLOCATED' }, 'SUBMITTED')).toBe(false)
  })
})

describe('canReceiveLine', () => {
  const workOrder = { _id: 'wo', status: 'OPEN' as const, photos: 0, missing: [] }

  it('máy đã cấp mà chưa nhận thì nhận được', () => {
    expect(canReceiveLine({ device_id: 'ctl-a' }, 'ALLOCATED')).toBe(true)
    expect(canReceiveLine({ device_id: 'ctl-a' }, 'INSTALLING')).toBe(true)
    expect(canReceiveLine({ device_id: 'ctl-a' }, 'SUBMITTED')).toBe(false)
    expect(canReceiveLine({ device_id: null }, 'ALLOCATED')).toBe(false)
  })

  it('đã nhận và có phiếu thì thôi; đã nhận mà chưa có phiếu thì nhận lại được', () => {
    const received_at = '2026-12-08T02:00:00.000Z'
    expect(canReceiveLine({ device_id: 'ctl-a', received_at, work_order: workOrder }, 'INSTALLING')).toBe(false)
    expect(canReceiveLine({ device_id: 'ctl-a', received_at, work_order: null }, 'INSTALLING')).toBe(true)
  })

  it('máy đã gỡ khỏi nhà thì không nhận', () => {
    const node = { _id: 'n1', device_id: 'ctl-a', status: 'OFFLINE' as const, decommissioned_at: '2026-12-10T00:00:00.000Z' }
    expect(canReceiveLine({ device_id: 'ctl-a', node }, 'INSTALLING')).toBe(false)
  })
})

describe('form kế hoạch', () => {
  it('kế hoạch trống không hợp lệ; có một thiết bị là được', () => {
    expect(validatePlanForm(EMPTY_PLAN_FORM)).toBe('Kế hoạch cần ít nhất một thiết bị')
    expect(validatePlanForm({ ...EMPTY_PLAN_FORM, cameras: 1 })).toBeNull()
    expect(validatePlanForm({ ...EMPTY_PLAN_FORM, cameras: 3 })).toBe('Số camera ngoài khoảng cho phép')
  })

  it('gửi Zone có Bộ điều khiển, bỏ mục checklist trống và ghi chú trống', () => {
    expect(
      toPlanInput({
        ...EMPTY_PLAN_FORM,
        controllerZoneIds: ['z1'],
        cameras: 2,
        note: '  ',
        extraChecklist: [' Ảnh ống nước ', ''],
      }),
    ).toEqual({
      zones: [{ zone_id: 'z1', controllers: 1 }],
      cameras: 2,
      extra_checklist: ['Ảnh ống nước'],
      skip_checklist: { SENSOR: [], CAMERA: [] },
    })
  })

  it('sửa ghi chú bản nháp trên mobile vẫn gửi lại mục có sẵn đã bỏ chọn', () => {
    const plan = buildPlan('p', {
      note: 'Gọi trước',
      skip_checklist: { SENSOR: [2, 5], CAMERA: [1] },
      devices: [buildLine(0, { zone_id: 'z1' })],
    })
    const form = { ...getFormFromPlan(plan, new Set()), note: 'Gọi trước 30 phút' }
    expect(toPlanInput(form).skip_checklist).toEqual({ SENSOR: [2, 5], CAMERA: [1] })
  })

  it('kế hoạch cũ không có danh sách bỏ chọn thì gửi giữ đủ checklist', () => {
    const plan = buildPlan('p', { devices: [buildLine(0, { zone_id: 'z1' })] })
    expect(toPlanInput(getFormFromPlan(plan, new Set())).skip_checklist).toEqual({ SENSOR: [], CAMERA: [] })
  })

  it('điền từ kế hoạch nháp, bỏ Zone đã có Bộ điều khiển', () => {
    const plan = buildPlan('p', {
      note: 'Gọi trước',
      extra_checklist: ['Ảnh'],
      devices: [
        buildLine(0, { zone_id: 'z1' }),
        buildLine(1, { zone_id: 'z2' }),
        buildLine(2, { kind: 'CAMERA', zone_id: null }),
      ],
    })
    expect(getFormFromPlan(plan, new Set(['z2']))).toEqual({
      controllerZoneIds: ['z1'],
      cameras: 1,
      note: 'Gọi trước',
      extraChecklist: ['Ảnh'],
      skipChecklist: { SENSOR: [], CAMERA: [] },
    })
  })
})

describe('getTechnicianPlanActions / isPlanShownToTechnician', () => {
  it('kỹ thuật viên chỉ nhận máy khi kế hoạch đã cấp hoặc đang lắp', () => {
    expect(getTechnicianPlanActions('DRAFT')).toEqual([])
    expect(getTechnicianPlanActions('SUBMITTED')).toEqual([])
    expect(getTechnicianPlanActions('ALLOCATED')).toEqual(['receive'])
    expect(getTechnicianPlanActions('INSTALLING')).toEqual(['receive'])
    expect(getTechnicianPlanActions('COMMISSIONED')).toEqual([])
  })

  it('bản nháp không hiện cho kỹ thuật viên', () => {
    expect(isPlanShownToTechnician(null)).toBe(false)
    expect(isPlanShownToTechnician({ status: 'DRAFT' })).toBe(false)
    expect(isPlanShownToTechnician({ status: 'SUBMITTED' })).toBe(true)
  })
})

describe('getChecklistSuggestions', () => {
  it('đưa mục đã dùng nhiều lên trước, rồi mục soạn sẵn, bỏ mục đã chọn và mục trùng', () => {
    const plans = [{ extra_checklist: ['Ảnh ống nước', 'Kiểm tra mái'] }, { extra_checklist: ['Kiểm tra mái', '  '] }]
    expect(getChecklistSuggestions(plans, ['ảnh ống nước'], ['Kiểm tra mái', 'Bắt vít chắc'])).toEqual([
      'Kiểm tra mái',
      'Bắt vít chắc',
    ])
  })

  it('chưa có kế hoạch nào thì chỉ gợi ý mục soạn sẵn', () => {
    expect(getChecklistSuggestions([], [], ['A', 'B'])).toEqual(['A', 'B'])
  })
})

describe('getInstallationDeviceId', () => {
  const plan = buildPlan('plan-1', { devices: [buildLine(0, { device_id: 'ctl-a' }), buildLine(1, { device_id: null })] })

  it('lấy mã trên nhãn ở dòng kế hoạch của phiếu', () => {
    expect(getInstallationDeviceId([plan], { installation_plan_id: 'plan-1', installation_line_id: 'line-0' })).toBe('ctl-a')
  })

  it('không thấy kế hoạch, dòng, hay dòng chưa cấp máy thì chuỗi rỗng', () => {
    expect(getInstallationDeviceId([plan], { installation_plan_id: 'plan-2', installation_line_id: 'line-0' })).toBe('')
    expect(getInstallationDeviceId([plan], { installation_plan_id: 'plan-1', installation_line_id: 'line-9' })).toBe('')
    expect(getInstallationDeviceId([plan], { installation_plan_id: 'plan-1', installation_line_id: 'line-1' })).toBe('')
    expect(getInstallationDeviceId([], {})).toBe('')
  })
})

describe('mục checklist có sẵn của kế hoạch', () => {
  it('chỉ hiện mục của loại máy đang lắp', () => {
    expect(getPlannedKinds({ controllerZoneIds: [], cameras: 0 })).toEqual([])
    expect(getPlannedKinds({ controllerZoneIds: ['z1'], cameras: 0 })).toEqual(['SENSOR'])
    expect(getPlannedKinds({ controllerZoneIds: ['z1'], cameras: 2 })).toEqual(['SENSOR', 'CAMERA'])
  })

  it('bỏ rồi chọn lại một mục, không đụng loại máy kia, số thứ tự luôn tăng dần', () => {
    const skipped = toggleSkippedItem({ SENSOR: [2], CAMERA: [1] }, 'SENSOR', 0)
    expect(skipped).toEqual({ SENSOR: [0, 2], CAMERA: [1] })
    expect(toggleSkippedItem(skipped, 'SENSOR', 2)).toEqual({ SENSOR: [0], CAMERA: [1] })
  })

  it('đếm mục còn chọn cộng mục thêm, bỏ dòng trống và mục trùng', () => {
    const form = {
      ...EMPTY_PLAN_FORM,
      skipChecklist: { SENSOR: [0], CAMERA: [] },
      extraChecklist: ['Kiểm tra mái', ' ', 'Ảnh dây và nguồn'],
    }
    expect(getChecklistCount(form, 'SENSOR')).toBe(4)
    expect(getChecklistCount(form, 'CAMERA')).toBe(5)
  })
})
