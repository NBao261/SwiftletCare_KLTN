import { describe, expect, it } from '@jest/globals'
import type { RelayChange, Role, User } from '@/types'
import {
  RELAY_LOG_DAYS,
  formatCauseCounts,
  getDayRange,
  getHourBars,
  getProposalsTarget,
  getRelayChangeDetails,
  getRelayLogDates,
  isForcedCause,
} from '@/utils/relayLog.utils'

// 09/12/2026 10:00 giờ Việt Nam
const NOW = Date.parse('2026-12-09T10:00:00+07:00')

describe('getRelayLogDates', () => {
  it('hôm nay trước, đủ 7 ngày theo giờ Việt Nam', () => {
    const dates = getRelayLogDates(NOW)
    expect(dates).toHaveLength(RELAY_LOG_DAYS)
    expect(dates[0]).toBe('2026-12-09')
    expect(dates[6]).toBe('2026-12-03')
  })
})

describe('getDayRange', () => {
  it('ngày đã qua: trọn 24 giờ từ 00:00 giờ Việt Nam', () => {
    expect(getDayRange('2026-12-08', NOW)).toEqual({ from: '2026-12-07T17:00:00.000Z', to: '2026-12-08T17:00:00.000Z' })
  })

  it('hôm nay: tới bây giờ', () => {
    expect(getDayRange('2026-12-09', NOW)).toEqual({ from: '2026-12-08T17:00:00.000Z', to: '2026-12-09T03:00:00.000Z' })
  })
})

describe('getHourBars', () => {
  it('đổi giờ UTC sang 24 cột giờ Việt Nam của một relay, bỏ dòng ngoài ngày', () => {
    const bars = getHourBars(
      [
        { hour: '2026-12-08T17:00:00.000Z', relay: 'misting', auto: 2, manual: 1, forced: 0 },
        { hour: '2026-12-09T03:00:00.000Z', relay: 'misting', auto: 1, manual: 0, forced: 1 },
        { hour: '2026-12-09T03:00:00.000Z', relay: 'ventilation', auto: 5, manual: 0, forced: 0 },
        { hour: '2026-12-09T17:00:00.000Z', relay: 'misting', auto: 9, manual: 0, forced: 0 },
      ],
      'misting',
      '2026-12-09',
    )
    expect(bars).toHaveLength(24)
    expect(bars[0]).toEqual({ hour: 0, auto: 2, manual: 1, forced: 0 })
    expect(bars[10]).toEqual({ hour: 10, auto: 1, manual: 0, forced: 1 })
    expect(bars.reduce((sum, bar) => sum + bar.auto, 0)).toBe(3)
  })
})

describe('nguyên nhân', () => {
  it('chỉ chế độ an toàn và khoá phun là bị ép', () => {
    expect(isForcedCause('SAFE_STATE')).toBe(true)
    expect(isForcedCause('MISTING_LATCH')).toBe(true)
    expect(isForcedCause('AUTO')).toBe(false)
    expect(isForcedCause('MANUAL')).toBe(false)
  })

  it('đếm theo nguyên nhân bỏ nguyên nhân 0 lần, theo thứ tự cố định', () => {
    expect(formatCauseCounts({ MANUAL: 2, AUTO: 12, SAFE_STATE: 0 })).toBe('Tự động 12 · Điều khiển tay 2')
    expect(formatCauseCounts({})).toBe('')
  })
})

describe('getRelayChangeDetails', () => {
  const base: RelayChange = {
    _id: '1',
    node_id: 'n1',
    at: '2026-12-09T02:00:00.000Z',
    relay: 'misting',
    state: true,
    mode: 'AUTO',
    cause: 'AUTO',
  }
  const formatTime = (isoDate: string) => isoDate.slice(11, 16)

  it('tự động: số đo, nhu cầu, bù thời tiết', () => {
    expect(
      getRelayChangeDetails({ ...base, temperature: 29.84, humidity: 72.4, demand_pct: 64, compensation_pct: 5 }, formatTime),
    ).toBe('29.8°C · 72% · nhu cầu 64% · bù thời tiết +5')
  })

  it('tự động không có số đo thì không có dòng phụ', () => {
    expect(getRelayChangeDetails(base, formatTime)).toBeNull()
  })

  it('điều khiển tay: người chỉnh và hạn', () => {
    expect(
      getRelayChangeDetails(
        { ...base, cause: 'MANUAL', mode: 'MANUAL', override: { by_name: 'Len', expires_at: '2026-12-09T06:00:00.000Z' } },
        formatTime,
      ),
    ).toBe('Len, tới 06:00')
  })

  it('nguyên nhân khác không có dòng phụ', () => {
    expect(getRelayChangeDetails({ ...base, cause: 'SAFE_STATE' }, formatTime)).toBeNull()
  })
})

describe('getProposalsTarget', () => {
  const buildUser = (role: Role): User => ({
    _id: 'user-1',
    email: 'user@swiftletcare.dev',
    full_name: 'Nguyễn Vũ Len',
    role,
    is_active: true,
    notification_preferences: { push: true, telegram: false, quiet_hours: { start: '22:00', end: '06:00' } },
    created_at: '2026-10-30T00:00:00.000Z',
  })

  it('chuyên gia duyệt đề xuất ở Việc chờ, nhóm Cần duyệt', () => {
    expect(getProposalsTarget(buildUser('DOMAIN_EXPERT'))).toEqual({ pathname: '/pending-tasks', params: { group: 'approve' } })
  })

  it('chủ trại xem đề xuất ở Hoạt động chuyên gia, tab Hệ số', () => {
    expect(getProposalsTarget(buildUser('FARM_OWNER'))).toEqual({
      pathname: '/(tabs)/profile/expert-activity',
      params: { tab: 'proposals' },
    })
  })

  it('kỹ thuật viên không có trang đề xuất hệ số nên không có đích', () => {
    expect(getProposalsTarget(buildUser('FARM_TECHNICIAN'))).toBeNull()
  })
})
