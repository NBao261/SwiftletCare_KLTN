import { describe, expect, it } from 'vitest';
import { canChangeWifiRemotely, isWaitingForWifiChange, validateWifiChange } from '@/components/features/farm-owner/devices/wifiChange';

describe('validateWifiChange', () => {
  it('nhận tên 1–32 byte và mật khẩu trống hoặc 8–63 ký tự', () => {
    expect(validateWifiChange('Nha Yen', 'matkhau1')).toBeNull();
    expect(validateWifiChange('Mang Mo', '')).toBeNull();
    expect(validateWifiChange('x'.repeat(32), 'p'.repeat(63))).toBeNull();
  });

  it('bắt tên trống, tên quá 32 byte (kể cả chữ có dấu) và mật khẩu sai độ dài', () => {
    expect(validateWifiChange('  ', 'matkhau1')).toBe('wifiChange.errSsid');
    expect(validateWifiChange('ế'.repeat(11), '')).toBe('wifiChange.errSsid'); // 33 byte
    expect(validateWifiChange('Nha Yen', 'ngan')).toBe('wifiChange.errPassword');
    expect(validateWifiChange('Nha Yen', 'p'.repeat(64))).toBe('wifiChange.errPassword');
  });
});

describe('canChangeWifiRemotely', () => {
  it('chỉ khi đang kết nối và firmware từ 2.4.4', () => {
    expect(canChangeWifiRemotely({ status: 'ONLINE', firmware_version: '2.4.4' })).toBe(true);
    expect(canChangeWifiRemotely({ status: 'ONLINE', firmware_version: '2.4.3' })).toBe(false);
    expect(canChangeWifiRemotely({ status: 'OFFLINE', firmware_version: '2.5.0' })).toBe(false);
    expect(canChangeWifiRemotely(undefined)).toBe(false);
  });
});

describe('isWaitingForWifiChange', () => {
  it('hỏi lại trong 3 phút sau khi gửi, khi còn chờ kết quả', () => {
    const requested_at = '2026-11-30T03:00:00.000Z';
    const sent = Date.parse(requested_at);
    const pending = { wifi_change: { ssid: 'A', status: 'PENDING' as const, requested_at } };
    expect(isWaitingForWifiChange([pending], sent + 60_000)).toBe(true);
    expect(isWaitingForWifiChange([pending], sent + 3 * 60_000)).toBe(false);
    expect(isWaitingForWifiChange([{ wifi_change: { ...pending.wifi_change, status: 'APPLIED' } }], sent)).toBe(false);
    expect(isWaitingForWifiChange(undefined, sent)).toBe(false);
  });
});
