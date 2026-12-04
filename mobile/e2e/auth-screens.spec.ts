import { expect, field, test } from './helpers/fixtures'

// Màn đăng nhập và quên mật khẩu: kiểm phía app, không cần backend chạy
test.describe('Màn đăng nhập', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login')
  })

  test('hiện ô email, mật khẩu và nút đăng nhập', async ({ page }) => {
    await expect(field(page, 'Email')).toBeVisible()
    await expect(field(page, 'Mật khẩu')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
    await expect(page.getByText('Chưa có tài khoản? Liên hệ chủ trang trại hoặc quản trị viên')).toBeVisible()
  })

  test('bấm đăng nhập khi để trống thì nhắc nhập đủ thông tin', async ({ page }) => {
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.getByText('Vui lòng nhập đầy đủ thông tin')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('email sai định dạng thì báo email không hợp lệ', async ({ page }) => {
    await field(page, 'Email').fill('khong-phai-email')
    await field(page, 'Mật khẩu').fill('bat-ky')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.getByText('Email không hợp lệ')).toBeVisible()
  })

  test('nút hiện mật khẩu đổi ô mật khẩu sang chữ thường', async ({ page }) => {
    const password = field(page, 'Mật khẩu')
    await password.fill('Test1234!')
    await expect(password).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Hiện mật khẩu' }).click()
    await expect(password).not.toHaveAttribute('type', 'password')
  })

  test('"Quên mật khẩu?" mở màn quên mật khẩu với email đã nhập', async ({ page }) => {
    await field(page, 'Email').fill('owner@swiftletcare.dev')
    await page.getByRole('button', { name: 'Quên mật khẩu?' }).click()
    await expect(page).toHaveURL(/\/forgot-password/)
    await expect(field(page, 'Email')).toHaveValue('owner@swiftletcare.dev')
  })
})
