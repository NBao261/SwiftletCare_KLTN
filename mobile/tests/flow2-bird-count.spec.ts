import { expect, test, type TestInfo } from '@playwright/test'
import { AndroidDevice, connectAndroidDevice, type Label } from './helpers/androidDevice'
import { APP_URL, AVD_NAME, EXPO_GO_PACKAGE } from './helpers/androidEnv'
import { goToTab, signIn, signOut } from './helpers/appSession'

// Flow 2 — xem đếm chim, Farm Owner trên app native (Expo Go, máy ảo Pixel_9), dữ liệu của seed:demo:
// nhà B có camera và đủ hai phiên 7 ngày qua (1.200 ra, 1.150 về); nhà C về tổ kém hai ngày gần nhất (650 rồi 0 chim về / 1.000 ra,
// camera mất kết nối suốt phiên chiều).
// Màn nhà → dải đàn chim hôm nay + khung camera → Phân tích › Đàn chim (VISION-FR-008, 009, ANALYTICS-FR-002): biểu đồ ra/về,
// gộp tuần, chạm một ngày mở số đếm 5 phút → Xem lại phiên đếm (VISION-FR-021) → nhà C có tỉ lệ về tổ trung bình thấp hơn nhà B.
// Chỉ xem, không ghi dữ liệu
const FARM_CARD = /^Trại yến Demo A2, /
const HOUSE_B = /^B · Nhà đếm chim, /
const HOUSE_C = /^C · Nhà đánh giá ngày, /
const BIRD_STRIP = /^Hôm nay: Chim ra .+, Chim về .+, Tỷ lệ về tổ .+$/
// Tóm tắt của biểu đồ (nhãn trình đọc màn hình): có số kỳ và tỉ lệ về tổ trung bình là một con số, không phải "_"
const BIRD_CHART = /^Đàn chim [1-9]\d* kỳ, tỉ lệ về tổ trung bình \d/

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`flow2-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

// Mở màn nhà từ danh sách nhà của farm demo
async function openHouse(house: Label): Promise<void> {
  await goToTab(device, 'Trang trại')
  await device.tap(FARM_CARD)
  await device.tap(house)
  await device.waitFor(BIRD_STRIP, { timeout: 30_000 })
}

// Cột của biểu đồ chưa có nhãn trình đọc màn hình: chạm theo toạ độ trong khung biểu đồ, từ cột mới nhất (bên phải) sang trái,
// tới khi bảng số đếm 5 phút mở. Khung gồm cột ra/về ở phần trên và đường tỉ lệ về tổ ở dưới: cột nằm quanh 30 % chiều cao
// Tỉ lệ về tổ trung bình đọc từ tóm tắt biểu đồ ("… trung bình 95,8 %")
async function readAverageReturnRate(): Promise<number> {
  const chart = await device.waitFor(BIRD_CHART, { timeout: 30_000 })
  const rate = /trung bình ([\d.,]+)/.exec(chart.description || chart.text)?.[1] ?? ''
  return Number(rate.replace(/\./g, '').replace(',', '.'))
}

async function openBucketSheetFromChart(): Promise<void> {
  const chart = await device.waitFor(BIRD_CHART)
  const width = chart.right - chart.left
  const y = chart.top + (chart.bottom - chart.top) * 0.3
  for (const ratio of [0.9, 0.83, 0.76, 0.69, 0.62, 0.55]) {
    await device.tapPoint(chart.left + width * ratio, y)
    await new Promise(resolve => setTimeout(resolve, 1_200))
    if (await device.isVisible('Số đếm 5 phút')) return
  }
  throw new Error('Chạm cột biểu đồ đàn chim không mở bảng số đếm 5 phút')
}

test.describe('Flow 2: xem đếm chim trên Pixel_9', () => {
  test.beforeAll(async () => {
    device = await connectAndroidDevice(AVD_NAME)
    await device.launchExpoApp(EXPO_GO_PACKAGE, APP_URL)
    // Lần đầu Metro dựng bundle Android; phiên cũ còn đăng nhập thì đăng xuất trước
    const firstScreen = await device.waitForAny(['Email', 'Tài khoản'], 240_000)
    if (firstScreen === 'Tài khoản') await signOut(device)
  })

  test('Farm Owner xem đàn chim của nhà, biểu đồ ra/về, số đếm 5 phút, xem lại phiên và so tỉ lệ về tổ hai nhà', async () => {
    const testInfo = test.info()
    await signIn(device, 'owner')
    let houseBRate = 0

    await test.step('Màn nhà B: dải đàn chim hôm nay và khung camera', async () => {
      await openHouse(HOUSE_B)
      // Camera demo đăng ký xong chưa từng gửi tín hiệu (PENDING): khung mở rộng báo chờ kết nối lần đầu thay vì phát hình; khung đã
      // thu gọn (lựa chọn lưu theo tài khoản) chỉ còn thanh "Mở rộng camera: Cửa 1, …"
      await device.waitForAny(['Camera chờ kết nối lần đầu', /^Mở rộng camera: Cửa 1, /])
      await capture(testInfo, 'house-b-monitor')
    })

    await test.step('Chạm dải đàn chim → Phân tích › Đàn chim của nhà B', async () => {
      await device.tap(BIRD_STRIP)
      await device.waitFor('Chim ra / về', { timeout: 30_000 })
      houseBRate = await readAverageReturnRate()
      // 1.150 về / 1.200 ra mỗi ngày
      expect(houseBRate).toBeGreaterThan(90)
      await capture(testInfo, 'analytics-birds-day')
    })

    await test.step('Gộp theo tuần rồi về ngày', async () => {
      await device.tap('Tuần')
      await device.waitFor(BIRD_CHART)
      await capture(testInfo, 'analytics-birds-week')
      await device.tap('Ngày')
      await device.waitFor('Chạm một ngày để xem số đếm 5 phút.')
    })

    await test.step('Chạm một ngày → bảng số đếm 5 phút, chuyển sang ngày trước', async () => {
      await openBucketSheetFromChart()
      await capture(testInfo, 'bucket-sheet')
      await device.tap('Ngày trước')
      await device.waitFor('Số đếm 5 phút')
      await device.back()
      await device.waitFor('Chim ra / về')
    })

    await test.step('‹ về màn nhà B → Xem lại phiên đếm', async () => {
      await device.tap('Quay lại')
      await device.waitFor(BIRD_STRIP)
      await device.tap('Xem lại phiên đếm')
      await device.waitFor(/^Video phiên đếm đã ghi của B · Nhà đếm chim/, { timeout: 30_000 })
      await device.waitFor('Chọn ngày')
      await capture(testInfo, 'camera-replay')
      await device.tap('Quay lại')
      await device.waitFor(BIRD_STRIP)
    })

    await test.step('Nhà C: hai ngày chim về kém kéo tỉ lệ về tổ trung bình xuống dưới nhà B', async () => {
      await device.tap('Quay lại')
      await device.tap(HOUSE_C)
      await device.waitFor(BIRD_STRIP, { timeout: 30_000 })
      await device.tap(BIRD_STRIP)
      await device.waitFor('Chim ra / về', { timeout: 30_000 })
      expect(await readAverageReturnRate()).toBeLessThan(houseBRate)
      await capture(testInfo, 'analytics-birds-house-c')
    })

    await test.step('Đăng xuất', async () => {
      await signOut(device)
    })
  })
})
