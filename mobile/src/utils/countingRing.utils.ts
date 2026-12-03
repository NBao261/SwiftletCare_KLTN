import type { CameraNode, ChangeHistoryEntry, CountingRing, CountingRingHistoryEntry } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getChangedByRoleLabel } from '@/utils/countingSchedule.utils'
import { formatDateTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

export type RingPoint = [number, number]

// Số đỉnh của vòng (CountingRing trong api-spec): khép kín cần ít nhất 3; 12 là giới hạn kỹ thuật chống nhập nhầm của backend
export const RING_MIN_POINTS = 3
export const RING_MAX_POINTS = 12
// Một camera có tối đa 4 vòng, số đếm của các vòng cộng chung vào camera (VISION-FR-018)
export const RING_MAX_COUNT = 4

// Khung hình khi chưa biết kích thước luồng video: 16:9 như khung camera ở Màn B
const DEFAULT_VIDEO_ASPECT_RATIO = 16 / 9
// Toạ độ giữ 3 chữ số thập phân như ví dụ trong api-spec (đủ chính xác tới 1/1000 khung hình)
const COORDINATE_DECIMALS = 1000
// Khung vuông mới rộng 30% bề ngang khung hình — thông số giao diện, người dùng kéo góc cho ôm sát miệng lỗ
const DEFAULT_RING_HALF_WIDTH = 0.15
// Góc của vòng đang chọn tính gần hơn 20% để thắng khi chồng lên góc vòng khác
const ACTIVE_RING_BIAS = 0.8

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function roundCoordinate(value: number): number {
  return Math.round(clampUnit(value) * COORDINATE_DECIMALS) / COORDINATE_DECIMALS
}

// Điểm chạm trong khung (px) đổi sang tỉ lệ khung hình 0–1, kẹp trong khung
export function toRingPoint(x: number, y: number, width: number, height: number): RingPoint {
  if (width <= 0 || height <= 0) return [0, 0]
  return [roundCoordinate(x / width), roundCoordinate(y / height)]
}

// Chuỗi "x,y x,y …" (px) cho Polygon / Polyline của react-native-svg
export function toSvgPoints(points: RingPoint[], width: number, height: number): string {
  return points.map(([x, y]) => `${x * width},${y * height}`).join(' ')
}

export function isRingComplete(points: RingPoint[]): boolean {
  return points.length >= RING_MIN_POINTS && points.length <= RING_MAX_POINTS
}

// Tỉ lệ rộng/cao của luồng video; chưa biết (chưa phát, luồng không báo kích thước) thì 16:9
export function getVideoAspectRatio(size: { width: number; height: number } | null | undefined): number {
  if (!size || size.width <= 0 || size.height <= 0) return DEFAULT_VIDEO_ASPECT_RATIO
  return size.width / size.height
}

// Vòng đã vẽ của camera; bản ghi trước khi có nhiều vòng chỉ có counting_ring
export function ringsOfCamera(camera: Pick<CameraNode, 'counting_rings' | 'counting_ring'>): CountingRing[] {
  if (camera.counting_rings) return camera.counting_rings
  const first = camera.counting_ring
  return first ? [{ points: first.points, into_ring_is_exit: first.into_ring_is_exit }] : []
}

// Tâm (trung bình các đỉnh) của một vòng
export function getRingCenter(points: RingPoint[]): RingPoint {
  if (points.length === 0) return [0.5, 0.5]
  const sum = points.reduce<RingPoint>((total, [x, y]) => [total[0] + x, total[1] + y], [0, 0])
  return [sum[0] / points.length, sum[1] / points.length]
}

// Khung vuông 4 góc (vuông trên màn hình, nên cạnh dọc theo tỉ lệ khung hình), góc trên trái rồi theo chiều kim đồng hồ
export function createSquareRing(center: RingPoint, aspectRatio: number, intoRingIsExit: boolean): CountingRing {
  const halfX = DEFAULT_RING_HALF_WIDTH
  const halfY = DEFAULT_RING_HALF_WIDTH * aspectRatio
  const [x, y] = center
  return {
    points: [
      [roundCoordinate(x - halfX), roundCoordinate(y - halfY)],
      [roundCoordinate(x + halfX), roundCoordinate(y - halfY)],
      [roundCoordinate(x + halfX), roundCoordinate(y + halfY)],
      [roundCoordinate(x - halfX), roundCoordinate(y + halfY)],
    ],
    into_ring_is_exit: intoRingIsExit,
  }
}

// Một góc kéo được của một vòng
export interface RingVertexRef {
  ringIndex: number
  pointIndex: number
}

// Góc gần điểm chạm nhất (tính theo px) trong bán kính chạm; vòng đang chọn được ưu tiên khi hai góc cùng gần. Không có thì null
export function findNearestVertex(
  rings: readonly CountingRing[],
  touch: { x: number; y: number },
  frame: { width: number; height: number },
  radius: number,
  activeIndex: number,
): RingVertexRef | null {
  let best: RingVertexRef | null = null
  let bestDistance = radius
  rings.forEach((ring, ringIndex) => {
    const bias = ringIndex === activeIndex ? ACTIVE_RING_BIAS : 1
    ring.points.forEach(([x, y], pointIndex) => {
      const distance = Math.hypot(x * frame.width - touch.x, y * frame.height - touch.y) * bias
      if (distance <= bestDistance) {
        best = { ringIndex, pointIndex }
        bestDistance = distance
      }
    })
  })
  return best
}

// Vị trí mới của góc đang kéo: vị trí lúc bắt đầu kéo cộng quãng ngón tay đã đi (px), kẹp trong khung. Góc đi theo ngón tay
// từ chỗ nó đang đứng, không nhảy tới đúng điểm chạm
export function dragRingPoint(
  origin: RingPoint,
  translation: { x: number; y: number },
  frame: { width: number; height: number },
): RingPoint {
  return toRingPoint(origin[0] * frame.width + translation.x, origin[1] * frame.height + translation.y, frame.width, frame.height)
}

// Đổi vị trí một góc, các vòng và góc khác giữ nguyên
export function moveRingVertex(rings: readonly CountingRing[], vertex: RingVertexRef, point: RingPoint): CountingRing[] {
  return rings.map((ring, ringIndex) =>
    ringIndex === vertex.ringIndex
      ? { ...ring, points: ring.points.map((current, pointIndex) => (pointIndex === vertex.pointIndex ? point : current)) }
      : ring,
  )
}

// Điểm (tỉ lệ khung hình) nằm trong vòng không — đếm số lần tia ngang cắt cạnh
export function isPointInRing(points: RingPoint[], [x, y]: RingPoint): boolean {
  let isInside = false
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    const [xi, yi] = points[index]
    const [xj, yj] = points[previous]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) isInside = !isInside
  }
  return isInside
}

// Vòng nằm dưới điểm chạm (vòng vẽ sau nằm trên); không có thì -1
export function findRingAt(rings: readonly CountingRing[], point: RingPoint): number {
  for (let index = rings.length - 1; index >= 0; index -= 1) {
    if (isPointInRing(rings[index].points, point)) return index
  }
  return -1
}

// Mọi vòng của bản nháp đều đủ 3–12 đỉnh; không có vòng nào cũng hợp lệ (camera dùng lại vòng mặc định)
export function areRingsComplete(rings: readonly CountingRing[]): boolean {
  return rings.every(ring => isRingComplete(ring.points))
}

// Hai danh sách đỉnh giống hệt nhau
function isSamePoints(left: RingPoint[], right: RingPoint[]): boolean {
  return left.length === right.length && left.every(([x, y], index) => x === right[index][0] && y === right[index][1])
}

// Bản nháp có khác các vòng đang lưu không (để bật nút lưu): số vòng, đỉnh hoặc chiều của từng vòng
export function isRingListChanged(saved: readonly CountingRing[], drafts: readonly CountingRing[]): boolean {
  if (saved.length !== drafts.length) return true
  return saved.some(
    (ring, index) =>
      ring.into_ring_is_exit !== drafts[index].into_ring_is_exit || !isSamePoints(ring.points, drafts[index].points),
  )
}

// Câu báo lỗi khi lưu vòng đếm: 403 không có quyền ở camera này (nhà khác, hoặc farm đã có chuyên gia), 409 camera đã gỡ
export function getCountingRingErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    403: t('Bạn không có quyền vẽ vòng đếm của camera này'),
    409: t('Camera đã bị gỡ khỏi hệ thống'),
    422: t('Mỗi vòng cần từ 3 đến 12 điểm trong khung hình, hai vòng không được trùng nhau'),
  })
}

// Vòng của một bên trước / sau trong lịch sử: bản mới ghi danh sách, bản cũ ghi một vòng, null là chưa có vòng
function ringListOf(value: CountingRing | CountingRing[] | null): CountingRing[] {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

// Các lần đổi vòng của camera cho sheet lịch sử, mới nhất trước (backend ghi cũ trước): vẽ, vẽ lại hay xoá, vai trò · lúc sửa, số vòng
export function buildRingHistoryEntries(history: readonly CountingRingHistoryEntry[]): ChangeHistoryEntry[] {
  const entries: ChangeHistoryEntry[] = []
  for (let index = history.length - 1; index >= 0; index--) {
    const entry = history[index]
    const before = ringListOf(entry.old_value)
    const after = ringListOf(entry.new_value)
    entries.push({
      key: `${entry.changed_at}-${index}`,
      title: after.length === 0 ? t('Xoá vòng đếm') : before.length > 0 ? t('Vẽ lại vòng đếm') : t('Vẽ vòng đếm'),
      caption: `${getChangedByRoleLabel(entry.changed_by_role)} · ${formatDateTime(entry.changed_at)}`,
      trailing: after.length > 0 ? t('{count} vòng', { count: after.length }) : t('Vòng mặc định'),
    })
  }
  return entries
}

// Khung đôi (user, 01/12/2026): bấm "Thêm vòng" tạo một khung 6 điểm gồm 2 ô liền nhau, ô trái là vòng chim ra
// (into_ring_is_exit true), ô phải là vòng chim về (false); hai điểm ở cạnh giữa dùng chung. Lưu lên backend thành 2 vòng như api-spec,
// nên một camera có tối đa 2 khung (4 vòng)
// Trên mobile mỗi camera chỉ một khung đếm: 1 vòng chim ra + 1 vòng chim về (user, 01/12/2026). Chỉ thêm được khi camera chưa còn
// vòng nào — vòng vẽ trên web (vòng lẻ, nhiều khung) phải bỏ hết mới vẽ lại; RING_MAX_COUNT vẫn là giới hạn của backend
export function canAddRingFrame(rings: readonly CountingRing[]): boolean {
  return rings.length === 0
}

export function createRingPair(center: RingPoint, aspectRatio: number): [CountingRing, CountingRing] {
  const halfX = DEFAULT_RING_HALF_WIDTH
  const halfY = DEFAULT_RING_HALF_WIDTH * aspectRatio
  const [x, y] = center
  const left = roundCoordinate(x - halfX)
  const middle = roundCoordinate(x)
  const right = roundCoordinate(x + halfX)
  const top = roundCoordinate(y - halfY)
  const bottom = roundCoordinate(y + halfY)
  return [
    {
      points: [
        [left, top],
        [middle, top],
        [middle, bottom],
        [left, bottom],
      ],
      into_ring_is_exit: true,
    },
    {
      points: [
        [middle, top],
        [right, top],
        [right, bottom],
        [middle, bottom],
      ],
      into_ring_is_exit: false,
    },
  ]
}

// Tâm cho khung đôi mới: trên hoặc dưới khung đang có, để hai khung không chồng nhau
export function pickFreePairCenter(rings: readonly CountingRing[]): RingPoint {
  if (rings.length === 0) return [0.5, 0.5]
  const centers = rings.map(ring => getRingCenter(ring.points))
  const averageY = centers.reduce((sum, center) => sum + center[1], 0) / centers.length
  return [0.5, averageY >= 0.5 ? 0.25 : 0.75]
}

// Số điểm hai vòng dùng chung (cùng toạ độ)
function countSharedPoints(first: CountingRing, second: CountingRing): number {
  return first.points.filter(([x, y]) => second.points.some(([otherX, otherY]) => otherX === x && otherY === y)).length
}

// Ô cùng khung của một vòng: vòng đứng liền trước hoặc liền sau, chiều ngược lại và dùng chung đúng 2 điểm; vòng lẻ (vẽ trên web
// hoặc bản cũ) thì null và kéo độc lập
export function getPairPartner(rings: readonly CountingRing[], ringIndex: number): number | null {
  const ring = rings[ringIndex]
  if (!ring) return null
  for (const neighbor of [ringIndex - 1, ringIndex + 1]) {
    const other = rings[neighbor]
    if (other && other.into_ring_is_exit !== ring.into_ring_is_exit && countSharedPoints(ring, other) === 2) return neighbor
  }
  return null
}

// Các điểm đi cùng khi kéo một điểm: chính nó, và điểm trùng toạ độ ở ô cùng khung (điểm của cạnh chung)
export function findLinkedVertices(rings: readonly CountingRing[], vertex: RingVertexRef): RingVertexRef[] {
  const linked: RingVertexRef[] = [vertex]
  const partner = getPairPartner(rings, vertex.ringIndex)
  if (partner === null) return linked
  const [x, y] = rings[vertex.ringIndex].points[vertex.pointIndex]
  rings[partner].points.forEach(([otherX, otherY], pointIndex) => {
    if (otherX === x && otherY === y) linked.push({ ringIndex: partner, pointIndex })
  })
  return linked
}

// Đổi vị trí của nhiều điểm cùng lúc (điểm đang kéo và điểm chung của ô cùng khung)
export function moveRingVertices(
  rings: readonly CountingRing[],
  vertices: readonly RingVertexRef[],
  point: RingPoint,
): CountingRing[] {
  return vertices.reduce<CountingRing[]>((current, vertex) => moveRingVertex(current, vertex, point), [...rings])
}

// Bỏ cả khung chứa vòng đang chọn (vòng và ô cùng khung), rồi chọn vòng cuối còn lại
export function removeRingFrame(rings: readonly CountingRing[], index: number): { rings: CountingRing[]; activeIndex: number } {
  const partner = getPairPartner(rings, index)
  const next = rings.filter((_, position) => position !== index && position !== partner)
  return { rings: next, activeIndex: Math.max(next.length - 1, 0) }
}
