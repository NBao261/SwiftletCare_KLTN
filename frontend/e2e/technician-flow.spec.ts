import { expect, test, type Page } from '@playwright/test';
import { demoFarm, signIn, type DemoApi } from './helpers/demoApi';
import { setScope, sidebar, signInUi, trackCrashes, type UiScope } from './helpers/ui';

// Luồng của Kỹ thuật viên trên web (seed:demo): cảnh báo, thiết bị và ca trực ở nhà được giao; phần việc còn lại ở điện thoại
test.describe.configure({ mode: 'serial' });

interface Alert {
  _id: string;
  type: string;
  status: string;
  site_cause?: { cause: string };
}

// Cảnh báo thiết bị có ô "nguyên nhân tìm thấy tại chỗ" (constants/siteCause.ts)
const CAUSE_ALERT_TYPES = ['MISTING_INEFFECTIVE', 'ACTUATOR_FAULT', 'SENSOR_FAULT', 'RS485_BUS_FAILURE', 'SPEAKER_FAILURE'];

let farmId = '';
let houseA = '';
let zoneA = '';

test.beforeAll(async ({ request }) => {
  const farm = await demoFarm(await signIn(request, 'owner'));
  farmId = farm.farmId;
  houseA = farm.house('A')._id;
  zoneA = (await farm.zoneOf('A'))._id;
});

// Đăng nhập kỹ thuật viên, đặt phạm vi rồi mở đúng trang
async function openAsTechnician(page: Page, path: string, scope?: UiScope): Promise<string[]> {
  const crashes = trackCrashes(page);
  await signInUi(page, 'technician');
  if (scope) await setScope(page, scope);
  await page.goto(path);
  return crashes;
}

// Cảnh báo lỗi cảm biến của nhà A, nơi kỹ thuật viên ghi được nguyên nhân tại chỗ
async function sensorFaultAlert(api: DemoApi): Promise<Alert> {
  const alerts = await api.data<Alert[]>(await api.get(`/alerts?farmId=${farmId}&limit=100`));
  const ofHouseA = alerts.filter(alert => alert.type === 'SENSOR_FAULT' && CAUSE_ALERT_TYPES.includes(alert.type));
  const found = ofHouseA.find(alert => alert.status === 'ACTIVE') ?? ofHouseA.find(alert => alert.site_cause);
  expect(found, 'cảnh báo lỗi cảm biến của DS — chạy `npm run seed:demo`').toBeTruthy();
  return found!;
}

// Một hàng của bảng cảnh báo là nút bấm (mở ngăn chi tiết), không phải hàng bảng thường
function sensorFaultRow(page: Page) {
  return page.getByRole('button')
    .filter({ hasText: 'Lỗi cảm biến' })
    .filter({ hasText: 'A · Nhà điều khiển' })
    .first();
}

test('T1 — đăng nhập vào trang cảnh báo, menu chỉ có phần việc của kỹ thuật viên', async ({ page }) => {
  const crashes = trackCrashes(page);
  await signInUi(page, 'technician');
  await expect(page).toHaveURL(/\/alerts$/);

  // Việc của thợ tại nhà được giao (G-33); không có trang quyết định của chuyên gia (cả lịch đếm và vòng đếm, BR-22), phân tích, tham số, cài đặt hệ thống
  for (const label of ['Cảnh báo', 'Tổng quan', 'Chim ra vào', 'Sức khoẻ & báo cáo', 'Công việc', 'Điều khiển tay', 'Thiết bị', 'Trang trại', 'Thu hoạch']) {
    await expect(sidebar(page).getByRole('link', { name: label })).toBeVisible();
  }
  for (const label of ['Hàng đợi việc', 'Kiểm chứng cảnh báo', 'Luật khuyến nghị', 'Phân tích', 'Tham số điều khiển', 'Cài đặt đếm chim', 'Cài đặt']) {
    await expect(sidebar(page).getByRole('link', { name: label, exact: true })).toHaveCount(0);
  }
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T2 — cảnh báo của nhà được giao mở được ngăn chi tiết (ALERT-FR-007)', async ({ page, request }) => {
  const tech = await signIn(request, 'technician');
  const alert = await sensorFaultAlert(tech);

  const crashes = await openAsTechnician(page, '/alerts');
  const row = sensorFaultRow(page);
  await expect(row).toBeVisible();

  // Bấm cả hàng là mở ngăn chi tiết (cột thao tác chỉ lặp lại việc này)
  await row.click();
  await expect(page.getByRole('heading', { name: 'Lỗi cảm biến' })).toBeVisible();

  // Ngăn chi tiết đọc đúng cảnh báo đang mở: trạng thái của nó khớp dữ liệu máy chủ
  const statusLabel = alert.status === 'ACTIVE' ? 'Chờ xác nhận' : 'Đã xác nhận';
  await expect(page.getByText(statusLabel, { exact: true }).first()).toBeVisible();
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T3 — xác nhận cảnh báo kèm nguyên nhân tìm thấy tại chỗ (ALERT-FR-009, 018)', async ({ page, request }) => {
  const tech = await signIn(request, 'technician');
  const alert = await sensorFaultAlert(tech);

  const crashes = await openAsTechnician(page, '/alerts');
  const row = sensorFaultRow(page);
  await expect(row).toBeVisible();
  await row.click();
  const acknowledgeInDrawer = page.getByRole('dialog', { name: 'Lỗi cảm biến' }).getByRole('button', { name: 'Xác nhận' });

  // Xác nhận chỉ làm được một lần: lần chạy sau ngăn chi tiết chỉ còn ghi lại nguyên nhân đã nhập
  if (alert.status !== 'ACTIVE') {
    await expect(acknowledgeInDrawer).toHaveCount(0);
    await expect(page.getByText('Nguyên nhân tại chỗ')).toBeVisible();
    expect(alert.site_cause?.cause, 'nguyên nhân đã ghi ở lần chạy trước').toBeTruthy();
    expect(crashes, crashes.join('\n')).toHaveLength(0);
    return;
  }

  await acknowledgeInDrawer.click();
  const form = page.getByRole('dialog');
  await expect(page.getByRole('heading', { name: 'Xác nhận cảnh báo' })).toBeVisible();
  await form.getByRole('button', { name: 'Cảm biến', exact: true }).click();
  await page.locator('#acknowledge-note').fill('E2E: đã kiểm tra tại nhà, dây cảm biến lỏng');
  const saving = page.waitForResponse(
    response => response.url().includes(`/alerts/${alert._id}/acknowledge`) && response.request().method() === 'PUT',
  );
  await form.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  expect((await saving).ok()).toBe(true);
  await expect(page.getByText('Đã xác nhận cảnh báo')).toBeVisible();

  const saved = await tech.data<Alert>(await tech.get(`/alerts/${alert._id}`));
  expect(saved.status).toBe('ACKNOWLEDGED');
  expect(saved.site_cause?.cause).toBe('SENSOR');
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T4 — thiết bị của nhà được giao: danh sách của Farm Owner, mở khung chi tiết thiết bị, nút khởi động lại khoá kèm lý do khi thiết bị chưa online (FARM-FR-013, 015)', async ({ page }) => {
  const crashes = await openAsTechnician(page, '/devices', { farmId, houseId: houseA, zoneId: zoneA });

  // Mở thẳng chip "Cần xử lý" khi có việc; xem "Tất cả" cho chắc thấy hết thiết bị
  await page.getByRole('group', { name: 'Lọc theo trạng thái thiết bị' }).getByRole('button', { name: /Tất cả/ }).click();
  // Danh sách ghi nhà và Zone của từng thiết bị; trang trại đã có ở thanh phạm vi
  await expect(page.getByText('A · Nhà điều khiển', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('A · Tầng 1', { exact: true }).first()).toBeVisible();

  // Bấm một thiết bị mở khung chi tiết bên phải, vẫn ở /devices; bộ điều khiển demo chưa từng kết nối nên nút khởi động lại bị khoá và ghi lý do
  await page.getByRole('button', { name: /demo-ctl-a1/ }).first().click();
  const drawer = page.getByRole('dialog', { name: 'demo-ctl-a1' });
  await expect(drawer).toBeVisible();
  await expect(page).toHaveURL(/\/devices$/);
  await expect(drawer.getByText(/A · Nhà điều khiển/)).toBeVisible();
  const restart = drawer.getByRole('button', { name: 'Khởi động lại' });
  await expect(restart).toBeDisabled();
  await expect(restart).toHaveAttribute('title', /chỉ khởi động lại từ xa được khi đang online/);
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T5 — nhà được giao: ca trực của chính mình, xổ các Zone rồi mở trang thiết bị (AUTH-FR-013, 014)', async ({ page }) => {
  const crashes = await openAsTechnician(page, '/farms');
  await expect(page.getByRole('heading', { name: 'A · Nhà điều khiển' })).toBeVisible();

  // Mỗi nhà ghi ca trực của chính kỹ thuật viên này, hoặc ghi rõ là chưa có ca
  await expect(page.getByText(/Ca trực của bạn|Chưa có ca trực ở nhà này/).first()).toBeVisible();

  // Bấm một nhà xổ các Zone (nhà đang có việc cần xử lý mở sẵn); từ đó mở thiết bị của Zone hoặc của cả nhà
  const toggle = page.getByRole('button', { name: /^Xem các Zone của/ }).first();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(page.getByRole('button', { name: /đang online/i }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Xem thiết bị của cả nhà' }).first().click();
  await expect(page).toHaveURL(/\/devices/);
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T6 — trang của vai trò khác bị chặn (Report 3 §2.4)', async ({ page }) => {
  const crashes = await openAsTechnician(page, '/overview');
  await expect(page).toHaveURL(/\/403$/);

  for (const path of ['/domain-expert/queue', '/domain-expert/alert-verdicts']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/403$/);
  }
  // thiết lập thiết bị mở cho thợ ở nhà được giao (G-34)
  await page.goto('/devices/onboarding');
  await expect(page).toHaveURL(/\/devices\/onboarding$/);
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T7 — công việc của nhà được giao: phiếu (Giao cho tôi, không tạo phiếu), bảo trì, khuyến nghị chỉ đọc (G-33)', async ({ page }) => {
  const crashes = await openAsTechnician(page, '/work-orders');
  await expect(page).toHaveURL(/\/work-orders$/);
  await expect(page.getByRole('button', { name: 'Giao cho tôi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo phiếu công việc' })).toHaveCount(0);

  for (const path of ['/maintenance', '/recommendations']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(new RegExp(`${path}$`));
  }
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T8 — đánh giá ngày và thu hoạch của nhà được giao: không có mức chỉ số, ghi được đợt thu (G-33)', async ({ page }) => {
  const crashes = await openAsTechnician(page, '/health');
  await expect(page).toHaveURL(/\/health$/);
  await expect(page.getByRole('button', { name: 'Mức chỉ số' })).toHaveCount(0);

  await page.goto('/harvests');
  await expect(page).toHaveURL(/\/harvests$/);
  // Kỹ thuật viên ghi đợt thu (chờ chủ nhà yến xác nhận)
  await expect(page.getByRole('button', { name: 'Ghi đợt thu hoạch' })).toBeVisible();
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T9 — theo dõi nhà được giao: tổng quan, điều khiển tay, đàn chim, phân tích; vòng đếm của chuyên gia (G-33, BR-22)', async ({ page }) => {
  const crashes = await openAsTechnician(page, '/dashboard');
  for (const path of ['/dashboard', '/relay-control', '/vision', '/analytics']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(new RegExp(`${path}$`));
  }
  await page.goto('/domain-expert/counting-ring');
  await expect(page).toHaveURL(/\/403$/);
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});

test('T10 — tham số, lịch đếm, luật thời tiết chỉ đọc (G-33)', async ({ page }) => {
  const crashes = await openAsTechnician(page, '/domain-expert/tuning');
  for (const path of ['/domain-expert/tuning', '/domain-expert/counting-schedule', '/domain-expert/weather-rules']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(new RegExp(`${path}$`));
    // Huy hiệu quyền ở header: mở nút (i) thấy câu bắt đầu bằng "Chỉ xem."
    await page.getByRole('banner').getByRole('button', { name: 'Giải thích' }).click();
    await expect(page.getByText('Chỉ xem.', { exact: true }), path).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Thêm luật' })).toHaveCount(0);
  expect(crashes, crashes.join('\n')).toHaveLength(0);
});
