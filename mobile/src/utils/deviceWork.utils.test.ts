import { describe, expect, it } from '@jest/globals'
import type { AlertType, CameraNode, SensorNode } from '@/types'
import {
  buildDeviceList,
  buildRemovedDeviceList,
  compareAttention,
  countAttention,
  filterDevicesByTab,
  filterDevicesByZone,
  getDeviceWork,
  groupDeviceAlertsByNode,
  needsAttention,
  parseDeviceTab,
  PENDING_LIMIT_MS,
  type DeviceEntry,
} from '@/utils/deviceWork.utils'

const NOW = new Date('2026-12-13T08:00:00.000Z').getTime()
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()

function controllerNode(overrides: Partial<SensorNode> = {}): SensorNode {
  return {
    _id: 'node-1',
    device_id: 'ctl-1',
    zone_id: 'zone-1',
    firmware_version: '2.4.11',
    status: 'ONLINE',
    rssi: -60,
    relay_states: { misting: false, speaker: false, ventilation: false },
    control_mode: 'AUTO',
    ...overrides,
  }
}

function cameraNode(overrides: Partial<CameraNode> = {}): CameraNode {
  return { _id: 'camera-1', device_id: 'cam-1', house_id: 'house-1', status: 'ONLINE', camera_status: 'OK', ...overrides }
}

const controller = (overrides: Partial<SensorNode> = {}): DeviceEntry => ({
  kind: 'controller',
  device: controllerNode(overrides),
})
const camera = (overrides: Partial<CameraNode> = {}): DeviceEntry => ({ kind: 'camera', device: cameraNode(overrides) })

describe('getDeviceWork', () => {
  it('says nothing for a healthy online controller or camera', () => {
    expect(getDeviceWork(controller(), NOW)).toBeNull()
    expect(getDeviceWork(camera(), NOW)).toBeNull()
  })

  it('waits 15 minutes for the first connection, then asks to set it up again (BR-27)', () => {
    const justRegistered = controller({ status: 'PENDING', registered_at: minutesAgo(5) })
    expect(getDeviceWork(justRegistered, NOW)).toEqual({ text: 'Đang chờ kết nối lần đầu.', tone: 'info' })
    const late = controller({ status: 'PENDING', registered_at: new Date(NOW - PENDING_LIMIT_MS).toISOString() })
    expect(getDeviceWork(late, NOW)?.tone).toBe('warn')
    const markedOverdue = camera({ status: 'PENDING', registered_at: minutesAgo(1), activation_overdue_at: minutesAgo(0) })
    expect(getDeviceWork(markedOverdue, NOW)?.text).toBe(
      'Chưa kết nối sau 15 phút. Kiểm mật khẩu Wi-Fi và sóng tại tầng, rồi thiết lập lại.',
    )
  })

  it('tells what to check for an offline controller, with or without a last heartbeat', () => {
    const work = getDeviceWork(controller({ status: 'OFFLINE', last_heartbeat: minutesAgo(10) }), NOW)
    expect(work?.tone).toBe('warn')
    expect(work?.text.startsWith('Mất kết nối, lần cuối ')).toBe(true)
    expect(getDeviceWork(controller({ status: 'OFFLINE' }), NOW)?.text.startsWith('Mất kết nối. ')).toBe(true)
    expect(getDeviceWork(camera({ status: 'OFFLINE' }), NOW)?.text).toBe(
      'Camera đếm chim mất kết nối. Kiểm máy chạy camera đếm chim và mạng tại nhà.',
    )
  })

  it('names the IP camera problem of an online camera (FARM-FR-004b)', () => {
    expect(getDeviceWork(camera({ camera_status: 'AUTH_FAILED' }), NOW)).toEqual({
      text: 'Sai tài khoản hoặc mật khẩu camera IP.',
      tone: 'warn',
    })
    expect(getDeviceWork(camera({ camera_status: null }), NOW)).toBeNull()
  })

  it('follows a firmware update step by step, and a failed one with its cause', () => {
    const downloading = controller({
      ota_pending: { version: '2.5.0', progress: { stage: 'DOWNLOADING', percent: 40, at: minutesAgo(1) } },
    })
    expect(getDeviceWork(downloading, NOW)).toEqual({ text: 'Đang tải firmware 2.5.0: 40%.', tone: 'info' })
    expect(getDeviceWork(controller({ ota_pending: { version: '2.5.0' } }), NOW)?.text).toBe(
      'Đang cập nhật lên firmware 2.5.0. Bộ điều khiển tự khởi động lại khi xong.',
    )
    const failed = getDeviceWork(controller({ ota_failed: { version: '2.5.0', reason: 'INCOMPLETE' } }), NOW)
    expect(failed?.tone).toBe('warn')
    expect(failed?.text).toBe(
      'Cập nhật lên firmware 2.5.0 không thành công, bộ điều khiển vẫn chạy bản cũ. Mất mạng giữa lúc tải. Gửi lại khi Wi-Fi ổn định.',
    )
  })

  it('notes a weak Wi-Fi and a firmware too old for a remote restart', () => {
    expect(getDeviceWork(controller({ rssi: -80 }), NOW)).toEqual({ text: 'Sóng Wi-Fi yếu, dễ mất kết nối.', tone: 'info' })
    expect(getDeviceWork(controller({ firmware_version: '1.3.0' }), NOW)).toEqual({
      text: 'Firmware cũ nên chưa khởi động lại từ xa được.',
      tone: 'info',
    })
  })
})

describe('needsAttention / compareAttention', () => {
  it('counts a device with a warning or an open device alert', () => {
    expect(needsAttention(controller({ status: 'OFFLINE' }), 0, NOW)).toBe(true)
    expect(needsAttention(controller({ rssi: -80 }), 0, NOW)).toBe(false)
    expect(needsAttention(controller(), 1, NOW)).toBe(true)
  })

  it('puts offline devices first, the longest offline on top, then other faults, then open alerts only', () => {
    const offlineLong = controller({ _id: 'a', status: 'OFFLINE', last_heartbeat: minutesAgo(120) })
    const offlineShort = controller({ _id: 'b', status: 'OFFLINE', last_heartbeat: minutesAgo(5) })
    const offlineNever = controller({ _id: 'c', status: 'OFFLINE' })
    const cameraFault = camera({ camera_status: 'NO_FRAMES' })
    const alertOnly = controller({ _id: 'd' })
    const sorted = [alertOnly, cameraFault, offlineNever, offlineShort, offlineLong].sort((first, second) =>
      compareAttention(first, second, NOW),
    )
    expect(sorted).toEqual([offlineLong, offlineShort, offlineNever, cameraFault, alertOnly])
  })
})

describe('groupDeviceAlertsByNode', () => {
  it('keeps only device alerts that name a device', () => {
    const alerts: { node_id?: string; type: AlertType }[] = [
      { node_id: 'node-1', type: 'NODE_OFFLINE' },
      { node_id: 'node-1', type: 'SENSOR_FAULT' },
      { node_id: 'node-2', type: 'THRESHOLD_BREACH' },
      { type: 'NOISE_ANOMALY' },
    ]
    const grouped = groupDeviceAlertsByNode(alerts)
    expect(grouped.get('node-1')).toHaveLength(2)
    expect(grouped.has('node-2')).toBe(false)
  })
})

describe('buildDeviceList / filterDevicesByTab', () => {
  const houses = [
    { _id: 'house-2', name: 'Nhà B' },
    { _id: 'house-1', name: 'Nhà A' },
  ]
  const zones = [
    { _id: 'zone-1', house_id: 'house-1', name: 'Tầng 1' },
    { _id: 'zone-2', house_id: 'house-1', name: 'Tầng 2' },
    { _id: 'zone-3', house_id: 'house-2', name: 'Tầng 1' },
  ]
  const list = buildDeviceList({
    houses,
    zones,
    controllers: [
      controllerNode({ _id: 'n2', device_id: 'ctl-b', zone_id: 'zone-2', status: 'OFFLINE', last_heartbeat: minutesAgo(30) }),
      controllerNode({ _id: 'n1', device_id: 'ctl-a', zone_id: 'zone-1' }),
      controllerNode({ _id: 'n3', device_id: 'ctl-c', zone_id: 'zone-3', status: 'PENDING', registered_at: minutesAgo(2) }),
      controllerNode({ _id: 'n9', device_id: 'ctl-x', zone_id: 'zone-of-another-farm' }),
    ],
    cameras: [cameraNode({ _id: 'c1', device_id: 'cam-a', house_id: 'house-1' })],
    alertsByNode: new Map([['n1', [{}]]]),
  })

  it('lists devices house by house in the given order, the camera first, controllers by floor', () => {
    expect(list.map(item => item.entry.device.device_id)).toEqual(['ctl-c', 'cam-a', 'ctl-a', 'ctl-b'])
    expect(list.map(item => item.zoneName)).toEqual(['Tầng 1', null, 'Tầng 1', 'Tầng 2'])
    expect(list.find(item => item.entry.device._id === 'n1')?.openAlertCount).toBe(1)
  })

  it('splits the four tabs like the web', () => {
    expect(filterDevicesByTab(list, 'all', NOW)).toHaveLength(4)
    expect(filterDevicesByTab(list, 'attention', NOW).map(item => item.entry.device._id)).toEqual(['n2', 'n1'])
    expect(filterDevicesByTab(list, 'ONLINE', NOW).map(item => item.entry.device._id)).toEqual(['c1', 'n1'])
    expect(filterDevicesByTab(list, 'PENDING', NOW).map(item => item.entry.device._id)).toEqual(['n3'])
    expect(countAttention(list, NOW)).toBe(2)
  })
})

describe('filterDevicesByZone / parseDeviceTab', () => {
  const list = buildDeviceList({
    houses: [
      { _id: 'house-1', name: 'Nhà A' },
      { _id: 'house-2', name: 'Nhà B' },
    ],
    zones: [
      { _id: 'zone-1', house_id: 'house-1', name: 'Tầng 1' },
      { _id: 'zone-2', house_id: 'house-1', name: 'Tầng 2' },
      { _id: 'zone-3', house_id: 'house-2', name: 'Tầng 1' },
    ],
    controllers: [
      controllerNode({ _id: 'n1', device_id: 'ctl-a', zone_id: 'zone-1' }),
      controllerNode({ _id: 'n2', device_id: 'ctl-b', zone_id: 'zone-2' }),
      controllerNode({ _id: 'n3', device_id: 'ctl-c', zone_id: 'zone-3' }),
    ],
    cameras: [
      cameraNode({ _id: 'c1', device_id: 'cam-a', house_id: 'house-1' }),
      cameraNode({ _id: 'c2', device_id: 'cam-b', house_id: 'house-2' }),
    ],
    alertsByNode: new Map(),
  })

  it('keeps the controllers of the chosen floor and the cameras of its house, like the web', () => {
    const zoneTwo = { _id: 'zone-2', house_id: 'house-1' }
    expect(filterDevicesByZone(list, zoneTwo).map(item => item.entry.device._id)).toEqual(['c1', 'n2'])
    expect(filterDevicesByZone(list, null)).toHaveLength(5)
  })

  it('reads the tab of a link and ignores an unknown one', () => {
    expect(parseDeviceTab('attention')).toBe('attention')
    expect(parseDeviceTab('PENDING')).toBe('PENDING')
    expect(parseDeviceTab('offline')).toBeNull()
    expect(parseDeviceTab(undefined)).toBeNull()
  })
})

describe('buildRemovedDeviceList', () => {
  it('names where each removed device was, newest removal first, and drops devices of other houses', () => {
    const items = buildRemovedDeviceList({
      houses: [{ _id: 'house-1', name: 'Nhà A' }],
      zones: [{ _id: 'zone-1', house_id: 'house-1', name: 'Tầng 1' }],
      controllers: [
        {
          ...controllerNode({ _id: 'n1', device_id: 'ctl-a', decommissioned_at: minutesAgo(90) }),
          restorable_until: minutesAgo(-60),
        },
        {
          ...controllerNode({ _id: 'n2', device_id: 'ctl-x', zone_id: 'zone-of-another-farm' }),
          restorable_until: minutesAgo(-60),
        },
      ],
      cameras: [
        {
          ...cameraNode({ _id: 'c1', device_id: 'cam-a', decommissioned_at: minutesAgo(10) }),
          restorable_until: minutesAgo(-60),
        },
      ],
    })
    expect(items.map(item => [item.device_id, item.place])).toEqual([
      ['cam-a', 'Nhà A · Cả nhà'],
      ['ctl-a', 'Nhà A · Tầng 1'],
    ])
  })
})
