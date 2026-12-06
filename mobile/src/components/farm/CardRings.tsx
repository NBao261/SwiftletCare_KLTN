import { useId, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { splitHexAlpha } from '@/utils/color.utils'

// Nút góc phải (bánh răng) và nút sao của thẻ farm, thẻ nhà: ô 32 × 32 ngang hàng tên (user, 05/12/2026), vùng chạm nới mỗi phía 8
// cho đủ 48 × 48 (MOBILE_GUIDE 3.7); thẻ nhà: tâm hai vòng trùng tâm bánh răng
export const CARD_CORNER_BUTTON_SIZE = 32
const MIN_TOUCH_SIZE = 48
export const CARD_CORNER_HIT_SLOP = (MIN_TOUCH_SIZE - CARD_CORNER_BUTTON_SIZE) / 2
const OUTER_RING_SIZE = 250
const INNER_RING_SIZE = 150
// Góc trên: tâm hai vòng cách mép phải và mép trên một khoảng bằng lề thẻ + nửa nút bánh răng
const TOP_RING_CENTER_OFFSET = Spacing.lg + CARD_CORNER_BUTTON_SIZE / 2
// Góc dưới (thẻ farm): giữ vị trí đã chốt trước khi nút thu về 32 (lề thẻ + 24)
const BOTTOM_RING_CENTER_OFFSET = Spacing.lg + 24
// Hai vòng nhích ra phía mép gần (lên trên khi ở góc trên, xuống dưới khi ở góc dưới) một chút so với tâm, như mẫu thẻ cũ của Trang chủ
const RING_LIFT = 10
// Thẻ farm (góc dưới phải): vòng trong hạ thấp thêm so với vòng ngoài (user, 05/12/2026)
const BOTTOM_INNER_RING_DROP = 24
// Vùng loang tối chiếm phần dưới của thẻ: loang lên tới 60% chiều cao thẻ tính từ đáy (user, 05/12/2026: loang thấp xuống)
const SHADE_HEIGHT_RATIO = 0.6

// Góc đặt tâm hai vòng: thẻ nhà quanh nút bánh răng ở góc trên phải, thẻ farm ở góc dưới phải cho khác thẻ nhà (user, 05/12/2026)
export type CardRingsPlacement = 'topRight' | 'bottomRight'

interface CardRingsProps {
  outerColor: string
  innerColor: string
  placement?: CardRingsPlacement
}

// Hai vòng tròn trang trí ở góc phải (trên hoặc dưới) thẻ farm và thẻ nhà nền trắng, rồi một lớp loang tối rất nhạt dồn về góc dưới phải phủ lên (user,
// 05/12/2026). Thẻ chứa nó cần overflow hidden để vòng không tràn ra ngoài. Chỉ là hình nền: không nhận chạm, trình đọc màn hình bỏ qua
export function CardRings({ outerColor, innerColor, placement = 'topRight' }: CardRingsProps) {
  const palette = usePalette()
  // Mỗi thẻ một id dải loang (useId có dấu ":" không dùng được trong url(#…)); màu và độ mờ truyền riêng vì Stop trên Android đọc hỏng
  // mã "#RRGGBBAA" và tô đen
  const gradientId = `cardCornerShade${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const shade = splitHexAlpha(palette.cardShade)
  const shadeClear = splitHexAlpha(palette.cardShadeClear)
  // Kích thước thật của thẻ: Android vẽ sai SVG kéo giãn theo phần trăm / viewBox, nên đo rồi vẽ đúng cỡ
  const [size, setSize] = useState({ width: 0, height: 0 })
  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    if (width !== size.width || height !== size.height) setSize({ width, height })
  }
  return (
    <>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[styles.ring, ringPlacementStyles[placement].outer, { backgroundColor: outerColor }]}
      />
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[styles.ring, ringPlacementStyles[placement].inner, { backgroundColor: innerColor }]}
      />
      {/* Loang tối từ góc dưới phải (user, 05/12/2026): đậm ở góc, mờ dần sang trái dọc đáy tới góc dưới trái và mờ dần lên dọc mép phải
          — loang tròn theo vùng vẽ ở đáy thẻ, bán kính ngang = bề rộng thẻ, bán kính dọc = 60% bề cao thẻ */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={handleLayout}>
        {size.width > 0 && size.height > 0 && (
          <Svg width={size.width} height={size.height * SHADE_HEIGHT_RATIO} style={styles.shade}>
            <Defs>
              <RadialGradient id={gradientId} cx="100%" cy="100%" fx="100%" fy="100%" r="100%">
                <Stop offset="0" stopColor={shade.color} stopOpacity={shade.opacity} />
                <Stop offset="1" stopColor={shadeClear.color} stopOpacity={shadeClear.opacity} />
              </RadialGradient>
            </Defs>
            <Rect x={0} y={0} width={size.width} height={size.height * SHADE_HEIGHT_RATIO} fill={`url(#${gradientId})`} />
          </Svg>
        )}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderRadius: Radius.full },
  // Vùng vẽ loang tối nằm sát đáy thẻ
  shade: { position: 'absolute', left: 0, bottom: 0 },
})

// Vị trí một vòng: tâm cách mép phải và mép trên (hoặc mép dưới) một khoảng theo góc, nhích về mép gần RING_LIFT cộng extraDrop
function getRingStyle(size: number, placement: CardRingsPlacement, extraDrop = 0) {
  const centerOffset = placement === 'topRight' ? TOP_RING_CENTER_OFFSET : BOTTOM_RING_CENTER_OFFSET
  const edgeOffset = centerOffset - size / 2 - RING_LIFT - extraDrop
  return {
    width: size,
    height: size,
    right: centerOffset - size / 2,
    ...(placement === 'topRight' ? { top: edgeOffset } : { bottom: edgeOffset }),
  }
}

const ringPlacementStyles = {
  topRight: StyleSheet.create({
    outer: getRingStyle(OUTER_RING_SIZE, 'topRight'),
    inner: getRingStyle(INNER_RING_SIZE, 'topRight'),
  }),
  bottomRight: StyleSheet.create({
    outer: getRingStyle(OUTER_RING_SIZE, 'bottomRight'),
    inner: getRingStyle(INNER_RING_SIZE, 'bottomRight', BOTTOM_INNER_RING_DROP),
  }),
}
