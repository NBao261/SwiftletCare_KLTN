import { expect, test, type TestInfo } from '@playwright/test'
import { AndroidDevice, connectAndroidDevice, type Label } from './helpers/androidDevice'
import { APP_URL, AVD_NAME, EXPO_GO_PACKAGE } from './helpers/androidEnv'
import { goToTab, signIn, signOut } from './helpers/appSession'
import { decommissionDevices, ensureFarmHouse, signInAsOwner, stockDevices, type StockedDevice } from './helpers/deviceStock'

// Flow 1 — lắp thiết bị vào nhà có sẵn, Farm Owner trên app native (Expo Go, máy ảo Pixel_9):
// Trang trại → Trại yến Phước hậu → nhà Chính → ⚙ Cài đặt nhà → Khu vực: thêm bộ điều khiển (FARM-FR-003)
// → Nhà: thêm camera AI (FARM-FR-004), để sau bước nhập địa chỉ camera IP → danh sách nhà đếm thêm 2 thiết bị.
// Farm và nhà dựng qua API trên database e2e ở máy nếu chưa có (bản trên Atlas không dùng cho test);
// nhãn nhập tay vì máy ảo không quét được QR; thiết bị không có thật nên dừng ở bước "Đã đăng ký" của tiến trình (FARM-FR-012).
// Xong test thì gỡ hai thiết bị vừa lắp. Tên file xếp sau hai spec kia (Playwright chạy theo tên file)
const PLACE = { farmName: 'Trại yến Phước hậu', houseName: 'Chính', zoneName: 'Tầng 1' }
const RUN_ID = Date.now().toString(36)

let device: AndroidDevice
let controller: StockedDevice
let camera: StockedDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`flow1-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const FARM_CARD = new RegExp(`^${escapeRegExp(PLACE.farmName)}, `)
const HOUSE_CARD = new RegExp(`^${escapeRegExp(PLACE.houseName)}, `)
// Thẻ nhà: "Chính, 1 khu vực · 0/2 thiết bị online, …" — đọc tổng số thiết bị
const HOUSE_DEVICES = new RegExp(`^${escapeRegExp(PLACE.houseName)}, \\d+ khu vực · \\d+/(\\d+) thiết bị online`)

async function readHouseDeviceTotal(): Promise<number> {
  const card = await device.waitFor(HOUSE_DEVICES, { timeout: 30_000 })
  return Number(HOUSE_DEVICES.exec(card.description || card.text)?.[1])
}

// Bảng thêm thiết bị mở ở bước quét: chuyển sang nhập tay, gõ hai mã trên nhãn rồi đăng ký
// Câu đầu bước địa chỉ camera IP của bảng thêm thiết bị (FARM-FR-004b)
const CAMERA_SOURCE_HINT = /^Nhập địa chỉ camera IP ở cửa nhà yến/

// expected: nhãn của bước sau khi đăng ký; mặc định câu báo đã đăng ký (camera thì sang bước địa chỉ camera trước)
async function registerByTypedLabel(stocked: StockedDevice, place: string, expected?: Label): Promise<void> {
  // Bảng vừa mở còn trượt lên: chạm lúc đó rơi vào nền mờ phía sau và đóng bảng, nên chờ bảng đứng yên rồi mới chạm;
  // chạm không ăn (link còn đó, chưa có ô nhập) thì chạm lại
  await device.waitFor('Nhập tay mã trên nhãn')
  await new Promise(resolve => setTimeout(resolve, 2_000))
  for (let attempt = 0; attempt < 3 && !(await device.isVisible('Mã thiết bị')); attempt += 1) {
    if (await device.isVisible('Nhập tay mã trên nhãn')) await device.tap('Nhập tay mã trên nhãn')
    await new Promise(resolve => setTimeout(resolve, 1_500))
  }
  await device.typeInto('Mã thiết bị', stocked.deviceId)
  await device.typeInto('Mã kích hoạt', stocked.activationKey)
  // Bàn phím ảo che nút đăng ký nên ẩn trước khi bấm
  await device.hideKeyboard()
  await device.tap('Đăng ký thiết bị')
  await device.waitFor(expected ?? `Đã đăng ký ${stocked.deviceId} vào ${place}`, { timeout: 30_000 })
}

// Tiến trình setup (FARM-FR-012) trong bảng thêm thiết bị; nút Xong ghim ở đáy bảng, sát mép dưới màn (màn này không có thanh tab)
// nên bấm thẳng, không qua scrollTo
async function expectSetupProgress(): Promise<void> {
  // Tiến trình setup: đã đăng ký xong, thiết bị chưa gửi tín hiệu nào
  await device.waitFor('Đã đăng ký')
  await device.waitFor('Đã kết nối')
}

test.describe('Flow 1: lắp thiết bị vào nhà Chính của Trại yến Phước hậu trên Pixel_9', () => {
  test.beforeAll(async () => {
    await ensureFarmHouse(await signInAsOwner(), PLACE)
    ;({ controller, camera } = await stockDevices(RUN_ID))
    device = await connectAndroidDevice(AVD_NAME)
    await device.launchExpoApp(EXPO_GO_PACKAGE, APP_URL)
    // Lần đầu Metro dựng bundle Android; phiên cũ còn đăng nhập thì đăng xuất trước
    const firstScreen = await device.waitForAny(['Email', 'Tài khoản'], 240_000)
    if (firstScreen === 'Tài khoản') await signOut(device)
  })

  // Test hỏng giữa chừng vẫn gỡ thiết bị đã lắp, để nhà Chính về như cũ
  test.afterAll(async () => {
    if (!controller || !camera) return
    await decommissionDevices(await signInAsOwner(), { controller: controller.deviceId, camera: camera.deviceId })
  })

  test('Farm Owner lắp bộ điều khiển và camera AI vào nhà Chính', async () => {
    const testInfo = test.info()
    await signIn(device, 'owner')
    let deviceTotalBefore = 0

    await test.step('Trang trại → Trại yến Phước hậu → nhà Chính', async () => {
      await goToTab(device, 'Trang trại')
      await device.tap(FARM_CARD)
      deviceTotalBefore = await readHouseDeviceTotal()
      await capture(testInfo, 'house-list')
      await device.tap(HOUSE_CARD)
      await device.waitFor('Cài đặt nhà')
      await capture(testInfo, 'house')
    })

    await test.step('Cài đặt nhà → Khu vực: thêm bộ điều khiển', async () => {
      await device.tap('Cài đặt nhà')
      await device.tap('Khu vực')
      // Mục Bộ điều khiển nằm dưới các mục ngưỡng và hệ số của khu vực, thu gọn sẵn: chạm tiêu đề để mở
      await device.scrollTo(/^Bộ điều khiển, /, 12)
      await device.tap(/^Bộ điều khiển, /)
      await device.scrollTo('Thêm bộ điều khiển', 12)
      await device.tap('Thêm bộ điều khiển')
      await device.waitFor('Nhập tay mã trên nhãn')
      await capture(testInfo, 'add-controller-scan')

      await registerByTypedLabel(controller, PLACE.zoneName)
      // Controller có thêm hướng dẫn cài Wi-Fi ở chế độ AP (FARM-FR-003b)
      await expectSetupProgress()
      await capture(testInfo, 'controller-registered')
      await device.tap('Xong')
      await device.scrollTo(new RegExp(`^${escapeRegExp(controller.deviceId)}: `), 12)
      await capture(testInfo, 'zone-controllers')
    })

    await test.step('Cài đặt nhà → Nhà: thêm camera AI, để sau phần địa chỉ camera IP', async () => {
      await device.tap('Nhà')
      // Mục Camera AI cũng thu gọn sẵn
      await device.scrollTo(/^Camera AI, /, 12)
      await device.tap(/^Camera AI, /)
      await device.scrollTo('Thêm camera', 12)
      await device.tap('Thêm camera')
      await device.waitFor('Nhập tay mã trên nhãn')

      // Bước địa chỉ camera IP nằm ngay trong bảng (FARM-FR-004b), để sau vẫn đi tiếp tới tiến trình
      await registerByTypedLabel(camera, PLACE.houseName, CAMERA_SOURCE_HINT)
      await capture(testInfo, 'camera-source')
      // Nút "Để sau" nằm dưới ô địa chỉ, ở đáy bảng
      await device.scrollTo('Để sau')
      await device.tap('Để sau')
      await device.waitFor(`Đã đăng ký ${camera.deviceId} vào ${PLACE.houseName}`)
      await expectSetupProgress()
      await capture(testInfo, 'camera-registered')
      await device.tap('Xong')
      await device.scrollTo(new RegExp(`^${escapeRegExp(camera.deviceId)}: `), 12)
      await capture(testInfo, 'house-cameras')
    })

    await test.step('Danh sách nhà đếm thêm 2 thiết bị của nhà Chính', async () => {
      // Cài đặt nhà → màn nhà → danh sách nhà của farm
      await device.tap('Quay lại')
      await device.tap('Quay lại')
      await expect.poll(readHouseDeviceTotal, { timeout: 30_000 }).toBe(deviceTotalBefore + 2)
      await capture(testInfo, 'house-list-with-devices')
    })

    await test.step('Đăng xuất', async () => {
      await signOut(device)
    })
  })
})
