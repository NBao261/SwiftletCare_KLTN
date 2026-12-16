// Độ rộng cột nhãn trục Y theo số lớn nhất của trục (user, 01/12/2026: nhãn như "2000" ppm, "1500" con bị cắt khi cố định 40):
// mỗi chữ số khoảng 8 px, thêm phần lẻ, kẹp trong 32–64 để biểu đồ vẫn đủ chỗ vẽ
const DIGIT_WIDTH = 8
const AXIS_PADDING = 8
const MIN_AXIS_WIDTH = 32
const MAX_AXIS_WIDTH = 64

export function getYAxisLabelWidth(maxValue: number, decimals = 0): number {
  const integerDigits = String(Math.round(Math.abs(maxValue))).length
  const decimalPart = decimals > 0 ? decimals + 1 : 0
  const width = (integerDigits + decimalPart) * DIGIT_WIDTH + AXIS_PADDING
  return Math.min(MAX_AXIS_WIDTH, Math.max(MIN_AXIS_WIDTH, width))
}

// Chuỗi số có ít nhất một giá trị thật (không phải null) và không toàn 0 không: biểu đồ toàn trống thì hiện khung "Chưa có số liệu"
export function hasChartData(values: readonly (number | null | undefined)[], allowsZero = true): boolean {
  return values.some(value => value !== null && value !== undefined && (allowsZero || value !== 0))
}

// Chỉ số các điểm có nhãn trên trục thời gian (user, 01/12/2026): tối đa maxLabels nhãn chia đều, luôn có điểm đầu và điểm cuối,
// để mỗi nhãn đủ chỗ hiện trọn chữ thay vì bị cắt "2..."
export function getTimeAxisTickIndices(count: number, maxLabels: number): number[] {
  if (count <= 0) return []
  if (count === 1 || maxLabels <= 1) return [0]
  const tickCount = Math.min(count, maxLabels)
  const indices = new Set<number>()
  for (let tick = 0; tick < tickCount; tick += 1) indices.add(Math.round((tick * (count - 1)) / (tickCount - 1)))
  return [...indices]
}

// Số thật cuối cùng và đầu tiên của một chuỗi (số lớn ở đầu biểu đồ và mức thay đổi so với đầu kỳ); không có số nào thì null
export function getEdgeValues(values: readonly (number | null)[]): { first: number; last: number; lastIndex: number } | null {
  const firstIndex = values.findIndex(value => value !== null)
  if (firstIndex < 0) return null
  let lastIndex = values.length - 1
  while (lastIndex > firstIndex && values[lastIndex] === null) lastIndex -= 1
  return { first: values[firstIndex] as number, last: values[lastIndex] as number, lastIndex }
}

// Số chia trục vừa đẹp của biểu đồ cột: làm tròn lên bội của lũy thừa 10 gần nhất; chưa có số thì 10
export function getNiceMax(value: number): number {
  if (value <= 0) return 10
  const magnitude = 10 ** Math.floor(Math.log10(value))
  return Math.ceil(value / magnitude) * magnitude
}
