import { describe, expect, it } from 'vitest'
import {
  canCloseRing, clearRing, closedRings, placePoint, removeRing, ringList, ringsOfCamera, selectRing, shownRings, tapPoint, undoPoint,
  type RingDraft,
} from '@/components/common/countingRing.utils'
import type { CountingRing } from '@/types'

const RING: CountingRing = { points: [[0.1, 0.1], [0.3, 0.1], [0.2, 0.3]], into_ring_is_exit: true }
const SECOND: CountingRing = { points: [[0.6, 0.6], [0.8, 0.6], [0.7, 0.8]], into_ring_is_exit: false }

describe('ringsOfCamera', () => {
  it('đọc counting_rings; bản ghi cũ chỉ có counting_ring thì là 1 vòng', () => {
    expect(ringsOfCamera({ counting_rings: [RING, SECOND], counting_ring: RING })).toEqual([RING, SECOND])
    expect(ringsOfCamera({ counting_ring: RING })).toEqual([RING])
  })

  it('đã xoá vòng hoặc chưa vẽ thì không có vòng nào (camera dùng vòng mặc định)', () => {
    expect(ringsOfCamera({ counting_rings: [] })).toEqual([])
    expect(ringsOfCamera({})).toEqual([])
  })
})

describe('shownRings', () => {
  it('chưa vẽ thì hiện vòng mặc định nút AI báo; đã vẽ thì hiện vòng đã vẽ', () => {
    expect(shownRings({ counting_rings: [], default_rings: [SECOND] })).toEqual({ rings: [SECOND], isDefault: true })
    expect(shownRings({ counting_rings: [RING], default_rings: [SECOND] })).toEqual({ rings: [RING], isDefault: false })
    expect(shownRings({})).toEqual({ rings: [], isDefault: true })
  })
})

describe('ringList', () => {
  it('lịch sử cũ ghi 1 vòng, lịch sử mới ghi danh sách; null là chưa có vòng', () => {
    expect(ringList(RING)).toEqual([RING])
    expect(ringList([RING, SECOND])).toEqual([RING, SECOND])
    expect(ringList(null)).toEqual([])
    expect(ringList({ unrelated: 1 })).toEqual([])
  })
})

const EMPTY: RingDraft = { rings: [], activeIndex: 0, drawingIndex: null }

// Chạm lên khung n lần; một chạm bị từ chối thì dừng ở đó
function tapFrame(draft: RingDraft, n: number): RingDraft {
  let current = draft
  for (let i = 0; i < n; i++) {
    const next = placePoint(current, [0.1 * (i + 1), 0.5], true)
    if (typeof next === 'string') throw new Error(next)
    current = next
  }
  return current
}

describe('placePoint', () => {
  it('chạm bao nhiêu điểm cũng ở cùng một vòng tới khi khép, không tự sang vòng mới sau 4 điểm', () => {
    const draft = tapFrame(EMPTY, 7)
    expect(draft.rings.map(ring => ring.points.length)).toEqual([7])
    expect(draft).toMatchObject({ activeIndex: 0, drawingIndex: 0 })
    expect(draft.rings[0].into_ring_is_exit).toBe(true)
  })

  it('vòng đang vẽ đủ 12 điểm thì không nhận thêm', () => {
    expect(placePoint(tapFrame(EMPTY, 12), [0.5, 0.5], true)).toBe('max-points')
  })

  it('đã khép vòng thì chạm tiếp mở vòng mới, cùng chiều đếm', () => {
    const closed = tapPoint(tapFrame(EMPTY, 5), 0)
    expect(closed.drawingIndex).toBeNull()
    const next = tapFrame(closed, 1)
    expect(next.rings.map(ring => ring.points.length)).toEqual([5, 1])
    expect(next).toMatchObject({ activeIndex: 1, drawingIndex: 1 })
  })

  it('đủ 4 vòng đã khép thì không mở thêm', () => {
    const full: RingDraft = { rings: Array(4).fill(RING), activeIndex: 3, drawingIndex: null }
    expect(placePoint(full, [0.5, 0.5], true)).toBe('max-rings')
  })
})

describe('tapPoint', () => {
  it('chạm điểm đầu khi mới có 2 điểm thì xoá điểm đó, không khép', () => {
    const draft = tapPoint(tapFrame(EMPTY, 2), 0)
    expect(draft.rings[0].points).toEqual([[0.2, 0.5]])
    expect(draft.drawingIndex).toBe(0)
  })

  it('chạm điểm khác điểm đầu thì xoá; vòng đã khép còn dưới 3 điểm thì mở lại', () => {
    const open = tapPoint(tapFrame(EMPTY, 4), 2)
    expect(open.rings[0].points).toHaveLength(3)
    const reopened = tapPoint({ rings: [RING], activeIndex: 0, drawingIndex: null }, 1)
    expect(reopened).toMatchObject({ drawingIndex: 0 })
    expect(reopened.rings[0].points).toHaveLength(2)
  })
})

describe('undoPoint và clearRing', () => {
  it('đang vẽ thì bỏ điểm cuối; vòng đã khép thì mở lại, giữ nguyên điểm', () => {
    expect(undoPoint(tapFrame(EMPTY, 3)).rings[0].points).toHaveLength(2)
    const reopened = undoPoint({ rings: [RING], activeIndex: 0, drawingIndex: null })
    expect(reopened).toEqual({ rings: [RING], activeIndex: 0, drawingIndex: 0 })
  })

  it('xoá hết điểm của vòng đang chọn rồi vẽ lại vòng đó', () => {
    const cleared = clearRing({ rings: [RING, SECOND], activeIndex: 1, drawingIndex: null })
    expect(cleared.rings[1].points).toEqual([])
    expect(tapFrame(cleared, 1)).toMatchObject({ activeIndex: 1, drawingIndex: 1 })
  })
})

describe('removeRing', () => {
  it('bỏ vòng đang chọn; vòng đang vẽ phía sau giữ nguyên và vẫn nhận điểm', () => {
    const draft = tapFrame({ rings: [RING, SECOND], activeIndex: 0, drawingIndex: null }, 2)
    const removed = removeRing({ ...draft, activeIndex: 0 })
    expect(removed).toMatchObject({ activeIndex: 1, drawingIndex: 1 })
    expect(removed.rings.map(ring => ring.points.length)).toEqual([3, 2])
  })

  it('bỏ vòng đang vẽ thì chạm tiếp mở vòng mới', () => {
    const removed = removeRing(tapFrame({ rings: [RING], activeIndex: 1, drawingIndex: null }, 2))
    expect(removed).toEqual({ rings: [RING], activeIndex: 0, drawingIndex: null })
  })
})

describe('closedRings', () => {
  it('chỉ lưu được khi mọi vòng đã khép; vòng chưa chạm điểm nào thì bỏ qua', () => {
    expect(closedRings({ rings: [RING, SECOND], activeIndex: 0, drawingIndex: null })).toEqual([RING, SECOND])
    expect(closedRings(tapFrame({ rings: [RING], activeIndex: 1, drawingIndex: null }, 3))).toBeNull()
    expect(closedRings({ rings: [RING, { ...SECOND, points: [] }], activeIndex: 1, drawingIndex: 1 })).toEqual([RING])
    expect(closedRings(EMPTY)).toBeNull()
  })
})

describe('selectRing', () => {
  it('đang vẽ dở một vòng thì không chọn được vòng khác, nên vòng đã khép không bị xoá còn 2 điểm', () => {
    // Vòng 1 đã khép, đang vẽ vòng 2 có 2 điểm
    const drawing = tapFrame({ rings: [RING], activeIndex: 1, drawingIndex: null }, 2)
    expect(selectRing(drawing, 0)).toBe(drawing)
    const closed = tapPoint(tapFrame(drawing, 1), 0)
    expect(closed.drawingIndex).toBeNull()
    expect(closedRings(closed)?.map(ring => ring.points.length)).toEqual([3, 3])
  })

  it('không vẽ vòng nào thì chọn vòng khác; vòng đang vẽ chưa có điểm thì bị bỏ', () => {
    const idle: RingDraft = { rings: [RING, SECOND], activeIndex: 1, drawingIndex: null }
    expect(selectRing(idle, 0)).toEqual({ ...idle, activeIndex: 0 })
    const emptyDrawing: RingDraft = { rings: [RING, { ...SECOND, points: [] }, SECOND], activeIndex: 1, drawingIndex: 1 }
    expect(selectRing(emptyDrawing, 2)).toEqual({ rings: [RING, SECOND], activeIndex: 1, drawingIndex: null })
  })

  it('khép được khi vòng đang vẽ có từ 3 điểm', () => {
    expect(canCloseRing(3, true)).toBe(true)
    expect(canCloseRing(2, true)).toBe(false)
    expect(canCloseRing(5, false)).toBe(false)
  })
})
