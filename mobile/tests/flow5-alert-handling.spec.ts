import { expect, test, type TestInfo } from '@playwright/test'
import { AndroidDevice, connectAndroidDevice, type Label } from './helpers/androidDevice'
import { APP_URL, AVD_NAME, EXPO_GO_PACKAGE } from './helpers/androidEnv'
import { goToTab, signIn, signOut } from './helpers/appSession'

// Flow 5 — xử lý cảnh báo qua hai role trên app native (Expo Go, máy ảo Pixel_9), dữ liệu của seed:demo (nhà A có hai cảnh báo mở):
// Farm Owner xác nhận cảnh báo thiết bị "Lỗi cảm biến" kèm nguyên nhân tìm thấy tại chỗ (ALERT-FR-009, 018) → Domain Expert kết luận
// cảnh báo suy luận "Tiếng ồn bất thường" là đúng, kèm ghi chú chuyên môn (EXPERT-FR-003) → Farm Owner nhận thông báo quyết định của
// chuyên gia trong chuông (EXPERT-FR-009). seed:demo dựng lại hai cảnh báo ở lần chạy sau
const FARM_CARD = /^Trại yến Demo A2, /
const HOUSE_A = /^A · Nhà điều khiển, /
const SENSOR_ALERT = /^[^,]+, Lỗi cảm biến, /
const NOISE_ALERT = /^Trung bình, Tiếng ồn bất thường, /
// Chuông có số chưa đọc trong nhãn ("Thông báo, 9+") hoặc không có khi đã đọc hết
const BELL = /^Thông báo(, .+)?$/
// `adb shell input text` chỉ gõ được ASCII: ghi chú không dấu
const VERDICT_NOTE = 'Tieng on cao hon nen 12 dB luc 2 gio sang, khop voi chim bi dong'

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`flow5-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

// Nút trong bảng trùng tên nút ở thanh dưới của màn sau (cùng "Xác nhận"): bấm phần tử khớp cuối cùng trong cây giao diện,
// là phần tử của bảng đang mở trên cùng
async function tapTopmost(label: Label): Promise<void> {
  const matches = (await device.nodes()).filter(
    node =>
      node.clickable &&
      (typeof label === 'string' ? node.text === label || node.description === label : label.test(node.description || node.text)),
  )
  const node = matches.at(-1)
  if (!node) throw new Error(`Không thấy nút "${String(label)}"`)
  await device.tapPoint((node.left + node.right) / 2, (node.top + node.bottom) / 2)
}

// Hàng chip cuộn ngang (nguyên nhân tại chỗ): chip ngoài mép phải không có trong cây giao diện, vuốt hàng sang trái tới khi thấy
async function scrollChipsTo(rowLabel: string, chip: string): Promise<void> {
  const row = await device.waitFor(rowLabel)
  const y = Math.round((row.top + row.bottom) / 2)
  for (let swipe = 0; swipe < 4 && !(await device.isVisible(chip)); swipe += 1) {
    await device.adb('shell', 'input', 'swipe', String(row.right - 60), String(y), String(row.left + 60), String(y), '400')
    await new Promise(resolve => setTimeout(resolve, 800))
  }
}

test.describe('Flow 5: xử lý cảnh báo trên Pixel_9', () => {
  test.beforeAll(async () => {
    device = await connectAndroidDevice(AVD_NAME)
    await device.launchExpoApp(EXPO_GO_PACKAGE, APP_URL)
    // Lần đầu Metro dựng bundle Android; phiên cũ còn đăng nhập thì đăng xuất trước
    const firstScreen = await device.waitForAny(['Email', 'Tài khoản'], 240_000)
    if (firstScreen === 'Tài khoản') await signOut(device)
  })

  test('Farm Owner xác nhận cảnh báo thiết bị, chuyên gia kết luận cảnh báo suy luận, Farm Owner nhận thông báo', async () => {
    const testInfo = test.info()

    await test.step('Farm Owner: nhà A → Việc & cảnh báo → cảnh báo đang hiệu lực → Lỗi cảm biến → chi tiết', async () => {
      await signIn(device, 'owner')
      // Tab Cảnh báo nhớ farm mở gần nhất; đi từ nhà A thì danh sách lọc sẵn đúng nhà
      await goToTab(device, 'Trang trại')
      await device.tap(FARM_CARD)
      await device.tap(HOUSE_A)
      await device.tap(/^Việc & cảnh báo/)
      await device.tap(/^\d+ cảnh báo đang hiệu lực$/)
      await device.scrollTo(SENSOR_ALERT, 8)
      await capture(testInfo, 'owner-alerts')
      await device.tap(SENSOR_ALERT)
      await device.waitFor('Chi tiết cảnh báo', { timeout: 30_000 })
      await capture(testInfo, 'owner-alert-detail')
    })

    await test.step('Farm Owner: xác nhận kèm nguyên nhân Cảm biến → Đã xác nhận, lịch sử ghi người xác nhận', async () => {
      await device.tap('Xác nhận')
      await device.waitFor('Xác nhận cảnh báo')
      await device.tap('Đang kiểm tra tại nhà')
      // Cảnh báo thiết bị: ghi được nguyên nhân tìm thấy tại chỗ ngay lúc xác nhận
      await scrollChipsTo('Nguyên nhân tìm thấy tại chỗ', 'Cảm biến')
      await tapTopmost('Cảm biến')
      await capture(testInfo, 'owner-acknowledge-sheet')
      await device.tap('Lưu')
      await device.waitFor('Đã xác nhận', { timeout: 30_000 })
      await device.scrollTo('Demo Farm Owner · Xác nhận')
      await capture(testInfo, 'owner-alert-acknowledged')
      await signOut(device)
    })

    await test.step('Domain Expert: nhà A → cảnh báo chờ kiểm chứng → Tiếng ồn bất thường → kết luận đúng kèm ghi chú', async () => {
      await signIn(device, 'expert')
      await goToTab(device, 'Trang trại')
      await device.tap(FARM_CARD)
      await device.tap(HOUSE_A)
      await device.tap(/^Cảnh báo & việc chờ/)
      await device.tap(/^\d+ cảnh báo chờ kiểm chứng$/)
      await device.scrollTo(NOISE_ALERT, 8)
      await capture(testInfo, 'expert-verdict-list')
      await device.tap(NOISE_ALERT)
      await device.waitFor('Chi tiết cảnh báo', { timeout: 30_000 })
      // Cảnh báo suy luận chưa có kết luận: thanh dưới có Bác bỏ và Xác nhận
      await device.waitFor('Bác bỏ')
      await capture(testInfo, 'expert-alert-detail')
      await device.tap('Xác nhận')
      await device.waitFor('Xác nhận cảnh báo đúng')
      await device.typeInto('Ghi chú chuyên môn', VERDICT_NOTE)
      await device.hideKeyboard()
      await capture(testInfo, 'expert-verdict-sheet')
      await tapTopmost('Xác nhận')
      // Đã kết luận: thanh dưới đổi thành nhãn kết luận và nút Đổi kết luận
      await device.waitFor('Đổi kết luận', { timeout: 30_000 })
      expect(await device.isVisible('Đã xác nhận')).toBe(true)
      await capture(testInfo, 'expert-verdict-saved')
      await signOut(device)
    })

    await test.step('Farm Owner: chuông có thông báo chuyên gia đã xác nhận một cảnh báo', async () => {
      await signIn(device, 'owner')
      await device.tap(BELL)
      await device.waitFor('Mục của chuông')
      await device.scrollTo(/Chuyên gia Demo Domain Expert đã xác nhận một cảnh báo/, 6)
      await capture(testInfo, 'owner-bell-expert-decision')
      // Chuông là màn của stack gốc, không có thanh tab: ‹ về Trang chủ rồi chờ màn hiện hẳn, kẻo bước đăng xuất bấm phím Back
      // ở Trang chủ và thoát khỏi app
      await device.tap('Quay lại')
      await device.waitFor('Mở trang Tài khoản')
    })

    await test.step('Đăng xuất', async () => {
      await signOut(device)
    })
  })
})
