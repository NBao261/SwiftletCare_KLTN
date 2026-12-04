import type { ComponentStatus } from '@/components/features/farm-owner/devices/zoneComponents';

// Danh sách thiết bị của role
export const DEVICE_LIST_PATH = '/devices';

// Màu trạng thái 1 bộ phận: xanh chanh = đang chạy, cam = lỗi / mất kết nối, xám = tắt / chưa có số
export const COMPONENT_STATUS_CLASS: Record<ComponentStatus, { dot: string; text: string }> = {
  ok: { dot: 'bg-accent-600', text: 'text-charcoal' },
  on: { dot: 'bg-accent-600', text: 'text-charcoal' },
  off: { dot: 'bg-gray-400', text: 'text-warmGray' },
  fault: { dot: 'bg-safetyOrange', text: 'text-orange-700' },
  missing: { dot: 'bg-safetyOrange', text: 'text-orange-700' },
  stale: { dot: 'bg-gray-300', text: 'text-warmGray' },
  noData: { dot: 'bg-gray-300', text: 'text-warmGray' },
  offline: { dot: 'bg-safetyOrange', text: 'text-orange-700' },
  pending: { dot: 'bg-gray-300', text: 'text-warmGray' },
  unchecked: { dot: 'bg-gray-300', text: 'text-warmGray' },
};
