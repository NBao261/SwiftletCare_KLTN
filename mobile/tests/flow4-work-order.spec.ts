import { test, type TestInfo } from '@playwright/test'
import { AndroidDevice, connectAndroidDevice } from './helpers/androidDevice'
import { APP_URL, AVD_NAME, EXPO_GO_PACKAGE } from './helpers/androidEnv'
import { goToTab, signIn, signOut } from './helpers/appSession'

// Flow 4 — xử lý phiếu công việc qua hai role trên app native (Expo Go, máy ảo Pixel_9), dữ liệu của seed:demo:
// Farm Owner mở phiếu cho nhà A, chọn việc cần làm từ danh sách như web (OPS-FR-001; giao cho kỹ thuật viên đang trực của nhà) → Kỹ thuật viên bắt đầu làm, báo xong kèm
// việc đã làm (OPS-FR-002, 003) → phiếu không gắn cảnh báo nên chuyển thẳng Chờ chủ trại duyệt → Farm Owner duyệt và đóng (OPS-FR-004).
// seed:demo dọn phiếu của farm demo ở lần chạy sau; mô tả mang mã lần chạy
const RUN_ID = Date.now().toString(36)
// Tiêu đề là việc chọn trong danh sách, lưu đúng câu tiếng Việt như web
const TITLE = 'Kiểm tra và sửa quạt thông gió'
// `adb shell input text` chỉ gõ được ASCII: mô tả và ghi chú không dấu
const DESCRIPTION = `Quat tang 1 keu to, kiem tra va ve sinh (e2e ${RUN_ID})`
const WORK_NOTE = 'Da ve sinh canh quat va siet lai oc'
const FARM_CARD = /^Trại yến Demo A2, /
const HOUSE_A = /^A · Nhà điều khiển, /
const row = (status: string) => new RegExp(`^${TITLE}, ${status}, `)

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`flow4-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

test.describe('Flow 4: xử lý phiếu công việc trên Pixel_9', () => {
  test.beforeAll(async () => {
    device = await connectAndroidDevice(AVD_NAME)
    await device.launchExpoApp(EXPO_GO_PACKAGE, APP_URL)
    // Lần đầu Metro dựng bundle Android; phiên cũ còn đăng nhập thì đăng xuất trước
    const firstScreen = await device.waitForAny(['Email', 'Tài khoản'], 240_000)
    if (firstScreen === 'Tài khoản') await signOut(device)
  })

  test('Farm Owner mở phiếu, kỹ thuật viên làm và báo xong, Farm Owner duyệt đóng phiếu', async () => {
    const testInfo = test.info()

    await test.step('Farm Owner: nhà A → Việc & cảnh báo → mở phiếu công việc', async () => {
      await signIn(device, 'owner')
      await goToTab(device, 'Trang trại')
      await device.tap(FARM_CARD)
      await device.tap(HOUSE_A)
      await device.tap(/^Việc & cảnh báo/)
      await device.scrollTo('Tạo phiếu công việc', 10)
      await device.tap('Tạo phiếu công việc')
      await device.waitFor('Mở phiếu công việc')
      // Ô Việc cần làm mở danh sách ngay dưới: 7 việc hay gặp và Việc khác
      await device.tap('Việc cần làm: Chưa chọn')
      await device.waitFor('Việc khác')
      await capture(testInfo, 'owner-job-list')
      await device.tap(TITLE)
      await device.waitFor(`Việc cần làm: ${TITLE}`)
      await device.typeInto('Mô tả việc cần làm (không bắt buộc)', DESCRIPTION)
      await device.hideKeyboard()
      await capture(testInfo, 'owner-create-sheet')
      await device.tap('Mở phiếu')
      // Tạo xong app mở thẳng chi tiết phiếu mới. Nhà A có kỹ thuật viên đang trực: phiếu giao ngay cho người đó
      await device.waitFor('Chi tiết phiếu công việc', { timeout: 30_000 })
      await device.waitFor(TITLE)
      await device.waitFor('Chưa bắt đầu')
      await device.waitFor('Người làm: Demo Farm Technician')
      await capture(testInfo, 'owner-work-order-created')
      await signOut(device)
    })

    await test.step('Kỹ thuật viên: Công việc → mở phiếu → bắt đầu làm', async () => {
      await signIn(device, 'technician')
      await goToTab(device, 'Công việc')
      await device.scrollTo(row('Chưa bắt đầu'), 8)
      await device.tap(row('Chưa bắt đầu'))
      await device.waitFor('Chi tiết phiếu công việc')
      await device.waitFor('Người được giao: Demo Farm Technician')
      await capture(testInfo, 'technician-detail')
      await device.tap('Bắt đầu làm')
      await device.waitFor('Đang làm', { timeout: 30_000 })
    })

    await test.step('Kỹ thuật viên: báo đã làm xong kèm việc đã làm → chờ chủ trại duyệt', async () => {
      await device.tap('Báo đã làm xong')
      await device.waitFor('Gửi')
      await device.typeInto('Việc đã làm', WORK_NOTE)
      await device.hideKeyboard()
      await capture(testInfo, 'technician-done-sheet')
      await device.tap('Gửi')
      // Phiếu không gắn cảnh báo: không có dữ liệu để kiểm phục hồi, chuyển thẳng chủ trại duyệt
      await device.waitFor('Chờ chủ trại duyệt', { timeout: 30_000 })
      await capture(testInfo, 'technician-awaiting-approval')
      await signOut(device)
    })

    await test.step('Farm Owner: ô Phiếu công việc ở Trang chủ → phiếu chờ duyệt → duyệt và đóng', async () => {
      await signIn(device, 'owner')
      await device.tap(/^Phiếu công việc: \d+/)
      await device.scrollTo(row('Chờ chủ trại duyệt'), 8)
      await device.tap(row('Chờ chủ trại duyệt'))
      await device.waitFor('Chi tiết phiếu công việc')
      await capture(testInfo, 'owner-awaiting-approval')
      await device.tap('Duyệt và đóng')
      // Hộp thoại "Duyệt phiếu công việc?" của Android viết hoa nút
      await device.tap('DUYỆT VÀ ĐÓNG')
      await device.waitFor('Đã đóng', { timeout: 30_000 })
      await capture(testInfo, 'owner-closed')
    })

    await test.step('Đăng xuất', async () => {
      await signOut(device)
    })
  })
})
