import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { useLanguageStore } from '@/stores/languageStore'

// Kho khoá bảo mật cần module native: trong test thay bằng kho trong bộ nhớ
const mockSecureValues = new Map<string, string>()
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSecureValues.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockSecureValues.set(key, value)
  },
}))

describe('languageStore', () => {
  beforeEach(() => {
    mockSecureValues.clear()
    useLanguageStore.setState({ language: 'vi' })
  })

  it('tài khoản đổi sang tiếng Anh thì lần sau vào vẫn tiếng Anh', async () => {
    await useLanguageStore.getState().setLanguage('en', 'owner')
    useLanguageStore.setState({ language: 'vi' })
    await useLanguageStore.getState().loadLanguage('owner')
    expect(useLanguageStore.getState().language).toBe('en')
  })

  it('tài khoản chưa chọn ngôn ngữ dùng tiếng Việt, không theo tài khoản đăng nhập trước', async () => {
    await useLanguageStore.getState().setLanguage('en', 'owner')
    await useLanguageStore.getState().loadLanguage('technician')
    expect(useLanguageStore.getState().language).toBe('vi')
  })

  it('màn đăng nhập dùng ngôn ngữ của tài khoản vào gần nhất', async () => {
    await useLanguageStore.getState().setLanguage('en', 'owner')
    await useLanguageStore.getState().loadLanguage('technician')
    await useLanguageStore.getState().loadDeviceLanguage()
    expect(useLanguageStore.getState().language).toBe('vi')
  })
})
