import { useState } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { Image } from 'expo-image'
import { XIcon } from 'phosphor-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { getFittedPhotoSize } from '@/utils/photo.utils'
import { t } from '@/utils/i18n.utils'

// Chiều cao thanh "2/4" và nút đóng; chừa cả trên lẫn dưới để ảnh nằm giữa và luôn còn chỗ chạm ra ngoài
const TOP_BAR_HEIGHT = 56

interface PhotoViewerModalProps {
  photoUrls: string[]
  // Ảnh đang mở; null là đóng
  index: number | null
  onClose: () => void
}

interface PhotoPageProps {
  url: string
  label: string
  onClose: () => void
}

// Một ảnh hiện trọn, không cắt, khung ôm sát ảnh: chạm ngoài ảnh là đóng, chạm vào ảnh thì không
function PhotoPage({ url, label, onClose }: PhotoPageProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const [aspectRatio, setAspectRatio] = useState<number | null>(null)
  const size = getFittedPhotoSize(aspectRatio, {
    width: width - Spacing.lg * 2,
    height: height - (Math.max(insets.top, insets.bottom) + TOP_BAR_HEIGHT) * 2,
  })

  return (
    <View style={[styles.page, { width, minHeight: height }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} testID="photo-viewer-backdrop" />
      <Image
        source={{ uri: url }}
        style={[styles.photo, size, { backgroundColor: palette.surfaceStrong }]}
        contentFit="contain"
        onLoad={({ source }) => setAspectRatio(source.width / source.height)}
        accessibilityLabel={label}
      />
    </View>
  )
}

/** Popup xem ảnh cỡ lớn trên nền mờ: chạm ra ngoài ảnh, nút ✕ hay nút quay lại của máy đều đóng và về màn đang xem; nhiều ảnh thì
 * vuốt ngang, "2/4" ở trên */
export function PhotoViewerModal({ photoUrls, index, onClose }: PhotoViewerModalProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const [currentIndex, setCurrentIndex] = useState(index ?? 0)
  // Mở ảnh khác: bắt đầu từ ảnh vừa chạm
  const [openedIndex, setOpenedIndex] = useState(index)
  if (index !== openedIndex) {
    setOpenedIndex(index)
    if (index !== null) setCurrentIndex(index)
  }

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setCurrentIndex(Math.round(event.nativeEvent.contentOffset.x / width))

  return (
    <Modal visible={index !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Nền mờ cùng token với bảng dưới (Ink mờ 55%) */}
      <View style={[styles.screen, { backgroundColor: palette.secondary }]}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: (index ?? 0) * width, y: 0 }}
          onMomentumScrollEnd={handleScrollEnd}
        >
          {photoUrls.map((url, photoIndex) => (
            <PhotoPage key={url} url={url} label={t('Ảnh {n}', { n: photoIndex + 1 })} onClose={onClose} />
          ))}
        </ScrollView>
        <View style={[styles.topBar, { top: insets.top }]} pointerEvents="box-none">
          <Text variant="body" weight="semiBold" color={palette.onInverse}>
            {photoUrls.length > 1 ? `${currentIndex + 1}/${photoUrls.length}` : ''}
          </Text>
          <IconButton icon={XIcon} label={t('Đóng')} onPress={onClose} color={palette.onInverse} />
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { alignItems: 'center', justifyContent: 'center' },
  photo: { borderRadius: Radius.md },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: TOP_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
  },
})
