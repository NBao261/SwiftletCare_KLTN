// Địa chỉ dùng cho e2e: backend trên máy (`npm run dev` ở backend/) và cổng web riêng của Expo
export const E2E_API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000'
export const E2E_WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 8090)

// Mật khẩu của `npm run seed` ở backend, giống frontend/e2e/helpers/demoApi.ts
export const PASSWORD = process.env.DEMO_PASSWORD ?? 'Test1234!'

// Tài khoản seed của ba role được vào app mobile
export const ACCOUNTS = {
  owner: 'owner@swiftletcare.dev',
  technician: 'tech@swiftletcare.dev',
  expert: 'expert@swiftletcare.dev',
} as const

export type Account = keyof typeof ACCOUNTS
