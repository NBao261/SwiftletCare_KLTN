import { expect, test, type TestInfo } from '@playwright/test'
import type { AndroidDevice, Label } from './helpers/androidDevice'
import { ROLE_ACCOUNTS, goToTab, openSignedInApp, signOut } from './helpers/appSession'
import { readList, readRecord, request, signInAs, signInAsOwner } from './helpers/deviceStock'

// Flow 7 — các việc có ghi dữ liệu của Farm Technician trên app native (Expo Go, máy ảo Pixel_9), dữ liệu của seed:demo (kỹ thuật viên
// được giao nhà A, B, C của Trại yến Demo A2). Mỗi việc làm trên app rồi đọc lại qua API để chắc backend lưu đúng nghiệp vụ: kênh thông
// báo theo mức (ALERT-FR-005), trả lời kiểm tra tại chỗ (EXPERT-FR-021), checklist phiếu bảo trì (OPS-FR-007), lần thu chờ chủ trại xác
// nhận (HARVEST-FR-005, 006), chấm ngày (BR-31), nhận máy và báo thiếu ở kế hoạch lắp đặt (FARM-FR-019, 020), thêm và gỡ camera ở nhà
// được giao (SF-01, G-34). Điều khiển relay và khởi động lại cần bộ điều khiển trực tuyến qua MQTT nên không nằm ở đây (flow3).
// seed:demo dựng lại farm demo ở lần chạy sau
const RUN_ID = Date.now().toString(36)
const DEMO_FARM = 'Trại yến Demo A2'
const HOUSE_LIST = 'Lọc nhà theo tình trạng'
const HOUSE_TABS = 'Chọn phần của màn nhà'
const WORK_TAB = /^Việc(, \d+)?$/
const HISTORY_TAB = /^Lịch sử(, \d+)?$/
const PREVENTIVE_WORK_ORDER = /^Đến hạn béc phun · A · Nhà điều khiển, /
const NOISE_ALERT = /^Trung bình, Tiếng ồn bất thường, /
// Dòng kế hoạch đang mở ở tab Việc của nhà: trạng thái và số máy đã nhận (kế hoạch đã đóng mới ghi "Kế hoạch lắp đặt: …")
const INSTALLATION_ROW = /^Đã cấp thiết bị · đã nhận 0\/2 thiết bị/
// Câu đầu bước địa chỉ camera IP của bảng thêm thiết bị (FARM-FR-004b)
const CAMERA_SOURCE_HINT = /^Nhập địa chỉ camera IP ở cửa nhà yến/

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`flow7-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

// Chạy một bước tìm trên màn; không thấy thì chụp màn đang hiện rồi báo lỗi
async function orCapture<Result>(name: string, find: () => Promise<Result>): Promise<Result> {
  try {
    return await find()
  } catch (error) {
    await capture(test.info(), name)
    throw error
  }
}

async function open(label: Label, expected: Label): Promise<void> {
  await device.tap(label)
  await orCapture('open-failed', () => device.waitFor(expected, { timeout: 30_000 }))
}

// Nút có nhiều bản trên màn (mỗi dòng một nút): bấm bản cuối cùng trong cây giao diện
async function tapLast(label: string): Promise<void> {
  await device.waitFor(label)
  const node = (await device.nodes()).filter(item => item.clickable && (item.text === label || item.description === label)).at(-1)
  if (!node) throw new Error(`Không thấy nút "${label}"`)
  await device.tapPoint((node.left + node.right) / 2, (node.top + node.bottom) / 2)
}

// Hàng lựa chọn cuộn ngang: vuốt hàng sang trái tới khi thấy lựa chọn cần chạm
async function swipeRowUntil(rowLabel: string, option: string): Promise<void> {
  for (let attempt = 0; attempt < 5 && !(await device.isVisible(option)); attempt += 1) {
    const row = await device.waitFor(rowLabel)
    const middle = String(Math.round((row.top + row.bottom) / 2))
    await device.adb('shell', 'input', 'swipe', String(row.right - 60), middle, String(row.left + 60), middle, '400')
    await new Promise(resolve => setTimeout(resolve, 800))
  }
  await orCapture('option-missing', () => device.waitFor(option))
}

// Danh sách nhà: tab Nhà yến nhớ màn con mở gần nhất nên lùi về gốc của tab
async function openHouse(houseName: string, tab: Label): Promise<void> {
  await goToTab(device, 'Nhà yến')
  for (let attempt = 0; attempt < 4 && !(await device.isVisible(HOUSE_LIST)); attempt += 1) {
    if (await device.isVisible('Quay lại')) await device.tap('Quay lại')
    await new Promise(resolve => setTimeout(resolve, 800))
  }
  const card = new RegExp(`^${houseName}, `)
  await device.reveal(card)
  await open(card, HOUSE_TABS)
  await device.tap(tab)
}

interface NamedRecord {
  _id: string
  name: string
}

async function findByName(token: string, path: string, name: string): Promise<NamedRecord> {
  const record = readList<NamedRecord>(await request('GET', path, token)).find(item => item.name === name)
  if (!record) throw new Error(`Không thấy "${name}" ở ${path}`)
  return record
}

async function findDemoHouse(token: string, houseName: string): Promise<{ farmId: string; houseId: string; zoneId: string }> {
  const farm = await findByName(token, '/farms', DEMO_FARM)
  const house = await findByName(token, `/farms/${farm._id}/houses`, houseName)
  const zones = readList<NamedRecord>(await request('GET', `/farms/houses/${house._id}/zones`, token))
  return { farmId: farm._id, houseId: house._id, zoneId: zones[0]._id }
}

interface HarvestRecord {
  _id: string
  status: string
  nest_count: number
  zone_id: string | { _id: string }
}

async function listZoneHarvests(token: string, farmId: string, zoneId: string): Promise<HarvestRecord[]> {
  const batches = readList<HarvestRecord>(await request('GET', `/harvests?farmId=${farmId}&limit=100`, token))
  return batches.filter(batch => (typeof batch.zone_id === 'string' ? batch.zone_id : batch.zone_id._id) === zoneId)
}

// 0 giờ của một ngày theo giờ Việt Nam, cùng quy ước với app; daysAgo = 0 là hôm nay
function vietnamDate(daysAgo: number): string {
  return new Date(Date.now() + 7 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10)
}

test.describe('Flow 7: việc có ghi dữ liệu của Farm Technician', () => {
  test.beforeAll(async () => {
    device = await openSignedInApp('technician')
  })

  test.afterAll(async () => {
    if (device) await signOut(device)
  })

  test('Cài đặt thông báo: tắt push của mức Thấp rồi bật lại, lưu ngay (ALERT-FR-005)', async () => {
    const testInfo = test.info()
    const token = await signInAs(ROLE_ACCOUNTS.technician)
    const readLowPush = async () => {
      const user = readRecord(await request('GET', '/auth/me', token))
      const preferences = (user.notification_preferences ?? {}) as {
        push?: boolean
        by_severity?: Record<string, { push?: boolean } | null>
      }
      return preferences.by_severity?.LOW?.push ?? preferences.push ?? true
    }
    const before = await readLowPush()

    await goToTab(device, 'Cảnh báo')
    await open('Cài đặt thông báo', 'Kênh theo mức cảnh báo')
    await device.reveal('Thấp, Push')
    await device.tap('Thấp, Push')
    await expect.poll(readLowPush, { timeout: 20_000 }).toBe(!before)
    await capture(testInfo, 'notification-low-push')
    await device.tap('Thấp, Push')
    await expect.poll(readLowPush, { timeout: 20_000 }).toBe(before)
    await device.tap('Quay lại')
    await device.waitFor('Trạng thái cảnh báo')
  })

  test('Kiểm tra tại chỗ: chọn điều quan sát, gửi, chi tiết cảnh báo hiện câu trả lời (EXPERT-FR-021)', async () => {
    const testInfo = test.info()
    const token = await signInAs(ROLE_ACCOUNTS.technician)
    const alerts = readList<{ _id: string; type: string }>(await request('GET', '/alerts?limit=100', token))
    const noise = alerts.find(alert => alert.type === 'NOISE_ANOMALY')
    if (!noise) throw new Error('seed:demo không có cảnh báo Tiếng ồn bất thường cho kỹ thuật viên')
    const readObservation = async () => {
      const alert = readRecord(await request('GET', `/alerts/${noise._id}`, token))
      const checks = (alert.onsite_checks ?? []) as { observation?: string; note?: string }[]
      return checks[0]?.observation ?? null
    }
    expect(await readObservation()).toBeNull()

    await goToTab(device, 'Cảnh báo')
    await device.waitFor('Trạng thái cảnh báo')
    await device.reveal(NOISE_ALERT)
    await open(NOISE_ALERT, 'Chi tiết cảnh báo')
    await device.waitFor('Quan sát: Chờ kỹ thuật viên trả lời')
    await open('Trả lời kiểm tra tại chỗ', 'Bạn thấy gì ở nhà yến?')
    await device.tap('Gửi quan sát')
    // Chưa chọn điều quan sát: nút gửi khoá, chưa gửi
    await new Promise(resolve => setTimeout(resolve, 1_500))
    expect(await readObservation()).toBeNull()
    // Sáu điều quan sát nằm trên một hàng cuộn ngang: "Không có gì lạ" là điều thứ năm, vuốt hàng sang trái mới thấy
    await swipeRowUntil('Điều quan sát được', 'Không có gì lạ')
    await device.tap('Không có gì lạ')
    await device.typeInto('Ghi chú kiểm tra tại chỗ', `Khong thay gi la (e2e ${RUN_ID})`)
    await device.hideKeyboard()
    await capture(testInfo, 'onsite-sheet')
    await device.scrollTo('Gửi quan sát')
    await device.tap('Gửi quan sát')
    await expect.poll(readObservation, { timeout: 30_000 }).toBe('NOTHING_UNUSUAL')
    await orCapture('onsite-answer-missing', () => device.waitFor(/^Quan sát: Không có gì lạ/, { timeout: 30_000 }))
    expect(await device.isVisible('Trả lời kiểm tra tại chỗ'), 'Đã trả lời mà nút trả lời vẫn còn').toBe(false)
    await capture(testInfo, 'onsite-answered')
    await device.tap('Quay lại')
    await device.waitFor('Trạng thái cảnh báo')
  })

  test('Phiếu bảo trì: bắt đầu làm, ghi một mục checklist Đạt; chưa đủ mục thì chưa báo xong được (OPS-FR-007)', async () => {
    const testInfo = test.info()
    const token = await signInAs(ROLE_ACCOUNTS.technician)
    const workOrders = readList<{ _id: string; title: string }>(await request('GET', '/work-orders?limit=100', token))
    const preventive = workOrders.find(workOrder => workOrder.title.startsWith('Đến hạn béc phun'))
    if (!preventive) throw new Error('seed:demo không có phiếu bảo trì béc phun')
    const readWorkOrder = async () => {
      const record = readRecord(await request('GET', `/work-orders/${preventive._id}`, token))
      return record as { status: string; checklist?: { item: string; result?: string | null }[] }
    }

    await goToTab(device, 'Công việc')
    await device.tap('Phiếu công việc')
    await device.reveal(PREVENTIVE_WORK_ORDER)
    await open(PREVENTIVE_WORK_ORDER, 'Chi tiết phiếu công việc')
    await device.tap('Bắt đầu làm')
    await expect.poll(async () => (await readWorkOrder()).status, { timeout: 30_000 }).toBe('IN_PROGRESS')
    await orCapture('checklist-item-missing', () => device.reveal(/^Tháo và ngâm béc phun, /))
    await open(/^Tháo và ngâm béc phun, /, 'Kết quả kiểm tra')
    await device.tap('Đạt')
    await device.typeInto('Ghi chú mục checklist', 'Da ngam va thong bec')
    await device.hideKeyboard()
    await capture(testInfo, 'checklist-item')
    // Nút Lưu nằm trọn trên màn: chạm thẳng, không vuốt qua ô ghi chú; bảng không đóng thì chụp lại để thấy câu báo lỗi
    await device.tap('Lưu')
    await orCapture('checklist-save-failed', () => device.waitForGone('Ghi mục checklist', 30_000))
    await expect
      .poll(async () => (await readWorkOrder()).checklist?.find(item => item.item === 'Tháo và ngâm béc phun')?.result, {
        timeout: 30_000,
      })
      .toBe('OK')
    await device.waitFor(/^Tháo và ngâm béc phun, Đạt/, { timeout: 20_000 })
    // Còn một mục chưa ghi: nút báo xong nói rõ còn thiếu và không bấm được
    const doneButton = await device.waitFor(/^Ghi đủ checklist để báo xong \(1\/2\)$/)
    await device.tapPoint((doneButton.left + doneButton.right) / 2, (doneButton.top + doneButton.bottom) / 2)
    await new Promise(resolve => setTimeout(resolve, 1_500))
    expect((await readWorkOrder()).status).toBe('IN_PROGRESS')
    await capture(testInfo, 'checklist-progress')
    await device.tap('Quay lại')
  })

  test('Thu hoạch: lần thu kỹ thuật viên ghi chờ chủ trại xác nhận, sửa và xoá được; lần đã xác nhận chỉ xem (HARVEST-FR-005, 006)', async () => {
    const testInfo = test.info()
    const ownerToken = await signInAsOwner()
    const technicianToken = await signInAs(ROLE_ACCOUNTS.technician)
    const { farmId, zoneId } = await findDemoHouse(ownerToken, 'C · Nhà đánh giá ngày')
    // Lần thu chủ trại ghi hôm qua: xác nhận ngay (BR-43)
    await request('POST', '/harvests', ownerToken, {
      zone_id: zoneId,
      harvest_date: `${vietnamDate(1)}T00:00:00+07:00`,
      nest_count: 13,
      weight_grams: 104,
      nest_type: 'RAW',
    })
    const technicianRuns = async () =>
      (await listZoneHarvests(technicianToken, farmId, zoneId)).filter(batch => batch.status === 'DRAFT')

    await openHouse('C · Nhà đánh giá ngày', HISTORY_TAB)
    await device.reveal(/^Sản lượng tháng \d+: /)
    await open(/^Sản lượng tháng \d+: /, 'Ghi lần thu')

    await test.step('Lần thu chủ trại đã xác nhận: chỉ xem, không sửa hay xoá', async () => {
      await device.reveal(/Yến trắng, 13 tổ, /)
      await open(/Yến trắng, 13 tổ, /, /^Lần thu ngày /)
      await capture(testInfo, 'harvest-confirmed')
      expect(await device.isVisible('Xoá lần thu'), 'Kỹ thuật viên không xoá được lần thu đã xác nhận').toBe(false)
      expect(await device.isVisible('Cập nhật'), 'Kỹ thuật viên không sửa được lần thu đã xác nhận').toBe(false)
      await device.back()
      await device.waitFor('Ghi lần thu')
    })

    await test.step('Ghi lần thu: chờ chủ trại xác nhận (DRAFT)', async () => {
      await device.reveal('Ghi lần thu')
      await open('Ghi lần thu', 'Yến trắng, Số tổ')
      await device.typeInto('Yến trắng, Số tổ', '7')
      await device.typeInto('Yến trắng, Trọng lượng (g)', '56')
      await device.hideKeyboard()
      await capture(testInfo, 'harvest-form')
      await device.scrollTo('Tạo mới')
      await device.tap('Tạo mới')
      await expect.poll(async () => (await technicianRuns()).map(batch => batch.nest_count), { timeout: 30_000 }).toEqual([7])
      await orCapture('draft-row-missing', () => device.reveal(/Yến trắng, 7 tổ, .*Chờ xác nhận/))
      await capture(testInfo, 'harvest-draft')
    })

    await test.step('Sửa lần thu của mình', async () => {
      await open(/Yến trắng, 7 tổ, .*Chờ xác nhận/, 'Sửa lần thu')
      await device.typeInto('Yến trắng, Số tổ', '9')
      await device.hideKeyboard()
      await device.scrollTo('Cập nhật')
      await device.tap('Cập nhật')
      await expect.poll(async () => (await technicianRuns()).map(batch => batch.nest_count), { timeout: 30_000 }).toEqual([9])
      await orCapture('edited-row-missing', () => device.reveal(/Yến trắng, 9 tổ, .*Chờ xác nhận/))
    })

    await test.step('Xoá lần thu của mình', async () => {
      await open(/Yến trắng, 9 tổ, .*Chờ xác nhận/, 'Sửa lần thu')
      await device.scrollTo('Xoá lần thu')
      await device.tap('Xoá lần thu')
      await device.tap('XOÁ')
      await expect.poll(async () => (await technicianRuns()).length, { timeout: 30_000 }).toBe(0)
      await device.waitForGone(/Yến trắng, 9 tổ, /)
    })
    await device.tap('Quay lại')
  })

  test('Chấm ngày: chưa chọn mức thì chưa lưu, chọn mức kèm ghi chú thì ngày rời danh sách chờ (BR-31)', async () => {
    const testInfo = test.info()
    const technicianToken = await signInAs(ROLE_ACCOUNTS.technician)
    const { houseId } = await findDemoHouse(technicianToken, 'C · Nhà đánh giá ngày')
    const countPending = async () =>
      readList(await request('GET', `/health-reports/days?houseId=${houseId}&myRatingState=PENDING&limit=50`, technicianToken))
        .length
    const pendingBefore = await countPending()
    expect(pendingBefore).toBeGreaterThan(0)

    await openHouse('C · Nhà đánh giá ngày', HISTORY_TAB)
    await open('Đánh giá ngày', 'Quan sát tại nhà yến')
    // Trạng thái của hệ thống hiện trước khi chấm
    await device.waitFor('Trạng thái của hệ thống')
    await device.scrollTo('Lưu đánh giá')
    await device.tap('Lưu đánh giá')
    await device.waitFor('Chọn một mức trước khi lưu')
    await device.tap('Tốt: Không thấy gì bất thường')
    await device.typeInto('Ghi chú (không bắt buộc)', `Chim ve deu (e2e ${RUN_ID})`)
    await device.hideKeyboard()
    await capture(testInfo, 'day-rating')
    await device.scrollTo('Lưu đánh giá')
    await device.tap('Lưu đánh giá')
    await expect.poll(countPending, { timeout: 30_000 }).toBe(pendingBefore - 1)
    await capture(testInfo, 'day-rated')
    await device.tap('Quay lại')
  })

  test('Lắp đặt: nhận một camera bằng nút Đã nhận thì có phiếu lắp đặt, báo thiếu camera còn lại (FARM-FR-019, 020)', async () => {
    const testInfo = test.info()
    const ownerToken = await signInAsOwner()
    const technicianToken = await signInAs(ROLE_ACCOUNTS.technician)
    const adminToken = await signInAs('admin@swiftletcare.dev')
    const { houseId } = await findDemoHouse(ownerToken, 'A · Nhà điều khiển')
    // Chủ trại lập và gửi kế hoạch hai camera cho nhà A, Quản trị viên cấp hai máy từ kho
    const created = readRecord(
      await request('POST', '/installation-plans', ownerToken, { house_id: houseId, zones: [], cameras: 2 }),
    )
    const planId = String(created._id)
    await request('POST', `/installation-plans/${planId}/submit`, ownerToken)
    const readPlan = async () =>
      readRecord(await request('GET', `/installation-plans/${planId}`, technicianToken)) as {
        status: string
        devices: { index: number; state: string; work_order?: { _id: string } | null }[]
      }
    const items = []
    for (const line of (await readPlan()).devices) {
      const deviceId = `demo-e2e-tech-cam-${line.index}-${RUN_ID}`
      await request('POST', '/admin/provisioned-devices', adminToken, { device_id: deviceId, kind: 'CAMERA' })
      // Tạo vào kho chỉ trả mã và khoá, không có _id: tra lại trong kho theo mã thiết bị
      const [stock] = readList<{ _id: string }>(
        await request('GET', `/admin/provisioned-devices?deviceId=${encodeURIComponent(deviceId)}`, adminToken),
      )
      items.push({ index: line.index, provisioned_device_id: stock._id })
    }
    await request('POST', `/installation-plans/${planId}/allocate`, adminToken, { items })
    expect((await readPlan()).status).toBe('ALLOCATED')

    await openHouse('A · Nhà điều khiển', WORK_TAB)
    await orCapture('installation-row-missing', () => device.reveal(INSTALLATION_ROW))
    await open(INSTALLATION_ROW, /^Thiết bị \(2\)$/)
    await capture(testInfo, 'installation-allocated')

    await test.step('Đã nhận: hỏi lại mã máy rồi tạo phiếu lắp đặt', async () => {
      await device.reveal('Đã nhận')
      await device.tap('Đã nhận')
      await device.waitFor(/^Mã trên nhãn của thiết bị bạn đang cầm có đúng là demo-e2e-tech-cam-/)
      await device.tap('ĐÃ NHẬN')
      await expect
        .poll(async () => (await readPlan()).devices.filter(line => line.work_order).length, { timeout: 30_000 })
        .toBe(1)
      await orCapture('installation-work-order-missing', () => device.reveal(/^Phiếu lắp đặt · /))
      await capture(testInfo, 'installation-received')
    })

    await test.step('Báo thiếu camera còn lại: dòng chuyển sang chờ thiết bị thay', async () => {
      await tapLast('Báo thiếu hay hỏng')
      await device.waitFor('Vấn đề')
      await device.tap('Không có trong hàng nhận')
      await device.scrollTo('Gửi báo cáo')
      await capture(testInfo, 'installation-report')
      await device.tap('Gửi báo cáo')
      await expect
        .poll(async () => (await readPlan()).devices.map(line => line.state).sort(), { timeout: 30_000 })
        .toEqual(['RECEIVED', 'REPLACEMENT_REQUESTED'])
      await capture(testInfo, 'installation-reported')
    })
    await device.tap('Quay lại')
  })

  test('Thiết bị: thêm camera vào nhà được giao bằng mã trên nhãn, rồi gỡ kèm lý do (SF-01, FARM-FR-004, 008)', async () => {
    const testInfo = test.info()
    const adminToken = await signInAs('admin@swiftletcare.dev')
    const technicianToken = await signInAs(ROLE_ACCOUNTS.technician)
    const { houseId } = await findDemoHouse(technicianToken, 'B · Nhà đếm chim')
    const deviceId = `demo-e2e-tech-cam-${RUN_ID}`
    const stocked = readRecord(
      await request('POST', '/admin/provisioned-devices', adminToken, { device_id: deviceId, kind: 'CAMERA' }),
    )
    if (typeof stocked.secret_key !== 'string') throw new Error(`Kho không trả mã kích hoạt của ${deviceId}`)
    const findCamera = async () =>
      readList<{ device_id: string; house_id: string | { _id: string }; status: string }>(
        await request('GET', `/devices/camera-nodes?houseId=${houseId}&limit=100`, technicianToken),
      ).find(camera => camera.device_id === deviceId)

    await openHouse('B · Nhà đếm chim', WORK_TAB)
    await open('Thiết bị và tham số', /^Camera AI, /)
    await device.tap(/^Camera AI, /)

    await test.step('Thêm camera: nhập tay mã trên nhãn, để sau bước địa chỉ camera', async () => {
      await device.reveal('Thêm camera')
      await open('Thêm camera', 'Nhập tay mã trên nhãn')
      // Bảng vừa mở còn trượt lên: chờ bảng đứng yên rồi mới chạm; chạm không ăn thì chạm lại
      await new Promise(resolve => setTimeout(resolve, 2_000))
      for (let attempt = 0; attempt < 3 && !(await device.isVisible('Mã thiết bị')); attempt += 1) {
        if (await device.isVisible('Nhập tay mã trên nhãn')) await device.tap('Nhập tay mã trên nhãn')
        await new Promise(resolve => setTimeout(resolve, 1_500))
      }
      await device.typeInto('Mã thiết bị', deviceId)
      await device.typeInto('Mã kích hoạt', String(stocked.secret_key))
      await device.hideKeyboard()
      await device.tap('Đăng ký thiết bị')
      await orCapture('camera-source-missing', () => device.waitFor(CAMERA_SOURCE_HINT, { timeout: 30_000 }))
      await expect.poll(async () => (await findCamera())?.status, { timeout: 30_000 }).toBe('PENDING')
      await device.scrollTo('Để sau')
      await device.tap('Để sau')
      await device.waitFor(`Đã đăng ký ${deviceId} vào B · Nhà đếm chim`, { timeout: 30_000 })
      await capture(testInfo, 'camera-registered')
      await device.tap('Xong')
    })

    await test.step('Gỡ camera vừa thêm: lý do bắt buộc, hỏi lại rồi gỡ', async () => {
      await orCapture('camera-row-missing', () => device.reveal(new RegExp(`^${deviceId}: `)))
      await device.tap(new RegExp(`^${deviceId}: `))
      await open(/^Gỡ thiết bị, /, 'Lý do')
      await device.typeInto('Lý do', `Lap thu e2e ${RUN_ID}`)
      await device.hideKeyboard()
      await capture(testInfo, 'camera-remove')
      await device.scrollTo('Gỡ thiết bị')
      await device.tap('Gỡ thiết bị')
      await device.tap('GỠ')
      await expect.poll(async () => (await findCamera())?.status ?? 'REMOVED', { timeout: 30_000 }).not.toBe('PENDING')
      await device.waitForGone(new RegExp(`^${deviceId}: `))
      await capture(testInfo, 'camera-removed')
    })
    await device.tap('Quay lại')
  })
})
