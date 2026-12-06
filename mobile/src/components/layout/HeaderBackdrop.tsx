import { StyleSheet, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, { Path } from 'react-native-svg'
import { usePalette } from '@/hooks/theme/usePalette'

// Khung vẽ của hai vệt cong; slice: phủ kín bề ngang mọi máy, phần thừa bị cắt
const SWIRL_VIEW_BOX = '0 0 400 120'

// Nền trang trí sau tiêu đề tab (user, 05/12/2026): dải loang Lime nhạt từ góc trên trái, một vệt cong sáng và một vệt cong tối
// thật mờ, mép dưới hoà dần vào nền Paper để không có đường cắt với phần dưới. Chỉ là hình nền: không nhận chạm
export function HeaderBackdrop() {
  const palette = usePalette()

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={[palette.headerGlow, palette.headerGlowSoft, palette.headerGlowClear]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg
        width="100%"
        height="100%"
        viewBox={SWIRL_VIEW_BOX}
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        <Path d="M -60 40 C 60 -10, 170 30, 260 120" stroke={palette.headerHighlight} strokeWidth={42} fill="none" />
        <Path d="M 150 140 C 230 50, 330 20, 460 40" stroke={palette.headerSwirl} strokeWidth={30} fill="none" />
      </Svg>
      <LinearGradient
        colors={[palette.backgroundClear, palette.background]}
        locations={[0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  )
}
