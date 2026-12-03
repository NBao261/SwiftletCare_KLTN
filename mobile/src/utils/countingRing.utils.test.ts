import { describe, expect, it } from '@jest/globals'
import type { CountingRing } from '@/types'
import {
  areRingsComplete,
  buildRingHistoryEntries,
  canAddRingFrame,
  createRingPair,
  findLinkedVertices,
  getPairPartner,
  moveRingVertices,
  pickFreePairCenter,
  removeRingFrame,
  createSquareRing,
  dragRingPoint,
  findNearestVertex,
  findRingAt,
  getCountingRingErrorMessage,
  getVideoAspectRatio,
  isRingComplete,
  isRingListChanged,
  moveRingVertex,
  ringsOfCamera,
  type RingPoint,
  toRingPoint,
  toSvgPoints,
} from '@/utils/countingRing.utils'

function buildPoints(count: number): RingPoint[] {
  return Array.from({ length: count }, (_, index) => [index / 20, index / 20] as RingPoint)
}

// Khung vuông 0,2–0,4 theo cả hai trục
const square: CountingRing = {
  points: [
    [0.2, 0.2],
    [0.4, 0.2],
    [0.4, 0.4],
    [0.2, 0.4],
  ],
  into_ring_is_exit: true,
}

describe('toRingPoint', () => {
  it('đổi điểm chạm sang tỉ lệ 0–1, giữ 3 chữ số thập phân', () => {
    expect(toRingPoint(100, 50, 400, 200)).toEqual([0.25, 0.25])
    expect(toRingPoint(1, 1, 3, 3)).toEqual([0.333, 0.333])
  })

  it('kẹp điểm ra ngoài khung về mép, khung chưa đo được thì về góc', () => {
    expect(toRingPoint(-10, 500, 400, 200)).toEqual([0, 1])
    expect(toRingPoint(10, 10, 0, 0)).toEqual([0, 0])
  })
})

describe('toSvgPoints, số đỉnh, tỉ lệ khung', () => {
  it('đổi tỉ lệ sang px theo kích thước khung', () => {
    expect(toSvgPoints([[0.5, 0.25]], 400, 200)).toBe('200,50')
  })

  it('vòng cần 3–12 đỉnh', () => {
    expect(isRingComplete(buildPoints(2))).toBe(false)
    expect(isRingComplete(buildPoints(4))).toBe(true)
    expect(isRingComplete(buildPoints(13))).toBe(false)
  })

  it('lấy tỉ lệ của luồng, chưa biết thì 16:9', () => {
    expect(getVideoAspectRatio({ width: 1280, height: 960 })).toBeCloseTo(4 / 3)
    expect(getVideoAspectRatio(null)).toBeCloseTo(16 / 9)
  })
})

describe('khung vuông mặc định', () => {
  it('khung mới vuông trên màn hình: cạnh dọc theo tỉ lệ khung hình, 4 góc theo chiều kim đồng hồ', () => {
    const ring = createSquareRing([0.5, 0.5], 2, false)
    expect(ring.points).toEqual([
      [0.35, 0.2],
      [0.65, 0.2],
      [0.65, 0.8],
      [0.35, 0.8],
    ])
    expect(ring.into_ring_is_exit).toBe(false)
  })
})

describe('kéo góc và chọn khung', () => {
  const frame = { width: 400, height: 200 }

  it('bắt góc gần nhất trong bán kính chạm; xa quá thì không bắt', () => {
    expect(findNearestVertex([square], { x: 85, y: 42 }, frame, 32, 0)).toEqual({ ringIndex: 0, pointIndex: 0 })
    expect(findNearestVertex([square], { x: 300, y: 150 }, frame, 32, 0)).toBeNull()
  })

  it('hai góc chồng nhau thì góc của vòng đang chọn thắng', () => {
    const other = { ...square, into_ring_is_exit: false }
    expect(findNearestVertex([square, other], { x: 80, y: 40 }, frame, 32, 1)).toEqual({ ringIndex: 1, pointIndex: 0 })
  })

  it('kéo một góc chỉ đổi góc đó, vòng khác giữ nguyên', () => {
    const other = createSquareRing([0.7, 0.5], 2, false)
    const moved = moveRingVertex([square, other], { ringIndex: 0, pointIndex: 2 }, [0.5, 0.5])
    expect(moved[0].points[2]).toEqual([0.5, 0.5])
    expect(moved[0].points[0]).toEqual([0.2, 0.2])
    expect(moved[1]).toEqual(other)
  })

  it('chạm giữa khung thì chọn khung đó, chạm ngoài thì không chọn', () => {
    expect(findRingAt([square], [0.3, 0.3])).toBe(0)
    expect(findRingAt([square], [0.8, 0.8])).toBe(-1)
  })
})

describe('nhiều vòng (VISION-FR-018)', () => {
  it('giống các vòng đang lưu thì không đổi; khác số vòng, đỉnh hoặc chiều thì là đổi', () => {
    const moved = moveRingVertex([square], { ringIndex: 0, pointIndex: 1 }, [0.5, 0.2])
    expect(isRingListChanged([square], [square])).toBe(false)
    expect(isRingListChanged([], [])).toBe(false)
    expect(isRingListChanged([square], [])).toBe(true)
    expect(isRingListChanged([square], [{ ...square, into_ring_is_exit: false }])).toBe(true)
    expect(isRingListChanged([square], moved)).toBe(true)
  })

  it('mọi vòng phải đủ đỉnh; không vòng nào là hợp lệ (dùng vòng mặc định)', () => {
    expect(areRingsComplete([square, { points: buildPoints(2), into_ring_is_exit: true }])).toBe(false)
    expect(areRingsComplete([square])).toBe(true)
    expect(areRingsComplete([])).toBe(true)
  })

  it('bản ghi cũ chỉ có counting_ring vẫn đọc được', () => {
    expect(ringsOfCamera({ counting_ring: { ...square, updated_at: 'x' } })).toEqual([square])
    expect(ringsOfCamera({ counting_rings: [], counting_ring: square })).toEqual([])
  })
})

describe('getCountingRingErrorMessage', () => {
  function backendError(status: number) {
    return { response: { status, data: { success: false, error: { code: 'X', message: 'x' } } } }
  }

  it('câu riêng cho 403, 409, 422', () => {
    expect(getCountingRingErrorMessage(backendError(403))).toBe('Bạn không có quyền vẽ vòng đếm của camera này')
    expect(getCountingRingErrorMessage(backendError(409))).toBe('Camera đã bị gỡ khỏi hệ thống')
    expect(getCountingRingErrorMessage(backendError(422))).toBe(
      'Mỗi vòng cần từ 3 đến 12 điểm trong khung hình, hai vòng không được trùng nhau',
    )
  })
})

describe('dragRingPoint', () => {
  const frame = { width: 400, height: 200 }

  it('góc đi theo quãng ngón tay từ chỗ nó đang đứng, không nhảy tới điểm chạm', () => {
    expect(dragRingPoint([0.5, 0.5], { x: 40, y: -20 }, frame)).toEqual([0.6, 0.4])
    expect(dragRingPoint([0.25, 0.75], { x: 0, y: 0 }, frame)).toEqual([0.25, 0.75])
  })

  it('kéo quá mép thì kẹp trong khung', () => {
    expect(dragRingPoint([0.9, 0.1], { x: 400, y: -400 }, frame)).toEqual([1, 0])
  })
})

describe('buildRingHistoryEntries', () => {
  it('mới nhất trước: vẽ, vẽ lại, xoá vòng; bản ghi cũ là một vòng', () => {
    const ring: CountingRing = {
      points: [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      into_ring_is_exit: true,
    }
    const entries = buildRingHistoryEntries([
      {
        changed_by: 'u1',
        changed_by_role: 'FARM_TECHNICIAN',
        changed_at: '2026-11-01T01:00:00.000Z',
        old_value: null,
        new_value: ring,
      },
      {
        changed_by: 'u2',
        changed_by_role: 'DOMAIN_EXPERT',
        changed_at: '2026-11-02T01:00:00.000Z',
        old_value: ring,
        new_value: [ring, ring],
      },
      {
        changed_by: 'u2',
        changed_by_role: 'DOMAIN_EXPERT',
        changed_at: '2026-11-03T01:00:00.000Z',
        old_value: [ring],
        new_value: [],
      },
    ])
    expect(entries.map(entry => entry.title)).toEqual(['Xoá vòng đếm', 'Vẽ lại vòng đếm', 'Vẽ vòng đếm'])
    expect(entries.map(entry => entry.trailing)).toEqual(['Vòng mặc định', '2 vòng', '1 vòng'])
    expect(entries[2].caption.startsWith('Kỹ thuật viên nhà yến · ')).toBe(true)
  })
})

describe('khung đôi', () => {
  it('createRingPair: 2 ô liền nhau, ô trái chim ra, ô phải chim về, chung 2 điểm cạnh giữa', () => {
    const [exitRing, entryRing] = createRingPair([0.5, 0.5], 1)
    expect(exitRing.into_ring_is_exit).toBe(true)
    expect(entryRing.into_ring_is_exit).toBe(false)
    expect(exitRing.points).toEqual([
      [0.35, 0.35],
      [0.5, 0.35],
      [0.5, 0.65],
      [0.35, 0.65],
    ])
    expect(entryRing.points).toEqual([
      [0.5, 0.35],
      [0.65, 0.35],
      [0.65, 0.65],
      [0.5, 0.65],
    ])
    expect(getPairPartner([exitRing, entryRing], 0)).toBe(1)
    expect(getPairPartner([exitRing, entryRing], 1)).toBe(0)
  })

  it('vòng lẻ không có ô cùng khung', () => {
    const single = createSquareRing([0.3, 0.5], 1, true)
    const [exitRing, entryRing] = createRingPair([0.5, 0.75], 1)
    expect(getPairPartner([single, exitRing, entryRing], 0)).toBeNull()
    expect(getPairPartner([single, exitRing, entryRing], 2)).toBe(1)
  })

  it('kéo điểm của cạnh chung thì cả hai ô cùng đổi; điểm ngoài chỉ đổi một ô', () => {
    const pair = createRingPair([0.5, 0.5], 1)
    const shared = findLinkedVertices(pair, { ringIndex: 0, pointIndex: 1 })
    expect(shared).toEqual([
      { ringIndex: 0, pointIndex: 1 },
      { ringIndex: 1, pointIndex: 0 },
    ])
    const moved = moveRingVertices(pair, shared, [0.55, 0.3])
    expect(moved[0].points[1]).toEqual([0.55, 0.3])
    expect(moved[1].points[0]).toEqual([0.55, 0.3])
    expect(findLinkedVertices(pair, { ringIndex: 0, pointIndex: 0 })).toEqual([{ ringIndex: 0, pointIndex: 0 }])
  })

  it('bỏ khung thì bỏ cả hai ô; khung mới đặt tránh khung đang có', () => {
    const first = createRingPair([0.5, 0.5], 1)
    const second = createRingPair(pickFreePairCenter(first), 1)
    const rings = [...first, ...second]
    expect(removeRingFrame(rings, 3)).toEqual({ rings: first, activeIndex: 1 })
    expect(pickFreePairCenter([])).toEqual([0.5, 0.5])
  })
})

describe('canAddRingFrame', () => {
  it('chỉ thêm khung khi camera chưa còn vòng nào', () => {
    expect(canAddRingFrame([])).toBe(true)
    expect(canAddRingFrame(createRingPair([0.5, 0.5], 16 / 9))).toBe(false)
    expect(canAddRingFrame([createRingPair([0.5, 0.5], 16 / 9)[0]])).toBe(false)
  })
})
