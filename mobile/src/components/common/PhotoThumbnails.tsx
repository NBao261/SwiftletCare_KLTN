import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { PhotoViewerModal } from '@/components/common/PhotoViewerModal'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

const DEFAULT_SIZE = 96

interface PhotoThumbnailsProps {
  photoUrls: string[]
  // Cạnh của ô ảnh vuông
  size?: number
  // Tên ảnh cho trình đọc màn hình; mặc định "Ảnh 1", "Ảnh 2"…
  label?: string
}

// Các ô ảnh nhỏ đã gắn vào phiếu công việc: chạm một ô thì mở popup xem cỡ lớn
export function PhotoThumbnails({ photoUrls, size = DEFAULT_SIZE, label }: PhotoThumbnailsProps) {
  const palette = usePalette()
  // Ảnh đang xem cỡ lớn; null là đóng
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <View style={styles.row}>
      {photoUrls.map((url, index) => (
        <Pressable
          key={url}
          onPress={() => setOpenIndex(index)}
          accessibilityRole="imagebutton"
          accessibilityLabel={label ?? t('Ảnh {n}', { n: index + 1 })}
          accessibilityHint={t('Xem ảnh cỡ lớn')}
        >
          <Image
            source={{ uri: url }}
            style={[styles.photo, { width: size, height: size, backgroundColor: palette.surfaceStrong }]}
            contentFit="cover"
          />
        </Pressable>
      ))}
      <PhotoViewerModal photoUrls={photoUrls} index={openIndex} onClose={() => setOpenIndex(null)} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  photo: { borderRadius: Radius.sm },
})
