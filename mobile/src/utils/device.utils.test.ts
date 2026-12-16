import { describe, expect, it } from '@jest/globals'
import {
  countDevicesByHouse,
  appliesMoveOnReconnect,
  formatFreeHeap,
  formatUptime,
  getConfigApplyStep,
  getDeviceActions,
  getDeviceIdError,
  getRestartBlockReason,
  getRestoreHoursLeft,
  isWithinRestoreWindow,
  summarizeDeviceStatuses,
  withSimulatedLabel,
  canChangeWifiRemotely,
  compareFirmwareVersions,
  getOtaFailureCause,
  getWifiChangeError,
  isWaitingForWifiChange,
  formatWifiSignal,
  getResetReasonLabel,
  getWifiQuality,
  isUnexpectedReset,
  supportsRemoteRestart,
} from '@/utils/device.utils'

describe('withSimulatedLabel', () => {
  it('thiết bị bộ giả lập nối "Giả lập", thiết bị thật hoặc chưa có cờ giữ nguyên (SYSTEM-FR-004)', () => {
    expect(withSimulatedLabel('Đang phát', true)).toBe('Đang phát · Giả lập')
    expect(withSimulatedLabel('Đang phát', false)).toBe('Đang phát')
    expect(withSimulatedLabel('Đang phát', undefined)).toBe('Đang phát')
  })
})

describe('getDeviceActions', () => {
  it('controller dời, thay, gỡ được; camera chỉ gỡ', () => {
    expect(getDeviceActions('controller')).toEqual(['move', 'replace', 'remove'])
    expect(getDeviceActions('camera')).toEqual(['camera-source', 'remove'])
  })
})

describe('appliesMoveOnReconnect', () => {
  it('controller không trực tuyến vẫn dời được, nhận khu vực mới khi kết nối lại', () => {
    expect(appliesMoveOnReconnect('ONLINE')).toBe(false)
    expect(appliesMoveOnReconnect('OFFLINE')).toBe(true)
    expect(appliesMoveOnReconnect('PENDING')).toBe(true)
  })
})

describe('isWithinRestoreWindow', () => {
  const removedAt = '2026-11-12T00:00:00.000Z'
  const removedMs = new Date(removedAt).getTime()
  const hourMs = 60 * 60 * 1000

  it('còn khôi phục được tới đúng 24 giờ, quá thì hết', () => {
    expect(isWithinRestoreWindow(removedAt, removedMs + 23 * hourMs)).toBe(true)
    expect(isWithinRestoreWindow(removedAt, removedMs + 24 * hourMs)).toBe(true)
    expect(isWithinRestoreWindow(removedAt, removedMs + 24 * hourMs + 1)).toBe(false)
  })
})

describe('getConfigApplyStep', () => {
  it('chưa kết nối thì chờ kết nối, dù config_sync còn PENDING', () => {
    expect(getConfigApplyStep(null, undefined)).toBe('waiting-connection')
    expect(getConfigApplyStep('PENDING', 'PENDING')).toBe('waiting-connection')
  })

  it('đã kết nối mà chưa báo đúng phiên bản thì chờ nhận cấu hình', () => {
    expect(getConfigApplyStep('ONLINE', 'PENDING')).toBe('waiting-config')
    expect(getConfigApplyStep('ONLINE', undefined)).toBe('waiting-config')
  })

  it('đang mất kết nối mà chưa áp cấu hình thì chờ kết nối lại, không quay ở bước nhận cấu hình', () => {
    expect(getConfigApplyStep('OFFLINE', 'PENDING')).toBe('waiting-connection')
    expect(getConfigApplyStep('OFFLINE', 'MISMATCH')).toBe('waiting-connection')
    expect(getConfigApplyStep('OFFLINE', undefined)).toBe('waiting-connection')
  })

  it('APPLIED là xong, kể cả khi thiết bị vừa mất kết nối', () => {
    expect(getConfigApplyStep('ONLINE', 'APPLIED')).toBe('applied')
    expect(getConfigApplyStep('OFFLINE', 'APPLIED')).toBe('applied')
  })

  it('tách riêng cấu hình chưa khớp và firmware không báo phiên bản', () => {
    expect(getConfigApplyStep('ONLINE', 'MISMATCH')).toBe('mismatch')
    expect(getConfigApplyStep('ONLINE', 'UNKNOWN')).toBe('unknown')
    expect(getConfigApplyStep('OFFLINE', 'UNKNOWN')).toBe('unknown')
  })
})

describe('summarizeDeviceStatuses', () => {
  it('đếm riêng online, offline và chờ kết nối', () => {
    expect(summarizeDeviceStatuses(['ONLINE', 'ONLINE', 'OFFLINE', 'PENDING'])).toEqual({
      total: 4,
      online: 2,
      offline: 1,
      pending: 1,
    })
  })

  it('chưa có thiết bị thì mọi số bằng 0', () => {
    expect(summarizeDeviceStatuses([])).toEqual({ total: 0, online: 0, offline: 0, pending: 0 })
  })
})

describe('formatUptime', () => {
  it('lấy đơn vị lớn nhất, chưa có thì gạch dưới', () => {
    const now = new Date('2026-10-31T10:00:00.000Z').getTime()
    expect(formatUptime('2026-10-31T07:00:00.000Z', now)).toBe('3 giờ')
    expect(formatUptime(undefined, now)).toBe('_')
  })
})

describe('formatFreeHeap', () => {
  it('đổi byte sang KB', () => {
    expect(formatFreeHeap(145_408)).toBe('142 KB')
    expect(formatFreeHeap(undefined)).toBe('_')
  })
})

describe('countDevicesByHouse', () => {
  it('đếm controller theo nhà của Zone và camera theo nhà, bỏ Zone không rõ nhà', () => {
    const houseOfZone = new Map([
      ['zone-1', 'house-a'],
      ['zone-2', 'house-b'],
    ])
    const counts = countDevicesByHouse(
      [
        { zone_id: 'zone-1', status: 'ONLINE' },
        { zone_id: 'zone-1', status: 'OFFLINE' },
        { zone_id: 'zone-2', status: 'PENDING' },
        { zone_id: 'zone-x', status: 'ONLINE' },
      ],
      [{ house_id: 'house-a', status: 'ONLINE' }],
      zoneId => houseOfZone.get(zoneId),
    )
    expect(counts.get('house-a')).toEqual({ online: 2, total: 3 })
    expect(counts.get('house-b')).toEqual({ online: 0, total: 1 })
    expect(counts.size).toBe(2)
  })
})

describe('compareFirmwareVersions / canChangeWifiRemotely', () => {
  it('so từng phần số, 2.4.10 mới hơn 2.4.4', () => {
    expect(compareFirmwareVersions('2.4.10', '2.4.4')).toBeGreaterThan(0)
    expect(compareFirmwareVersions('2.4.4', '2.4.4')).toBe(0)
    expect(compareFirmwareVersions('2.3.9', '2.4.4')).toBeLessThan(0)
  })

  it('đổi Wi-Fi từ xa chỉ khi đang trực tuyến và firmware từ 2.4.4', () => {
    expect(canChangeWifiRemotely({ status: 'ONLINE', firmware_version: '2.4.4' })).toBe(true)
    expect(canChangeWifiRemotely({ status: 'ONLINE', firmware_version: '2.4.3' })).toBe(false)
    expect(canChangeWifiRemotely({ status: 'OFFLINE', firmware_version: '2.5.0' })).toBe(false)
    expect(canChangeWifiRemotely({ status: 'ONLINE', firmware_version: '' })).toBe(false)
  })
})

describe('getWifiChangeError', () => {
  it('tên 1–32 byte, mật khẩu trống hoặc 8–63 ký tự', () => {
    expect(getWifiChangeError('Nha Yen', '')).toBeNull()
    expect(getWifiChangeError('Nha Yen', '12345678')).toBeNull()
    expect(getWifiChangeError('  ', '12345678')).not.toBeNull()
    expect(getWifiChangeError('a'.repeat(33), '')).not.toBeNull()
    // 11 chữ có dấu, mỗi chữ 3 byte: 33 byte, quá 32
    expect(getWifiChangeError('ữ'.repeat(11), '')).not.toBeNull()
    expect(getWifiChangeError('Nha Yen', '1234567')).not.toBeNull()
    expect(getWifiChangeError('Nha Yen', 'a'.repeat(64))).not.toBeNull()
  })
})

describe('isWaitingForWifiChange', () => {
  const requestedAt = '2026-12-10T01:00:00.000Z'
  const sentAt = Date.parse(requestedAt)

  it('chờ khi PENDING và chưa quá 3 phút', () => {
    const pending = { wifi_change: { ssid: 'A', status: 'PENDING' as const, requested_at: requestedAt } }
    expect(isWaitingForWifiChange(pending, sentAt + 60_000)).toBe(true)
    expect(isWaitingForWifiChange(pending, sentAt + 4 * 60_000)).toBe(false)
  })

  it('đã có kết quả hoặc chưa đổi lần nào thì không chờ', () => {
    const applied = { wifi_change: { ssid: 'A', status: 'APPLIED' as const, requested_at: requestedAt } }
    expect(isWaitingForWifiChange(applied, sentAt)).toBe(false)
    expect(isWaitingForWifiChange({}, sentAt)).toBe(false)
  })
})

describe('getOtaFailureCause', () => {
  it('HTTP_<mã> chung một câu, lý do lạ hay thiếu tính như quá giờ', () => {
    expect(getOtaFailureCause('HTTP_404')).toBe(getOtaFailureCause('HTTP_500'))
    expect(getOtaFailureCause(undefined)).toBe(getOtaFailureCause('TIMEOUT'))
    expect(getOtaFailureCause('UNKNOWN')).toBe(getOtaFailureCause('TIMEOUT'))
    expect(getOtaFailureCause('NO_SPACE')).not.toBe(getOtaFailureCause('TIMEOUT'))
  })
})

describe('getRestoreHoursLeft', () => {
  const until = '2026-12-10T12:00:00.000Z'
  const untilMs = new Date(until).getTime()
  const hourMs = 60 * 60 * 1000

  it('rounds up like the web, so 30 minutes left still reads 1 hour', () => {
    expect(getRestoreHoursLeft(until, untilMs - 30 * 60 * 1000)).toBe(1)
    expect(getRestoreHoursLeft(until, untilMs - 23 * hourMs)).toBe(23)
  })

  it('is 0 once the window is over', () => {
    expect(getRestoreHoursLeft(until, untilMs + hourMs)).toBe(0)
  })
})

describe('getDeviceIdError', () => {
  it('accepts letters, digits, _ and - up to 40 characters, like the backend', () => {
    expect(getDeviceIdError('ESP32-ZONE_01')).toBeNull()
    expect(getDeviceIdError('  ESP32-01  ')).toBeNull()
    expect(getDeviceIdError('')).toBeNull()
  })

  it('names the rule that fails', () => {
    expect(getDeviceIdError('a'.repeat(41))).toBe('Mã thiết bị tối đa 40 ký tự')
    expect(getDeviceIdError('ESP 32')).toBe('Mã thiết bị chỉ gồm chữ, số, dấu _ và -')
    expect(getDeviceIdError('esp/32')).toBe('Mã thiết bị chỉ gồm chữ, số, dấu _ và -')
  })
})

describe('getRestartBlockReason', () => {
  it('allows an online controller on firmware 1.4.0 or newer', () => {
    expect(getRestartBlockReason({ status: 'ONLINE', firmware_version: '1.4.0' })).toBeNull()
    expect(getRestartBlockReason({ status: 'ONLINE', firmware_version: '2.4.1' })).toBeNull()
  })

  it('blocks an offline controller, old firmware and versions not shaped x.y.z, like the web', () => {
    expect(getRestartBlockReason({ status: 'OFFLINE', firmware_version: '2.4.1' })).toBe(
      'Chỉ khởi động lại được khi thiết bị đang trực tuyến',
    )
    expect(getRestartBlockReason({ status: 'ONLINE', firmware_version: '1.3.9' })).toBe(
      'Firmware 1.3.9 chưa nhận lệnh khởi động lại từ xa, cần bản 1.4.0 trở lên',
    )
    expect(getRestartBlockReason({ status: 'ONLINE', firmware_version: '1.4.0-rc1' })).not.toBeNull()
    expect(getRestartBlockReason({ status: 'ONLINE', firmware_version: '' })).not.toBeNull()
  })
})

describe('supportsRemoteRestart', () => {
  it('accepts firmware 1.4.0 or newer shaped x.y.z only', () => {
    expect(supportsRemoteRestart('1.4.0')).toBe(true)
    expect(supportsRemoteRestart('2.4.10')).toBe(true)
    expect(supportsRemoteRestart('1.3.9')).toBe(false)
    expect(supportsRemoteRestart('1.4.0-rc1')).toBe(false)
    expect(supportsRemoteRestart('')).toBe(false)
    expect(supportsRemoteRestart(undefined)).toBe(false)
  })
})

describe('getWifiQuality / formatWifiSignal', () => {
  it('uses the same RSSI steps as the web', () => {
    expect(getWifiQuality(-55)).toBe('excellent')
    expect(getWifiQuality(-56)).toBe('good')
    expect(getWifiQuality(-67)).toBe('good')
    expect(getWifiQuality(-75)).toBe('fair')
    expect(getWifiQuality(-76)).toBe('weak')
    expect(getWifiQuality(undefined)).toBeNull()
  })

  it('writes the quality before the dBm, "_" without a reading', () => {
    expect(formatWifiSignal(-60)).toBe('Tốt · -60 dBm')
    expect(formatWifiSignal(-80)).toBe('Yếu · -80 dBm')
    expect(formatWifiSignal(undefined)).toBe('_')
  })
})

describe('getResetReasonLabel / isUnexpectedReset', () => {
  it('translates the ESP32 reset reasons like the web', () => {
    expect(getResetReasonLabel('POWERON')).toBe('Cấp nguồn')
    expect(getResetReasonLabel('TASK_WDT')).toBe('Thiết bị bị treo')
    expect(getResetReasonLabel('BROWNOUT')).toBe('Sụt áp nguồn')
    expect(getResetReasonLabel('SOMETHING_NEW')).toBe('Không rõ')
    expect(getResetReasonLabel(undefined)).toBe('_')
  })

  it('marks freezes, software errors and voltage drops as unexpected', () => {
    expect(isUnexpectedReset('PANIC')).toBe(true)
    expect(isUnexpectedReset('INT_WDT')).toBe(true)
    expect(isUnexpectedReset('BROWNOUT')).toBe(true)
    expect(isUnexpectedReset('POWERON')).toBe(false)
    expect(isUnexpectedReset('SW')).toBe(false)
    expect(isUnexpectedReset(undefined)).toBe(false)
  })
})
