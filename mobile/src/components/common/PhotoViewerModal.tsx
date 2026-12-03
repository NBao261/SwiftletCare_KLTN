import { useState } from 'react'
import {
  Modal,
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
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

interface PhotoViewerModalProps {
  photoUrls: string[]
  // Ảnh đang mở; null là đóng
  index: number | null
  onClose: () => void
}

/** Xem ảnh cỡ lớn trên nền Ink, vuốt ngang qua các ảnh, "2/4" ở trên, nút đóng; ảnh hiện trọn (contain), không cắt. Ảnh tại chỗ của
 * phiếu công việc (kỹ thuật viên chạm ô ảnh nhỏ để xem rõ) */
export function PhotoViewerModal({ photoUrls, index, onClose }: PhotoViewerModalProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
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
    <Modal visible={index !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { backgroundColor: palette.inverse }]}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: (index ?? 0) * width, y: 0 }}
          onMomentumScrollEnd={handleScrollEnd}
        >
          {photoUrls.map((url, photoIndex) => (
            <Image
              key={url}
              source={{ uri: url }}
              style={{ width, height }}
              contentFit="contain"
              accessibilityLabel={t('Ảnh {n}', { n: photoIndex + 1 })}
            />
          ))}
        </ScrollView>
        <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
          <Text variant="body" weight="semiBold" color={palette.onInverse}>
            {`${currentIndex + 1}/${photoUrls.length}`}
          </Text>
          <IconButton icon={XIcon} label={t('Đóng')} onPress={onClose} color={palette.onInverse} />
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
  },
})
