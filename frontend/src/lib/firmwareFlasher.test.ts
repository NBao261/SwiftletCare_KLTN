import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { NVS_END, NVS_START, buildIdentityNvs, compareVersions, detectFirmwareVersion, withIdentity } from '@/lib/firmwareFlasher'

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')

describe('nạp firmware qua cổng USB', () => {
  it('dựng vùng NVS đúng từng byte như esp_idf_nvs_partition_gen 0.4.0 với CSV của flash_identity.py', () => {
    // Băm của file do công cụ Espressif sinh từ cùng mã, mật khẩu và địa chỉ broker
    const identity = { deviceId: 'ctl-a1b2c3', brokerSecret: 's3cr3t-Example_0123456789abcdefABCDEF' }
    const withBroker = buildIdentityNvs({ ...identity, broker: 'mqtt.swiftletcare.io.vn' })
    expect(withBroker).toHaveLength(NVS_END - NVS_START)
    expect(sha256(withBroker)).toBe('4c44cfbd4ede269e8a80ca0f6ebec159a52b3f9ffde4dea7546e55670e292370')
    // Không có địa chỉ broker thì không ghi khoá broker: bo dùng địa chỉ biên dịch sẵn
    expect(sha256(buildIdentityNvs({ ...identity, broker: null }))).toBe('a3a09954cd91a67fa96c0446d138dc2ec4c067685af299b9119a40d8d9b766e4')
  })

  it('ghép mã vào ảnh cài đặt: ngoài vùng NVS giữ nguyên ảnh, ảnh ngắn được đệm 0xFF', () => {
    const image = new Uint8Array(0x20000).map((_, i) => i % 251)
    const nvs = buildIdentityNvs({ deviceId: 'n1', brokerSecret: 's' })
    const flash = withIdentity(image, nvs)
    expect(flash).toHaveLength(image.length)
    expect(flash.subarray(0, NVS_START)).toEqual(image.subarray(0, NVS_START))
    expect(flash.subarray(NVS_START, NVS_END)).toEqual(nvs)
    expect(flash.subarray(NVS_END)).toEqual(image.subarray(NVS_END))
    const short = withIdentity(new Uint8Array(100), nvs)
    expect(short).toHaveLength(NVS_END)
    expect(short[NVS_START - 1]).toBe(0xff)
  })

  it('so phiên bản theo số, không theo chữ', () => {
    expect(compareVersions('2.4.0', '2.10.0')).toBeLessThan(0)
    expect(compareVersions('2.4.1', '2.4.0')).toBeGreaterThan(0)
    expect(compareVersions('2.4.0', '2.4.0')).toBe(0)
  })

  it('đọc phiên bản từ dòng chào trong file, không có thì null', () => {
    const image = new Uint8Array(0x20000).fill(0xff)
    image.set(new TextEncoder().encode('SwiftletCare ESP32 Firmware v2.10.3 starting'), 0x10100)
    expect(detectFirmwareVersion(image)).toBe('2.10.3')
    expect(detectFirmwareVersion(new Uint8Array(1024))).toBeNull()
  })
})
