import { describe, expect, it } from '@jest/globals'
import type { OnsiteCheck, WorkOrder } from '@/types'
import { useLanguageStore } from '@/stores/languageStore'
import {
  buildPhotoPart,
  getReassignCandidates,
  getTechnicianStepHint,
  getStatusFilterQuery,
  isApprovalUnverified,
  getPendingOnsiteCheck,
  getRemainingPhotoSlots,
  getWorkOrderActions,
  getWorkOrderMilestones,
  getWorkOrderPersonNames,
  getDeviceLeftLabel,
  getWorkOrderTitle,
  hasRecoveryCheck,
  isCauseAlertType,
  isOnsiteCheckAnswered,
  isWorkOrderOpen,
} from '@/utils/workOrder.utils'

describe('isCauseAlertType (ALERT-FR-018)', () => {
  it('chỉ cảnh báo thiết bị phải ghi nguyên nhân tại chỗ; Work Order không gắn cảnh báo thì không bắt buộc', () => {
    expect(isCauseAlertType('MISTING_INEFFECTIVE')).toBe(true)
    expect(isCauseAlertType('ACTUATOR_FAULT')).toBe(true)
    expect(isCauseAlertType('SENSOR_FAULT')).toBe(true)
    expect(isCauseAlertType('RS485_BUS_FAILURE')).toBe(true)
    expect(isCauseAlertType('SPEAKER_FAILURE')).toBe(true)
    expect(isCauseAlertType('NODE_OFFLINE')).toBe(false)
    expect(isCauseAlertType('SENSOR_ANOMALY')).toBe(false)
    expect(isCauseAlertType(null)).toBe(false)
    expect(isCauseAlertType(undefined)).toBe(false)
  })
})

describe('trạng thái Work Order (SM-19)', () => {
  it('còn mở là chưa đóng, chưa huỷ', () => {
    expect(isWorkOrderOpen('OPEN')).toBe(true)
    expect(isWorkOrderOpen('VERIFYING')).toBe(true)
    expect(isWorkOrderOpen('AWAITING_APPROVAL')).toBe(true)
    expect(isWorkOrderOpen('CLOSED')).toBe(false)
    expect(isWorkOrderOpen('CANCELLED')).toBe(false)
  })

  it('kỹ thuật viên chỉ bắt đầu khi OPEN, báo xong khi IN_PROGRESS; chuyên gia chỉ đọc', () => {
    expect(getWorkOrderActions({ status: 'OPEN', kind: 'REPAIR' }, 'technician')).toEqual(['start'])
    expect(getWorkOrderActions({ status: 'IN_PROGRESS', kind: 'REPAIR' }, 'technician')).toEqual(['done'])
    expect(getWorkOrderActions({ status: 'AWAITING_APPROVAL', kind: 'REPAIR' }, 'technician')).toEqual([])
    expect(getWorkOrderActions({ status: 'OPEN', kind: 'REPAIR' }, 'reader')).toEqual([])
  })

  it('tab trạng thái thành tham số lọc như web', () => {
    expect(getStatusFilterQuery('open')).toEqual({ open: 'true' })
    expect(getStatusFilterQuery('all')).toEqual({})
    expect(getStatusFilterQuery('AWAITING_APPROVAL')).toEqual({ status: 'AWAITING_APPROVAL' })
  })
})

describe('getPendingOnsiteCheck (EXPERT-FR-021)', () => {
  const request: OnsiteCheck = { requested_at: '2026-11-13T01:00:00.000Z', observation: null }

  it('trả yêu cầu chưa trả lời; đã trả lời hoặc không có yêu cầu thì null', () => {
    expect(getPendingOnsiteCheck({ onsite_checks: [request] })).toBe(request)
    expect(getPendingOnsiteCheck({ onsite_checks: [{ ...request, observation: 'RAIN' }] })).toBeNull()
    expect(getPendingOnsiteCheck({ onsite_checks: [] })).toBeNull()
    expect(getPendingOnsiteCheck({})).toBeNull()
  })

  it('yêu cầu backend trả thiếu khoá observation (bản ghi lúc tạo) vẫn là đang chờ', () => {
    const missingKeys: OnsiteCheck = { requested_at: '2026-11-13T01:00:00.000Z' }
    expect(isOnsiteCheckAnswered(missingKeys)).toBe(false)
    expect(getPendingOnsiteCheck({ onsite_checks: [missingKeys] })).toBe(missingKeys)
  })

  it('có lúc trả lời thì coi là đã trả lời, kể cả khi thiếu observation', () => {
    expect(isOnsiteCheckAnswered({ ...request, answered_at: '2026-11-13T02:00:00.000Z' })).toBe(true)
    expect(isOnsiteCheckAnswered({ ...request, observation: 'NOTHING_UNUSUAL' })).toBe(true)
  })
})

describe('getWorkOrderMilestones (SM-19)', () => {
  const workOrder: WorkOrder = {
    _id: 'wo-1',
    farm_id: 'farm-1',
    house_id: 'house-1',
    kind: 'REPAIR',
    origin: 'ALERT',
    title: 'Bơm không lên nước',
    status: 'VERIFYING',
    opened_at: '2026-11-13T01:00:00.000Z',
    started_at: '2026-11-13T01:10:00.000Z',
    done_at: '2026-11-13T01:40:00.000Z',
    verified_at: null,
  }

  it('chỉ trả các mốc đã xảy ra, theo thứ tự vòng đời', () => {
    expect(getWorkOrderMilestones(workOrder).map(item => item.time)).toEqual([
      '2026-11-13T01:00:00.000Z',
      '2026-11-13T01:10:00.000Z',
      '2026-11-13T01:40:00.000Z',
    ])
  })

  it('chỉ gọi mốc chờ duyệt là dữ liệu đã phục hồi khi hệ thống kiểm được dữ liệu', () => {
    const verified = { ...workOrder, status: 'AWAITING_APPROVAL' as const, verified_at: '2026-11-13T01:55:00.000Z' }
    expect(getWorkOrderMilestones({ ...verified, alert_id: 'alert-1', alert_type: 'MISTING_INEFFECTIVE' })[3].label).toBe(
      'Dữ liệu đã phục hồi',
    )
    expect(getWorkOrderMilestones({ ...verified, alert_id: 'alert-1', alert_type: 'ACTUATOR_FAULT' })[3].label).toBe(
      'Chuyển chờ duyệt',
    )
    expect(getWorkOrderMilestones(verified)[3].label).toBe('Chuyển chờ duyệt')
  })
  it('phiếu phòng ngừa gọi mốc chờ duyệt là chuyển chờ duyệt, không phải dữ liệu đã phục hồi', () => {
    const verifiedAt = '2026-11-13T01:40:00.000Z'
    // Phiếu sửa chữa gắn cảnh báo kiểm được dữ liệu (BR-41); phiếu phòng ngừa cũng gắn MAINTENANCE_DUE nhưng không kiểm
    const repair = {
      ...workOrder, status: 'AWAITING_APPROVAL' as const, verified_at: verifiedAt,
      alert_id: 'alert-1', alert_type: 'MISTING_INEFFECTIVE' as const,
    }
    expect(getWorkOrderMilestones(repair)[3].label).toBe('Dữ liệu đã phục hồi')
    expect(getWorkOrderMilestones({ ...repair, kind: 'PREVENTIVE', origin: 'PLAN' })[3].label).toBe('Chuyển chờ duyệt')
  })
})

describe('hasRecoveryCheck (BR-41)', () => {
  it('chỉ Work Order gắn cảnh báo có dữ liệu để kiểm mới được kiểm phục hồi', () => {
    expect(hasRecoveryCheck({ alert_id: 'alert-1', alert_type: 'SENSOR_FAULT' })).toBe(true)
    expect(hasRecoveryCheck({ alert_id: 'alert-1', alert_type: 'ACTUATOR_FAULT' })).toBe(false)
    expect(hasRecoveryCheck({ alert_id: 'alert-1', alert_type: 'SPEAKER_FAILURE' })).toBe(false)
    expect(hasRecoveryCheck({ alert_id: 'alert-1', alert_type: 'UNEXPECTED_RESTART' })).toBe(false)
    expect(hasRecoveryCheck({ alert_id: null, alert_type: null })).toBe(false)
  })

  it('thiết bị của phiếu đã bị gỡ, thay, dời: không kiểm được, kể cả loại kiểm được bằng dữ liệu', () => {
    for (const kind of ['REMOVED', 'REPLACED', 'MOVED'] as const) {
      expect(hasRecoveryCheck({ alert_id: 'alert-1', alert_type: 'SENSOR_FAULT', device_left: { kind, at: '2026-11-29T01:00:00Z' } })).toBe(false)
    }
    expect(hasRecoveryCheck({ alert_id: 'alert-1', alert_type: 'SENSOR_FAULT', device_left: null })).toBe(true)
  })

  it('getDeviceLeftLabel: nhãn theo việc đã làm với thiết bị, null khi thiết bị còn ở chỗ', () => {
    expect(getDeviceLeftLabel({ device_left: { kind: 'REMOVED', at: '2026-11-29T01:00:00Z' } })).toBe('Thiết bị đã bị gỡ')
    expect(getDeviceLeftLabel({ device_left: { kind: 'MOVED', at: '2026-11-29T01:00:00Z' } })).toBe('Thiết bị đã được dời Zone')
    expect(getDeviceLeftLabel({ device_left: null })).toBeNull()
  })
})

describe('getRemainingPhotoSlots', () => {
  it('trừ ảnh đã gửi ở lần báo xong trước, không xuống dưới 0', () => {
    expect(getRemainingPhotoSlots({})).toBe(5)
    expect(getRemainingPhotoSlots({ photo_urls: ['a', 'b', 'c'] })).toBe(2)
    expect(getRemainingPhotoSlots({ photo_urls: ['a', 'b', 'c', 'd', 'e', 'f'] })).toBe(0)
  })
})

describe('buildPhotoPart', () => {
  it('đặt tên và kiểu ảnh theo đuôi file, mặc định JPEG như ảnh camera', () => {
    expect(buildPhotoPart({ uri: 'file:///cache/a.jpg' }, 'work-order-1')).toEqual({
      uri: 'file:///cache/a.jpg',
      name: 'work-order-1.jpg',
      type: 'image/jpeg',
    })
    expect(buildPhotoPart({ uri: 'file:///cache/b.PNG' }, 'onsite-check').type).toBe('image/png')
    expect(buildPhotoPart({ uri: 'file:///cache/c.webp?x=1' }, 'onsite-check').name).toBe('onsite-check.webp')
    expect(buildPhotoPart({ uri: 'content://media/42' }, 'onsite-check').type).toBe('image/jpeg')
  })
})

describe('getWorkOrderActions của chủ trại (như web)', () => {
  it('chờ duyệt thì duyệt hoặc mở lại', () => {
    expect(getWorkOrderActions({ status: 'AWAITING_APPROVAL', kind: 'REPAIR' }, 'owner')).toEqual(['approve', 'reopen'])
  })

  it('mới mở: bắt đầu, giao lại, huỷ; đang làm: báo xong, giao lại, huỷ; đang kiểm phục hồi chỉ huỷ', () => {
    expect(getWorkOrderActions({ status: 'OPEN', kind: 'REPAIR' }, 'owner')).toEqual(['start', 'reassign', 'cancel'])
    expect(getWorkOrderActions({ status: 'IN_PROGRESS', kind: 'REPAIR' }, 'owner')).toEqual(['done', 'reassign', 'cancel'])
    expect(getWorkOrderActions({ status: 'VERIFYING', kind: 'REPAIR' }, 'owner')).toEqual(['cancel'])
  })

  it('phiếu phòng ngừa không huỷ được, vẫn bắt đầu và giao lại được', () => {
    expect(getWorkOrderActions({ status: 'OPEN', kind: 'PREVENTIVE' }, 'owner')).toEqual(['start', 'reassign'])
    expect(getWorkOrderActions({ status: 'VERIFYING', kind: 'PREVENTIVE' }, 'owner')).toEqual([])
  })

  it('phiếu đã đóng hoặc đã huỷ thì không còn thao tác', () => {
    expect(getWorkOrderActions({ status: 'CLOSED', kind: 'REPAIR' }, 'owner')).toEqual([])
    expect(getWorkOrderActions({ status: 'CANCELLED', kind: 'REPAIR' }, 'owner')).toEqual([])
  })
})

describe('isApprovalUnverified', () => {
  const repair = { status: 'AWAITING_APPROVAL', kind: 'REPAIR', alert_id: 'alert-1', alert_type: 'SENSOR_FAULT' } as const

  it('sửa chữa chờ duyệt mà hệ thống không kiểm được bằng dữ liệu thì chủ trại phải kiểm tại nhà', () => {
    expect(isApprovalUnverified({ ...repair, alert_type: 'ACTUATOR_FAULT' })).toBe(true)
    expect(isApprovalUnverified({ ...repair, alert_id: null, alert_type: null })).toBe(true)
    expect(isApprovalUnverified({ ...repair, device_left: { kind: 'REPLACED', at: '2026-11-29T01:00:00Z' } })).toBe(true)
  })

  it('dữ liệu đã kiểm, phiếu phòng ngừa, hay chưa tới bước duyệt thì không cảnh báo', () => {
    expect(isApprovalUnverified(repair)).toBe(false)
    expect(isApprovalUnverified({ ...repair, kind: 'PREVENTIVE', alert_id: null, alert_type: null })).toBe(false)
    expect(isApprovalUnverified({ ...repair, status: 'IN_PROGRESS', alert_type: 'ACTUATOR_FAULT' })).toBe(false)
  })
})

describe('getReassignCandidates', () => {
  it('bỏ người đang giữ phiếu', () => {
    const technicians = [{ userId: 'a' }, { userId: 'b' }]
    expect(getReassignCandidates(technicians, 'a')).toEqual([{ userId: 'b' }])
    expect(getReassignCandidates(technicians, undefined)).toEqual(technicians)
  })
})

describe('getWorkOrderTitle', () => {
  const setLanguage = (language: 'vi' | 'en') => useLanguageStore.setState({ language })

  it('tiếng Việt giữ nguyên tiêu đề backend', () => {
    setLanguage('vi')
    expect(getWorkOrderTitle({ title: 'Sửa chữa: Camera đếm chim cam_001 mất kết nối', kind: 'REPAIR', alert_type: 'NODE_OFFLINE' })).toBe(
      'Sửa chữa: Camera đếm chim cam_001 mất kết nối',
    )
  })

  it('tiếng Anh dựng lại phần hệ thống viết, giữ chữ người dùng gõ', () => {
    setLanguage('en')
    expect(getWorkOrderTitle({ title: 'Sửa chữa: Phun sương không tăng độ ẩm', kind: 'REPAIR', alert_type: 'MISTING_INEFFECTIVE' })).toMatch(/^Repair: /)
    expect(getWorkOrderTitle({ title: 'Sửa chữa: Tháo và ngâm béc phun', kind: 'REPAIR', alert_type: null })).toBe('Repair: Tháo và ngâm béc phun')
    expect(getWorkOrderTitle({ title: 'Đến hạn béc phun · A · Nhà điều khiển', kind: 'PREVENTIVE', alert_type: null })).toBe(
      'Nozzle cleaning due · A · Nhà điều khiển',
    )
    expect(getWorkOrderTitle({ title: 'Đến hạn bảo trì bơm phun sương, quạt thông gió · esp32_01', kind: 'PREVENTIVE', alert_type: null })).toBe(
      'Misting pump service due · esp32_01',
    )
    expect(getWorkOrderTitle({ title: 'Kiểm tra hệ thống phun sương', kind: 'REPAIR', alert_type: null })).toBe('Kiểm tra hệ thống phun sương')
    setLanguage('vi')
  })

  it('nhắc bước tiếp theo của kỹ thuật viên theo trạng thái phiếu; phiếu đã đóng, huỷ thì không nhắc', () => {
    expect(getTechnicianStepHint({ status: 'OPEN', kind: 'REPAIR' })).toBe('Tới nhà thì bấm Bắt đầu làm.')
    expect(getTechnicianStepHint({ status: 'IN_PROGRESS', kind: 'REPAIR' })).toBe('Làm xong thì báo kèm nguyên nhân và ảnh.')
    expect(getTechnicianStepHint({ status: 'IN_PROGRESS', kind: 'PREVENTIVE' })).toBe(
      'Ghi từng mục checklist, đủ mục thì báo đã làm xong.',
    )
    expect(getTechnicianStepHint({ status: 'AWAITING_APPROVAL', kind: 'REPAIR' })).toBe('Đã báo xong. Đang chờ chủ trại duyệt.')
    expect(getTechnicianStepHint({ status: 'CLOSED', kind: 'REPAIR' })).toBeNull()
    expect(getTechnicianStepHint({ status: 'CANCELLED', kind: 'PREVENTIVE' })).toBeNull()
  })
})

describe('getWorkOrderPersonNames', () => {
  it('lấy tên thành viên farm, thêm người làm và người tạo của phiếu; bỏ người không có tên', () => {
    const names = getWorkOrderPersonNames(
      { assignee: { _id: 'tech', full_name: 'Thợ An' }, opened_by: { _id: 'owner' } },
      [
        { user_id: 'owner', full_name: 'Chủ Bình' },
        { user_id: 'expert' },
      ],
    )
    expect(names.get('owner')).toBe('Chủ Bình')
    expect(names.get('tech')).toBe('Thợ An')
    expect(names.has('expert')).toBe(false)
  })
})
