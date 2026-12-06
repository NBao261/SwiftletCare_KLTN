import type { AndroidDevice, Label } from './androidDevice'

// Đăng nhập, đăng xuất và về tab dùng chung cho các spec chạy trên máy ảo (mật khẩu của `npm run seed` ở backend)
export const ROLE_ACCOUNTS = {
  owner: 'owner@swiftletcare.dev',
  expert: 'expert@swiftletcare.dev',
  technician: 'tech@swiftletcare.dev',
} as const
export const PASSWORD = process.env.DEMO_PASSWORD ?? 'Test1234!'

const sleep = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds))

// Về một tab: màn con không có thanh tab nên lùi dần (nút ‹ của app, không có thì phím Back) tới khi thấy tab
export async function goToTab(device: AndroidDevice, tab: Label): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (await device.isVisible(tab)) {
      await device.tap(tab)
      return
    }
    if (await device.isVisible('Quay lại')) await device.tap('Quay lại')
    else await device.back()
    await sleep(1_000)
  }
  throw new Error(`Không về được tab ${String(tab)}`)
}

export async function signOut(device: AndroidDevice): Promise<void> {
  await goToTab(device, 'Tài khoản')
  await device.scrollTo('Đăng xuất')
  await device.tap('Đăng xuất')
  // Hộp thoại xác nhận của Android viết hoa nút
  await device.tap('ĐĂNG XUẤT')
  await device.waitFor('Email', { timeout: 30_000 })
}

// Đăng nhập từ màn đăng nhập rồi chờ Trang chủ (nút avatar ở đầu trang)
export async function signIn(device: AndroidDevice, account: keyof typeof ROLE_ACCOUNTS): Promise<void> {
  await device.typeInto('Email', ROLE_ACCOUNTS[account])
  await device.typeInto('Mật khẩu', PASSWORD)
  // Bàn phím ảo che nút Đăng nhập nên ẩn trước khi bấm
  await device.hideKeyboard()
  await device.tap('Đăng nhập')
  await device.waitFor('Mở trang Tài khoản', { timeout: 30_000 })
}
