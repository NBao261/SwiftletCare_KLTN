import type { SensorNode } from '@/types';
import { compareVersions } from '@/lib/firmwareFlasher';

// Firmware nhận lệnh đổi Wi-Fi từ xa từ bản này (backend: WIFI_CHANGE_SINCE)
export const WIFI_CHANGE_SINCE = '2.4.4';

export type WifiChangeError = 'wifiChange.errSsid' | 'wifiChange.errPassword';

// Giới hạn của Wi-Fi: tên 1–32 byte, mật khẩu trống (mạng mở) hoặc 8–63 ký tự, như backend và firmware
export function validateWifiChange(ssid: string, password: string): WifiChangeError | null {
  const ssidBytes = new TextEncoder().encode(ssid).length;
  if (ssid.trim() === '' || ssidBytes > 32) return 'wifiChange.errSsid';
  if (password !== '' && (password.length < 8 || password.length > 63)) return 'wifiChange.errPassword';
  return null;
}

// Đổi từ xa chỉ khi bộ điều khiển đang kết nối và chạy firmware đủ mới
export function canChangeWifiRemotely(node: Pick<SensorNode, 'status' | 'firmware_version'> | undefined): boolean {
  return node?.status === 'ONLINE' && compareVersions(node.firmware_version, WIFI_CHANGE_SINCE) >= 0;
}

// Thử Wi-Fi mới 20 giây, khởi động lại và gửi heartbeat mất khoảng 1 phút; quá 3 phút thì thôi hỏi lại
const WIFI_CHANGE_WATCH_MS = 3 * 60_000;
export const WIFI_CHANGE_POLL_MS = 5_000;

// Còn lần đổi Wi-Fi đang chờ kết quả thì trang hỏi lại danh sách bộ điều khiển
export function isWaitingForWifiChange(nodes: Pick<SensorNode, 'wifi_change'>[] | undefined, now: number): boolean {
  return (nodes ?? []).some(node =>
    node.wifi_change?.status === 'PENDING' && now - Date.parse(node.wifi_change.requested_at) < WIFI_CHANGE_WATCH_MS);
}
