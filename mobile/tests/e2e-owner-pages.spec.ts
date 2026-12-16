import { expect, test, type TestInfo } from '@playwright/test'
import type { AndroidDevice, Label } from './helpers/androidDevice'
import { goToFarmList as goToFarmListOf, goToTab, openSignedInApp, signOut } from './helpers/appSession'

// Farm Owner trên app native (Expo Go, máy ảo Pixel_9), lấy web làm chuẩn: mỗi trang trong frontend/src/routes/farm-owner.routes.tsx có
// màn tương ứng trên mobile, mở được từ giao diện, đủ các khối và nút của trang web đó; ‹ về đúng màn đã mở bằng một lần bấm; chạm hai
// lần liền không chồng hai bản của cùng một màn. Chỉ xem, không ghi dữ liệu. Nghiệp vụ có ghi dữ liệu: flow6-owner-operations.spec.ts
const FARM_CARD = /^Trại yến Demo A2, /
const HOUSE_A = /^A · Nhà điều khiển, \d+ khu vực/
const HOUSE_B = /^B · Nhà đếm chim, \d+ khu vực/
const HOUSE_C = /^C · Nhà đánh giá ngày, \d+ khu vực/
const REPAIR_WORK_ORDER = /^Sửa chữa: Cảm biến độ ẩm không trả số đo, /
const SENSOR_ALERT = /^Trung bình, Lỗi cảm biến, /
const BELL = /^Thông báo(, .+)?$/
const FARM_FILTER = /^Trang trại đang xem: .+, bấm để đổi$/
const HOUSE_FILTER = /^Nhà đang xem: /
const HOME = /^Phiếu công việc: \d+/

let device: AndroidDevice
let shotNumber = 0

async function capture(testInfo: TestInfo, name: string): Promise<void> {
  shotNumber += 1
  const file = await device.screenshot(`owner-${String(shotNumber).padStart(2, '0')}-${name}`)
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
  // Trang giữ chỗ đang cuộn khi đổi mục: kéo về đầu trước rồi mới vuốt dần xuống
  if (fromTop) for (let swipe = 0; swipe < 3; swipe += 1) await device.swipeDown()
  let missing = [...labels]
  // Mỗi bước cuộn 700 px, bằng khoảng 2/3 một lần vuốt nhanh
  const steps = Math.ceil(maxSwipes * 1.5)
  for (let swipe = 0; swipe <= steps && missing.length > 0; swipe += 1) {
    if (swipe > 0) await device.scrollStep()
    const nodes = await device.nodes()
    const isShown = (label: Label) =>
      nodes.some(node =>
        typeof label === 'string'
          ? node.text === label || node.description === label
          : label.test(node.text) || label.test(node.description),
      )
    missing = missing.filter(label => !isShown(label))
  }
  return missing.map(String)
}

async function expectBlocks(page: string, labels: Label[], maxSwipes?: number, fromTop = false): Promise<void> {
  expect.soft(await findMissing(labels, maxSwipes, fromTop), `${page}: các khối, nút còn thiếu so với web`).toEqual([])
}

// Danh sách trang trại: tab Trang trại nhớ màn con mở gần nhất nên lùi về gốc của tab
async function goToFarmList(): Promise<void> {
  await goToFarmListOf(device)
  await device.waitFor(FARM_CARD)
}

// Thẻ nhà nằm trong danh sách nhà của farm demo
async function openHouse(house: Label): Promise<void> {
  await goToFarmList()
  await open(FARM_CARD, 'Thêm nhà yến')
  await device.scrollTo(house)
  await open(house, 'Cài đặt nhà')
}

test.describe('Farm Owner: đủ màn như web, không chồng trang', () => {
  test.beforeAll(async () => {
    device = await openSignedInApp('owner')
  })

  test.afterAll(async () => {
    if (device) await signOut(device)
  })

  test('Trang chủ (web: dashboard): đủ khối, mỗi ô mở đúng màn và ‹ về Trang chủ', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Trang chủ')
    // Trang chủ giữ chỗ đã cuộn của bài trước
    await device.reveal(HOME)
    await capture(testInfo, 'home')
    await expectBlocks('Trang chủ', [
      /^\d+ trang trại · \d+ nhà yến$/,
      /^Thiết bị online: \d+\/\d+/,
      /^Khu vực ngoài ngưỡng: \d+/,
      HOME,
      /^Bảo trì: \d+/,
      /^Khuyến nghị: \d+/,
      /^Kiểm chứng cảnh báo: \d+/,
      /^Ngày chờ đánh giá: \d+/,
      /^Lần thu chờ xác nhận: \d+/,
      'Xem tất cả',
      /^Sức khoẻ và báo cáo: /,
      /^Thu hoạch: /,
    ])

    const shortcuts: { tile: RegExp; page: string; labels: Label[] }[] = [
      {
        tile: HOME,
        page: 'Phiếu công việc',
        // Ô đếm mọi farm nên màn mở ở "Tất cả trang trại": số liệu cần một farm (API bắt farmId), chọn farm ở bước sau
        labels: [
          'Xử lý sự cố',
          'Chọn một trang trại ở hàng lọc để xem số liệu xử lý sự cố',
          'Chưa đóng',
          'Đang làm',
          'Chờ thiết bị thay',
          REPAIR_WORK_ORDER,
        ],
      },
      {
        tile: /^Bảo trì: \d+/,
        page: 'Bảo trì định kỳ',
        labels: [/^Cần bảo trì/, 'Đã lên lịch', 'Tất cả kế hoạch', /^Vệ sinh béc phun, /],
      },
      {
        tile: /^Khuyến nghị: \d+/,
        page: 'Khuyến nghị',
        labels: [/^Chờ quyết định/, 'Đã chấp nhận', 'Đã đo hiệu quả', /^Thời gian trong ngưỡng dưới 90 %, /],
      },
      {
        tile: /^Kiểm chứng cảnh báo: \d+/,
        page: 'Kiểm chứng cảnh báo',
        labels: [
          'Tất cả',
          /^Chờ duyệt, \d+/,
          'Lọc theo loại cảnh báo',
          'Lọc theo mức độ cảnh báo',
          /^Tiếng ồn bất thường, A · Nhà điều khiển/,
        ],
      },
      { tile: /^Ngày chờ đánh giá: \d+/, page: 'Đánh giá ngày', labels: [/^Ngày chờ đánh giá \(\d+\)$/] },
      {
        tile: /^Lần thu chờ xác nhận: \d+/,
        page: 'Thu hoạch',
        labels: [FARM_FILTER, 'Ghi lần thu', 'Các lần thu', 'Chu kỳ thu', /^Sản lượng theo tháng \d{4}$/],
      },
      {
        tile: /^Sức khoẻ và báo cáo: /,
        page: 'Sức khoẻ và báo cáo',
        labels: ['Trạng thái ngày', 'Báo cáo', 'Ngày lệch', '7 ngày', '14 ngày', '30 ngày', 'Cần đánh giá'],
      },
      { tile: /^Thu hoạch: /, page: 'Thu hoạch', labels: [FARM_FILTER, HOUSE_FILTER] },
    ]
    for (const { tile, page, labels } of shortcuts) {
      await test.step(`${page} mở từ Trang chủ`, async () => {
        await device.reveal(tile)
        await open(tile, page)
        await expectBlocks(page, labels, 4)
        await capture(testInfo, `home-${page}`)
        if (page === 'Phiếu công việc') {
          // Chọn farm demo: thẻ Xử lý sự cố hiện MTTA, MTTR, bảo trì đúng hạn như web
          await device.reveal(FARM_FILTER)
          await device.tap(FARM_FILTER)
          await device.tap('Trại yến Demo A2')
          await expectBlocks(
            'Phiếu công việc › Trại yến Demo A2',
            [/^Thời gian xác nhận trung bình, /, /^Thời gian xử lý trung bình, /, /^Bảo trì đúng hạn, /],
            3,
            true,
          )
        }
        await backTo(tile)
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
    // Trang chủ giữ chỗ đã cuộn của bài trước
    await device.reveal(HOME)
    await doubleOpen('Trang chủ → Phiếu công việc', HOME, 'Phiếu công việc', HOME)
    await doubleOpen('Trang chủ → Bảo trì', /^Bảo trì: \d+/, 'Bảo trì định kỳ', /^Bảo trì: \d+/)
    await doubleOpen('Trang chủ → Khuyến nghị', /^Khuyến nghị: \d+/, 'Lọc trạng thái', /^Khuyến nghị: \d+/)
    await doubleOpen('Trang chủ → chuông', BELL, 'Tuỳ chọn thông báo', HOME)
    await doubleOpen('Trang chủ → Sức khoẻ', /^Sức khoẻ và báo cáo: /, 'Trạng thái ngày', /^Sức khoẻ và báo cáo: /)
    await doubleOpen('Trang chủ → Thu hoạch', /^Thu hoạch: /, 'Ghi lần thu', /^Thu hoạch: /)

    await goToFarmList()
    await doubleOpen('Trang trại → Thiết bị', 'Thiết bị', 'Lọc thiết bị theo tình trạng', FARM_CARD)
    await doubleOpen('Trang trại → cài đặt farm', 'Cài đặt Trại yến Demo A2', 'Cài đặt trang trại', FARM_CARD)
    await doubleOpen('Trang trại → danh sách nhà', FARM_CARD, 'Thêm nhà yến', FARM_CARD)
    await device.tap(FARM_CARD)
    await device.waitFor('Thêm nhà yến')
    await doubleOpen('Danh sách nhà → Thông tin nhà', 'Thông tin A · Nhà điều khiển', 'Sửa Thông tin nhà', 'Thêm nhà yến')
    await doubleOpen('Danh sách nhà → màn nhà', HOUSE_A, 'Cài đặt nhà', 'Thêm nhà yến')
    await device.tap(HOUSE_A)
    await device.waitFor('Phân tích nhà yến này')
    await doubleOpen('Màn nhà → Cài đặt nhà', 'Cài đặt nhà', 'Chọn phạm vi cài đặt', 'Phân tích nhà yến này')
    await device.tap(/^Việc & cảnh báo/)
    await doubleOpen('Màn nhà → phiếu', REPAIR_WORK_ORDER, 'Chi tiết phiếu công việc', REPAIR_WORK_ORDER)
    expect(stacked, 'Các lối mở bị chồng hai bản màn khi chạm hai lần liền').toEqual([])
  })

  test('Màn nhà (web: farms/:farmId/houses/:houseId, zones/:zoneId, relay-control, vision)', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_A)
    await test.step('Giám sát: camera, đàn chim, thời tiết, số đo, relay', async () => {
      await expectBlocks('Giám sát', [
        /^Hôm nay: Chim ra /,
        /^Ngoài nhà yến: /,
        /^Nhiệt độ .+An toàn/,
        /^Độ ẩm .+An toàn/,
        /^Ánh sáng /,
        /^NH3 /,
        /^CO2 /,
        /^Tiếng ồn /,
        /^Thiết bị chấp hành \(3\)/,
      ])
      await capture(testInfo, 'house-monitor')
    })
    await test.step('Relay: bộ điều khiển chưa kết nối thì khoá, có lối xem nhật ký relay', async () => {
      await device.reveal(/^Thiết bị chấp hành \(3\)/)
      await device.tap(/^Thiết bị chấp hành \(3\)/)
      await expectBlocks('Thiết bị chấp hành', [/^Bơm phun sương, /, /^Quạt, /, /^Loa, /, 'Xem nhật ký relay'], 4)
      await device.scrollTo('Xem nhật ký relay')
      await open('Xem nhật ký relay', /^Nhật ký relay/)
      await capture(testInfo, 'relay-log')
      await backTo('Phân tích nhà yến này')
    })
    await test.step('Việc & cảnh báo: cảnh báo, khuyến nghị, phiếu, bảo trì, ngày chờ chấm, lần thu, sản lượng', async () => {
      await device.tap(/^Việc & cảnh báo/)
      await expectBlocks('Việc & cảnh báo', [
        /^\d+ cảnh báo đang hiệu lực$/,
        /^Khuyến nghị chờ quyết định \(\d+\)$/,
        /^Phiếu công việc đang mở \(\d+\)$/,
        'Tạo phiếu công việc',
        /^Bảo trì đến hạn \(\d+\)$/,
        /^Ngày chờ đánh giá \(\d+\)$/,
        /^Lần thu chờ xác nhận \(\d+\)$/,
        /^Sản lượng tháng \d+: /,
      ])
      await capture(testInfo, 'house-work')
    })
    await test.step('Phân tích nhà này mở đúng nhà, ‹ về màn nhà', async () => {
      await open('Phân tích nhà yến này', /^A · Nhà điều khiển, .+bấm để đổi trang trại, nhà, Zone$/)
      await backTo('Phân tích nhà yến này')
    })
  })

  test('Cài đặt nhà: đủ mục; tham số chuyên môn chỉ đọc vì farm có chuyên gia (BR-22)', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_B)
    await open('Cài đặt nhà', 'Chọn phạm vi cài đặt')
    await expectBlocks('Cài đặt nhà › Nhà', [
      /^Giai đoạn nhà, /,
      /^Kế hoạch lắp đặt, /,
      /^Lịch trực, /,
      /^Camera AI, /,
      /^Mức giảm tỷ lệ về tổ, /,
      /^Lịch đếm chim, /,
      /^Bù phun sương theo thời tiết, /,
      /^Mức chỉ số sức khỏe, /,
    ])
    await device.tap('Khu vực')
    await device.waitFor(/^Ngưỡng môi trường, /)
    await expectBlocks('Cài đặt nhà › Khu vực', [
      /^Hệ số mờ, /,
      /^Tham số phát hiện, /,
      /^Mã QR tầng, /,
      /^Bộ điều khiển, /,
      /^Loa ru, /,
    ])
    await device.tap('Nhà')
    await device.tap('Khu vực')
    await device.tap(/^Ngưỡng môi trường, /)
    await device.waitFor('Chuyên gia của farm chỉnh mục này')
    await device.waitFor(/^Nhiệt độ \(°C\): từ /)
    expect(await device.isVisible(/^Sửa Ngưỡng môi trường/), 'Chủ trại không được sửa ngưỡng').toBe(false)
    await capture(testInfo, 'zone-thresholds-read-only')
    await backTo('Phân tích nhà yến này')
  })

  test('Thiết bị (web: devices, devices/onboarding): lọc, chi tiết, thêm và quản lý mở đúng tab Cài đặt nhà', async () => {
    const testInfo = test.info()
    await goToFarmList()
    await open('Thiết bị', 'Lọc thiết bị theo tình trạng')
    await expectBlocks(
      'Thiết bị',
      [FARM_FILTER, HOUSE_FILTER, /^Cần xử lý/, 'Đang hoạt động', 'Chờ kết nối', /^demo-ctl-a1, /, 'Thêm thiết bị'],
      3,
    )
    await capture(testInfo, 'devices')

    await test.step('Bộ điều khiển → Dời, thay hay gỡ → tab Khu vực → ‹ về Thiết bị', async () => {
      await device.tap(/^demo-ctl-a1, /)
      await expectBlocks(
        'Chi tiết bộ điều khiển',
        ['Khởi động lại', 'Cài lại Wi-Fi', /^Ngày kích hoạt: \d/, 'Bộ phận của bộ điều khiển'],
        4,
      )
      await device.scrollTo('Dời, thay hay gỡ thiết bị')
      await open('Dời, thay hay gỡ thiết bị', /^Bộ điều khiển, /)
      await capture(testInfo, 'devices-to-zone-settings')
      await backTo('Lọc thiết bị theo tình trạng')
    })
    await test.step('Camera → Địa chỉ camera, gỡ → tab Nhà → ‹ về Thiết bị', async () => {
      await device.scrollTo(/^demo-cam-b1, /)
      await device.tap(/^demo-cam-b1, /)
      await device.scrollTo('Địa chỉ camera, gỡ thiết bị')
      await open('Địa chỉ camera, gỡ thiết bị', /^Camera AI, /)
      await backTo('Lọc thiết bị theo tình trạng')
    })
    await test.step('Thêm thiết bị ở mọi nhà: chọn nhà trước', async () => {
      await device.scrollTo('Thêm thiết bị')
      await open('Thêm thiết bị', 'Chọn nhà yến')
      await open('D · Nhà phụ', 'Chọn phạm vi cài đặt')
      await backTo('Lọc thiết bị theo tình trạng')
    })
    await backTo(FARM_CARD)
  })

  test('Phân tích (web: analytics 3 nhóm, vision): đủ mục, có NH3/CO2 và quy mô đàn', async () => {
    const testInfo = test.info()
    await openHouse(HOUSE_B)
    await test.step('Đàn chim của nhà B', async () => {
      await open(/^Hôm nay: Chim ra /, 'Chim ra / về')
      await expectBlocks('Đàn chim', ['Quy mô đàn theo thời gian', 'Theo tuần', 'Theo tháng', 'Kỳ gần nhất', 'So với kỳ trước'])
      await capture(testInfo, 'analytics-flock-size')
    })
    await backTo('Phân tích nhà yến này')
    await openHouse(HOUSE_A)
    await open('Phân tích nhà yến này', 'Nhóm phân tích')
    await test.step('Môi trường', async () => {
      await device.tap('Môi trường')
      await device.tap('Theo thời gian')
      await expectBlocks(
        'Phân tích › Môi trường',
        [
          'Theo thời gian',
          'Dự báo',
          'So sánh Zone',
          'Tương quan',
          /Môi trường trong nhà theo thời gian/,
          'Khí NH3',
          'Khí CO2',
          /^NH3 cao nhất trong kỳ/,
          /^CO2 cao nhất trong kỳ/,
        ],
        8,
        true,
      )
      await capture(testInfo, 'analytics-gases')
    })
    await test.step('Thiết bị', async () => {
      await device.reveal('Nhóm phân tích')
      await device.tap('Thiết bị')
      await expectBlocks('Phân tích › Thiết bị', ['Báo cáo sức khoẻ', 'Vận hành tự động', 'Gợi ý hệ số'], 1)
      await device.reveal('Vận hành tự động')
      await device.tap('Vận hành tự động')
      await device.scrollTo('Xem nhật ký relay', 10)
    })
    await test.step('So sánh nhà (web: analytics?tab=houses)', async () => {
      await device.reveal('Nhóm phân tích')
      await open('So sánh nhà', 'Chọn kỳ so sánh')
      await expectBlocks(
        'So sánh nhà',
        [
          'So sánh các nhà yến',
          '7 ngày',
          '30 ngày',
          '90 ngày',
          'Thời gian trong ngưỡng',
          'Ngày trạng thái Tốt',
          'Tỷ lệ về trung bình',
          'Thời gian xử lý trung bình',
          'Điện năng (ước tính)',
          'Sản lượng chu kỳ gần nhất',
        ],
        8,
        true,
      )
      await capture(testInfo, 'analytics-houses')
    })
  })

  test('Cảnh báo (web: alerts, alert-verdicts): đủ trạng thái; farm có chuyên gia thì chủ trại không kết luận được', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Cảnh báo')
    await expectBlocks(
      'Cảnh báo',
      [
        'Bộ lọc',
        'Cài đặt thông báo',
        'Chưa xử lý',
        /^Chờ duyệt/,
        'Đã xác nhận',
        /^Khẩn cấp: /,
        /^Cao: /,
        /^Trung bình: /,
        /^Thấp: /,
        SENSOR_ALERT,
      ],
      2,
    )
    await capture(testInfo, 'alerts')
    await open(/^Trung bình, Tiếng ồn bất thường, /, 'Chi tiết cảnh báo')
    await device.waitFor('Đi tới khu vực')
    expect(await device.isVisible('Xác nhận đúng'), 'Chủ trại không kết luận thay chuyên gia (BR-22)').toBe(false)
    expect(await device.isVisible('Bác bỏ')).toBe(false)
    await capture(testInfo, 'inferred-alert-detail')
    await backTo('Bộ lọc')
  })

  test('Sức khoẻ, báo cáo (web: health, health/report): nhà và tất cả nhà, có xuất CSV', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Trang chủ')
    await device.reveal(/^Sức khoẻ và báo cáo: /)
    await open(/^Sức khoẻ và báo cáo: /, 'Trạng thái ngày')
    await device.tap(HOUSE_FILTER)
    await open('Tất cả nhà', 'Nhà đang xem: Tất cả nhà, bấm để đổi')
    await expectBlocks('Trạng thái ngày, tất cả nhà', ['Chia sẻ CSV'], 10)
    await capture(testInfo, 'health-all-houses')
    await backTo(/^Sức khoẻ và báo cáo: /)
  })

  test('Trang trại, thành viên (web: farms): cài đặt farm, thành viên, chuyên môn chỉ xem', async () => {
    const testInfo = test.info()
    await goToFarmList()
    await open('Cài đặt Trại yến Demo A2', 'Cài đặt trang trại')
    await expectBlocks('Cài đặt trang trại', [
      'Sửa Thông tin trang trại',
      'Tên trang trại: Trại yến Demo A2',
      /^Vĩ độ: /,
      'Chuyên gia của farm, Demo Domain Expert',
      /^Hồ sơ cấu hình, /,
      /^Luật khuyến nghị, /,
    ])
    await capture(testInfo, 'farm-settings')
    await test.step('Hồ sơ cấu hình (web: profiles) chỉ xem', async () => {
      await device.scrollTo(/^Hồ sơ cấu hình, /)
      await open(/^Hồ sơ cấu hình, /, 'Chọn phạm vi hồ sơ')
      await device.waitFor('Chuyên gia của farm chỉnh mục này')
      await backTo(/^Hồ sơ cấu hình, /)
    })
    await test.step('Luật khuyến nghị (web: recommendation-rules) chỉ xem', async () => {
      await open(/^Luật khuyến nghị, /, /^Thời gian trong ngưỡng dưới 90 %, /)
      await device.waitFor('Chuyên gia của farm chỉnh mục này')
      await backTo(/^Hồ sơ cấu hình, /)
    })
    await backTo(FARM_CARD)
    await test.step('Tạo trang trại', async () => {
      await open('Tạo trang trại', 'Trang trại mới, Một trang trại là một địa điểm. Nhà yến ở nơi khác thì tạo trang trại khác')
      await expectBlocks('Tạo trang trại', ['Tên trang trại', 'Địa chỉ', 'Vĩ độ', 'Kinh độ', 'Lấy vị trí hiện tại'], 2)
      await backTo(FARM_CARD)
    })
  })

  test('Tài khoản (web: settings, notifications, history, reviews): đủ mục, mỗi mục ‹ về Tài khoản', async () => {
    const testInfo = test.info()
    await goToTab(device, 'Tài khoản')
    await device.waitFor('Chủ trại')
    await capture(testInfo, 'account')
    const rows: { row: Label; expected: Label; labels: Label[] }[] = [
      { row: /^Thông báo, /, expected: 'Mục của chuông', labels: ['Tuỳ chọn thông báo', /^Cảnh báo, \d+$/] },
      { row: /^Báo cáo sức khỏe, /, expected: 'Tạo báo cáo', labels: [/^Báo cáo đã xuất/] },
      { row: /^Chấm điểm ngày, /, expected: 'Trạng thái ngày', labels: ['Cần đánh giá'] },
      {
        row: /^Cài đặt thông báo, /,
        expected: 'Kênh nhận cảnh báo',
        labels: ['Thông báo đẩy', 'Telegram', 'Giờ yên lặng', 'Liên kết Telegram', 'Kênh theo mức cảnh báo'],
      },
      { row: /^Thành viên farm, /, expected: 'Mời thành viên', labels: [/^Thành viên \(\d+\)$/, /^Lời mời đang chờ \(\d+\)$/] },
      { row: 'Đổi mật khẩu', expected: 'Mật khẩu hiện tại', labels: [] },
      { row: 'Chính sách quyền riêng tư', expected: 'Quay lại', labels: [] },
    ]
    for (const { row, expected, labels } of rows) {
      await test.step(`Tài khoản → ${String(row)}`, async () => {
        await device.reveal(row)
        await open(row, expected)
        await expectBlocks(String(row), labels, 4)
        await backTo(row)
      })
    }
    await test.step('Hoạt động chuyên gia (web: history, reviews): ba danh sách', async () => {
      await goToTab(device, 'Trang chủ')
      await device.reveal('Xem tất cả')
      await open('Xem tất cả', 'Hoạt động chuyên gia')
      await expectBlocks(
        'Hoạt động chuyên gia',
        ['Quyết định', 'Tham số', 'Đề xuất', 'Trang trại đang xem: Tất cả trang trại, bấm để đổi'],
        1,
      )
      await backTo('Xem tất cả')
    })
  })

  test('Vòng nhà C → khuyến nghị → ‹ và đổi tab rồi quay lại: danh sách nhà không nhân đôi', async () => {
    await openHouse(HOUSE_C)
    await device.tap(/^Việc & cảnh báo/)
    const recommendation = /^Thời gian trong ngưỡng dưới 90 %, /
    await open(recommendation, 'Đề xuất khi chấp nhận')
    await capture(test.info(), 'house-c-recommendation')
    // "Đóng" là lớp nền mờ phủ cả màn, giữa nhãn lại trúng bảng: chạm phần nền ở trên bảng
    await device.tapPoint(540, 400)
    await device.waitForGone('Đề xuất khi chấp nhận')
    await capture(test.info(), 'recommendations-after-close')
    await device.waitFor(/^Thời gian trong ngưỡng dưới 90 %, .*Chờ quyết định/)
    await backTo(recommendation)
    await backTo('Thêm nhà yến')
    await backTo(FARM_CARD)
    // Đổi tab qua lại không để lại bản thứ hai của danh sách trang trại
    for (const tab of ['Phân tích', 'Cảnh báo', 'Trang trại'] as const) await device.tap(tab)
    await device.waitFor(FARM_CARD)
    expect(await device.isVisible('Quay lại')).toBe(false)
  })
})
