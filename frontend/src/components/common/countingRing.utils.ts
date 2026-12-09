import type { CameraNode, CountingRing } from '@/types'

// Khớp giới hạn của backend
export const MAX_RINGS = 4
export const MIN_POINTS = 3
export const MAX_POINTS = 12

// Bản ghi trước khi có nhiều vòng chỉ có counting_ring
export function ringsOfCamera(camera: Pick<CameraNode, 'counting_rings' | 'counting_ring'>): CountingRing[] {
  if (camera.counting_rings) return camera.counting_rings
  return camera.counting_ring ? [camera.counting_ring] : []
}

// Chưa vẽ vòng nào thì hiện vòng mặc định nút AI báo lên, như một vòng thường
export function shownRings(camera: Pick<CameraNode, 'counting_rings' | 'counting_ring' | 'default_rings'>) {
  const saved = ringsOfCamera(camera)
  if (saved.length > 0) return { rings: saved, isDefault: false }
  return { rings: camera.default_rings ?? [], isDefault: true }
}

// Lịch sử và mục duyệt cũ ghi 1 vòng (null = chưa vẽ), bản mới ghi danh sách vòng
export function ringList(value: unknown): CountingRing[] {
  if (Array.isArray(value)) return value as CountingRing[]
  return value && typeof value === 'object' && 'points' in value ? [value as CountingRing] : []
}

// Bản nháp lúc vẽ: drawingIndex là vòng đang vẽ dở (chưa khép), mọi vòng khác đã khép; activeIndex là vòng đang chọn
export interface RingDraft {
  rings: CountingRing[]
  activeIndex: number
  drawingIndex: number | null
}

const withPoints = (rings: CountingRing[], index: number, points: CountingRing['points']) =>
  rings.map((ring, position) => (position === index ? { ...ring, points } : ring))

// Vòng đang vẽ đủ đỉnh thì chạm lại đỉnh đầu là khép vòng
export function canCloseRing(pointCount: number, isDrawing: boolean): boolean {
  return isDrawing && pointCount >= MIN_POINTS
}

// Vòng đang vẽ có đỉnh thì phải khép hoặc hoàn tác trước khi chọn vòng khác, để chỉ một vòng mở và
// mọi vòng khác luôn đủ đỉnh; vòng đang vẽ chưa có đỉnh nào thì bỏ nó đi
export function canSelectOtherRing(draft: RingDraft): boolean {
  return draft.drawingIndex === null || draft.rings[draft.drawingIndex].points.length === 0
}

export function selectRing(draft: RingDraft, index: number): RingDraft {
  const { rings, activeIndex, drawingIndex } = draft
  if (index === activeIndex || !rings[index] || !canSelectOtherRing(draft)) return draft
  if (drawingIndex === null) return { ...draft, activeIndex: index }
  return { rings: rings.filter((_, position) => position !== drawingIndex), activeIndex: index > drawingIndex ? index - 1 : index, drawingIndex: null }
}

// Chạm lên khung: thêm đỉnh vào vòng đang vẽ, hoặc mở vòng mới khi không có vòng nào đang vẽ
export function placePoint(
  draft: RingDraft, point: [number, number], intoRingIsExit: boolean,
): RingDraft | 'max-points' | 'max-rings' {
  const { rings, drawingIndex } = draft
  if (drawingIndex !== null) {
    const points = rings[drawingIndex].points
    if (points.length >= MAX_POINTS) return 'max-points'
    return { rings: withPoints(rings, drawingIndex, [...points, point]), activeIndex: drawingIndex, drawingIndex }
  }
  if (rings.length >= MAX_RINGS) return 'max-rings'
  return { rings: [...rings, { points: [point], into_ring_is_exit: intoRingIsExit }], activeIndex: rings.length, drawingIndex: rings.length }
}

// Chạm một đỉnh của vòng đang chọn: đỉnh đầu của vòng đang vẽ (đã đủ đỉnh) khép vòng, đỉnh khác thì xoá
export function tapPoint(draft: RingDraft, pointIndex: number): RingDraft {
  const { rings, activeIndex, drawingIndex } = draft
  const active = rings[activeIndex]
  if (!active) return draft
  if (pointIndex === 0 && canCloseRing(active.points.length, activeIndex === drawingIndex)) return { ...draft, drawingIndex: null }
  const points = active.points.filter((_, position) => position !== pointIndex)
  // Vòng đã khép còn dưới 3 đỉnh thì mở lại để chạm thêm
  const reopen = drawingIndex === null && points.length < MIN_POINTS
  return { rings: withPoints(rings, activeIndex, points), activeIndex, drawingIndex: reopen ? activeIndex : drawingIndex }
}

// Hoàn tác: đang vẽ thì bỏ đỉnh cuối của vòng đó; không vẽ vòng nào thì mở lại vòng đang chọn (giữ đỉnh)
export function undoPoint(draft: RingDraft): RingDraft {
  const { rings, activeIndex, drawingIndex } = draft
  if (drawingIndex === null) return rings[activeIndex] ? { ...draft, drawingIndex: activeIndex } : draft
  return { rings: withPoints(rings, drawingIndex, rings[drawingIndex].points.slice(0, -1)), activeIndex: drawingIndex, drawingIndex }
}

// Xoá hết đỉnh của vòng đang chọn để vẽ lại vòng đó
export function clearRing(draft: RingDraft): RingDraft {
  const { rings, activeIndex, drawingIndex } = draft
  if (!rings[activeIndex]) return draft
  return { rings: withPoints(rings, activeIndex, []), activeIndex, drawingIndex: drawingIndex ?? activeIndex }
}

// Bỏ vòng đang chọn; vòng đang vẽ (nếu là vòng khác) giữ nguyên và vẫn nhận đỉnh
export function removeRing(draft: RingDraft): RingDraft {
  const { rings, activeIndex, drawingIndex } = draft
  const next = rings.filter((_, position) => position !== activeIndex)
  let drawing = drawingIndex
  if (drawing === activeIndex) drawing = null
  else if (drawing !== null && drawing > activeIndex) drawing -= 1
  return { rings: next, activeIndex: drawing ?? Math.max(next.length - 1, 0), drawingIndex: drawing }
}

// Lưu được khi mọi vòng đã khép và đủ đỉnh; vòng chưa chạm điểm nào thì bỏ qua
export function closedRings(draft: RingDraft): CountingRing[] | null {
  const drawn = draft.rings.filter(ring => ring.points.length > 0)
  if (draft.drawingIndex !== null && draft.rings[draft.drawingIndex].points.length > 0) return null
  if (drawn.length === 0 || drawn.some(ring => ring.points.length < MIN_POINTS)) return null
  return drawn
}
