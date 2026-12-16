import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, cleanup, render } from '@testing-library/react-native'
import { QrScanner } from '@/components/farm/settings/QrScanner'

interface CameraProps {
  onBarcodeScanned?: (result: { data: string }) => void
}

// Camera giả: giữ props của lần vẽ mới nhất và đếm số lần dựng
const mockCamera: { props: CameraProps; mountCount: number } = { props: {}, mountCount: 0 }

// Hiệu ứng giả: mỗi lần nháy khung là một lần gọi withRepeat
const mockBlink = jest.fn()

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native')
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    useSharedValue: (value: number) => ({ get: () => value, set: jest.fn() }),
    withRepeat: (...args: unknown[]) => mockBlink(...args),
    withTiming: jest.fn(),
  }
})

jest.mock('expo-camera', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react')
  return {
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
    CameraView: (props: CameraProps) => {
      mockCamera.props = props
      useEffect(() => {
        mockCamera.mountCount += 1
      }, [])
      return null
    },
  }
})

const WRONG_CODE = 'https://example.com'
const FLOOR_CODE = 'swiftletcare://zone?z=zone-1'
const onScanned = jest.fn<(data: string) => void>()

async function showCode(data: string) {
  await act(async () => {
    mockCamera.props.onBarcodeScanned?.({ data })
  })
}

describe('QrScanner', () => {
  beforeEach(async () => {
    jest.useFakeTimers()
    mockCamera.props = {}
    mockCamera.mountCount = 0
    onScanned.mockClear()
    mockBlink.mockClear()
    await render(<QrScanner onScanned={onScanned} />)
  })

  afterEach(async () => {
    await cleanup()
    jest.useRealTimers()
  })

  it('đọc một mã không đúng: khung nháy một lượt, camera giữ nguyên và vẫn đọc tiếp', async () => {
    await showCode(WRONG_CODE)
    expect(onScanned).toHaveBeenCalledWith(WRONG_CODE)
    expect(mockCamera.mountCount).toBe(1)
    expect(mockCamera.props.onBarcodeScanned).toBeDefined()
    expect(mockBlink).toHaveBeenCalledTimes(1)
  })

  it('mã còn trong khung chỉ xử lý một lần', async () => {
    await showCode(WRONG_CODE)
    for (let step = 0; step < 10; step += 1) {
      jest.advanceTimersByTime(500)
      await showCode(WRONG_CODE)
    }
    expect(onScanned).toHaveBeenCalledTimes(1)
    expect(mockBlink).toHaveBeenCalledTimes(1)
  })

  it('mã rời khung rồi đưa vào lại thì đọc lại', async () => {
    await showCode(WRONG_CODE)
    jest.advanceTimersByTime(1500)
    await showCode(WRONG_CODE)
    expect(onScanned).toHaveBeenCalledTimes(2)
  })

  it('mã khác được đọc sau quãng nghỉ ngắn, hai mã cùng trong khung không thay nhau nháy', async () => {
    await showCode(WRONG_CODE)
    await showCode(FLOOR_CODE)
    expect(onScanned).toHaveBeenCalledTimes(1)
    for (let step = 0; step < 10; step += 1) {
      jest.advanceTimersByTime(300)
      await showCode(step % 2 === 0 ? WRONG_CODE : FLOOR_CODE)
    }
    expect(onScanned.mock.calls).toEqual([[WRONG_CODE], [FLOOR_CODE]])
  })
})
