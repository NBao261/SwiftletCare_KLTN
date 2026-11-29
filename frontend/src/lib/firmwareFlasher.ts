// Ghi ảnh cài đặt (ghi từ 0x0) vào ESP32 qua cổng USB bằng esptool-js, bản JavaScript chính thức của Espressif
import SparkMD5 from 'spark-md5'

// Vùng NVS (firmware/platformio.ini → min_spiffs.csv): trạm nạp ghi đè cả vùng bằng mã thiết bị và mật khẩu broker
export const NVS_START = 0x9000
export const NVS_END = 0xE000

// So "x.y.z": âm khi a cũ hơn b
export function compareVersions(a: string, b: string): number {
  const partsA = a.split('.').map(part => Number.parseInt(part, 10) || 0)
  const partsB = b.split('.').map(part => Number.parseInt(part, 10) || 0)
  for (let index = 0; index < 3; index++) {
    if ((partsA[index] ?? 0) !== (partsB[index] ?? 0)) return (partsA[index] ?? 0) - (partsB[index] ?? 0)
  }
  return 0
}

// Dòng chào khi khởi động in "Firmware vX.Y.Z " (backend kiểm cùng chuỗi): điền sẵn phiên bản khi chọn file
const BANNER = /Firmware v(\d+\.\d+\.\d+)[ \0]/

export function detectFirmwareVersion(image: Uint8Array): string | null {
  // latin1: mỗi byte một ký tự, không hỏng vì dữ liệu nhị phân
  return BANNER.exec(new TextDecoder('latin1').decode(image))?.[1] ?? null
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data.slice())
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

// esptool-js cần MD5 để đọc lại flash và so: ghi lỗi thì báo, không để bo chạy firmware hỏng
function md5Hex(data: Uint8Array): string {
  const spark = new SparkMD5.ArrayBuffer()
  spark.append(data.slice().buffer)
  return spark.end()
}

export interface DeviceIdentity {
  deviceId: string
  brokerSecret: string
  broker?: string | null
}

const NVS_PAGE_ACTIVE = 0xfffffffe
const NVS_VERSION_2 = 0xfe
const NVS_ENTRY_SIZE = 32
const NVS_FIRST_ENTRY = 64
const NVS_TYPE_U8 = 0x01
const NVS_TYPE_STRING = 0x21

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let crc = index
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  return crc >>> 0
})

// Như zlib.crc32(data, 0xFFFFFFFF) của nvs_partition_gen: thanh ghi bắt đầu từ 0
function nvsCrc32(data: Uint8Array): number {
  let crc = 0
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

// Cùng byte với esp_idf_nvs_partition_gen trên CSV của tools/flash_identity.py: namespace `identity`, khoá
// device_id, broker_secret, broker (bỏ khi trống). Cả vùng NVS bị thay, nên Wi-Fi và cài đặt cũ trên bo bị xoá
export function buildIdentityNvs(identity: DeviceIdentity): Uint8Array {
  const nvs = new Uint8Array(NVS_END - NVS_START).fill(0xff)
  const view = new DataView(nvs.buffer)
  view.setUint32(0, NVS_PAGE_ACTIVE, true)
  view.setUint32(4, 0, true)
  nvs[8] = NVS_VERSION_2
  view.setUint32(28, nvsCrc32(nvs.subarray(4, 28)), true)

  let entry = 0
  const put = (bytes: Uint8Array) => {
    nvs.set(bytes, NVS_FIRST_ENTRY + entry * NVS_ENTRY_SIZE)
    // Hai bit mỗi ô trong bảng trạng thái của trang: 10 = đã ghi
    for (let used = 0; used < Math.ceil(bytes.length / NVS_ENTRY_SIZE); used++, entry++) {
      nvs[32 + (entry >> 2)] &= ~(1 << ((entry * 2) & 7))
    }
  }
  const header = (namespace: number, type: number, span: number, key: string, fill: (entryView: DataView) => void) => {
    const bytes = new Uint8Array(NVS_ENTRY_SIZE).fill(0xff)
    bytes.set([namespace, type, span, 0xff])
    bytes.fill(0, 8, 24)
    bytes.set(new TextEncoder().encode(key), 8)
    const entryView = new DataView(bytes.buffer)
    fill(entryView)
    const crcInput = new Uint8Array(28)
    crcInput.set(bytes.subarray(0, 4))
    crcInput.set(bytes.subarray(8, 32), 4)
    entryView.setUint32(4, nvsCrc32(crcInput), true)
    return bytes
  }

  put(header(0, NVS_TYPE_U8, 1, 'identity', entryView => entryView.setUint8(24, 1)))
  const values: Array<[string, string | null | undefined]> = [
    ['device_id', identity.deviceId], ['broker_secret', identity.brokerSecret], ['broker', identity.broker],
  ]
  for (const [key, value] of values) {
    if (!value) continue
    const data = new TextEncoder().encode(`${value}\0`)
    put(header(1, NVS_TYPE_STRING, Math.ceil(data.length / NVS_ENTRY_SIZE) + 1, key, entryView => {
      entryView.setUint16(24, data.length, true)
      entryView.setUint32(28, nvsCrc32(data), true)
    }))
    put(data)
  }
  return nvs
}

// Ảnh cài đặt gộp ghi từ 0x0 với vùng NVS thay bằng mã của bo này: một lần ghi là xong cả firmware lẫn mã
export function withIdentity(image: Uint8Array, nvs: Uint8Array): Uint8Array {
  const flash = new Uint8Array(Math.max(image.length, NVS_END)).fill(0xff)
  flash.set(image)
  flash.set(nvs, NVS_START)
  return flash
}

const FLASH_BAUD_RATE = 921600
const ENTER_FAILED = 'Bo không vào chế độ nạp. Giữ nút BOOT trên bo, cắm lại cáp rồi thử lại.'
const WRITE_FAILED = 'Không ghi được firmware vào bo. Giữ nút BOOT trên bo, cắm lại cáp rồi thử lại.'

export interface FlashSession {
  // 12 ký tự hex chữ hoa, như backend lưu ở mục kho
  mac: string
  write(flash: Uint8Array, onProgress: (percent: number) => void): Promise<void>
  close(): Promise<void>
}

// Đưa chip vào chế độ nạp (bootloader trong ROM) và đọc MAC; bo không cần firmware nào và không phải khởi động
export async function openFlashSession(port: unknown): Promise<FlashSession> {
  // Nạp lười: esptool-js kèm stub flasher của mọi dòng chip, chỉ tải khi thật sự nạp
  const { ESPLoader, Transport } = await import('esptool-js')
  const transport = new Transport(port as ConstructorParameters<typeof Transport>[0], false)
  const loader = new ESPLoader({ transport, baudrate: FLASH_BAUD_RATE, romBaudrate: 115200 })
  const close = () => transport.disconnect().catch(() => undefined)
  try {
    // Lỗi của esptool-js là câu tiếng Anh của thư viện: báo câu chung, thường do bo không tự vào chế độ nạp
    await loader.main().catch(() => { throw new Error(ENTER_FAILED) })
    if (loader.chip.CHIP_NAME !== 'ESP32') throw new Error('Bo này không dùng đúng loại chip nên không nạp được firmware SwiftletCare.')
    const mac = (await loader.chip.readMac(loader).catch(() => { throw new Error(ENTER_FAILED) })).replace(/:/g, '').toUpperCase()
    return {
      mac,
      close,
      async write(flash, onProgress) {
        try {
          await loader.writeFlash({
            fileArray: [{ address: 0, data: flash }],
            flashMode: 'keep',
            flashFreq: 'keep',
            flashSize: 'keep',
            eraseAll: false,
            compress: true,
            reportProgress: (_, written, size) => onProgress(Math.min(100, Math.round((written / size) * 100))),
            calculateMD5Hash: md5Hex,
          })
          await loader.after('hard_reset')
        } catch {
          throw new Error(WRITE_FAILED)
        }
      },
    }
  } catch (err) {
    await close()
    throw err
  }
}
