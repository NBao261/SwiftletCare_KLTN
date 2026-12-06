// Test logic thuần của trang Work Order
import { describe, expect, it } from 'vitest';
import {
  WORK_ORDER_STATUSES, approvalDescriptionKey, hasChecklist, needsDeviceRegistration, workOrderActions, isRecoveryUnverified, memberNames, ownerActions, reassignCandidates, statusFilterQuery,
} from '@/components/features/farm-owner/work-orders/workOrder.utils';
import type { Farm, House, WorkOrderStatus } from '@/types';

describe('isRecoveryUnverified — phiếu chờ duyệt mà hệ thống chưa kiểm được dữ liệu (BR-41)', () => {
  it('mở tay không gắn cảnh báo, ACTUATOR_FAULT, SPEAKER_FAILURE: chưa kiểm được', () => {
    expect(isRecoveryUnverified({ alert_id: null, alert_type: null })).toBe(true);
    expect(isRecoveryUnverified({ alert_id: 'a1', alert_type: 'ACTUATOR_FAULT' })).toBe(true);
    expect(isRecoveryUnverified({ alert_id: 'a1', alert_type: 'SPEAKER_FAILURE' })).toBe(true);
    expect(isRecoveryUnverified({ alert_id: 'a1', alert_type: 'UNEXPECTED_RESTART' })).toBe(true);
  });

  it('cảnh báo cảm biến: dữ liệu đã được kiểm', () => {
    expect(isRecoveryUnverified({ alert_id: 'a1', alert_type: 'SENSOR_FAULT' })).toBe(false);
    expect(isRecoveryUnverified({ alert_id: 'a1', alert_type: 'MISTING_INEFFECTIVE' })).toBe(false);
    expect(isRecoveryUnverified({ alert_id: 'a1', alert_type: 'SENSOR_FAULT', device_left: null })).toBe(false);
  });

  it('thiết bị của phiếu đã bị gỡ, thay, dời: chưa kiểm được, dù loại cảnh báo kiểm được bằng dữ liệu', () => {
    for (const kind of ['REMOVED', 'REPLACED', 'MOVED'] as const) {
      expect(isRecoveryUnverified({ alert_id: 'a1', alert_type: 'SENSOR_FAULT', device_left: { kind, at: '2026-11-29T01:00:00Z' } })).toBe(true);
    }
  });
});

describe('ownerActions — thao tác của Farm Owner theo trạng thái', () => {
  const repair = (status: WorkOrderStatus) => ownerActions({ status, kind: 'REPAIR' });
  const preventive = (status: WorkOrderStatus) => ownerActions({ status, kind: 'PREVENTIVE' });

  it('chờ duyệt: duyệt hoặc mở lại; chưa xong: tự làm, giao lại hoặc huỷ (OPS-FR-002, 004)', () => {
    expect(repair('AWAITING_APPROVAL')).toEqual(['approve', 'reopen']);
    expect(repair('OPEN')).toEqual(['start', 'reassign', 'cancel']);
    expect(repair('IN_PROGRESS')).toEqual(['done', 'reassign', 'cancel']);
  });

  it('đang kiểm dữ liệu: chỉ huỷ; đã đóng, đã huỷ: không có thao tác (backend trả 409)', () => {
    expect(repair('VERIFYING')).toEqual(['cancel']);
    expect(repair('CLOSED')).toEqual([]);
    expect(repair('CANCELLED')).toEqual([]);
  });

  it('chỉ duyệt được ở đúng 1 trạng thái', () => {
    expect(WORK_ORDER_STATUSES.filter(status => repair(status).includes('approve'))).toEqual(['AWAITING_APPROVAL']);
  });

  it('phòng ngừa: không bao giờ có huỷ (backend 409, SM-20), các thao tác khác giữ nguyên', () => {
    expect(WORK_ORDER_STATUSES.some(status => preventive(status).includes('cancel'))).toBe(false);
    expect(preventive('OPEN')).toEqual(['start', 'reassign']);
    expect(preventive('IN_PROGRESS')).toEqual(['done', 'reassign']);
    expect(preventive('AWAITING_APPROVAL')).toEqual(['approve', 'reopen']);
  });
});

describe('phiếu lắp đặt (FARM-FR-020)', () => {
  it('kiểm bằng checklist, không huỷ riêng; chưa đăng ký thiết bị thì chưa báo xong', () => {
    expect(hasChecklist({ kind: 'INSTALLATION' })).toBe(true);
    expect(WORK_ORDER_STATUSES.some(status => ownerActions({ status, kind: 'INSTALLATION' }).includes('cancel'))).toBe(false);
    expect(needsDeviceRegistration({ kind: 'INSTALLATION', node_id: null })).toBe(true);
    expect(needsDeviceRegistration({ kind: 'INSTALLATION', node_id: 'n1' })).toBe(false);
    expect(needsDeviceRegistration({ kind: 'REPAIR', node_id: null })).toBe(false);
    expect(approvalDescriptionKey({ kind: 'INSTALLATION', alert_id: null, alert_type: null })).toBe('approve.descInstallation');
    expect(ownerActions({ status: 'IN_PROGRESS', kind: 'INSTALLATION', node_id: null })).toEqual(['reassign']);
    expect(workOrderActions({ status: 'IN_PROGRESS', kind: 'INSTALLATION', node_id: null }, 'technician')).toEqual([]);
    expect(workOrderActions({ status: 'IN_PROGRESS', kind: 'INSTALLATION', node_id: 'n1' }, 'technician')).toEqual(['done']);
  });
});

describe('approvalDescriptionKey — câu trong hộp duyệt', () => {
  it('phòng ngừa: theo checklist, kể cả khi có cảnh báo đến hạn', () => {
    expect(approvalDescriptionKey({ kind: 'PREVENTIVE', alert_id: 'a1', alert_type: 'MAINTENANCE_DUE' })).toBe('approve.descPreventive');
  });

  it('sửa chữa: dữ liệu đã kiểm, hoặc chưa kiểm được', () => {
    expect(approvalDescriptionKey({ kind: 'REPAIR', alert_id: 'a1', alert_type: 'THRESHOLD_BREACH' })).toBe('approve.desc');
    expect(approvalDescriptionKey({ kind: 'REPAIR', alert_id: null, alert_type: null })).toBe('approve.descUnverified');
  });

  it('báo động giả: chưa kiểm bằng dữ liệu, kể cả cảnh báo vượt ngưỡng', () => {
    expect(approvalDescriptionKey({ kind: 'REPAIR', alert_id: 'a1', alert_type: 'THRESHOLD_BREACH', outcome: 'FALSE_ALERT' })).toBe('approve.descUnverified');
  });

  it('sửa chữa có thiết bị đã rời chỗ: không nói "dữ liệu đã phục hồi"', () => {
    const deviceLeft = { kind: 'MOVED' as const, at: '2026-11-29T01:00:00Z' };
    expect(approvalDescriptionKey({ kind: 'REPAIR', alert_id: 'a1', alert_type: 'MISTING_INEFFECTIVE', device_left: deviceLeft }))
      .toBe('approve.descUnverified');
  });
});

describe('statusFilterQuery', () => {
  it('đang mở → open=true; tất cả → không lọc; 1 trạng thái → status', () => {
    expect(statusFilterQuery('open')).toEqual({ open: 'true' });
    expect(statusFilterQuery('all')).toEqual({});
    expect(statusFilterQuery('AWAITING_APPROVAL')).toEqual({ status: 'AWAITING_APPROVAL' });
  });
});

describe('reassignCandidates — thợ của nhà có thể nhận lại', () => {
  const farm = {
    members: [
      { user_id: 'tech-a', is_primary: false, joined_at: '', full_name: 'Thợ A', role: 'FARM_TECHNICIAN' },
      { user_id: 'tech-b', is_primary: false, joined_at: '', full_name: 'Thợ B', role: 'FARM_TECHNICIAN' },
    ],
  } as unknown as Farm;
  const house = {
    technicians: [{ user_id: 'tech-b', primary: false }, { user_id: 'tech-a', primary: true }, { user_id: 'left-farm', primary: false }],
  } as unknown as House;
  const names = memberNames([farm]);

  it('thợ chính đứng đầu; bỏ người đang nhận và người không còn trong farm', () => {
    expect(reassignCandidates(house, names, undefined)).toEqual([{ id: 'tech-a', name: 'Thợ A' }, { id: 'tech-b', name: 'Thợ B' }]);
    expect(reassignCandidates(house, names, 'tech-a')).toEqual([{ id: 'tech-b', name: 'Thợ B' }]);
  });

  it('nhà chưa có thợ thì danh sách rỗng', () => {
    expect(reassignCandidates(undefined, names, undefined)).toEqual([]);
  });
});

describe('workOrderActions — thao tác theo người xem', () => {
  const repair = (status: WorkOrderStatus) => ({ status, kind: 'REPAIR' as const });
  it('kỹ thuật viên chỉ bắt đầu và báo xong; chuyên gia chỉ đọc; chủ nhà yến như ownerActions', () => {
    expect(workOrderActions(repair('OPEN'), 'technician')).toEqual(['start']);
    expect(workOrderActions(repair('IN_PROGRESS'), 'technician')).toEqual(['done']);
    expect(workOrderActions(repair('AWAITING_APPROVAL'), 'technician')).toEqual([]);
    expect(workOrderActions(repair('VERIFYING'), 'technician')).toEqual([]);
    expect(workOrderActions(repair('CLOSED'), 'technician')).toEqual([]);
    expect(workOrderActions(repair('OPEN'), 'reader')).toEqual([]);
    expect(workOrderActions(repair('AWAITING_APPROVAL'), 'owner')).toEqual(['approve', 'reopen']);
  });

  it('chờ thiết bị thay: nhận máy chỉ khi Quản trị viên đã cấp mà chưa nhận', () => {
    const replacement = { kind: 'SENSOR' as const, provisioned_device_id: null, requested_at: '2026-12-06T00:00:00Z', allocated_by: null };
    const waiting = { ...repair('WAITING_PARTS'), replacement: { ...replacement, allocated_at: null, received_at: null } };
    const allocated = { ...repair('WAITING_PARTS'), replacement: { ...replacement, allocated_at: '2026-12-06T01:00:00Z', received_at: null } };
    expect(workOrderActions(waiting, 'technician')).toEqual([]);
    expect(workOrderActions(allocated, 'technician')).toEqual(['receive']);
    expect(workOrderActions(waiting, 'owner')).toEqual(['reassign', 'cancel']);
    expect(workOrderActions(allocated, 'owner')).toEqual(['receive', 'reassign', 'cancel']);
    expect(workOrderActions(allocated, 'reader')).toEqual([]);
  });
});
