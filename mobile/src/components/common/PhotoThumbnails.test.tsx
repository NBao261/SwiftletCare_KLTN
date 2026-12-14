import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { PhotoThumbnails } from '@/components/common/PhotoThumbnails'

// Nút ✕ có hiệu ứng nhấn của reanimated, không chạy được trong jest
jest.mock('@/components/ui/pressable-scale', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native')
  return { PressableScale: (props: { children?: ReactNode }) => <Pressable {...props} /> }
})

const PHOTOS = ['https://example.com/1.jpg', 'https://example.com/2.jpg']
const SCREEN_METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, right: 0, bottom: 34, left: 0 } }

async function renderPhotos() {
  await render(
    <SafeAreaProvider initialMetrics={SCREEN_METRICS}>
      <PhotoThumbnails photoUrls={PHOTOS} />
    </SafeAreaProvider>,
  )
}

describe('PhotoThumbnails', () => {
  afterEach(async () => {
    await cleanup()
  })

  it('chạm một ô ảnh thì mở popup đúng ảnh đó', async () => {
    await renderPhotos()
    expect(screen.queryByText('2/2')).toBeNull()
    await fireEvent.press(screen.getByRole('imagebutton', { name: 'Ảnh 2' }))
    expect(screen.getByText('2/2')).toBeTruthy()
  })

  it('chạm ra ngoài ảnh thì đóng popup', async () => {
    await renderPhotos()
    await fireEvent.press(screen.getByRole('imagebutton', { name: 'Ảnh 1' }))
    await fireEvent.press(screen.getAllByTestId('photo-viewer-backdrop')[0])
    expect(screen.queryByText('1/2')).toBeNull()
  })

  it('chạm nút ✕ thì đóng popup', async () => {
    await renderPhotos()
    await fireEvent.press(screen.getByRole('imagebutton', { name: 'Ảnh 1' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByText('1/2')).toBeNull()
  })
})
