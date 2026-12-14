import { describe, expect, it } from '@jest/globals'
import type { Alert } from '@/types'
import { ACTIVE_ALERT_STATUSES, type AlertChainLink, buildAlertChain, buildBellAlertRows, fetchAlertChainPage, getNextAlertChainPage, getRenotifyState, isInferredAlert, resolveVerdictFilter, shouldClearTypeForVerdict, sortAlerts, sumLevelCounts, toAlertQueryParams, uniqueById, getAlertTabStatuses, isLiveAlertTab, parseAlertStatusTab, buildVerdictStatsSummary, toInferredAlertParams, isAlertHandled, splitHandledAlerts, summarizeVerdictRates, toVerdictQueryParams } from '@/utils/alertList.utils'

// Cảnh báo tối thiểu cho test
function buildAlert(id: string, overrides: Partial<Alert> = {}): Alert {
  return {
    _id: id,
    farm_id: 'farm-1',
    zone_id: 'zone-1',
    type: 'THRESHOLD_BREACH',
    severity: 'MEDIUM',
    title: 'x',
    message: 'x',
    status: 'ACTIVE',
    created_at: '2026-11-01T01:00:00.000Z',
    ...overrides,
  }
}
describe('sortAlerts', () => {
  it('mức nặng trước, chưa xác nhận trước đã xác nhận, rồi mới nhất trước', () => {
    const sorted = sortAlerts([
      buildAlert('low', { severity: 'LOW' }),
      buildAlert('medium-ack', { status: 'ACKNOWLEDGED', created_at: '2026-11-01T03:00:00.000Z' }),
      buildAlert('medium-old'),
      buildAlert('medium-new', { last_seen_at: '2026-11-01T02:00:00.000Z' }),
      buildAlert('critical', { severity: 'CRITICAL' }),
    ])
    expect(sorted.map(alert => alert._id)).toEqual(['critical', 'medium-new', 'medium-old', 'medium-ack', 'low'])
  })
})
describe('shouldClearTypeForVerdict', () => {
  it('chọn phán quyết khi đang lọc loại không suy luận thì phải bỏ loại', () => {
    expect(shouldClearTypeForVerdict('NODE_OFFLINE', 'confirmed')).toBe(true)
    expect(shouldClearTypeForVerdict('THRESHOLD_BREACH', 'pending')).toBe(true)
  })

  it('loại suy luận, chưa lọc loại, hoặc về "Tất cả" thì giữ loại', () => {
    expect(shouldClearTypeForVerdict('NOISE_ANOMALY', 'rejected')).toBe(false)
    expect(shouldClearTypeForVerdict(null, 'confirmed')).toBe(false)
    expect(shouldClearTypeForVerdict('NODE_OFFLINE', 'any')).toBe(false)
    expect(shouldClearTypeForVerdict('NODE_OFFLINE', null)).toBe(false)
  })
})

describe('resolveVerdictFilter', () => {
  it('loại không suy luận thì bỏ phán quyết, tránh backend trả 400', () => {
    expect(resolveVerdictFilter('THRESHOLD_BREACH', 'pending')).toBeNull()
    expect(resolveVerdictFilter('NODE_OFFLINE', 'confirmed')).toBeNull()
  })

  it('không lọc loại hoặc loại suy luận thì giữ phán quyết', () => {
    expect(resolveVerdictFilter(null, 'pending')).toBe('pending')
    expect(resolveVerdictFilter('NOISE_ANOMALY', 'rejected')).toBe('rejected')
    expect(resolveVerdictFilter(null, null)).toBeNull()
  })
})
describe('isInferredAlert', () => {
  it('3 loại suy luận như backend; dự báo vượt ngưỡng do số đo quyết, không còn là suy luận (G-41)', () => {
    expect(isInferredAlert({ type: 'SENSOR_ANOMALY' })).toBe(true)
    expect(isInferredAlert({ type: 'FORECAST_BREACH' })).toBe(false)
    expect(isInferredAlert({ type: 'THRESHOLD_BREACH' })).toBe(false)
  })
})
describe('uniqueById', () => {
  it('ghép nhiều trang: cảnh báo trùng id chỉ giữ một lần, đúng thứ tự gặp đầu tiên', () => {
    const merged = uniqueById([buildAlert('a'), buildAlert('b'), buildAlert('a', { status: 'ACKNOWLEDGED' }), buildAlert('c')])
    expect(merged.map(alert => alert._id)).toEqual(['a', 'b', 'c'])
    expect(merged[0]?.status).toBe('ACTIVE')
  })
})
describe('getRenotifyState', () => {
  const created = Date.parse('2026-11-01T01:00:00.000Z')

  it('CRITICAL/HIGH nhắc lại sau 15 phút, NODE_OFFLINE sau 1 giờ', () => {
    expect(getRenotifyState(buildAlert('a', { severity: 'HIGH' }), created + 5 * 60 * 1000)).toEqual({
      kind: 'countdown',
      minutes: 10,
    })
    expect(
      getRenotifyState(buildAlert('b', { type: 'NODE_OFFLINE', severity: 'HIGH' }), created + 5 * 60 * 1000),
    ).toEqual({ kind: 'countdown', minutes: 55 })
  })

  it('đã nhắc thì báo đã nhắc; mức khác, đã xác nhận thì không nhắc', () => {
    expect(getRenotifyState(buildAlert('a', { severity: 'CRITICAL', renotified_at: 'x' }), created)).toEqual({
      kind: 'sent',
    })
    expect(getRenotifyState(buildAlert('b'), created)).toBeNull()
    expect(getRenotifyState(buildAlert('c', { severity: 'HIGH', status: 'ACKNOWLEDGED' }), created)).toBeNull()
  })
})
describe('chuỗi trang phân trang ở server', () => {
  it('chưa xác nhận trước đã xác nhận; lọc một cấp thì gửi đúng mức backend của cấp đó trong từng trạng thái', () => {
    expect(buildAlertChain(ACTIVE_ALERT_STATUSES, null)).toEqual([
      { status: 'ACTIVE', severity: null },
      { status: 'ACKNOWLEDGED', severity: null },
    ])
    expect(buildAlertChain(['ACTIVE', 'ACKNOWLEDGED'], 'P2')).toEqual([
      { status: 'ACTIVE', severity: 'HIGH' },
      { status: 'ACKNOWLEDGED', severity: 'HIGH' },
    ])
  })

  it('tham số chỉ gửi bộ lọc đang dùng; mọi farm thì không gửi farmId', () => {
    const params = toAlertQueryParams(
      { farmId: null, houseId: null, zoneId: null, type: 'NOISE_ANOMALY', verdict: 'pending' },
      { status: 'RESOLVED', severity: 'LOW' },
      2,
      20,
    )
    expect(params).toEqual({ type: 'NOISE_ANOMALY', verdict: 'pending', status: 'RESOLVED', severity: 'LOW', page: '2', limit: '20' })
  })

  it('lọc nhà gửi houseId; đang lọc tầng thì chỉ gửi zoneId', () => {
    const link = { status: 'ACTIVE' as const, severity: null }
    expect(toAlertQueryParams({ farmId: 'f', houseId: 'h', zoneId: null, type: null, verdict: null }, link, 1, 20)).toEqual({
      farmId: 'f',
      houseId: 'h',
      status: 'ACTIVE',
      page: '1',
      limit: '20',
    })
    expect(toAlertQueryParams({ farmId: 'f', houseId: 'h', zoneId: 'z', type: null, verdict: null }, link, 1, 20).houseId).toBeUndefined()
  })

  it('tab trạng thái như web và đọc lựa chọn cũ', () => {
    expect(getAlertTabStatuses('open')).toEqual(['ACTIVE', 'ACKNOWLEDGED'])
    expect(getAlertTabStatuses('all')).toEqual(['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED'])
    expect(getAlertTabStatuses('DISMISSED')).toEqual(['DISMISSED'])
    expect(parseAlertStatusTab('active')).toBe('open')
    expect(parseAlertStatusTab('resolved')).toBe('RESOLVED')
    expect(parseAlertStatusTab('ACKNOWLEDGED')).toBe('ACKNOWLEDGED')
    expect(parseAlertStatusTab(undefined)).toBe('open')
    expect(isLiveAlertTab('RESOLVED')).toBe(false)
    expect(isLiveAlertTab('open')).toBe(true)
  })

  const alerts = (count: number) => Array.from({ length: count }, (_, index) => buildAlert(`a${index}`))

  const PAGE_SIZE = 20

  it('trang kế: mắt còn thì trang sau, hết thì sang mắt sau, hết chuỗi thì dừng', () => {
    const page = (link: number, pageNumber: number, hasMoreInLink: boolean) => ({
      link,
      page: pageNumber,
      items: alerts(PAGE_SIZE),
      total: 25,
      hasMoreInLink,
    })
    expect(getNextAlertChainPage(2, [])).toEqual({ link: 0, page: 1 })
    expect(getNextAlertChainPage(2, [page(0, 1, true)])).toEqual({ link: 0, page: 2 })
    expect(getNextAlertChainPage(2, [page(0, 1, true), page(0, 2, false)])).toEqual({ link: 1, page: 1 })
    expect(getNextAlertChainPage(2, [page(1, 1, false)])).toBeUndefined()
  })

  describe('fetchAlertChainPage', () => {
    // Giả lập backend: số cảnh báo của từng mắt theo trạng thái + mức (mỗi mắt không quá một trang); ghi lại các lần gọi
    function buildFetcher(itemsPerLink: Record<string, number>) {
      const requests: string[] = []
      const fetchLinkPage = (link: AlertChainLink, page: number) => {
        const key = `${link.status}/${link.severity}`
        requests.push(`${key}#${page}`)
        const total = itemsPerLink[key] ?? 0
        return Promise.resolve({ items: alerts(page === 1 ? total : 0), total })
      }
      return { fetchLinkPage, requests }
    }
    const firstPage = { link: 0, page: 1 }

    it('mắt đầu rỗng (không có ACTIVE, có ACKNOWLEDGED): tự sang mắt sau, không cần bấm', async () => {
      const chain = buildAlertChain(['ACTIVE', 'ACKNOWLEDGED'], null)
      const { fetchLinkPage, requests } = buildFetcher({ 'ACKNOWLEDGED/null': 3 })
      const page = await fetchAlertChainPage(chain, firstPage, PAGE_SIZE, fetchLinkPage)
      expect(page).toMatchObject({ link: 1, total: 3, hasMoreInLink: false })
      expect(page.items).toHaveLength(3)
      expect(requests).toEqual(['ACTIVE/null#1', 'ACKNOWLEDGED/null#1'])
      expect(getNextAlertChainPage(chain.length, [page])).toBeUndefined()
    })

    it('lọc Cao chỉ có cảnh báo đã xác nhận: bỏ qua mắt ACTIVE rỗng, lấp tiếp mắt sau', async () => {
      const chain = buildAlertChain(['ACTIVE', 'ACKNOWLEDGED'], 'P2')
      const { fetchLinkPage, requests } = buildFetcher({ 'ACKNOWLEDGED/HIGH': 2 })
      const page = await fetchAlertChainPage(chain, firstPage, PAGE_SIZE, fetchLinkPage)
      expect(page.items).toHaveLength(2)
      expect(requests).toEqual(['ACTIVE/HIGH#1', 'ACKNOWLEDGED/HIGH#1'])
    })

    it('ACTIVE chưa đủ một trang: lấy luôn ACKNOWLEDGED, cảnh báo vừa xác nhận không biến khỏi danh sách', async () => {
      const chain = buildAlertChain(['ACTIVE', 'ACKNOWLEDGED'], null)
      const { fetchLinkPage, requests } = buildFetcher({ 'ACTIVE/null': 1, 'ACKNOWLEDGED/null': 1 })
      const page = await fetchAlertChainPage(chain, firstPage, PAGE_SIZE, fetchLinkPage)
      expect(page.items).toHaveLength(2)
      expect(requests).toEqual(['ACTIVE/null#1', 'ACKNOWLEDGED/null#1'])
      expect(getNextAlertChainPage(chain.length, [page])).toBeUndefined()
    })

    it('ACTIVE còn trang sau: dừng ở ACTIVE, chưa gọi ACKNOWLEDGED', async () => {
      const chain = buildAlertChain(['ACTIVE', 'ACKNOWLEDGED'], null)
      const requests: string[] = []
      const fetchLinkPage = (link: AlertChainLink, page: number) => {
        requests.push(`${link.status}#${page}`)
        return Promise.resolve({ items: alerts(PAGE_SIZE), total: 30 })
      }
      const page = await fetchAlertChainPage(chain, firstPage, PAGE_SIZE, fetchLinkPage)
      expect(page).toMatchObject({ link: 0, page: 1, hasMoreInLink: true })
      expect(requests).toEqual(['ACTIVE#1'])
      expect(getNextAlertChainPage(chain.length, [page])).toEqual({ link: 0, page: 2 })
    })

    it('cả chuỗi rỗng: dừng ở mắt cuối và hết trang, màn hiện trạng thái rỗng', async () => {
      const chain = buildAlertChain(['ACTIVE', 'ACKNOWLEDGED'], 'P1')
      const { fetchLinkPage, requests } = buildFetcher({})
      const page = await fetchAlertChainPage(chain, firstPage, PAGE_SIZE, fetchLinkPage)
      expect(page).toEqual({ link: 1, page: 1, items: [], total: 0, hasMoreInLink: false })
      expect(requests).toHaveLength(2)
      expect(getNextAlertChainPage(chain.length, [page])).toBeUndefined()
    })

    it('trang sau của một mắt rỗng (dữ liệu vừa đổi): đi tiếp từ trang 1 của mắt sau', async () => {
      const chain = buildAlertChain(['ACTIVE', 'ACKNOWLEDGED'], null)
      const { fetchLinkPage, requests } = buildFetcher({ 'ACKNOWLEDGED/null': 1 })
      expect(await fetchAlertChainPage(chain, { link: 0, page: 2 }, PAGE_SIZE, fetchLinkPage)).toMatchObject({ link: 1 })
      expect(requests).toEqual(['ACTIVE/null#2', 'ACKNOWLEDGED/null#1'])
    })

    it('vị trí ngoài chuỗi thì trả trang rỗng, không gọi API', async () => {
      const { fetchLinkPage, requests } = buildFetcher({})
      expect(await fetchAlertChainPage([], firstPage, PAGE_SIZE, fetchLinkPage)).toEqual({
        link: 0,
        page: 1,
        items: [],
        total: 0,
        hasMoreInLink: false,
      })
      expect(requests).toEqual([])
    })
  })

  it('cộng số theo cấp: mỗi mức backend một cấp', () => {
    expect(sumLevelCounts({ CRITICAL: 1, HIGH: 2, MEDIUM: 3, LOW: 4 })).toEqual({ P1: 1, P2: 2, P3: 3, P4: 4 })
  })
})
describe('buildBellAlertRows', () => {
  const pending = buildAlert('p1')
  const acknowledged = buildAlert('k1', { status: 'ACKNOWLEDGED' })
  const kinds = (alerts: Alert[]) => buildBellAlertRows(alerts).map(row => row.key)

  it('chỉ có cảnh báo chưa xác nhận: tiêu đề "Chưa xác nhận" rồi các dòng, không có nhóm dưới', () => {
    expect(kinds([pending])).toEqual(['header-pending', 'p1'])
  })

  it('có cả hai: chưa xác nhận ở trên, đã xác nhận dưới tiêu đề riêng', () => {
    expect(kinds([pending, acknowledged])).toEqual(['header-pending', 'p1', 'header-acknowledged', 'k1'])
  })

  it('đã xác nhận hết: khung "không có gì chờ xử lý" rồi nhóm đã xác nhận', () => {
    expect(kinds([acknowledged])).toEqual(['header-pending', 'all-clear', 'header-acknowledged', 'k1'])
    expect(kinds([])).toEqual(['header-pending', 'all-clear'])
  })
})
describe('kiểm chứng cảnh báo, như web', () => {
  it('tham số chỉ gồm bộ lọc đang dùng; lọc tầng thì bỏ nhà', () => {
    expect(toInferredAlertParams({ farmId: 'f', houseId: 'h', verdict: 'pending' }, 1, 20)).toEqual({
      farmId: 'f',
      houseId: 'h',
      verdict: 'pending',
      page: '1',
      limit: '20',
    })
    const withZone = toInferredAlertParams({ farmId: 'f', houseId: 'h', zoneId: 'z', verdict: 'any', severity: 'LOW' }, 2, 20)
    expect(withZone.houseId).toBeUndefined()
    expect(withZone).toMatchObject({ zoneId: 'z', verdict: 'any', severity: 'LOW', page: '2' })
  })

  it('tỷ lệ xác nhận theo loại, bỏ loại chưa có kết luận', () => {
    const label = (type: string) => type
    expect(
      buildVerdictStatsSummary(
        [
          { type: 'NOISE_ANOMALY', confirmed: 3, rejected: 2, confirmedPct: null },
          { type: 'SENSOR_ANOMALY', confirmed: 0, rejected: 0, confirmedPct: null },
          { type: 'FORECAST_BREACH', confirmed: 1, rejected: 3, confirmedPct: 25 },
        ],
        label,
      ),
    ).toBe('NOISE_ANOMALY 60% • FORECAST_BREACH 25%')
    expect(buildVerdictStatsSummary([], label)).toBe('')
  })
})
describe('toVerdictQueryParams', () => {
  const base = { farmId: 'farm-1', houseId: null, zoneId: null, type: null, level: null }

  it('Zone thắng nhà, nhà thắng farm; mọi farm thì không gửi phạm vi', () => {
    expect(toVerdictQueryParams({ ...base, houseId: 'house-1', zoneId: 'zone-1' }, 'pending', 1, 20)).toEqual({
      zoneId: 'zone-1',
      verdict: 'pending',
      page: '1',
      limit: '20',
    })
    // Tab "Tất cả": không gửi verdict, có mọi loại cảnh báo (cả cảnh báo thiết bị)
    expect(toVerdictQueryParams({ ...base, houseId: 'house-1' }, 'any', 2, 20)).toEqual({
      houseId: 'house-1',
      page: '2',
      limit: '20',
    })
    expect(toVerdictQueryParams({ ...base, farmId: null }, 'rejected', 1, 20)).toEqual({
      verdict: 'rejected',
      page: '1',
      limit: '20',
    })
  })

  it('gửi loại và mức backend của cấp đang lọc', () => {
    expect(toVerdictQueryParams({ ...base, type: 'NOISE_ANOMALY', level: 'P4' }, 'confirmed', 1, 20)).toEqual({
      farmId: 'farm-1',
      verdict: 'confirmed',
      type: 'NOISE_ANOMALY',
      severity: 'LOW',
      page: '1',
      limit: '20',
    })
  })
})
describe('summarizeVerdictRates', () => {
  it('chỉ loại đã có kết luận; thiếu confirmedPct thì tự tính', () => {
    expect(
      summarizeVerdictRates([
        { type: 'NOISE_ANOMALY', confirmed: 3, rejected: 1, pending: 2, confirmedPct: 75 },
        { type: 'SENSOR_ANOMALY', confirmed: 0, rejected: 0, pending: 4, confirmedPct: null },
        { type: 'LOW_RETURN_RATE', confirmed: 1, rejected: 2, pending: 0, confirmedPct: null },
      ]),
    ).toEqual([
      { type: 'NOISE_ANOMALY', percent: 75 },
      { type: 'LOW_RETURN_RATE', percent: 33 },
    ])
  })
})
describe('isAlertHandled, splitHandledAlerts', () => {
  const verdictBy = { _id: 'u', full_name: 'Chuyên gia A' }
  const pending = buildAlert('p', { type: 'NOISE_ANOMALY' })
  const concluded = buildAlert('c', {
    type: 'NOISE_ANOMALY',
    expert_verdict: { result: 'CONFIRMED', by: verdictBy, at: '2026-12-01T02:00:00.000Z' },
  })
  const openDevice = buildAlert('o', { type: 'SENSOR_FAULT', status: 'ACTIVE' })
  const acknowledgedDevice = buildAlert('a', { type: 'SENSOR_FAULT', status: 'ACKNOWLEDGED' })
  const resolvedDevice = buildAlert('r', { type: 'SENSOR_FAULT', status: 'RESOLVED' })
  // Suy luận đã tự đóng mà chưa kết luận vẫn là việc của chuyên gia
  const closedPending = buildAlert('x', { type: 'SENSOR_ANOMALY', status: 'RESOLVED' })

  it('suy luận: đã xử lý khi có kết luận; loại khác: khi không còn chờ xác nhận', () => {
    expect([pending, concluded, closedPending, openDevice, acknowledgedDevice, resolvedDevice].map(isAlertHandled)).toEqual([
      false,
      true,
      false,
      false,
      true,
      true,
    ])
  })

  it('còn hoạt động trước, đã xử lý sau, giữ thứ tự', () => {
    const { active, handled } = splitHandledAlerts([concluded, pending, resolvedDevice, openDevice, acknowledgedDevice])
    expect(active.map(alert => alert._id)).toEqual(['p', 'o'])
    expect(handled.map(alert => alert._id)).toEqual(['c', 'r', 'a'])
  })
})
