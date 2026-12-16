import { expect, test, type TestInfo } from '@playwright/test'
import type { AndroidDevice, Label } from './helpers/androidDevice'
import { goToTab, openSignedInApp, signOut } from './helpers/appSession'

// Farm Technician trên app native (Expo Go, máy ảo Pixel_9), lấy web làm chuẩn: mỗi trang trong menu kỹ thuật viên của web
// (frontend/src/components/layouts/menuCatalog.ts: Tổng quan, Cảnh báo, Chim ra vào, Sức khoẻ & báo cáo, Phiếu công việc, Bảo trì định
// kỳ, Điều khiển tay, Thu hoạch, Thiết bị, Trang trại; cùng Thông báo và Cài đặt) có màn tương ứng trên mobile, mở được từ giao diện, đủ
// khối và nút; ‹ về đúng màn đã mở bằng một lần bấm; chạm hai lần liền không chồng hai bản của một màn; không hiện việc của role khác
// (tham số chuyên môn, So sánh nhà, Tất cả nhà ở thu hoạch). Chỉ xem, không ghi dữ liệu. Việc có ghi: flow7-technician-operations.spec.ts
const HOUSE_A = /^A · Nhà điều khiển, /
const HOUSE_B = /^B · Nhà đếm chim, /
const HOUSE_C = /^C · Nhà đánh giá ngày, /
const HOUSE_TABS = 'Chọn phần của màn nhà'
const WORK_TAB = /^Việc(, \d+)?$/
const DEVICES_TAB = /^Thiết bị(, \d+)?$/
const HISTORY_TAB = /^Lịch sử(, \d+)?$/
const HOME = /^Phiếu giao cho tôi: \d+$/
const HOUSE_LIST = 'Lọc nhà theo tình trạng'
const DEVICE_LIST = 'Lọc thiết bị theo tình trạng'
const BELL = /^Thông báo(, .+)?$/
const REPAIR_WORK_ORDER = /^Sửa chữa: Cảm biến độ ẩm không trả số đo, /
const PREVENTIVE_WORK_ORDER = /^Đến hạn béc phun · A · Nhà điều khiển, /
const NOISE_ALERT = /^Trung bình, Tiếng ồn bất thường, /
const BIRD_STRIP = /^Hôm nay: Chim ra .+, Chim về .+, Tỷ lệ về tổ .+$/

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`tech-${String(shotNumber).padStart(2, '0')}-${name}`)
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}

async function open(label: Label, expected: Label): Promise<void> {
  await device.tap(label)
  try {
    await device.waitFor(expected, { timeout: 30_000 })
  } catch (error) {
    // Chụp màn đang hiện để biết lối mở đã đưa tới đâu
    await capture(test.info(), 'open-failed')
    throw error
  }
}

// Một lần bấm ‹ là về tới màn đã mở nó: còn một bản chồng bên dưới thì nhãn của màn cũ không hiện
async function backTo(expected: Label): Promise<void> {
  await device.tap('Quay lại')
  try {
    await device.waitFor(expected, { timeout: 15_000 })
  } catch (error) {
    // Chụp màn đang hiện để biết ‹ đã đưa về đâu
    await capture(test.info(), 'back-failed')
    throw error
  }
}

// Vuốt dần xuống cuối màn, gom các nhãn đã thấy; trả về nhãn còn thiếu để báo một lần mọi chỗ thiếu của màn đó
async function findMissing(labels: Label[], maxSwipes = 8, fromTop = false): Promise<string[]> {
  // Màn giữ chỗ đang cuộn khi đổi mục: kéo về đầu trước rồi mới vuốt dần xuống
  if (fromTop) for (let swipe = 0; swipe < 3; swipe += 1) await device.swipeDown()
  let missing = [...labels]
  // Mỗi bước cuộn 700 px, bằng khoảng 2/3 một lần vuốt nhanh
  const steps = Math.ceil(maxSwipes * 1.5)
  for (let swipe = 0; swipe <= steps && missing.length > 0; swipe += 1) {
    if (swipe > 0) await device.scrollStep()
    const nodes = await device.nodes()
    missing = missing.filter(label => !nodes.some(node => matches(label, node.text) || matches(label, node.description)))
  }
  return missing.map(String)
}

function matches(label: Label, value: string): boolean {
  return typeof label === 'string' ? value === label : label.test(value)
}

async function expectBlocks(page: string, labels: Label[], maxSwipes?: number, fromTop = false): Promise<void> {
  expect.soft(await findMissing(labels, maxSwipes, fromTop), `${page}: các khối, nút còn thiếu so với web`).toEqual([])
}

// Việc của role khác không được hiện trên màn đang mở (đọc cả màn, từ đầu tới cuối)
async function expectAbsent(page: string, labels: Label[], maxSwipes = 6): Promise<void> {
  for (let swipe = 0; swipe < 3; swipe += 1) await device.swipeDown()
  const shown = new Set<string>()
  for (let swipe = 0; swipe <= maxSwipes; swipe += 1) {
    if (swipe > 0) await device.scrollStep()
    const nodes = await device.nodes()
    for (const label of labels) {
      if (nodes.some(node => matches(label, node.text) || matches(label, node.description))) shown.add(String(label))
    }
  }
  expect.soft([...shown], `${page}: hiện việc không phải của kỹ thuật viên`).toEqual([])
}

// Danh sách nhà: tab Nhà yến nhớ màn con mở gần nhất nên lùi về gốc của tab
async function goToHouseList(): Promise<void> {
  await goToTab(device, 'Nhà yến')
  for (let attempt = 0; attempt < 4 && !(await device.isVisible(HOUSE_LIST)); attempt += 1) {
    if (await device.isVisible('Quay lại')) await device.tap('Quay lại')
    await new Promise(resolve => setTimeout(resolve, 800))
  }
  await device.waitFor(HOUSE_LIST)
}

async function openHouse(house: Label, tab: Label): Promise<void> {
  await goToHouseList()
  await device.reveal(house)
  await open(house, HOUSE_TABS)
  await device.tap(tab)
}

test.describe('Farm Technician: đủ màn như web, không chồng trang', () => {
  test.beforeAll(async () => {
    device = await openSignedInApp('technician')
  })

  test.afterAll(async () => {
    if (device) await signOut(device)
  })

  test('Trang chủ (web: Tổng quan): ca trực, việc cần làm, thiết bị, nhà cần xử lý; mỗi lối mở đúng màn', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Trang chủ')
    await device.reveal(HOME)
    await capture(testInfo, 'home')
    await expectBlocks('Trang chủ', [
      'Ca trực hôm nay',
      'Chủ trại chưa xếp ca trực cho bạn',
      /^Cảnh báo chờ xác nhận: \d+$/,
      HOME,
      /^Bảo trì đến hạn: \d+$/,
      /^Ngày chờ đánh giá: \d+$/,
      /^Thiết bị online: \d+\/\d+$/,
      'Nhà cần xử lý',
      /^A · Nhà điều khiển, \d+ cảnh báo$/,
    ])

    // Ô mở một tab: về Trang chủ bằng thanh tab
    const tabShortcuts: { tile: RegExp; page: string; labels: Label[] }[] = [
      {
        tile: /^Cảnh báo chờ xác nhận: \d+$/,
        page: 'Cảnh báo',
        labels: ['Trạng thái cảnh báo', /^Chờ duyệt, \d+$/, NOISE_ALERT],
      },
      {
        tile: HOME,
        page: 'Phiếu công việc',
        labels: [/^Đang xem phiếu giao cho tôi/, 'Chưa đóng', REPAIR_WORK_ORDER, PREVENTIVE_WORK_ORDER],
      },
      {
        tile: /^Bảo trì đến hạn: \d+$/,
        page: 'Bảo trì định kỳ',
        labels: [/^Cần bảo trì \(\d+\)$/, /^Vệ sinh béc phun, (Quá hạn|Đến hạn), /, 'Kế hoạch theo lịch', 'Kế hoạch đã xoá'],
      },
    ]
    for (const { tile, page, labels } of tabShortcuts) {
      await test.step(`${page} mở từ Trang chủ`, async () => {
        await goToTab(device, 'Trang chủ')
        await device.reveal(tile)
        await open(tile, labels[0])
        await expectBlocks(page, labels, 4)
        await capture(testInfo, `home-${page}`)
      })
    }

    // Màn mở chồng lên Trang chủ: ‹ về Trang chủ
    const pageShortcuts: { tile: RegExp; page: string; labels: Label[] }[] = [
      {
        tile: /^Ngày chờ đánh giá: \d+$/,
        page: 'Đánh giá ngày',
        labels: ['Bắt đầu chấm', /^Còn \d+ ngày chờ bạn đánh giá$/, /^A · Nhà điều khiển · \d+ ngày chờ$/],
      },
      {
        tile: /^Thiết bị online: \d+\/\d+$/,
        page: 'Thiết bị',
        labels: [DEVICE_LIST, /^Cần xử lý, \d+$/, 'Thêm thiết bị'],
      },
      { tile: /^A · Nhà điều khiển, \d+ cảnh báo$/, page: 'Màn nhà A', labels: [HOUSE_TABS, 'Phân tích nhà yến này'] },
      { tile: BELL, page: 'Chuông', labels: ['Mục của chuông', 'Tuỳ chọn thông báo'] },
    ]
    for (const { tile, page, labels } of pageShortcuts) {
      await test.step(`${page} mở từ Trang chủ, ‹ về Trang chủ`, async () => {
        await goToTab(device, 'Trang chủ')
        await device.reveal(tile)
        await open(tile, labels[0])
        await expectBlocks(page, labels, 4)
        await capture(testInfo, `home-${page}`)
        await backTo(HOME)
      })
    }
  })

  test('Chạm hai lần liền vào một lối mở màn: một lần ‹ là về màn cũ, không có bản thứ hai', async () => {
    const stacked: string[] = []
    // Chạm đúp, chờ màn đích, một lần ‹; 6 giây sau vẫn chưa thấy màn cũ là có bản chồng
    const doubleOpen = async (name: string, label: Label, expected: Label, origin: Label) => {
      await test.step(name, async () => {
        await device.reveal(label)
        await device.doubleTap(label)
        await device.waitFor(expected, { timeout: 30_000 })
        await device.tap('Quay lại')
        const isBack = await device.waitFor(origin, { timeout: 6_000 }).then(
          () => true,
          () => false,
        )
        if (isBack) return
        stacked.push(name)
        for (let extra = 0; extra < 3 && !(await device.isVisible(origin)); extra += 1) await device.tap('Quay lại')
      })
    }

    await goToTab(device, 'Trang chủ')
    await device.reveal(HOME)
    await doubleOpen('Trang chủ → Đánh giá ngày', /^Ngày chờ đánh giá: \d+$/, 'Bắt đầu chấm', HOME)
    await doubleOpen('Trang chủ → Thiết bị', /^Thiết bị online: \d+\/\d+$/, DEVICE_LIST, HOME)
    await doubleOpen('Trang chủ → chuông', BELL, 'Tuỳ chọn thông báo', HOME)

    await goToHouseList()
    await doubleOpen('Nhà yến → Thiết bị', 'Thiết bị', DEVICE_LIST, HOUSE_LIST)
    await doubleOpen('Nhà yến → màn nhà', HOUSE_A, HOUSE_TABS, HOUSE_LIST)
    await open(HOUSE_A, HOUSE_TABS)
    await doubleOpen('Màn nhà → Phân tích', 'Phân tích nhà yến này', 'Nhóm phân tích', HOUSE_TABS)
    await doubleOpen('Màn nhà → Thiết bị và tham số', 'Thiết bị và tham số', /^Camera AI, /, HOUSE_TABS)
    await device.tap(HISTORY_TAB)
    await doubleOpen('Lịch sử → Sức khoẻ', 'Trạng thái ngày', 'Sức khoẻ và báo cáo', HOUSE_TABS)
    await doubleOpen('Lịch sử → Thu hoạch', /^Sản lượng tháng \d+: /, 'Ghi lần thu', HOUSE_TABS)

    await goToTab(device, 'Công việc')
    await device.tap('Phiếu công việc')
    await doubleOpen('Công việc → phiếu', REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc', REPAIR_WORK_ORDER)
    expect(stacked, 'Các lối mở bị chồng hai bản màn khi chạm hai lần liền').toEqual([])
  })

  test('Nhà yến (web: Trang trại, trang nhà): lọc tình trạng, ba tab Việc · Thiết bị · Lịch sử', async () => {
    const testInfo = test.info()
    await goToHouseList()
    await expectBlocks('Nhà yến', [
      'Thiết bị',
      BELL,
      /^Tất cả \(\d+\)$/,
      /^Cần xử lý \(\d+\)$/,
      /^Bình thường \(\d+\)$/,
      /^Chưa có thiết bị \(\d+\)$/,
      HOUSE_A,
      HOUSE_B,
      HOUSE_C,
      /^Nhà chính, /,
    ])
    await capture(testInfo, 'houses')

    await test.step('Lọc Cần xử lý: chỉ còn nhà có cảnh báo hay phiếu đang mở', async () => {
      await device.tap(/^Cần xử lý \(\d+\)$/)
      await device.waitFor(HOUSE_A)
      expect(await device.isVisible(HOUSE_C), 'Nhà C không có việc nên không nằm trong Cần xử lý').toBe(false)
      await device.tap(/^Tất cả \(\d+\)$/)
      await device.waitFor(HOUSE_C)
    })

    await test.step('Việc: cảnh báo chờ xác nhận, ca trực, phiếu đang mở', async () => {
      await open(HOUSE_A, HOUSE_TABS)
      await device.tap(WORK_TAB)
      await expectBlocks('Màn nhà › Việc', [
        /^A · Nhà điều khiển, Đã có chim ở$/,
        'Phân tích nhà yến này',
        'Thiết bị và tham số',
        /^\d+ cảnh báo chờ xác nhận$/,
        'Việc ở nhà này',
        'Chưa có ca trực ở nhà này',
        /^Phiếu đang mở \(\d+\)$/,
        REPAIR_WORK_ORDER,
      ])
      await capture(testInfo, 'house-work')
    })

    await test.step('Cảnh báo chờ xác nhận mở tab Cảnh báo lọc nhà này, ‹ về màn nhà', async () => {
      await device.reveal(/^\d+ cảnh báo chờ xác nhận$/)
      await open(/^\d+ cảnh báo chờ xác nhận$/, 'Trạng thái cảnh báo')
      await device.waitFor(/^Trung bình, Lỗi cảm biến, /)
      await backTo(HOUSE_TABS)
    })

    await test.step('Thiết bị: camera, đàn chim hôm nay, thời tiết, số đo, relay, thiết bị của nhà', async () => {
      await device.tap(DEVICES_TAB)
      await expectBlocks(
        'Màn nhà › Thiết bị',
        [
          'Nhà chưa lắp camera',
          BIRD_STRIP,
          'Môi trường · A · Tầng 1',
          /^Ngoài nhà yến: /,
          /^\d+ cảnh báo đang hiệu lực$/,
          /^Nhiệt độ .+, An toàn /,
          /^Độ ẩm .+, An toàn /,
          /^Ánh sáng /,
          /^NH3 /,
          /^CO2 /,
          /^Tiếng ồn /,
          /^Thiết bị chấp hành \(3\)/,
          'Thiết bị của nhà',
          'Quản lý',
          /^demo-ctl-a1, /,
          'Tải lại trạng thái',
          'Tải lại số đo',
        ],
        8,
        true,
      )
      await capture(testInfo, 'house-devices')
    })

    await test.step('Lịch sử: trạng thái ngày, đàn chim 7 ngày, điều khiển tay, khuyến nghị, sản lượng', async () => {
      await device.tap(HISTORY_TAB)
      await expectBlocks(
        'Màn nhà › Lịch sử',
        [
          'Trạng thái ngày',
          'Đánh giá ngày',
          'Đàn chim 7 ngày',
          'Xem theo tuần, tháng',
          'Điều khiển tay · A · Tầng 1',
          /^Chạy tự động 24 giờ qua: /,
          'Lịch sử điều khiển tay',
          'Khuyến nghị của nhà',
          /^Sản lượng tháng \d+: /,
        ],
        8,
        true,
      )
      await capture(testInfo, 'house-history')
      await backTo(HOUSE_LIST)
    })
  })

  test('Chim ra vào và Điều khiển tay (web: vision, relay-control): camera, xem lại phiên, relay, nhật ký relay', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_B, DEVICES_TAB)
    await expectBlocks('Nhà B › Thiết bị', ['Camera chờ kết nối lần đầu', BIRD_STRIP, /^Xem lại phiên đếm: /], 3, true)
    await capture(testInfo, 'house-b-camera')

    await test.step('Xem lại phiên đếm (VISION-FR-021), ‹ về màn nhà', async () => {
      await device.reveal(/^Xem lại phiên đếm: /)
      await open(/^Xem lại phiên đếm: /, /^Video phiên đếm đã ghi của B · Nhà đếm chim/)
      await expectBlocks('Xem lại phiên đếm', ['Chọn ngày', 'Hôm nay', 'Chọn phiên đếm', 'Phiên sáng', 'Phiên chiều'], 2)
      await capture(testInfo, 'camera-replay')
      await backTo(HOUSE_TABS)
    })

    await test.step('Dải đàn chim mở tab Lịch sử (đàn chim 7 ngày), "Xem theo tuần, tháng" mở Phân tích của nhà B, ‹ về màn nhà', async () => {
      await device.reveal(BIRD_STRIP)
      await open(BIRD_STRIP, 'Đàn chim 7 ngày')
      await device.scrollTo('Xem theo tuần, tháng')
      await open('Xem theo tuần, tháng', /^B · Nhà đếm chim, .+bấm để đổi trang trại, nhà, Zone$/)
      await capture(testInfo, 'bird-analytics')
      await backTo(HOUSE_TABS)
      await device.tap(DEVICES_TAB)
    })

    await test.step('Relay: bộ điều khiển chưa kết nối thì khoá; nhật ký relay, ‹ về màn nhà', async () => {
      await device.reveal(/^Thiết bị chấp hành \(3\)/)
      await device.tap(/^Thiết bị chấp hành \(3\)/)
      await expectBlocks(
        'Thiết bị chấp hành',
        ['Chờ kết nối — chưa điều khiển được', /^Bơm phun sương, /, /^Quạt, /, /^Loa, /, 'Xem nhật ký relay'],
        4,
      )
      await capture(testInfo, 'actuators')
      await device.reveal('Xem nhật ký relay')
      await open('Xem nhật ký relay', 'Nhật ký relay · B · Tầng 1')
      await expectBlocks('Nhật ký relay', ['Hôm nay', 'Rà soát đóng cắt', 'Số lần đóng cắt theo giờ', 'Các lần đổi'], 4)
      await capture(testInfo, 'relay-log')
      await backTo(HOUSE_TABS)
    })
  })

  test('Phân tích một nhà (web: analytics): ba nhóm, không có So sánh nhà, Kiểm chứng của role khác', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_A, DEVICES_TAB)
    await open('Phân tích nhà yến này', 'Nhóm phân tích')
    await expectBlocks('Phân tích › Môi trường', [
      /^A · Nhà điều khiển, .+bấm để đổi trang trại, nhà, Zone$/,
      'Môi trường',
      'Thiết bị',
      'Sản lượng',
      'Theo thời gian',
      'Dự báo',
      'So sánh Zone',
      'Tương quan',
      /^Ngoài nhà yến: /,
      'Môi trường trong nhà theo thời gian',
      /^Khoảng thời gian: /,
      'Khí NH3',
      'Khí CO2',
    ])
    await capture(testInfo, 'analytics-environment')
    await device.swipeDown()
    await device.swipeDown()
    await open('Thiết bị', 'Vận hành tự động')
    await expectBlocks('Phân tích › Thiết bị', ['Báo cáo sức khoẻ', 'Vận hành tự động', 'Điện năng'], 1)
    await open('Sản lượng', /^Sản lượng theo tháng \d{4}$/)
    await expectBlocks('Phân tích › Sản lượng', ['Tháng', 'Quý', 'Năm', 'Kg', 'Số tổ'], 3)
    await capture(testInfo, 'analytics-yield')
    await expectAbsent('Phân tích', ['So sánh nhà', 'Kiểm chứng'], 1)
    await backTo(HOUSE_TABS)
  })

  test('Sức khoẻ & báo cáo (web: health): các ngày, chờ chấm, chia sẻ CSV, báo cáo', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_A, HISTORY_TAB)
    await open('Trạng thái ngày', 'Sức khoẻ và báo cáo')
    await expectBlocks('Sức khoẻ › Trạng thái ngày', [
      'Chọn nhà yến',
      /^Còn \d+ ngày chờ bạn đánh giá$/,
      /^Đánh giá ngày \d{2}\/\d{2}$/,
      '7 ngày',
      '14 ngày',
      '30 ngày',
      'Cần đánh giá',
      /^\d{2}\/\d{2}, .+, Chờ bạn đánh giá/,
      'Chia sẻ CSV',
      /^Trạng thái ngày, \d+$/,
      'Báo cáo',
    ])
    await capture(testInfo, 'health-days')

    await test.step('Chia sẻ CSV các ngày mở bảng chia sẻ của điện thoại', async () => {
      await device.reveal('Chia sẻ CSV')
      await device.tap('Chia sẻ CSV')
      await expect.poll(() => device.focusedWindow(), { timeout: 20_000 }).toMatch(/Chooser|intentresolver|ResolverActivity/i)
      await device.back()
      await device.waitFor('Sức khoẻ và báo cáo')
    })

    await test.step('Báo cáo: tạo, lọc loại và kết luận', async () => {
      await device.tap('Báo cáo')
      await expectBlocks(
        'Sức khoẻ › Báo cáo',
        ['Báo cáo sức khoẻ', 'Tạo báo cáo', 'Tất cả loại', 'Ngày', 'Tuần', 'Tháng', 'Theo yêu cầu', 'Mọi kết luận'],
        3,
      )
      await capture(testInfo, 'health-reports')
      await backTo(HOUSE_TABS)
    })
  })

  test('Thu hoạch (web: harvests): lần thu và chu kỳ của nhà được giao, không có Tất cả nhà, CSV', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_A, HISTORY_TAB)
    await device.reveal(/^Sản lượng tháng \d+: /)
    await open(/^Sản lượng tháng \d+: /, 'Ghi lần thu')
    await expectBlocks('Thu hoạch', [
      'Chọn nhà yến',
      'A · Nhà điều khiển',
      'Lần thu bạn ghi chờ chủ trại xác nhận; chưa xác nhận thì bạn còn sửa hoặc xoá được.',
      'Các lần thu',
      'Chu kỳ thu',
    ])
    await capture(testInfo, 'harvests')
    await expectAbsent('Thu hoạch', ['Tất cả nhà', 'Chia sẻ CSV'], 3)
    await device.tap('Chu kỳ thu')
    await capture(testInfo, 'harvest-cycles')
    await backTo(HOUSE_TABS)
  })

  test('Thiết bị (web: devices): lọc, chi tiết, dời / thay / gỡ mở Cài đặt nhà, thêm thiết bị chọn nhà trước', async () => {
    const testInfo = test.info()
    await goToHouseList()
    await open('Thiết bị', DEVICE_LIST)
    await expectBlocks('Thiết bị', [
      /^Nhà: .+, bấm để đổi$/,
      'Tất cả',
      /^Cần xử lý, \d+$/,
      'Đang hoạt động',
      'Chờ kết nối',
      'Thêm thiết bị',
    ])
    await capture(testInfo, 'devices')

    await test.step('Bộ điều khiển: chẩn đoán, khởi động lại bị khoá khi chưa kết nối, Dời, thay hay gỡ mở Cài đặt nhà', async () => {
      await device.swipeDown()
      await device.tap('Tất cả')
      await device.reveal(/^demo-ctl-a1, /)
      await open(/^demo-ctl-a1, /, 'Cài lại Wi-Fi')
      await capture(testInfo, 'device-sheet')
      // Bảng chi tiết dài: khối bộ phận nằm dưới các nút, cuộn trong bảng mới thấy
      await expectBlocks(
        'Chi tiết bộ điều khiển',
        [
          /^Ngày kích hoạt: \d/,
          'Khởi động lại',
          'Chỉ khởi động lại được khi thiết bị đang trực tuyến',
          'Cài lại Wi-Fi',
          'Dời, thay hay gỡ thiết bị',
          'Bộ phận của bộ điều khiển',
        ],
        3,
      )
      // Đã cuộn xuống trong bảng: đóng rồi mở lại để nút Dời, thay hay gỡ về chỗ cũ (vuốt xuống trong bảng thì bảng đóng)
      // Trang đã cuộn tới dòng thiết bị nên hàng lọc ở trên đầu: chờ chính dòng vừa mở
      await device.back()
      await device.waitFor(/^demo-ctl-a1, /)
      await open(/^demo-ctl-a1, /, 'Cài lại Wi-Fi')
      await device.scrollTo('Dời, thay hay gỡ thiết bị')
      await open('Dời, thay hay gỡ thiết bị', /^Bộ điều khiển, /)
      // Trang Thiết bị giữ chỗ đang cuộn: nhận ra bằng hàng lọc hoặc dòng thiết bị vừa mở
      await backTo(/^Lọc thiết bị theo tình trạng$|^demo-ctl-a1, /)
    })

    await test.step('Thêm thiết bị khi xem mọi nhà: chọn nhà rồi mở Cài đặt nhà đó, ‹ về Thiết bị', async () => {
      await device.reveal('Thêm thiết bị')
      await open('Thêm thiết bị', 'Chọn nhà yến')
      // Kỹ thuật viên được giao nhà ở hai farm (seed:demo) nên tên nhà kèm tên farm phía trước
      await device.tap(/^Trại yến Demo A2 · B · Nhà đếm chim/)
      await device.waitFor(/^Camera AI, /, { timeout: 30_000 })
      await capture(testInfo, 'device-add-settings')
      // Bảng thêm thiết bị có thể mở sẵn: đóng rồi ‹
      if (await device.isVisible('Nhập tay mã trên nhãn')) await device.back()
      await backTo(DEVICE_LIST)
    })

    await test.step('Lọc một nhà: chỉ còn thiết bị của nhà đó', async () => {
      await device.swipeDown()
      await device.tap(/^Nhà: .+, bấm để đổi$/)
      await device.tap(/^B · Nhà đếm chim/)
      await device.waitFor(/^Nhà: B · Nhà đếm chim, bấm để đổi$/)
      await device.tap('Tất cả')
      await device.waitFor(/^demo-cam-b1, /)
      expect(await device.isVisible(/^demo-ctl-a1, /), 'Lọc nhà B mà vẫn hiện thiết bị nhà A').toBe(false)
      await backTo(HOUSE_LIST)
    })
  })

  test('Thiết bị và tham số của nhà: thiết bị, loa ru, ngưỡng chỉ đọc; không có tham số chuyên môn (BR-22)', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_A, DEVICES_TAB)
    await open('Thiết bị và tham số', /^Camera AI, /)
    await expectBlocks(
      'Thiết bị và tham số',
      ['A · Tầng 1', /^Camera AI, /, /^Bộ điều khiển, /, /^Loa ru, /, 'Ngưỡng môi trường'],
      2,
    )
    await capture(testInfo, 'house-settings')
    await device.tap(/^Camera AI, /)
    await expectBlocks('Camera AI', ['Nhà chưa có camera', 'Thêm camera'], 2)
    await expectAbsent('Thiết bị và tham số', [
      /^Hệ số mờ/,
      /^Tham số phát hiện/,
      /^Mức giảm tỷ lệ về tổ/,
      /^Lịch đếm chim/,
      /^Bù phun sương theo thời tiết/,
    ])
    await device.reveal('Ngưỡng môi trường')
    await device.tap('Ngưỡng môi trường')
    await new Promise(resolve => setTimeout(resolve, 1_500))
    await capture(testInfo, 'house-settings-thresholds')
    await expectAbsent('Ngưỡng môi trường', ['Lưu', /^Sửa /], 4)
    await backTo(HOUSE_TABS)
  })

  test('Cảnh báo (web: alerts): trạng thái, mức, bộ lọc, chi tiết có kiểm tra tại chỗ, cài đặt thông báo', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Cảnh báo')
    await device.waitFor('Trạng thái cảnh báo')
    await expectBlocks('Cảnh báo', [
      'Bộ lọc',
      'Cài đặt thông báo',
      'Chưa xử lý',
      /^Chờ duyệt, \d+$/,
      'Đã xác nhận',
      'Đã xử lý',
      /^Khẩn cấp: \d+ cảnh báo$/,
      /^Cao: \d+ cảnh báo$/,
      /^Trung bình: \d+ cảnh báo$/,
      /^Thấp: \d+ cảnh báo$/,
      /^Trung bình, Lỗi cảm biến, /,
      'Xác nhận cảnh báo',
    ])
    await capture(testInfo, 'alerts')

    await test.step('Chi tiết cảnh báo suy luận: yêu cầu kiểm tra tại chỗ, nút trả lời, ‹ về Cảnh báo', async () => {
      await device.swipeDown()
      await device.reveal(NOISE_ALERT)
      await open(NOISE_ALERT, 'Chi tiết cảnh báo')
      await expectBlocks(
        'Chi tiết cảnh báo',
        [
          'Kiểm tra tại chỗ',
          /^Yêu cầu: Demo Farm Technician/,
          'Quan sát: Chờ kỹ thuật viên trả lời',
          'Lịch sử xử lý',
          'Đi tới khu vực',
          'Trả lời kiểm tra tại chỗ',
          'Xác nhận',
        ],
        3,
      )
      await capture(testInfo, 'alert-onsite')
      await backTo('Trạng thái cảnh báo')
    })

    await test.step('Cài đặt thông báo: kênh và kênh theo mức, ‹ về Cảnh báo', async () => {
      await device.swipeDown()
      await open('Cài đặt thông báo', 'Kênh nhận cảnh báo')
      await expectBlocks(
        'Cài đặt thông báo',
        ['Thông báo đẩy', 'Telegram', 'Liên kết', 'Kênh theo mức cảnh báo', 'Khẩn cấp, Push', 'Thấp, Telegram'],
        3,
      )
      await capture(testInfo, 'notification-settings')
      await backTo('Trạng thái cảnh báo')
    })
  })

  test('Công việc (web: work-orders, maintenance): phiếu giao cho tôi, chi tiết, checklist, bảo trì', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Công việc')
    await device.tap('Phiếu công việc')
    await expectBlocks('Phiếu công việc', [
      /^Nhà: .+, bấm để đổi$/,
      /^Đang xem phiếu giao cho tôi/,
      'Chưa đóng',
      'Chưa bắt đầu',
      REPAIR_WORK_ORDER,
      PREVENTIVE_WORK_ORDER,
      /^Sửa chữa: Phun sương không tăng độ ẩm, Đang kiểm dữ liệu, /,
    ])
    await capture(testInfo, 'work-orders')

    await test.step('Phiếu sửa chữa: người giao, cảnh báo gốc, lối sang nhà; ‹ về danh sách', async () => {
      await device.swipeDown()
      await open(REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc')
      await expectBlocks(
        'Phiếu sửa chữa',
        ['Người được giao: Demo Farm Technician', 'Cảnh báo: Lỗi cảm biến', 'Mở nhà yến', 'Xem cảnh báo gốc', 'Bắt đầu làm'],
        3,
      )
      await backTo(REPAIR_WORK_ORDER)
    })

    await test.step('Phiếu bảo trì: checklist bảo trì, kế hoạch; ‹ về danh sách', async () => {
      await device.reveal(PREVENTIVE_WORK_ORDER)
      await open(PREVENTIVE_WORK_ORDER, 'Chi tiết phiếu công việc')
      await expectBlocks(
        'Phiếu bảo trì',
        ['Checklist bảo trì', /^0\/2 mục$/, 'Tháo và ngâm béc phun', 'Kiểm tra tia phun từng béc', 'Xem kế hoạch bảo trì'],
        3,
      )
      await capture(testInfo, 'preventive-work-order')
      await backTo(PREVENTIVE_WORK_ORDER)
    })

    await test.step('Bảo trì định kỳ: đến hạn, theo lịch, đã xoá; kế hoạch mở bảng chi tiết', async () => {
      await device.swipeDown()
      await device.tap('Bảo trì định kỳ')
      await expectBlocks(
        'Bảo trì định kỳ',
        [/^Cần bảo trì \(\d+\)$/, /^Vệ sinh béc phun, /, 'Kế hoạch theo lịch', /^Bảo trì bơm phun sương, /, 'Kế hoạch đã xoá'],
        3,
      )
      await device.swipeDown()
      await device.tap(/^Vệ sinh béc phun, /)
      // Bảng kế hoạch đánh số từng mục của danh sách kiểm
      await device.waitFor(/^Chu kỳ: /, { timeout: 20_000 })
      await device.scrollTo('1. Tháo và ngâm béc phun', 3)
      await capture(testInfo, 'maintenance-plan')
      await device.back()
      await device.waitFor('Kế hoạch đã xoá')
    })
  })

  test('Tài khoản và chuông (web: settings, notifications): cài đặt thông báo, push, chuông hai mục', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Tài khoản')
    await expectBlocks('Tài khoản', [
      'Demo Farm Technician',
      'Email, tech@swiftletcare.dev',
      'Vai trò, Kỹ thuật viên nhà yến',
      'Thông báo trong app',
      'Cài đặt thông báo',
      /^Nhận push trên máy này/,
      'Đổi mật khẩu',
      /^Yêu cầu xoá tài khoản/,
      /^Ngôn ngữ: /,
      'Chính sách quyền riêng tư',
      'Đăng xuất',
    ])
    await capture(testInfo, 'account')
    await expectAbsent('Tài khoản', ['Thành viên farm', /^Hoạt động chuyên gia/], 3)

    await test.step('Cài đặt thông báo mở từ Tài khoản, ‹ về Tài khoản', async () => {
      await device.reveal('Cài đặt thông báo')
      await open('Cài đặt thông báo', 'Kênh nhận cảnh báo')
      await backTo('Thông báo trong app')
    })

    await test.step('Chuông: thông báo và cảnh báo chưa xác nhận, ‹ về Tài khoản', async () => {
      await device.reveal('Thông báo trong app')
      await open('Thông báo trong app', 'Mục của chuông')
      await expectBlocks('Chuông', [/^Thông báo, \d+$/, /^Cảnh báo, \d+$/, 'Tuỳ chọn thông báo', /^Phiếu công việc mới: /], 2)
      await device.tap(/^Cảnh báo, \d+$/)
      await expectBlocks('Chuông › Cảnh báo', ['Chưa xác nhận', 'Mở tab Cảnh báo', /^Xác nhận: /], 2)
      await capture(testInfo, 'bell-alerts')
      await backTo('Thông báo trong app')
    })
  })
})
