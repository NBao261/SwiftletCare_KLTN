// Tên trường lưu trong DB luôn là snake_case, kể cả trong các ô tự do (metadata).
// Chỉ tách chỗ chữ thường đi liền chữ hoa, nên khoá kiểu CRITICAL hay node_001 giữ nguyên.
const toSnake = (key: string): string => key.replace(/([a-z0-9])([A-Z])/g, (_, left: string, right: string) => `${left}_${right.toLowerCase()}`)

export function snakeKeys<T>(value: T): T {
  if (Array.isArray(value)) return value.map(item => snakeKeys(item)) as T
  // ObjectId, Date, mongoose document giữ nguyên
  if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [toSnake(key), snakeKeys(item)])) as T
}
