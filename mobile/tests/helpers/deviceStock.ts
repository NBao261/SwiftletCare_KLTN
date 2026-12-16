import { E2E_BACKEND_PORT } from './androidEnv'
import { PASSWORD, ROLE_ACCOUNTS } from './appSession'

// Dữ liệu cho flow lắp thiết bị, dựng qua API của backend e2e (database trên máy):
// - kho thiết bị là việc của Administrator trên web console (FARM-FR-003): mỗi lần chạy nhập kho nhãn mới
//   (mã thiết bị + mã kích hoạt), Farm Owner nhập tay nhãn đó trên app như khi không quét được QR;
// - farm và nhà có sẵn mà flow lắp thiết bị vào: tạo nếu chưa có, dùng lại nếu đã có;
// - xong test thì gỡ thiết bị vừa lắp để nhà về như cũ cho lần chạy sau
const API_URL = `http://localhost:${E2E_BACKEND_PORT}`
const ADMIN_EMAIL = 'admin@swiftletcare.dev'

export interface StockedDevice {
  deviceId: string
  activationKey: string
}

interface NamedRecord {
  _id: string
  name: string
}

export async function request(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  accessToken?: string,
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new Error(`${method} ${path} trả ${response.status}: ${JSON.stringify(payload)}`)
  return (payload as { data?: unknown } | null)?.data
}

export function readRecord(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Backend trả về không có data')
  return data as Record<string, unknown>
}

export function readList<T>(data: unknown): T[] {
  if (!Array.isArray(data)) throw new Error('Backend trả về không phải danh sách')
  return data as T[]
}

export async function signInAs(email: string): Promise<string> {
  const data = readRecord(await request('POST', '/auth/login', undefined, { email, password: PASSWORD }))
  if (typeof data.accessToken !== 'string') throw new Error(`Đăng nhập ${email} không trả accessToken`)
  return data.accessToken
}

export function signInAsOwner(): Promise<string> {
  return signInAs(ROLE_ACCOUNTS.owner)
}

// Farm của chủ trại theo tên, có nhà theo tên với một khu vực: thiếu phần nào thì tạo phần đó; trả id của nhà và khu vực
export async function ensureFarmHouse(
  ownerToken: string,
  place: { farmName: string; houseName: string; zoneName: string },
): Promise<{ houseId: string; zoneId: string }> {
  const farms = readList<NamedRecord>(await request('GET', '/farms', ownerToken))
  const farm =
    farms.find(item => item.name === place.farmName) ??
    (readRecord(
      await request('POST', '/farms', ownerToken, {
        name: place.farmName,
        address: 'Phước Hậu, Long Hồ, Vĩnh Long',
        // Toạ độ bắt buộc khi tạo farm (FARM-FR-001); chỉ để có thời tiết, không ảnh hưởng flow
        coordinates: { lat: 10.2, lng: 105.95 },
      }),
    ) as unknown as NamedRecord)

  const houses = readList<NamedRecord>(await request('GET', `/farms/${farm._id}/houses`, ownerToken))
  const house =
    houses.find(item => item.name === place.houseName) ??
    (readRecord(
      await request('POST', `/farms/${farm._id}/houses`, ownerToken, { name: place.houseName, floors: 1 }),
    ) as unknown as NamedRecord)

  const zones = readList<NamedRecord>(await request('GET', `/farms/houses/${house._id}/zones`, ownerToken))
  const zone =
    zones.find(item => item.name === place.zoneName) ??
    (readRecord(
      await request('POST', `/farms/houses/${house._id}/zones`, ownerToken, { name: place.zoneName, floor: 1 }),
    ) as unknown as NamedRecord)
  return { houseId: house._id, zoneId: zone._id }
}

// Bộ điều khiển giả lập (cờ simulated, app ghi rõ là giả lập) nhập kho rồi đăng ký vào khu vực như quét nhãn; trả mật khẩu broker
// để test nối MQTT thay cho thiết bị thật
export async function registerSimulatedController(ownerToken: string, zoneId: string, deviceId: string): Promise<string> {
  const adminToken = await signInAs(ADMIN_EMAIL)
  const stock = readRecord(
    await request('POST', '/admin/provisioned-devices', adminToken, { device_id: deviceId, kind: 'SENSOR', simulated: true }),
  )
  if (typeof stock.secret_key !== 'string' || typeof stock.broker_secret !== 'string') {
    throw new Error(`Kho không trả mã của ${deviceId}`)
  }
  await request('POST', '/devices/sensor-nodes/register', ownerToken, {
    device_id: deviceId,
    zone_id: zoneId,
    secret_key: stock.secret_key,
  })
  return stock.broker_secret
}

// Nhập vào kho một controller và một camera chưa kích hoạt. Mã bắt đầu bằng "demo-" để seed:demo dọn khỏi kho
export async function stockDevices(runId: string): Promise<{ controller: StockedDevice; camera: StockedDevice }> {
  const adminToken = await signInAs(ADMIN_EMAIL)
  const stock = async (deviceId: string, kind: 'SENSOR' | 'CAMERA'): Promise<StockedDevice> => {
    const data = readRecord(await request('POST', '/admin/provisioned-devices', adminToken, { device_id: deviceId, kind }))
    if (typeof data.secret_key !== 'string') throw new Error(`Kho không trả mã kích hoạt của ${deviceId}`)
    return { deviceId, activationKey: data.secret_key }
  }
  return {
    controller: await stock(`demo-e2e-ctl-${runId}`, 'SENSOR'),
    camera: await stock(`demo-e2e-cam-${runId}`, 'CAMERA'),
  }
}

const DECOMMISSION_REASON = 'Dọn thiết bị của test e2e'

// Gỡ các thiết bị test đã lắp (FARM-FR-008); thiết bị chưa lắp tới (test hỏng giữa chừng) thì bỏ qua.
// force: thiết bị giả lập còn ONLINE thì backend đòi xác nhận mất giám sát
export async function decommissionDevices(
  ownerToken: string,
  deviceIds: { controller?: string; camera?: string },
): Promise<void> {
  const body = { reason: DECOMMISSION_REASON, force: true }
  if (deviceIds.controller) {
    const controllers = readList<{ _id: string; device_id: string }>(
      await request('GET', '/devices/sensor-nodes?limit=100', ownerToken),
    )
    const controller = controllers.find(item => item.device_id === deviceIds.controller)
    if (controller) await request('POST', `/devices/sensor-nodes/${controller._id}/decommission`, ownerToken, body)
  }
  if (deviceIds.camera) {
    const cameras = readList<{ _id: string; device_id: string }>(
      await request('GET', '/devices/camera-nodes?limit=100', ownerToken),
    )
    const camera = cameras.find(item => item.device_id === deviceIds.camera)
    if (camera) await request('POST', `/devices/camera-nodes/${camera._id}/decommission`, ownerToken, body)
  }
}
