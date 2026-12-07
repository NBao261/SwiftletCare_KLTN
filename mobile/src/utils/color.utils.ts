// Tách token màu "#RRGGBBAA" thành màu "#RRGGBB" và độ mờ 0–1: điểm màu SVG (react-native-svg Stop) trên Android đọc hỏng mã 8 chữ
// số và tô đen, nên truyền màu và stopOpacity riêng. Mã 6 chữ số giữ độ mờ 1; chuỗi không phải mã hex trả nguyên với độ mờ 1
export function splitHexAlpha(color: string): { color: string; opacity: number } {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color)
  if (!match) return { color, opacity: 1 }
  const alpha = match[2] === undefined ? 255 : parseInt(match[2], 16)
  return { color: `#${match[1]}`, opacity: alpha / 255 }
}
