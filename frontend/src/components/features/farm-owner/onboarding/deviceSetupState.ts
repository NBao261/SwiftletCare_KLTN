import type { FarmHouseZonePickerValue } from '@/components/features/technician/devices/FarmHouseZonePicker'
import type { DeviceType } from '@/components/features/farm-owner/onboarding/onboardingTypes'
import type { DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory'
import type { InstallationPlanLine } from '@/types/installation.types'
import type { WorkOrder } from '@/types/workOrder.types'

// Trang thiết lập thiết bị; vị trí truyền qua history state, không đưa id lên URL (FE_Design 13.16)
export const DEVICE_SETUP_PATH = '/devices/onboarding'

// Mở từ trang Zone hay phiếu lắp đặt: điền sẵn trang trại, nhà, Zone (camera không có Zone), loại và mã thiết bị, bỏ qua bước chọn vị trí
export interface DeviceSetupState {
  location: Partial<FarmHouseZonePickerValue>
  // Không có = Bộ điều khiển (mở từ trang Zone)
  deviceType?: DeviceType
  // Mã thiết bị của dòng kế hoạch lắp đặt: điền sẵn ô mã, người dùng chỉ quét hoặc nhập mã kích hoạt
  deviceId?: string
  // Thiết bị đã đăng ký mà chưa kết nối: nối lại ở bước Wi-Fi (Bộ điều khiển) hoặc chờ kết nối (camera), không xác thực lại
  deviceDbId?: string
  // Trang đã mở thiết lập; xong thì quay lại đó (mặc định là danh sách thiết bị)
  returnTo?: string
}

// Bộ điều khiển cần đủ trang trại, nhà, Zone; camera gắn vào nhà nên chỉ cần trang trại và nhà
export function isDeviceSetupState(state: unknown): state is DeviceSetupState {
  if (typeof state !== 'object' || state === null) return false
  const { location, deviceType } = state as { location?: Partial<FarmHouseZonePickerValue>; deviceType?: DeviceType }
  if (!location?.farmId || !location.houseId) return false
  return deviceType === 'CAMERA_NODE' || Boolean(location.zoneId)
}

// Phiếu lắp đặt → trạng thái mở thiết lập đúng thiết bị của phiếu. Dòng kế hoạch cho biết loại và mã máy;
// chưa tải được dòng thì suy từ phiếu: phiếu của camera không có Zone
export function installationSetupState(
  order: Pick<WorkOrder, 'farm_id' | 'house_id' | 'zone_id'>,
  line?: Pick<InstallationPlanLine, 'kind' | 'device_id'> | null,
  returnTo = '/work-orders',
): DeviceSetupState {
  const isCamera = line ? line.kind === 'CAMERA' : !order.zone_id
  return {
    location: { farmId: order.farm_id, houseId: order.house_id, ...(!isCamera && order.zone_id ? { zoneId: order.zone_id } : {}) },
    deviceType: isCamera ? 'CAMERA_NODE' : 'SENSOR_NODE',
    ...(line?.device_id ? { deviceId: line.device_id } : {}),
    returnTo,
  }
}

// "Thiết lập lại" của thiết bị đã đăng ký nhưng chưa kết nối: vào thẳng bước nối lại, đúng loại, nhà, Zone và mã máy
export function resumeSetupState(
  device: Pick<DeviceItem, 'id' | 'deviceId' | 'type' | 'houseId' | 'zoneId'>, farmId: string, returnTo = '/devices',
): DeviceSetupState {
  const isCamera = device.type === 'camera'
  return {
    location: { farmId, houseId: device.houseId, ...(!isCamera && device.zoneId ? { zoneId: device.zoneId } : {}) },
    deviceType: isCamera ? 'CAMERA_NODE' : 'SENSOR_NODE',
    deviceId: device.deviceId,
    deviceDbId: device.id,
    returnTo,
  }
}

// Bước nối lại: Bộ điều khiển có 4 bước (Wi-Fi là bước 3), camera có 3 bước (chờ kết nối là bước cuối)
export const RESUME_STEP = 2

// Tiến trình giữ lại khi tải lại trang: chỉ từ lúc thiết bị đã đăng ký. Không lưu mã kích hoạt trên nhãn
export interface SetupProgress {
  // Người đang thiết lập: người khác đăng nhập trong cùng tab không nhận lại tiến trình này
  userId: string
  step: number
  deviceType: DeviceType
  location: Partial<FarmHouseZonePickerValue>
  deviceId: string
  deviceDbId: string
  returnTo?: string
}

const PROGRESS_KEY = 'swiftletcare.deviceSetupProgress'

function isProgress(value: unknown): value is SetupProgress {
  if (typeof value !== 'object' || value === null) return false
  const progress = value as Partial<SetupProgress>
  return typeof progress.userId === 'string' && typeof progress.step === 'number' && Boolean(progress.deviceDbId) && typeof progress.deviceId === 'string'
    && (progress.deviceType === 'SENSOR_NODE' || progress.deviceType === 'CAMERA_NODE') && typeof progress.location === 'object'
}

// sessionStorage có thể bị chặn hoặc hỏng: bỏ qua, trang vẫn chạy
export function saveSetupProgress(progress: SetupProgress, storage: Pick<Storage, 'setItem'> = sessionStorage): void {
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(progress))
  } catch {
    // không lưu được thì chỉ mất việc giữ tiến trình
  }
}

export function loadSetupProgress(userId: string | undefined, storage: Pick<Storage, 'getItem'> = sessionStorage): SetupProgress | undefined {
  try {
    const stored: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? 'null')
    return userId && isProgress(stored) && stored.userId === userId ? stored : undefined
  } catch {
    return undefined
  }
}

export function clearSetupProgress(storage: Pick<Storage, 'removeItem'> = sessionStorage): void {
  try {
    storage.removeItem(PROGRESS_KEY)
  } catch {
    // như trên
  }
}
