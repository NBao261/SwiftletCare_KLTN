import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import LoginScreen from '@/app/(auth)/login'
import { UnsupportedRoleError } from '@/hooks/auth/useLogin'
import type { User } from '@/types'

// Test đặt ngoài src/app: mọi file trong src/app đều bị Expo Router coi là một route

interface MutateCallbacks {
  onSuccess: (user: User) => void
  onError: (error: unknown) => void
}

// Trạng thái của useLogin giả: test tự gọi onSuccess / onError để giả kết quả từ backend
const mockLogin = {
  isPending: false,
  mutate: jest.fn<(credentials: { email: string; password: string }, callbacks: MutateCallbacks) => void>(),
}
let mockSearchParams: { notice?: string } = {}

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockSearchParams,
}))

// Hook thật gọi API, SecureStore và socket — ở đây chỉ cần mutate, isPending và lớp lỗi role
jest.mock('@/hooks/auth/useLogin', () => {
  class MockUnsupportedRoleError extends Error {
    constructor() {
      super('Tài khoản này chỉ dùng được trên bản web')
      this.name = 'UnsupportedRoleError'
    }
  }
  return { UnsupportedRoleError: MockUnsupportedRoleError, useLogin: () => mockLogin }
})

// Khung màn xác thực dùng bàn phím, vùng an toàn và reanimated (module native): thay bằng khung tĩnh
jest.mock('@/components/auth/AuthScreenLayout', () => {
  const { Text, View } = jest.requireActual<typeof import('react-native')>('react-native')
  return {
    AuthScreenLayout: ({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) => (
      <View>
        <Text>{title}</Text>
        {children}
        {footer}
      </View>
    ),
  }
})

// Nút co giãn dùng reanimated: thay bằng Pressable thường, giữ nguyên props của nút
jest.mock('@/components/ui/pressable-scale', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native')
  return { PressableScale: Pressable }
})

const replaceRoute = router.replace as unknown as jest.Mock
const pushRoute = router.push as unknown as jest.Mock

function createUser(overrides: Partial<User> = {}): User {
  return {
    _id: 'user-1',
    email: 'owner@swiftletcare.vn',
    full_name: 'Chủ trang trại',
    role: 'FARM_OWNER',
    is_active: true,
    notification_preferences: {} as User['notification_preferences'],
    created_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

// Lỗi giống axios: có response.status và mã lỗi backend
function createApiError(status: number, code?: string) {
  return { isAxiosError: true, response: { status, data: { error: { code, details: {} } } } }
}

const getEmailInput = () => screen.getByLabelText('Email')
const getPasswordInput = () => screen.getByLabelText('Mật khẩu')
const getSubmitButton = () => screen.getByRole('button', { name: 'Đăng nhập' })

async function fillForm(email: string, password: string) {
  await fireEvent.changeText(getEmailInput(), email)
  await fireEvent.changeText(getPasswordInput(), password)
}

// Gửi form hợp lệ rồi trả về callbacks mà màn hình truyền cho mutate
async function submitValidForm(): Promise<MutateCallbacks> {
  await fillForm('owner@swiftletcare.vn', 'Secret123')
  await fireEvent.press(getSubmitButton())
  const call = mockLogin.mutate.mock.calls.at(-1)
  if (!call) throw new Error('mutate chưa được gọi')
  return call[1]
}

describe('LoginScreen (AUTH-FR-002)', () => {
  beforeEach(() => {
    mockLogin.isPending = false
    mockLogin.mutate.mockReset()
    replaceRoute.mockReset()
    pushRoute.mockReset()
    mockSearchParams = {}
  })

  afterEach(async () => {
    await cleanup()
  })

  describe('kiểm tra dữ liệu nhập', () => {
    it('bấm Đăng nhập khi chưa nhập gì thì báo thiếu thông tin, không gọi API', async () => {
      await render(<LoginScreen />)
      await fireEvent.press(getSubmitButton())

      expect(screen.getByText('Vui lòng nhập đầy đủ thông tin')).toBeTruthy()
      expect(mockLogin.mutate).not.toHaveBeenCalled()
    })

    it('chỉ nhập email cũng báo thiếu thông tin', async () => {
      await render(<LoginScreen />)
      await fireEvent.changeText(getEmailInput(), 'owner@swiftletcare.vn')
      await fireEvent.press(getSubmitButton())

      expect(screen.getByText('Vui lòng nhập đầy đủ thông tin')).toBeTruthy()
      expect(mockLogin.mutate).not.toHaveBeenCalled()
    })

    it('email chỉ có khoảng trắng bị coi là chưa nhập', async () => {
      await render(<LoginScreen />)
      await fillForm('   ', 'Secret123')
      await fireEvent.press(getSubmitButton())

      expect(screen.getByText('Vui lòng nhập đầy đủ thông tin')).toBeTruthy()
      expect(mockLogin.mutate).not.toHaveBeenCalled()
    })

    it('gõ lại sau khi báo thiếu thông tin thì câu báo lỗi biến mất', async () => {
      await render(<LoginScreen />)
      await fireEvent.press(getSubmitButton())
      await fireEvent.changeText(getEmailInput(), 'o')

      expect(screen.queryByText('Vui lòng nhập đầy đủ thông tin')).toBeNull()
    })

    it('rời ô email sai định dạng thì báo email không hợp lệ', async () => {
      await render(<LoginScreen />)
      await fireEvent.changeText(getEmailInput(), 'owner-at-farm')
      await fireEvent(getEmailInput(), 'blur')

      expect(screen.getByText('Email không hợp lệ')).toBeTruthy()
    })

    it('rời ô email còn trống thì không báo lỗi', async () => {
      await render(<LoginScreen />)
      await fireEvent(getEmailInput(), 'blur')

      expect(screen.queryByText('Email không hợp lệ')).toBeNull()
    })

    it('gửi với email sai định dạng thì báo lỗi, không gọi API', async () => {
      await render(<LoginScreen />)
      await fillForm('owner-at-farm', 'Secret123')
      await fireEvent.press(getSubmitButton())

      expect(screen.getByText('Email không hợp lệ')).toBeTruthy()
      expect(mockLogin.mutate).not.toHaveBeenCalled()
    })

    it('sửa email thì lỗi định dạng biến mất', async () => {
      await render(<LoginScreen />)
      await fireEvent.changeText(getEmailInput(), 'owner-at-farm')
      await fireEvent(getEmailInput(), 'blur')
      await fireEvent.changeText(getEmailInput(), 'owner@swiftletcare.vn')

      expect(screen.queryByText('Email không hợp lệ')).toBeNull()
    })

    it('nút ⓧ xoá hết email đã gõ', async () => {
      await render(<LoginScreen />)
      await fireEvent.changeText(getEmailInput(), 'owner@swiftletcare.vn')
      await fireEvent.press(screen.getByRole('button', { name: 'Xoá Email' }))

      expect(getEmailInput().props.value).toBe('')
    })
  })

  describe('gửi đăng nhập', () => {
    it('form hợp lệ thì gọi API với email và mật khẩu đã nhập', async () => {
      await render(<LoginScreen />)
      await submitValidForm()

      expect(mockLogin.mutate).toHaveBeenCalledTimes(1)
      expect(mockLogin.mutate.mock.calls[0][0]).toEqual({ email: 'owner@swiftletcare.vn', password: 'Secret123' })
    })

    it('phím Done ở ô mật khẩu cũng gửi form', async () => {
      await render(<LoginScreen />)
      await fillForm('owner@swiftletcare.vn', 'Secret123')
      await fireEvent(getPasswordInput(), 'submitEditing')

      expect(mockLogin.mutate).toHaveBeenCalledTimes(1)
    })

    it('đang gửi thì nút bị khoá và phím Done không gửi lần hai', async () => {
      mockLogin.isPending = true
      await render(<LoginScreen />)
      await fillForm('owner@swiftletcare.vn', 'Secret123')
      await fireEvent(getPasswordInput(), 'submitEditing')

      expect(mockLogin.mutate).not.toHaveBeenCalled()
      expect(getSubmitButton().props.accessibilityState).toMatchObject({ disabled: true, busy: true })
    })
  })

  describe('kết quả đăng nhập', () => {
    it('thành công thì vào trang chủ của role', async () => {
      await render(<LoginScreen />)
      const { onSuccess } = await submitValidForm()
      await act(() => onSuccess(createUser({ role: 'FARM_OWNER' })))

      expect(replaceRoute).toHaveBeenCalledWith('/(tabs)/home')
    })

    it('tài khoản đang giữ mật khẩu tạm thì chuyển sang màn đổi mật khẩu', async () => {
      await render(<LoginScreen />)
      const { onSuccess } = await submitValidForm()
      await act(() => onSuccess(createUser({ must_change_password: true })))

      expect(replaceRoute).toHaveBeenCalledWith({ pathname: '/(auth)/reset-password', params: { mode: 'temporary' } })
    })

    it('sai email hoặc mật khẩu (401) thì báo chung một câu', async () => {
      await render(<LoginScreen />)
      const { onError } = await submitValidForm()
      await act(() => onError(createApiError(401, 'INVALID_CREDENTIALS')))
      await screen.findByText('Tài khoản hoặc mật khẩu không chính xác')

      expect(replaceRoute).not.toHaveBeenCalled()
    })

    it('role không dùng app mobile thì báo dùng bản web', async () => {
      await render(<LoginScreen />)
      const { onError } = await submitValidForm()
      await act(() => onError(new UnsupportedRoleError()))

      expect(await screen.findByText('Tài khoản này chỉ dùng được trên bản web')).toBeTruthy()
    })

    it('mất mạng thì báo lỗi kết nối, nút vẫn bấm được', async () => {
      await render(<LoginScreen />)
      const { onError } = await submitValidForm()
      await act(() => onError(new Error('Network Error')))

      await screen.findByText('Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại')
      expect(getSubmitButton().props.accessibilityState).toMatchObject({ disabled: false })
    })

    it('bị giới hạn số lần (429) thì khoá nút tới khi sửa lại thông tin', async () => {
      await render(<LoginScreen />)
      const { onError } = await submitValidForm()
      await act(() => onError(createApiError(429, 'RATE_LIMITED')))

      await screen.findByText(/Bạn đã nhập sai quá nhiều lần/)
      expect(getSubmitButton().props.accessibilityState).toMatchObject({ disabled: true })

      // Phím Done gọi thẳng hàm gửi, không qua nút đang khoá
      await fireEvent(getPasswordInput(), 'submitEditing')
      expect(mockLogin.mutate).toHaveBeenCalledTimes(1)

      await fireEvent.changeText(getPasswordInput(), 'Secret1234')
      expect(getSubmitButton().props.accessibilityState).toMatchObject({ disabled: false })
      expect(screen.queryByText(/Bạn đã nhập sai quá nhiều lần/)).toBeNull()
    })
  })

  describe('thông báo và liên kết', () => {
    it('vừa đổi mật khẩu xong thì báo đăng nhập lại', async () => {
      mockSearchParams = { notice: 'password-reset' }
      await render(<LoginScreen />)

      expect(screen.getByText('Đã đổi mật khẩu, hãy đăng nhập lại')).toBeTruthy()
    })

    it('có lỗi thì ẩn câu báo đổi mật khẩu thành công', async () => {
      mockSearchParams = { notice: 'password-reset' }
      await render(<LoginScreen />)
      await fireEvent.press(getSubmitButton())

      expect(screen.queryByText('Đã đổi mật khẩu, hãy đăng nhập lại')).toBeNull()
    })

    it('Quên mật khẩu mở màn khôi phục, mang theo email đã gõ (bỏ khoảng trắng)', async () => {
      await render(<LoginScreen />)
      await fireEvent.changeText(getEmailInput(), '  owner@swiftletcare.vn  ')
      await fireEvent.press(screen.getByRole('button', { name: 'Quên mật khẩu?' }))

      expect(pushRoute).toHaveBeenCalledWith({
        pathname: '/(auth)/forgot-password',
        params: { email: 'owner@swiftletcare.vn' },
      })
    })
  })
})
