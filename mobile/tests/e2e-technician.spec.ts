import { expect, test, type TestInfo } from '@playwright/test'
import { AndroidDevice, connectAndroidDevice } from './helpers/androidDevice'
import { APP_URL, AVD_NAME, EXPO_GO_PACKAGE, TECHNICIAN } from './helpers/androidEnv'

// Luồng của Farm Technician trên app native (Expo Go, máy ảo Pixel_9), dữ liệu của seed:demo:
// đăng nhập → phiếu công việc (bắt đầu làm) → nhà A (việc, cảnh báo, thiết bị, lịch sử) → danh sách nhà → chuông thông báo → đăng xuất
const REPAIR_WORK_ORDER = 'Sửa chữa: Cảm biến độ ẩm không trả số đo'
const HOUSE = 'A · Nhà điều khiển'
type Tab = 'Trang chủ' | 'Nhà yến' | 'Cảnh báo' | 'Công việc' | 'Tài khoản'
// Chuông có số chưa đọc trong nhãn ("Thông báo, 9+") hoặc không có khi đã đọc hết
const BELL = /^Thông báo(, .+)?$/

let device: AndroidDevice
let shotNumber = 0

// Chụp màn hình sau mỗi màn chính: lưu vào test-results/technician-flow/ và đính kèm vào báo cáo Playwright
async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

// Về một tab: màn con không có thanh tab nên lùi dần (nút ‹ của app, không có thì phím Back) tới khi thấy tab
async function goToTab(tab: Tab): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (await device.isVisible(tab)) {
      await device.tap(tab)
      return
    }
    if (await device.isVisible('Quay lại')) await device.tap('Quay lại')
    else await device.back()
    await new Promise(resolve => setTimeout(resolve, 1_000))
  }
  throw new Error(`Không về được tab ${tab}`)
}

async function signOut(): Promise<void> {
  await goToTab('Tài khoản')
  await device.scrollTo('Đăng xuất')
  await device.tap('Đăng xuất')
  // Hộp thoại xác nhận của Android viết hoa nút
  await device.tap('ĐĂNG XUẤT')
  await device.waitFor('Email', { timeout: 30_000 })
}

test.describe('Farm Technician trên Pixel_9', () => {
  test.beforeAll(async () => {
    device = await connectAndroidDevice(AVD_NAME)
    await device.launchExpoApp(EXPO_GO_PACKAGE, APP_URL)
    // Lần đầu Metro dựng bundle Android; phiên cũ còn đăng nhập thì đăng xuất trước
    const firstScreen = await device.waitForAny(['Email', 'Tài khoản'], 240_000)
    if (firstScreen === 'Tài khoản') await signOut()
  })

  test('đăng nhập, xử lý phiếu và cảnh báo, xem thiết bị, lịch sử, thông báo rồi đăng xuất', async () => {
    const testInfo = test.info()
    await test.step('Đăng nhập bằng tài khoản kỹ thuật viên', async () => {
      await capture(testInfo, 'login')
      await device.typeInto('Email', TECHNICIAN.email)
      await device.typeInto('Mật khẩu', TECHNICIAN.password)
      // Bàn phím ảo che nút Đăng nhập nên ẩn trước khi bấm
      await device.hideKeyboard()
      await device.tap('Đăng nhập')
      await device.waitFor(/^Phiếu giao cho tôi: \d+$/, { timeout: 30_000 })
      // Ô việc và tên ở đầu trang không vẽ cùng lúc: chờ tên thay vì đọc một lần
      await device.waitFor('Demo Farm Technician')
      await capture(testInfo, 'home')
    })

    await test.step('Công việc: mở phiếu sửa chữa được giao và bắt đầu làm', async () => {
      await device.tap('Công việc')
      await device.waitFor('Phiếu công việc')
      const row = await device.waitFor(new RegExp(`^${REPAIR_WORK_ORDER}, Chưa bắt đầu`))
      expect(row.clickable).toBe(true)
      await capture(testInfo, 'work-orders')

      await device.tap(new RegExp(`^${REPAIR_WORK_ORDER}, `))
      await device.waitFor('Chi tiết phiếu công việc')
      await device.waitFor('Người được giao: Demo Farm Technician')
      await capture(testInfo, 'work-order-detail')

      await device.tap('Bắt đầu làm')
      await device.waitFor('Đang làm')
      await device.waitFor(/^Bắt đầu: \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)
      await capture(testInfo, 'work-order-started')

      await device.tap('Quay lại')
      await device.waitFor(new RegExp(`^${REPAIR_WORK_ORDER}, Đang làm`))
    })

    await test.step('Nhà yến: mở nhà được giao, tab Việc', async () => {
      await device.tap('Nhà yến')
      await device.tap(new RegExp(`^${HOUSE}`))
      await device.waitFor('Chọn phần của màn nhà')
      await device.waitFor(new RegExp(`^${REPAIR_WORK_ORDER}, Đang làm`))
      await capture(testInfo, 'house-work')
    })

    await test.step('Cảnh báo: xác nhận một cảnh báo của nhà và xem lịch sử xử lý', async () => {
      const pending = await device.waitFor(/^\d+ cảnh báo chờ xác nhận$/)
      const pendingBefore = Number(/^\d+/.exec(pending.description || pending.text)?.[0])
      await device.tap(/^\d+ cảnh báo chờ xác nhận$/)
      await device.waitFor('Trạng thái cảnh báo')
      // Tab gạch chân: số chờ xác nhận nằm trong nhãn trình đọc màn hình "Chờ duyệt, n" (05/12/2026)
      await device.waitFor(`Chờ duyệt, ${pendingBefore}`)
      await capture(testInfo, 'house-alerts')

      // Nút "Xác nhận cảnh báo" của dòng đầu mở trang chi tiết cảnh báo
      await device.tap('Xác nhận cảnh báo')
      await device.waitFor('Xác nhận')
      await capture(testInfo, 'alert-detail')

      await device.tap('Xác nhận')
      await device.tap('Đã biết, đang theo dõi')
      await capture(testInfo, 'alert-acknowledge-sheet')
      await device.tap('Lưu')
      await device.waitFor('Đã xác nhận')
      // Lịch sử ghi đúng người xác nhận là kỹ thuật viên (trước đây rơi về "Chủ trại" vì thiếu tên thành viên)
      await device.scrollTo('Demo Farm Technician · Xác nhận')
      await capture(testInfo, 'alert-acknowledged')

      await device.tap('Quay lại')
      await device.waitFor(pendingBefore > 1 ? `Chờ duyệt, ${pendingBefore - 1}` : /^Chờ duyệt/)
    })

    await test.step('Thiết bị: số đo của zone, relay và thiết bị của nhà', async () => {
      await device.tap('Nhà yến')
      await device.tap('Thiết bị')
      await device.waitFor(/^Môi trường · /)
      await device.waitFor(/^Nhiệt độ /)
      await capture(testInfo, 'house-devices')

      await device.scrollTo(/^Thiết bị chấp hành \(\d+\)/)
      await device.tap(/^Thiết bị chấp hành \(\d+\)/)
      await device.waitFor(/^Quạt, /)
      await capture(testInfo, 'house-actuators')

      // Controller demo chưa gửi tín hiệu: relay phải khoá, bấm không mở bảng điều khiển (BR-35)
      if (await device.isVisible('Chờ kết nối — chưa điều khiển được')) {
        await device.tap(/^Quạt, /)
        await new Promise(resolve => setTimeout(resolve, 1_500))
        expect(await device.isVisible('Kéo xuống để đóng')).toBe(false)
      } else {
        await device.tap(/^Quạt, /)
        await device.waitFor('Kéo xuống để đóng')
        await capture(testInfo, 'relay-control-sheet')
        await device.back()
      }
    })

    await test.step('Lịch sử: trạng thái ngày và lịch sử điều khiển tay', async () => {
      await device.tap('Lịch sử')
      await device.waitFor('Trạng thái ngày')
      await capture(testInfo, 'house-history')
      await device.scrollTo('Lịch sử điều khiển tay')
      await capture(testInfo, 'house-history-overrides')
    })

    await test.step('Thông báo: phiếu được giao và cảnh báo trong chuông', async () => {
      // Màn nhà không còn chuông (05/12/2026): quay lại danh sách nhà rồi mở chuông ở đó
      await device.tap('Quay lại')
      await device.tap(BELL)
      await device.waitFor('Mục của chuông')
      // Chuông không còn khối "Việc cần theo dõi": phiếu giao cho kỹ thuật viên là thông báo "Phiếu công việc mới: …" của backend
      await device.waitFor(/^Phiếu công việc mới: /)
      await capture(testInfo, 'notifications')
      // Hai mục của chuông là tab gạch chân, số việc còn chờ nằm trong nhãn trình đọc màn hình ("Cảnh báo, 2")
      await device.tap(/^Cảnh báo(, \d+)?$/)
      await new Promise(resolve => setTimeout(resolve, 1_500))
      await capture(testInfo, 'notifications-alerts')
    })

    await test.step('Đăng xuất về màn đăng nhập', async () => {
      await signOut()
      expect(await device.isVisible('Mật khẩu')).toBe(true)
      await capture(testInfo, 'logged-out')
    })
  })
})
