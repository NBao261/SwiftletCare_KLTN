import { expect, test as base, type Locator, type Page } from '@playwright/test'
import { ACCOUNTS, E2E_API_URL, PASSWORD, type Account } from './e2eEnv'

// Backend chỉ cho CORS_ORIGIN (web :5173) gọi từ trình duyệt, còn app native không bị CORS.
// Mọi lời gọi tới backend đi qua Playwright và được trả kèm header CORS, nên không phải sửa backend/.env
export const test = base.extend<{ backendBridge: void }>({
  backendBridge: [
    async ({ context }, use) => {
      await context.route(`${E2E_API_URL}/**`, async route => {
        const request = route.request()
        const corsHeaders = {
          'access-control-allow-origin': request.headers()['origin'] ?? '*',
          'access-control-allow-credentials': 'true',
          'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
          'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
        }
        if (request.method() === 'OPTIONS') {
          await route.fulfill({ status: 204, headers: corsHeaders })
          return
        }
        const response = await route.fetch()
        await route.fulfill({ response, headers: { ...response.headers(), ...corsHeaders } })
      })
      await use()
    },
    { auto: true },
  ],
})

export { expect }

// Backend có đang chạy không: test cần dữ liệu thật tự bỏ qua khi chưa bật backend
export async function isBackendUp(): Promise<boolean> {
  try {
    const response = await fetch(`${E2E_API_URL}/health`, { signal: AbortSignal.timeout(3_000) })
    return response.ok
  } catch {
    return false
  }
}

// Ô nhập theo tên của màn đang hiện: trên web, Stack giữ màn trước trong DOM (ẩn) nên phải lọc ô đang thấy
export function field(page: Page, name: string): Locator {
  return page.getByRole('textbox', { name, exact: true }).filter({ visible: true })
}

// Đăng nhập bằng màn hình thật rồi chờ rời màn đăng nhập
export async function signInUi(page: Page, account: Account): Promise<void> {
  await page.goto('/login')
  await field(page, 'Email').fill(ACCOUNTS[account])
  await field(page, 'Mật khẩu').fill(PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login$/)
}
