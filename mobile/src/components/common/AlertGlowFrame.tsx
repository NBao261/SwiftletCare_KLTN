import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { Radius } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Viền cam của nhà có cảnh báo: dày 2, dải loang chạy hết một vòng trong 3 giây; không đổ bóng ra ngoài (user, 04/12/2026)
const GLOW_BORDER_WIDTH = 2
const GLOW_SPIN_MS = 3000

// Khung viền cam loang chạy quanh thẻ có cảnh báo đang mở (user, 04/12/2026; dùng chung cho thẻ nhà của kỹ thuật viên, chuyên gia và
// thẻ farm của chủ trại từ 05/12/2026): một dải cam → đỏ (cùng cặp màu dòng cảnh báo nền cam) xoay sau thẻ, khung cắt chỉ để lộ phần
// viền. Thẻ bên trong bỏ viền xám của nó (borderWidth 0). Máy bật giảm chuyển động thì dải đứng yên
export function AlertGlowFrame({ children }: { children: ReactNode }) {
  const palette = usePalette()
  const isReducedMotion = useReducedMotion()
  const rotation = useSharedValue(0)
  const [size, setSize] = useState({ width: 0, height: 0 })
  // Dải xoay là hình vuông bằng đường chéo của thẻ để luôn phủ kín cả bốn góc
  const diagonal = Math.ceil(Math.hypot(size.width, size.height))

  useEffect(() => {
    if (isReducedMotion) return
    rotation.value = withRepeat(withTiming(360, { duration: GLOW_SPIN_MS, easing: Easing.linear }), -1, false)
    return () => cancelAnimation(rotation)
  }, [isReducedMotion, rotation])

  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }))
  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    setSize({ width, height })
  }

  return (
    <View style={styles.glowClip} onLayout={handleLayout}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glowSpinner,
          { width: diagonal, height: diagonal, left: (size.width - diagonal) / 2, top: (size.height - diagonal) / 2 },
          spinStyle,
        ]}
      >
        <LinearGradient
          colors={[palette.alert, palette.urgentAlertGradientEnd, palette.alert]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  // Khung cắt dải xoay theo góc bo và chừa viền 2
  glowClip: { borderRadius: Radius.lg + GLOW_BORDER_WIDTH, padding: GLOW_BORDER_WIDTH, overflow: 'hidden' },
  glowSpinner: { position: 'absolute' },
})
