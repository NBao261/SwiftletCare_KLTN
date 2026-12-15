// Cổng USB của bo mạch (Web Serial, Chrome/Edge máy tính) cho trạm nạp ở màn Kho thiết bị

// Mã đề xuất từ 3 byte cuối của MAC: không phải gõ, hai chip không trùng
export function suggestDeviceId(mac: string): string {
  return `ctl-${mac.slice(-6).toLowerCase()}`
}

// Mã đã thu hồi vẫn nằm trong kho: đề xuất mã kế tiếp (ctl-a1b2c3 → ctl-a1b2c3-2 → ctl-a1b2c3-3), trong 40 ký tự
export function nextDeviceId(revokedId: string): string {
  // Mã kế tiếp là mã mới nên theo kiểu mới, dù mã đã thu hồi còn dấu _ hay chữ hoa
  const id = revokedId.toLowerCase().replace(/_/g, '-')
  const match = /^(.*)-(\d{1,2})$/.exec(id)
  const [base, next] = match && Number(match[2]) >= 2 ? [match[1], Number(match[2]) + 1] : [id, 2]
  const suffix = `-${next}`
  return `${base.slice(0, 40 - suffix.length)}${suffix}`
}

// Web Serial chưa có trong lib.dom của TypeScript: khai phần đang dùng
interface SerialLike {
  requestPort(): Promise<unknown>
}

function serialApi(): SerialLike | undefined {
  return (navigator as Navigator & { serial?: SerialLike }).serial
}

export const isWebSerialSupported = (): boolean => typeof navigator !== 'undefined' && serialApi() !== undefined

// Hỏi Administrator chọn cổng; esptool-js tự mở cổng khi nạp
export async function requestSerialPort(): Promise<unknown> {
  const serial = serialApi()
  if (!serial) throw new Error('Trình duyệt không hỗ trợ kết nối USB. Dùng Chrome hoặc Edge trên máy tính.')
  try {
    return await serial.requestPort()
  } catch {
    throw new Error('Chưa chọn cổng. Cắm bo mạch rồi chọn cổng của nó (thường là CP210x hoặc CH340).')
  }
}
