import { expect, test, type TestInfo } from '@playwright/test'
import { AndroidDevice, connectAndroidDevice, type Label } from './helpers/androidDevice'
import { APP_URL, AVD_NAME, EXPO_GO_PACKAGE } from './helpers/androidEnv'
import { goToTab, signIn, signOut } from './helpers/appSession'

// Điều hướng của ba role trên app native (Expo Go, máy ảo Pixel_9), dữ liệu của seed:demo: mỗi lối tắt mở đúng màn, nút ‹ về đúng
// màn đã mở nó, đi vòng (nhà → phiếu → cảnh báo → lại nhà đó) không chồng thêm một bản màn. Chỉ xem và chuyển màn, không ghi dữ liệu,
// nên chạy trước e2e-technician (spec đó xác nhận cảnh báo, bắt đầu phiếu)
const FARM = /^Trại yến Demo A2, /
const HOUSE_CARD = /^A · Nhà điều khiển, /
const REPAIR_WORK_ORDER = /^Sửa chữa: Cảm biến độ ẩm không trả số đo, /
const NOISE_ALERT = /^Trung bình, Tiếng ồn bất thường, /
const ALL_FARMS_FILTER = 'Trang trại đang xem: Tất cả trang trại, bấm để đổi'

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`roles-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

// Bấm rồi chờ màn đích hiện nhãn này
async function open(label: Label, expected: Label): Promise<void> {
  await device.tap(label)
  await device.waitFor(expected)
}

// Bấm ‹ của app rồi chờ màn quay về hiện nhãn này
async function backTo(expected: Label): Promise<void> {
  await device.tap('Quay lại')
  await device.waitFor(expected)
}

test.describe('Điều hướng ba role trên Pixel_9', () => {
  test.beforeAll(async () => {
    device = await connectAndroidDevice(AVD_NAME)
    await device.launchExpoApp(EXPO_GO_PACKAGE, APP_URL)
    // Lần đầu Metro dựng bundle Android; phiên cũ còn đăng nhập thì đăng xuất trước
    const firstScreen = await device.waitForAny(['Email', 'Tài khoản'], 240_000)
    if (firstScreen === 'Tài khoản') await signOut(device)
  })

  test('Farm Owner: ô Trang chủ mở đúng farm, ‹ về Trang chủ, nhà → phiếu → cảnh báo → nhà không chồng màn', async () => {
    const testInfo = test.info()
    await signIn(device, 'owner')

    await test.step('Ô Phiếu công việc, Bảo trì mở ở Tất cả trang trại · Tất cả nhà (ô đếm mọi farm), ‹ về Trang chủ', async () => {
      await open(/^Phiếu công việc: \d+/, ALL_FARMS_FILTER)
      await device.waitFor(REPAIR_WORK_ORDER)
      // Đang xem mọi farm thì ô Nhà không bấm được, chưa có nút + tạo phiếu
      expect(await device.isVisible('Nhà đang xem: Tất cả nhà')).toBe(true)
      await capture(testInfo, 'owner-work-orders')
      await backTo(/^Phiếu công việc: \d+/)
      await open(/^Bảo trì: \d+/, ALL_FARMS_FILTER)
      await device.waitFor('Bảo trì định kỳ')
      await backTo(/^Bảo trì: \d+/)
    })

    await test.step('Hoạt động chuyên gia mở từ Trang chủ: ‹ về Trang chủ, tab Tài khoản vẫn ở trang gốc', async () => {
      await device.scrollTo('Xem tất cả')
      await open('Xem tất cả', 'Hoạt động chuyên gia')
      // Màn Hoạt động chuyên gia không có thanh tab
      expect(await device.isVisible('Tài khoản')).toBe(false)
      await backTo(/^Sức khoẻ và báo cáo: /)
      await device.tap('Tài khoản')
      await device.waitFor('Chủ trại')
      expect(await device.isVisible('Hoạt động chuyên gia')).toBe(false)
    })

    await test.step('Nhà → phiếu → cảnh báo gốc → Đi tới khu vực: về lại màn nhà cũ, ‹ tiếp về danh sách nhà', async () => {
      await goToTab(device, 'Trang trại')
      await open(FARM, 'Thêm nhà yến')
      await open(HOUSE_CARD, 'Cài đặt nhà')
      await open(/^Việc & cảnh báo/, REPAIR_WORK_ORDER)
      await open(REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc')
      await open('Xem cảnh báo gốc', 'Chi tiết cảnh báo')
      // Phiếu của cảnh báo: bấm lại thì quay về phiếu đang mở, không mở chồng (vòng phiếu ↔ cảnh báo)
      await open(REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc')
      await open('Xem cảnh báo gốc', 'Chi tiết cảnh báo')
      await open('Đi tới khu vực', 'Cài đặt nhà')
      await capture(testInfo, 'owner-house-after-alert')
      await backTo('Thêm nhà yến')
    })

    await test.step('Tab Cảnh báo → chi tiết → Đi tới khu vực: ‹ về cảnh báo rồi về tab Cảnh báo', async () => {
      await goToTab(device, 'Cảnh báo')
      await open(/^Trung bình, Lỗi cảm biến, /, 'Chi tiết cảnh báo')
      await open('Đi tới khu vực', 'Cài đặt nhà')
      await backTo('Chi tiết cảnh báo')
      await backTo('Bộ lọc')
    })

    await signOut(device)
  })

  test('Domain Expert: tab Cảnh báo mở từ nhà giữ nút ‹, Đi tới khu vực về lại màn nhà cũ, việc chờ → báo cáo → ‹', async () => {
    const testInfo = test.info()
    await signIn(device, 'expert')

    await test.step('Nhà → Cảnh báo & việc chờ → tab Cảnh báo lọc nhà → chi tiết → ‹ vẫn còn ‹ về nhà', async () => {
      await goToTab(device, 'Trang trại')
      await device.tap(FARM)
      await open(HOUSE_CARD, /^A · Nhà điều khiển, bấm để đổi nhà$/)
      await open(/^Cảnh báo & việc chờ/, /^\d+ cảnh báo chờ kiểm chứng$/)
      await open(/^\d+ cảnh báo chờ kiểm chứng$/, 'A · Nhà điều khiển, bấm để đổi phạm vi')
      await open(NOISE_ALERT, 'Chi tiết cảnh báo')
      await backTo('A · Nhà điều khiển, bấm để đổi phạm vi')
      expect(await device.isVisible('Quay lại')).toBe(true)
      await capture(testInfo, 'expert-alerts-from-house')
    })

    await test.step('Đi tới khu vực về lại màn nhà đã mở tab Cảnh báo, ‹ về bảng nhà', async () => {
      await open(NOISE_ALERT, 'Chi tiết cảnh báo')
      await open('Đi tới khu vực', /^A · Nhà điều khiển, bấm để đổi nhà$/)
      await backTo('Chuyên môn của trang trại')
    })

    await test.step('Trang chủ → Cần chốt số liệu → báo cáo → xem trước PDF → ‹ từng bước', async () => {
      await goToTab(device, 'Trang chủ')
      await open(/^Cần chốt số liệu: \d+/, /^Chốt số liệu định kỳ/)
      await open(/^Báo cáo ngày đến /, 'Chi tiết báo cáo')
      await open('Xem trước PDF', 'Xem trước báo cáo')
      await backTo('Chi tiết báo cáo')
      await backTo(/^Chốt số liệu định kỳ/)
      await backTo(/^Cần chốt số liệu: \d+/)
    })

    await signOut(device)
  })

  test('Farm Technician: thẻ nhà ở Trang chủ ‹ về Trang chủ (cả sau khi mở phiếu), Mở nhà yến từ tab Công việc ‹ về phiếu', async () => {
    const testInfo = test.info()
    await signIn(device, 'technician')

    await test.step('Trang chủ → nhà → phiếu → ‹ → nhà → ‹ về Trang chủ; tab Nhà yến về danh sách', async () => {
      await open(HOUSE_CARD, 'Thiết bị và tham số')
      await open(REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc')
      await backTo('Thiết bị và tham số')
      await backTo(/^Phiếu giao cho tôi: \d+$/)
      await device.tap('Nhà yến')
      await device.waitFor('Lọc nhà theo tình trạng')
      await capture(testInfo, 'technician-house-list')
    })

    await test.step('Công việc → phiếu → Mở nhà yến → ‹ về phiếu → ‹ về Công việc', async () => {
      await goToTab(device, 'Công việc')
      await device.tap('Phiếu công việc')
      await open(REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc')
      await device.scrollTo('Mở nhà yến')
      await open('Mở nhà yến', 'Thiết bị và tham số')
      await backTo('Chi tiết phiếu công việc')
      await backTo('Chọn phiếu công việc hoặc bảo trì định kỳ')
    })

    await test.step('Nhà → phiếu → cảnh báo gốc → Đi tới khu vực: về lại màn nhà cũ, ‹ về danh sách nhà', async () => {
      await goToTab(device, 'Nhà yến')
      await open(HOUSE_CARD, 'Thiết bị và tham số')
      await device.tap(/^Việc, /)
      await open(REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc')
      await device.scrollTo('Xem cảnh báo gốc')
      await open('Xem cảnh báo gốc', 'Chi tiết cảnh báo')
      await open('Đi tới khu vực', 'Thiết bị và tham số')
      await backTo('Lọc nhà theo tình trạng')
    })

    await signOut(device)
  })
})
