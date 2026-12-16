import { expect, test, type TestInfo } from '@playwright/test'
import type { AndroidDevice, Label } from './helpers/androidDevice'
import { ROLE_ACCOUNTS, goToFarmList, goToTab, openSignedInApp, signOut } from './helpers/appSession'
import {
  decommissionDevices,
  readList,
  registerSimulatedController,
  request,
  signInAs,
  signInAsOwner,
} from './helpers/deviceStock'
import { startFakeController, type FakeController } from './helpers/fakeController'

// Flow 6 — các việc có ghi dữ liệu của Farm Owner trên app native (Expo Go, máy ảo Pixel_9), dữ liệu của seed:demo. Mỗi việc làm trên
// app rồi đọc lại qua API để chắc backend lưu đúng nghiệp vụ: thu hoạch (HARVEST-FR-001…006), chấm điểm ngày (BR-31), khuyến nghị → phiếu
// (EXPERT-FR-017), kế hoạch bảo trì (OPS-FR-005), kế hoạch lắp đặt (FARM-FR-016…018), nhà và khu vực (FARM-FR-002), và quyền của chủ
// trại khi farm chưa có chuyên gia (BR-22). seed:demo dựng lại farm demo ở lần chạy sau
const RUN_ID = Date.now().toString(36)
const DEMO_FARM = 'Trại yến Demo A2'
const FARM_CARD = /^Trại yến Demo A2, /
const HOUSE_B = 'B · Nhà đếm chim'
const HOUSE_C = 'C · Nhà đánh giá ngày'
const HOUSE_D = 'D · Nhà phụ'
const HOUSE_FILTER = /^Nhà đang xem: /

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`flow6-${String(shotNumber).padStart(2, '0')}-${name}`)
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

// Nút của bảng đang mở trùng chữ với nút của màn phía sau: bấm phần tử khớp cuối cùng trong cây giao diện
async function tapTopmost(label: string): Promise<void> {
  await device.waitFor(label)
  const node = (await device.nodes()).filter(item => item.clickable && (item.text === label || item.description === label)).at(-1)
  if (!node) throw new Error(`Không thấy nút "${label}"`)
  await device.tapPoint((node.left + node.right) / 2, (node.top + node.bottom) / 2)
}

interface NamedRecord {
  _id: string
  name: string
}

interface HarvestRecord {
  _id: string
  house_id: string
  status: string
  nest_count: number
  weight_grams: number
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

async function listZoneHarvests(token: string, farmId: string, zoneId: string): Promise<HarvestRecord[]> {
  const batches = readList<HarvestRecord & { zone_id: string | { _id: string } }>(
    await request('GET', `/harvests?farmId=${farmId}&limit=100`, token),
  )
  return batches.filter(batch => (typeof batch.zone_id === 'string' ? batch.zone_id : batch.zone_id._id) === zoneId)
}

test.describe('Flow 6: việc có ghi dữ liệu của Farm Owner', () => {
  test.beforeAll(async () => {
    device = await openSignedInApp('owner')
  })

  test.afterAll(async () => {
    if (device) await signOut(device)
  })

  // Màn Thu hoạch mở từ Trang chủ, lọc sẵn farm demo và nhà cần xem
  async function openHarvests(houseName: string): Promise<void> {
    await goToFarmList(device)
    await open(FARM_CARD, 'Thêm nhà yến')
    await goToTab(device, 'Trang chủ')
    await device.scrollTo(/^Thu hoạch: /)
    await open(/^Thu hoạch: /, 'Các lần thu')
    if (!(await device.isVisible(/^Trang trại đang xem: Trại yến Demo A2/))) {
      await device.tap(/^Trang trại đang xem: /)
      await device.tap(DEMO_FARM)
    }
    await device.tap(HOUSE_FILTER)
    await open(houseName, `Nhà đang xem: ${houseName}, bấm để đổi`)
  }

  test('Thu hoạch: ghi, xem người ghi, sửa, xem tất cả nhà, chia sẻ CSV, xoá', async () => {
    const testInfo = test.info()
    const token = await signInAsOwner()
    const { farmId, zoneId } = await findDemoHouse(token, HOUSE_D)
    expect(await listZoneHarvests(token, farmId, zoneId)).toHaveLength(0)
    await openHarvests(HOUSE_D)

    await test.step('Chỉ nhập số tổ, thiếu số gram: chưa lưu được', async () => {
      await open('Ghi lần thu', 'Yến trắng, Số tổ')
      await device.typeInto('Yến trắng, Số tổ', '12')
      await device.hideKeyboard()
      await device.scrollTo('Tạo mới')
      await device.tap('Tạo mới')
      await device.waitFor('Huỷ')
      expect(await listZoneHarvests(token, farmId, zoneId)).toHaveLength(0)
    })

    await test.step('Nhập đủ: lần thu của chủ trại được xác nhận ngay (BR-43)', async () => {
      await device.typeInto('Yến trắng, Trọng lượng (g)', '96')
      await device.hideKeyboard()
      await capture(testInfo, 'harvest-form')
      await device.scrollTo('Tạo mới')
      await device.tap('Tạo mới')
      await device.waitFor(/^\d{2}\/\d{2}\/\d{4}, Yến trắng, 12 tổ, /, { timeout: 30_000 })
      const [batch] = await listZoneHarvests(token, farmId, zoneId)
      expect(batch).toMatchObject({ status: 'CONFIRMED', nest_count: 12, weight_grams: 96 })
      await capture(testInfo, 'harvest-recorded')
    })

    await test.step('Mở lại: người ghi, môi trường và đàn chim trước thu; sửa số tổ', async () => {
      await device.tap(/^\d{2}\/\d{2}\/\d{4}, Yến trắng, 12 tổ, /)
      await device.waitFor('Sửa lần thu')
      await device.typeInto('Yến trắng, Số tổ', '15')
      await device.hideKeyboard()
      // Tiêu đề nhóm viết in hoa trên màn (textTransform), Android đọc ra chữ hoa
      await device.scrollTo(/^Môi trường trung bình 7 ngày trước thu hoạch$/iu)
      await device.scrollTo(/^Đàn chim trung bình 30 ngày$/iu)
      await device.waitFor(/Demo Farm Owner/)
      await capture(testInfo, 'harvest-snapshot')
      await device.scrollTo('Cập nhật')
      await device.tap('Cập nhật')
      await device.waitFor(/^\d{2}\/\d{2}\/\d{4}, Yến trắng, 15 tổ, /, { timeout: 30_000 })
      const batches = await listZoneHarvests(token, farmId, zoneId)
      expect(batches).toHaveLength(1)
      expect(batches[0].nest_count).toBe(15)
    })

    await test.step('Tất cả nhà: dòng kèm tên nhà, chọn một nhà mới ghi được', async () => {
      await device.tap(HOUSE_FILTER)
      await open('Tất cả nhà', 'Chọn một nhà ở hàng lọc để ghi lần thu')
      await device.scrollTo(/Yến trắng, 15 tổ, .*D · Nhà phụ/)
      await capture(testInfo, 'harvest-all-houses')
    })

    await test.step('Chia sẻ CSV mở bảng chia sẻ của điện thoại', async () => {
      await device.scrollTo('Chia sẻ CSV')
      await device.tap('Chia sẻ CSV')
      await expect.poll(() => device.focusedWindow(), { timeout: 20_000 }).toMatch(/Chooser|intentresolver|ResolverActivity/i)
      await capture(testInfo, 'harvest-share-csv')
      await device.back()
      await device.waitFor('Các lần thu')
    })

    await test.step('Xoá lần thu', async () => {
      await device.tap(/Yến trắng, 15 tổ, /)
      await device.waitFor('Sửa lần thu')
      await device.scrollTo('Xoá lần thu')
      await device.tap('Xoá lần thu')
      await device.tap('XOÁ')
      await device.waitForGone(/Yến trắng, 15 tổ, /)
      expect(await listZoneHarvests(token, farmId, zoneId)).toHaveLength(0)
    })
  })

  test('Thu hoạch: lần thu kỹ thuật viên ghi chờ chủ trại xác nhận (HARVEST-FR-006)', async () => {
    const testInfo = test.info()
    const token = await signInAsOwner()
    const { farmId, zoneId } = await findDemoHouse(token, HOUSE_C)
    const technicianToken = await signInAs(ROLE_ACCOUNTS.technician)
    // Cùng quy ước với app: 0 giờ ngày thu theo giờ Việt Nam
    const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
    await request('POST', '/harvests', technicianToken, {
      zone_id: zoneId,
      harvest_date: `${today}T00:00:00+07:00`,
      nest_count: 8,
      weight_grams: 64,
      nest_type: 'RAW',
    })
    expect((await listZoneHarvests(token, farmId, zoneId))[0].status).toBe('DRAFT')

    await openHarvests(HOUSE_C)
    // Dòng nháp có thể nằm dưới các khối đầu trang: cuộn tới trước khi mở
    await orCapture('draft-row-missing', () => device.scrollTo(/Yến trắng, 8 tổ, .*Chờ xác nhận/, 8))
    // Bảng sửa lần thu mở ra, nút xác nhận nằm ở đáy bảng
    await open(/Yến trắng, 8 tổ, .*Chờ xác nhận/, 'Sửa lần thu')
    await device.scrollTo('Xác nhận lần thu', 8)
    await capture(testInfo, 'harvest-draft')
    await device.tap('Xác nhận lần thu')
    await device.tap('XÁC NHẬN')
    await device.waitForGone(/Yến trắng, 8 tổ, .*Chờ xác nhận/)
    await expect.poll(async () => (await listZoneHarvests(token, farmId, zoneId))[0].status).toBe('CONFIRMED')
  })

  test('Chấm điểm ngày: xem trạng thái của hệ thống rồi đánh giá, đã lưu thì không chấm lại (BR-31)', async () => {
    const testInfo = test.info()
    const token = await signInAsOwner()
    const { houseId } = await findDemoHouse(token, HOUSE_C)
    const countPending = async () =>
      readList(await request('GET', `/health-reports/days?houseId=${houseId}&myRatingState=PENDING&limit=50`, token)).length
    const pendingBefore = await countPending()
    expect(pendingBefore).toBeGreaterThan(0)

    await goToFarmList(device)
    await open(FARM_CARD, 'Thêm nhà yến')
    await open(new RegExp(`^${HOUSE_C}, \\d+ khu vực`), 'Cài đặt nhà')
    await device.tap(/^Việc & cảnh báo/)
    const dayRow = /^\d{2}\/\d{2}, .+, Chờ bạn đánh giá/
    await device.scrollTo(dayRow, 8)
    await open(dayRow, 'Quan sát tại nhà yến')
    // Trạng thái của hệ thống hiện trước khi chấm
    await device.waitFor(/Cần xử lý|Cần theo dõi|Tốt|Không đủ dữ liệu/)
    await device.scrollTo('Lưu đánh giá')
    await device.tap('Lưu đánh giá')
    await device.waitFor('Chọn một mức trước khi lưu')
    await device.tap('Cần theo dõi: Có một dấu hiệu nhẹ')
    await device.typeInto('Ghi chú (không bắt buộc)', `Chim ve muon hon moi ngay (e2e ${RUN_ID})`)
    await device.hideKeyboard()
    await capture(testInfo, 'day-rating')
    await device.scrollTo('Lưu đánh giá')
    await device.tap('Lưu đánh giá')
    await expect.poll(countPending, { timeout: 30_000 }).toBe(pendingBefore - 1)
    await device.waitForGone('Lưu đánh giá')
    await capture(testInfo, 'day-rated')
  })

  test('Khuyến nghị: chấp nhận thì mở phiếu công việc của nhà (MF-08)', async () => {
    const testInfo = test.info()
    const token = await signInAsOwner()
    const { houseId } = await findDemoHouse(token, HOUSE_C)
    const countWorkOrders = async () => readList(await request('GET', `/work-orders?houseId=${houseId}&limit=50`, token)).length
    const workOrdersBefore = await countWorkOrders()

    await goToTab(device, 'Trang chủ')
    await open(/^Khuyến nghị: [1-9]\d*/, 'Lọc trạng thái')
    await open('Xem và quyết định', 'Đề xuất khi chấp nhận')
    await capture(testInfo, 'recommendation')
    await device.tap('Chấp nhận')
    await device.tap('CHẤP NHẬN')
    await expect.poll(countWorkOrders, { timeout: 30_000 }).toBe(workOrdersBefore + 1)
    await device.waitForGone('Đề xuất khi chấp nhận')
    await open('Đã chấp nhận', /^Thời gian trong ngưỡng dưới 90 %, /)
    await device.tap(/^Thời gian trong ngưỡng dưới 90 %, /)
    await device.scrollTo('Xem phiếu công việc')
    await open('Xem phiếu công việc', 'Chi tiết phiếu công việc')
    await device.waitFor(/Kiểm tra hệ thống phun sương/)
    await capture(testInfo, 'recommendation-work-order')
  })

  test('Bảo trì: tạo kế hoạch cho một nhà, thiếu nguồn thì báo, xoá kế hoạch (OPS-FR-005)', async () => {
    const testInfo = test.info()
    const token = await signInAsOwner()
    const { houseId } = await findDemoHouse(token, HOUSE_B)
    const listPlans = async () =>
      readList<{ equipment: string; interval: number; basis: string }>(
        await request('GET', `/maintenance/plans?houseId=${houseId}`, token),
      )
    expect(await listPlans()).toHaveLength(0)

    await goToTab(device, 'Trang chủ')
    await open(/^Bảo trì: \d+/, 'Bảo trì định kỳ')
    await device.tap(/^Trang trại đang xem: /)
    await open(DEMO_FARM, /^Trang trại đang xem: Trại yến Demo A2/)
    await device.tap(HOUSE_FILTER)
    await open(HOUSE_B, `Tạo kế hoạch cho ${HOUSE_B}`)
    await open(`Tạo kế hoạch cho ${HOUSE_B}`, 'Số giờ chạy')
    await device.typeInto('Số giờ chạy', '500')
    await device.hideKeyboard()
    await device.typeInto('Mục 1', 'Kiem tra ap suat bom')
    await device.hideKeyboard()
    await device.scrollTo('Tạo kế hoạch')
    await device.tap('Tạo kế hoạch')
    // Thiếu nguồn của chu kỳ: chưa tạo
    await new Promise(resolve => setTimeout(resolve, 2_000))
    expect(await listPlans()).toHaveLength(0)
    await capture(testInfo, 'maintenance-missing-source')
    await device.typeInto('Nguồn của chu kỳ', 'Huong dan cua nha san xuat bom')
    await device.hideKeyboard()
    await device.scrollTo('Tạo kế hoạch')
    await device.tap('Tạo kế hoạch')
    await expect.poll(async () => (await listPlans()).length, { timeout: 30_000 }).toBe(1)
    expect((await listPlans())[0]).toMatchObject({ equipment: 'PUMP', basis: 'RUN_HOURS', interval: 500 })
    await device.tap('Tất cả kế hoạch')
    await device.waitFor(/^Bảo trì bơm phun sương, /)
    await capture(testInfo, 'maintenance-created')
    await open('Thao tác khác', 'Xoá kế hoạch')
    await device.tap('Xoá kế hoạch')
    await device.tap('XOÁ KẾ HOẠCH')
    await expect.poll(async () => (await listPlans()).length, { timeout: 30_000 }).toBe(0)
  })

  test('Lắp đặt: bỏ một mục kiểm, gửi kế hoạch, nhận máy bằng nút Đã nhận thì có phiếu lắp đặt (MF-09)', async () => {
    const testInfo = test.info()
    const token = await signInAsOwner()
    const { houseId } = await findDemoHouse(token, HOUSE_D)
    const readPlan = async () => {
      const plans = readList<{
        _id: string
        status: string
        skip_checklist?: { SENSOR: number[]; CAMERA: number[] }
        devices: { index: number; kind: string; state: string; device_id?: string; work_order?: { _id: string } | null }[]
      }>(await request('GET', `/installation-plans?houseId=${houseId}`, token))
      return plans[0]
    }

    await test.step('Lập kế hoạch: một bộ điều khiển, một camera, bỏ mục kiểm đầu tiên của bộ điều khiển', async () => {
      await goToFarmList(device)
      await open(FARM_CARD, 'Thêm nhà yến')
      await open(new RegExp(`^${HOUSE_D}, \\d+ khu vực`), 'Cài đặt nhà')
      await open('Cài đặt nhà', 'Chọn phạm vi cài đặt')
      await device.scrollTo(/^Kế hoạch lắp đặt, /)
      await device.tap(/^Kế hoạch lắp đặt, /)
      // Nhà chưa có kế hoạch: nút Lập kế hoạch mở trang kế hoạch với form mở sẵn
      await device.scrollTo('Lập kế hoạch')
      await open('Lập kế hoạch', 'Bộ điều khiển (mỗi Zone một bộ)')
      await device.tap('Lắp Bộ điều khiển ở D · Tầng 1')
      await device.tap('1')
      await device.scrollTo('4 mục mỗi thiết bị')
      // Mục kiểm có sẵn đầu tiên của bộ điều khiển (DEFAULT_CHECKLIST_ITEMS, cùng thứ tự với backend)
      await device.reveal('Ảnh vị trí lắp Bộ điều khiển')
      await device.tap('Ảnh vị trí lắp Bộ điều khiển')
      await device.waitForGone('4 mục mỗi thiết bị')
      await capture(testInfo, 'installation-checklist')
      await device.scrollTo('Lưu nháp')
      await device.tap('Lưu nháp')
      await expect.poll(async () => (await readPlan())?.status, { timeout: 30_000 }).toBe('DRAFT')
      const plan = await readPlan()
      expect(plan.skip_checklist).toMatchObject({ SENSOR: [0], CAMERA: [] })
      expect(plan.devices.map(line => line.kind).sort()).toEqual(['CAMERA', 'SENSOR'])
    })

    await test.step('Gửi Quản trị viên; Quản trị viên cấp máy từ kho', async () => {
      await device.waitFor('Gửi Quản trị viên')
      await device.tap('Gửi Quản trị viên')
      await expect.poll(async () => (await readPlan()).status, { timeout: 30_000 }).toBe('SUBMITTED')
      const adminToken = await signInAs('admin@swiftletcare.dev')
      const plan = await readPlan()
      const items = []
      for (const line of plan.devices) {
        const kind = line.kind === 'CAMERA' ? 'cam' : 'ctl'
        const deviceId = `demo-e2e-plan-${kind}-${RUN_ID}`
        await request('POST', '/admin/provisioned-devices', adminToken, { device_id: deviceId, kind: line.kind })
        // Tạo vào kho chỉ trả mã và khoá, không có _id: tra lại trong kho theo mã thiết bị
        const [stock] = readList<{ _id: string }>(
          await request('GET', `/admin/provisioned-devices?deviceId=${encodeURIComponent(deviceId)}`, adminToken),
        )
        items.push({ index: line.index, provisioned_device_id: stock._id })
      }
      await request('POST', `/installation-plans/${plan._id}/allocate`, adminToken, { items })
      expect((await readPlan()).status).toBe('ALLOCATED')
    })

    await test.step('Nhận bộ điều khiển bằng nút Đã nhận: hỏi lại mã máy, có phiếu lắp đặt', async () => {
      // Vuốt kéo xuống để tải lại kế hoạch vừa được cấp máy
      await device.adb('shell', 'input', 'swipe', '540', '700', '540', '1700', '300')
      await device.waitFor('Đã nhận', { timeout: 30_000 })
      await capture(testInfo, 'installation-allocated')
      await device.tap('Đã nhận')
      await device.waitFor(/^Mã trên nhãn của thiết bị bạn đang cầm có đúng là demo-e2e-plan-/)
      await device.tap('ĐÃ NHẬN')
      await expect
        .poll(async () => (await readPlan()).devices.filter(line => line.work_order).length, { timeout: 30_000 })
        .toBe(1)
      await device.waitFor(/^Phiếu lắp đặt · /)
      await capture(testInfo, 'installation-received')
      await open(/^Phiếu lắp đặt · /, 'Chi tiết phiếu công việc')
      await device.tap('Quay lại')
      await device.waitFor('Kế hoạch lắp đặt')
    })
  })

  test('Nhà và khu vực: thêm nhà, thêm khu vực, xoá nhà (FARM-FR-002)', async () => {
    const testInfo = test.info()
    const token = await signInAsOwner()
    const houseName = `Nha e2e ${RUN_ID}`
    const farm = await findByName(token, '/farms', DEMO_FARM)
    const findHouse = async () =>
      readList<NamedRecord>(await request('GET', `/farms/${farm._id}/houses`, token)).find(item => item.name === houseName)

    await goToFarmList(device)
    await open(FARM_CARD, 'Thêm nhà yến')
    await open('Thêm nhà yến', 'Tên nhà')
    await device.typeInto('Tên nhà', houseName)
    await device.hideKeyboard()
    await device.typeInto('Số tầng', '2')
    await device.hideKeyboard()
    await device.tap('Tạo mới')
    // Nhà mới mở thẳng trang Thông tin nhà kèm bảng thêm khu vực
    await device.waitFor('Tên khu vực', { timeout: 30_000 })
    const house = await findHouse()
    expect(house).toBeDefined()
    await device.typeInto('Tên khu vực', 'Tang 1')
    await device.hideKeyboard()
    await device.typeInto('Tầng số', '1')
    await device.hideKeyboard()
    await device.tap('Tạo mới')
    await device.waitFor('Tang 1, tầng số 1', { timeout: 30_000 })
    expect(readList(await request('GET', `/farms/houses/${house?._id}/zones`, token))).toHaveLength(1)
    await capture(testInfo, 'house-created')
    await device.scrollTo('Xoá nhà')
    await device.tap('Xoá nhà')
    await device.tap('XOÁ')
    // Xoá xong thì về danh sách nhà của farm
    await orCapture('after-house-delete', () => device.waitFor('Thêm nhà yến', { timeout: 30_000 }))
    await expect.poll(findHouse, { timeout: 30_000 }).toBeUndefined()
    await device.tap('Quay lại')
    await device.waitFor(FARM_CARD)
  })
})

test.describe('Flow 6: farm chưa có chuyên gia (BR-22)', () => {
  const controllerId = `demo-e2e-noexp-${RUN_ID}`
  let controller: FakeController | null = null
  let ownerToken = ''
  let zoneId = ''

  test.beforeAll(async () => {
    ownerToken = await signInAs(ROLE_ACCOUNTS.ownerWithoutExpert)
    const farm = await findByName(ownerToken, '/farms', 'Trại yến không chuyên gia')
    const house = await findByName(ownerToken, `/farms/${farm._id}/houses`, 'Nhà 1')
    zoneId = (await findByName(ownerToken, `/farms/houses/${house._id}/zones`, 'Tầng 1'))._id
    const brokerSecret = await registerSimulatedController(ownerToken, zoneId, controllerId)
    controller = await startFakeController(controllerId, brokerSecret)
    controller.publishAlert('NOISE_ANOMALY', 'Muc on cao hon nen theo gio (e2e)')
    device = await openSignedInApp('ownerWithoutExpert')
  })

  test.afterAll(async () => {
    await controller?.stop()
    if (ownerToken) await decommissionDevices(ownerToken, { controller: controllerId })
    if (device) await signOut(device)
  })

  test('Chủ trại tự kết luận cảnh báo suy luận nhưng vẫn không sửa được ngưỡng', async () => {
    const testInfo = test.info()
    const readVerdicts = async () =>
      readList<{ type: string; verdict?: { result?: string } | string | null }>(
        await request('GET', '/alerts?limit=20', ownerToken),
      )

    await test.step('Trang chủ đếm phần chủ trại kết luận → Kiểm chứng cảnh báo → Xác nhận đúng', async () => {
      await goToTab(device, 'Trang chủ')
      await device.waitFor(/^Kiểm chứng cảnh báo: 1, Bạn kết luận: 1/, { timeout: 60_000 })
      await open(/^Kiểm chứng cảnh báo: 1/, /^Tiếng ồn bất thường, Nhà 1/)
      await open(/^Tiếng ồn bất thường, Nhà 1/, 'Chi tiết cảnh báo')
      await device.waitFor('Bác bỏ')
      await capture(testInfo, 'owner-decides-alert')
      await device.tap('Xác nhận đúng')
      await device.waitFor('Xác nhận cảnh báo đúng')
      await tapTopmost('Xác nhận')
      await expect
        .poll(async () => JSON.stringify((await readVerdicts()).find(alert => alert.type === 'NOISE_ANOMALY')?.verdict ?? null), {
          timeout: 30_000,
        })
        .toContain('CONFIRMED')
      await capture(testInfo, 'owner-verdict-saved')
    })

    await test.step('Ngưỡng môi trường chỉ xem; backend cũng từ chối chủ trại sửa ngưỡng (403)', async () => {
      await goToFarmList(device)
      await open(/^Trại yến không chuyên gia, /, 'Thêm nhà yến')
      await open(/^Nhà 1, \d+ khu vực/, 'Cài đặt nhà')
      await open('Cài đặt nhà', 'Chọn phạm vi cài đặt')
      await open('Khu vực', /^Ngưỡng môi trường, /)
      await open(/^Ngưỡng môi trường, /, /^Nhiệt độ \(°C\): từ /)
      expect(await device.isVisible(/^Sửa Ngưỡng môi trường/)).toBe(false)
      await capture(testInfo, 'no-expert-thresholds')
      await expect(
        request('PUT', `/farms/zones/${zoneId}/thresholds`, ownerToken, { temp_min: 26, temp_max: 30 }),
      ).rejects.toThrow(/403/)
    })
  })
})
