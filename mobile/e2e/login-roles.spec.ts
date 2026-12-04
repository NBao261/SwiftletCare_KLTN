import { remoteDatabaseReason } from './helpers/databaseGuard'
import { ACCOUNTS } from './helpers/e2eEnv'
import { expect, field, isBackendUp, signInUi, test } from './helpers/fixtures'

// Đăng nhập thật từng role của app; cần backend chạy với dữ liệu `npm run seed` trên database ở máy, không có thì bỏ qua
test.describe('Đăng nhập theo role', () => {
  test.beforeAll(async () => {
    const reason = remoteDatabaseReason()
    test.skip(reason !== null, reason ?? '')
    test.skip(!(await isBackendUp()), 'Backend chưa chạy: `npm run dev` ở backend/ rồi chạy lại')
  })

  for (const account of ['owner', 'technician', 'expert'] as const) {
    test(`${ACCOUNTS[account]} đăng nhập thì vào Trang chủ`, async ({ page }) => {
      await signInUi(page, account)
      await expect(page).toHaveURL(/\/home/)
    })
  }

  test('sai mật khẩu thì báo lỗi và ở lại màn đăng nhập', async ({ page }) => {
    await page.goto('/login')
    await field(page, 'Email').fill(ACCOUNTS.owner)
    await field(page, 'Mật khẩu').fill('sai-mat-khau')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    // Câu báo lỗi lấy theo mã lỗi của backend, nên chỉ kiểm vẫn ở màn đăng nhập và nút gửi lại được
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeEnabled()
  })
})
