import { useState, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { HomeHeader } from '@/components/home/HomeHeader'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

interface HomeGlowTopProps {
  // Khối đầu tiên của trang (thẻ Tổng quan, khối ô số, ca trực…): dải loang kéo tới ngang nửa khối này
  children: ReactNode
}

// Phần đầu Trang chủ của cả ba vai trò (user, 05/12/2026, theo ảnh mẫu): dải loang Lime từ mép trên màn xuống tới ngang nửa khối đầu
// tiên — Lime đặc ở trên, nhạt dần rồi hoà vào nền Paper —, đầu trang (ảnh, tên, chuông) nằm trên dải, khối đầu tiên đè lên nửa dưới
// dải. Không ghim — cuộn đi cùng trang
export function HomeGlowTop({ children }: HomeGlowTopProps) {
  const palette = usePalette()
  const [headerHeight, setHeaderHeight] = useState(0)
  const [blockLayout, setBlockLayout] = useState({ y: 0, height: 0 })
  // Dải dài tới giữa khối: chiều cao đầu trang + vị trí khối trong phần dưới + nửa khối
  const glowHeight = headerHeight + blockLayout.y + blockLayout.height / 2

  const handleBlockLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout
    if (y !== blockLayout.y || height !== blockLayout.height) setBlockLayout({ y, height })
  }

  return (
    <View>
      {blockLayout.height > 0 && (
        <LinearGradient
          pointerEvents="none"
          colors={[palette.primary, palette.headerGlow, palette.background]}
          locations={[0, 0.6, 1]}
          style={[styles.glow, { height: glowHeight }]}
        />
      )}
      <View onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)}>
        <HomeHeader isTransparent />
      </View>
      <View style={styles.blockArea}>
        <View onLayout={handleBlockLayout}>{children}</View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: 0, left: 0, right: 0 },
  blockArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg },
})
