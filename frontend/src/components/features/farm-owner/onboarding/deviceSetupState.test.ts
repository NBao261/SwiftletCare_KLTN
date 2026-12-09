import { describe, expect, it } from 'vitest'

import { clearSetupProgress, installationSetupState, isDeviceSetupState, loadSetupProgress, resumeSetupState, saveSetupProgress, type SetupProgress } from '@/components/features/farm-owner/onboarding/deviceSetupState'

describe('vị trí truyền từ trang Zone sang thiết lập thiết bị', () => {
  it('nhận khi có đủ trang trại, nhà và Zone', () => {
    expect(isDeviceSetupState({ location: { farmId: 'f1', houseId: 'h1', zoneId: 'z1' } })).toBe(true)
  })

  it('bỏ qua khi thiếu một cấp hoặc không có state (mở thẳng từ trang Thiết bị)', () => {
    expect(isDeviceSetupState(null)).toBe(false)
    expect(isDeviceSetupState({})).toBe(false)
    expect(isDeviceSetupState({ location: { farmId: 'f1', houseId: 'h1' } })).toBe(false)
    expect(isDeviceSetupState({ fromChildPage: true })).toBe(false)
  })
})

describe('camera không có Zone', () => {
  it('nhận camera khi có trang trại và nhà, Bộ điều khiển vẫn cần Zone', () => {
    expect(isDeviceSetupState({ location: { farmId: 'f1', houseId: 'h1' }, deviceType: 'CAMERA_NODE' })).toBe(true)
    expect(isDeviceSetupState({ location: { farmId: 'f1', houseId: 'h1' }, deviceType: 'SENSOR_NODE' })).toBe(false)
  })
})

describe('phiếu lắp đặt mở thiết lập đúng thiết bị của phiếu', () => {
  const order = { farm_id: 'f1', house_id: 'h1', zone_id: 'z1' as string | null }

  it('Bộ điều khiển: Zone, loại và mã máy của dòng kế hoạch, quay về Phiếu công việc', () => {
    const state = installationSetupState(order, { kind: 'SENSOR', device_id: 'SC-0012' })
    expect(state).toEqual({ location: { farmId: 'f1', houseId: 'h1', zoneId: 'z1' }, deviceType: 'SENSOR_NODE', deviceId: 'SC-0012', returnTo: '/work-orders' })
    expect(isDeviceSetupState(state)).toBe(true)
  })

  it('camera: không Zone, loại camera, vẫn nhận được', () => {
    const state = installationSetupState({ ...order, zone_id: null }, { kind: 'CAMERA', device_id: 'CAM-0003' })
    expect(state.location).toEqual({ farmId: 'f1', houseId: 'h1' })
    expect(state.deviceType).toBe('CAMERA_NODE')
    expect(state.deviceId).toBe('CAM-0003')
    expect(isDeviceSetupState(state)).toBe(true)
  })

  it('chưa tải được dòng kế hoạch: phiếu không Zone là camera, có Zone là Bộ điều khiển, chưa có mã máy', () => {
    expect(installationSetupState({ ...order, zone_id: null }).deviceType).toBe('CAMERA_NODE')
    const sensor = installationSetupState(order)
    expect(sensor.deviceType).toBe('SENSOR_NODE')
    expect(sensor.deviceId).toBeUndefined()
  })
})

describe('Thiết lập lại thiết bị đã đăng ký mà chưa kết nối', () => {
  it('Bộ điều khiển: đúng nhà, Zone, mã máy và mã đã đăng ký', () => {
    const state = resumeSetupState({ id: 'db1', deviceId: 'SC-0012', type: 'sensor', houseId: 'h1', zoneId: 'z1' }, 'f1')
    expect(state).toEqual({
      location: { farmId: 'f1', houseId: 'h1', zoneId: 'z1' }, deviceType: 'SENSOR_NODE', deviceId: 'SC-0012', deviceDbId: 'db1', returnTo: '/devices',
    })
    expect(isDeviceSetupState(state)).toBe(true)
  })

  it('camera: không Zone', () => {
    const state = resumeSetupState({ id: 'db2', deviceId: 'CAM-0003', type: 'camera', houseId: 'h1' }, 'f1')
    expect(state.location).toEqual({ farmId: 'f1', houseId: 'h1' })
    expect(state.deviceType).toBe('CAMERA_NODE')
    expect(isDeviceSetupState(state)).toBe(true)
  })
})

describe('giữ tiến trình thiết lập khi tải lại trang', () => {
  const progress: SetupProgress = {
    userId: 'u1', step: 2, deviceType: 'SENSOR_NODE', location: { farmId: 'f1', houseId: 'h1', zoneId: 'z1' },
    deviceId: 'node_100', deviceDbId: 'db1', returnTo: '/farms/f1/houses/h1/zones/z1',
  }

  function memoryStorage() {
    const store = new Map<string, string>()
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    }
  }

  it('lưu rồi đọc lại đúng, xoá thì mất', () => {
    const storage = memoryStorage()
    saveSetupProgress(progress, storage)
    expect(loadSetupProgress('u1', storage)).toEqual(progress)
    clearSetupProgress(storage)
    expect(loadSetupProgress('u1', storage)).toBeUndefined()
  })

  it('không đọc dữ liệu hỏng, thiếu thiết bị đã đăng ký, hoặc kho bị chặn', () => {
    const storage = memoryStorage()
    storage.setItem('swiftletcare.deviceSetupProgress', '{không phải json')
    expect(loadSetupProgress('u1', storage)).toBeUndefined()
    saveSetupProgress({ ...progress, deviceDbId: '' }, storage)
    expect(loadSetupProgress('u1', storage)).toBeUndefined()
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(loadSetupProgress('u1', blocked)).toBeUndefined()
    expect(() => saveSetupProgress(progress, blocked)).not.toThrow()
  })

  it('không trả tiến trình của người dùng khác trong cùng tab, hay khi chưa biết người dùng', () => {
    const storage = memoryStorage()
    saveSetupProgress(progress, storage)
    expect(loadSetupProgress('u2', storage)).toBeUndefined()
    expect(loadSetupProgress(undefined, storage)).toBeUndefined()
  })
})
