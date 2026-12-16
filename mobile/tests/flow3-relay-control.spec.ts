import { expect, test, type TestInfo } from '@playwright/test'
import { AndroidDevice, connectAndroidDevice } from './helpers/androidDevice'
import { APP_URL, AVD_NAME, EXPO_GO_PACKAGE } from './helpers/androidEnv'
import { goToTab, signIn, signOut } from './helpers/appSession'
import { decommissionDevices, ensureFarmHouse, registerSimulatedController, signInAsOwner } from './helpers/deviceStock'
import { startFakeController, type FakeController } from './helpers/fakeController'

// Flow 3 — điều khiển thiết bị theo cảm biến, Farm Owner trên app native (Expo Go, máy ảo Pixel_9):
// nhà Chính của Trại yến Phước hậu có một bộ điều khiển giả lập (nối broker như firmware, gửi heartbeat và số đo, trả lời lệnh).
// Màn nhà → 6 ô số đo của khu vực (ENV-FR-001) → Thiết bị chấp hành → Quạt: điều khiển tay BẬT 30 phút (ENV-FR-016),
// bộ điều khiển nhận lệnh và báo lại chế độ tay → Về AUTO (ENV-FR-018) → bộ điều khiển trả quạt về tự động.
// Quạt thay vì bơm: bật bơm còn bị chặn khi khu vực có cảnh báo mở (BR-35), là một nhánh riêng.
// Xong test thì gỡ bộ điều khiển giả để nhà Chính về như cũ
const PLACE = { farmName: 'Trại yến Phước hậu', houseName: 'Chính', zoneName: 'Tầng 1' }
const DEVICE_ID = `demo-e2e-sim-${Date.now().toString(36)}`
const FARM_CARD = /^Trại yến Phước hậu, /
const HOUSE_CARD = /^Chính, /
const ACTUATORS = /^Thiết bị chấp hành \(3\)/
const FAN_AUTO = /^Quạt, TẮT/
const FAN_MANUAL = /^Quạt, BẬT, Điều khiển tay · tự động lại lúc \d{2}:\d{2}/

let device: AndroidDevice
let controller: FakeController | undefined
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`flow3-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

test.describe('Flow 3: điều khiển tay quạt của nhà Chính trên Pixel_9', () => {
  test.beforeAll(async () => {
    const ownerToken = await signInAsOwner()
    const { zoneId } = await ensureFarmHouse(ownerToken, PLACE)
    const brokerSecret = await registerSimulatedController(ownerToken, zoneId, DEVICE_ID)
    controller = await startFakeController(DEVICE_ID, brokerSecret)
    device = await connectAndroidDevice(AVD_NAME)
    await device.launchExpoApp(EXPO_GO_PACKAGE, APP_URL)
    // Lần đầu Metro dựng bundle Android; phiên cũ còn đăng nhập thì đăng xuất trước
    const firstScreen = await device.waitForAny(['Email', 'Tài khoản'], 240_000)
    if (firstScreen === 'Tài khoản') await signOut(device)
  })

  // Test hỏng giữa chừng vẫn ngắt bộ điều khiển giả và gỡ nó khỏi nhà Chính
  test.afterAll(async () => {
    await controller?.stop()
    await decommissionDevices(await signInAsOwner(), { controller: DEVICE_ID })
  })

  test('Farm Owner xem số đo, bật quạt tay 30 phút rồi trả về tự động', async () => {
    const testInfo = test.info()
    await signIn(device, 'owner')

    await test.step('Màn nhà Chính: 6 ô số đo từ bộ điều khiển', async () => {
      await goToTab(device, 'Trang trại')
      await device.tap(FARM_CARD)
      await device.tap(HOUSE_CARD)
      // Số đo bộ điều khiển giả gửi: 28,6 °C, 84,2 %
      await device.waitFor(/^Nhiệt độ 28,6/, { timeout: 30_000 })
      await device.waitFor(/^Độ ẩm 84,2/)
      await capture(testInfo, 'house-sensors')
    })

    await test.step('Thiết bị chấp hành: bộ điều khiển online, quạt đang tự động', async () => {
      // Màn nhà không có thanh tab: khối nằm sát đáy vẫn bấm được, chỉ vuốt khi chưa thấy; mở ra thì các relay nằm dưới nên vuốt lên
      if (!(await device.isVisible(ACTUATORS))) await device.scrollTo(ACTUATORS, 8)
      await device.tap(ACTUATORS)
      await device.swipeUp()
      await device.waitFor(FAN_AUTO, { timeout: 30_000 })
      // Online thì dòng relay bấm được, không còn câu "chưa điều khiển được"
      expect(await device.isVisible(/chưa điều khiển được$/)).toBe(false)
      await capture(testInfo, 'actuators-auto')
    })

    await test.step('Quạt: điều khiển tay BẬT 30 phút, bộ điều khiển báo đã chuyển tay', async () => {
      await device.tap(FAN_AUTO)
      await device.waitFor('Điều khiển tay: Quạt')
      await capture(testInfo, 'relay-sheet')
      // Quạt đang tắt nên bảng chọn sẵn BẬT và 30 phút
      await device.tap('Gửi lệnh')
      // Bảng tự đóng khi bộ điều khiển báo đúng trạng thái
      await device.waitFor(FAN_MANUAL, { timeout: 60_000 })
      await capture(testInfo, 'fan-manual-on')
      expect(controller?.receivedCommands).toContainEqual({
        type: 'RELAY',
        payload: expect.objectContaining({ relayName: 'ventilation', state: true, durationMs: 30 * 60_000 }),
      })
    })

    await test.step('Về AUTO: hỏi xác nhận, bộ điều khiển trả quạt về tự động', async () => {
      await device.tap('Về AUTO')
      // Hộp thoại xác nhận của Android viết hoa nút
      await device.tap('TRẢ VỀ AUTO')
      await device.waitFor(FAN_AUTO, { timeout: 60_000 })
      expect(await device.isVisible(FAN_MANUAL)).toBe(false)
      await capture(testInfo, 'fan-back-auto')
      expect(controller?.receivedCommands).toContainEqual({ type: 'CLEAR_OVERRIDE', payload: { relayName: 'ventilation' } })
    })

    await test.step('Đăng xuất', async () => {
      await signOut(device)
    })
  })
})
