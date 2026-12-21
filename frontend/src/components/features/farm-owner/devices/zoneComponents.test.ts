import { describe, expect, it } from 'vitest';

import type { DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory';
import {
  buildZoneComponents, captionListsUnknown, groupVerdict, latestReadingByNode, summarizeGroup, type DeviceCheck,
} from '@/components/features/farm-owner/devices/zoneComponents';
import type { Alert, DeviceStatus, SensorNode, TelemetryRecord } from '@/types';

const CHECKED_AT = Date.parse('2026-10-23T10:10:00Z');

function node(id: string, status: DeviceStatus): DeviceItem {
  return { id, deviceId: id, type: 'sensor', status, houseId: 'h1', zoneId: 'z1', registeredAt: '2026-10-01T00:00:00Z' };
}

function detail(id: string, status: DeviceStatus, extra: Partial<SensorNode> = {}): SensorNode {
  return {
    _id: id, device_id: id, zone_id: 'z1', firmware_version: '1.4.0', status, control_mode: 'AUTO',
    relay_states: { misting: false, speaker: false, ventilation: false },
    speaker_schedule: { enabled: false, windows: [] }, audio: { current_track: 1, volume: 20, playing: false, loop: false },
    registered_at: '2026-10-01T00:00:00Z', ...extra,
  };
}

function reading(nodeId: string, timestamp: string, values: Partial<TelemetryRecord> = {}): TelemetryRecord {
  return { node_id: nodeId, timestamp, is_anomaly: false, ...values };
}

function alert(nodeId: string, type: Alert['type'], status: Alert['status'] = 'ACTIVE'): Alert {
  return { _id: `${nodeId}-${type}`, farm_id: 'f', node_id: nodeId, type, severity: 'MEDIUM', title: '', message: '', status, created_at: '2026-10-23T00:00:00Z' };
}

function check(details: SensorNode[], records: TelemetryRecord[] = [], alerts: Alert[] = []): DeviceCheck {
  return {
    readings: latestReadingByNode(records),
    alerts,
    details: new Map(details.map(item => [item._id, item])),
    checkedAt: CHECKED_AT,
  };
}

function statusOf(groups: ReturnType<typeof buildZoneComponents>, kind: string, nodeId: string) {
  return groups.find(group => group.kind === kind)?.items.find(item => item.nodeId === nodeId);
}

describe('latestReadingByNode', () => {
  it('keeps the newest record of each node', () => {
    const latest = latestReadingByNode([
      reading('a', '2026-10-23T10:00:00Z', { temperature: 27 }),
      reading('a', '2026-10-23T10:05:00Z', { temperature: 28 }),
      reading('b', '2026-10-23T10:01:00Z', { temperature: 29 }),
    ]);
    expect(latest.get('a')?.temperature).toBe(28);
    expect(latest.get('b')?.temperature).toBe(29);
  });
});

describe('buildZoneComponents', () => {
  it('groups every component kind across the nodes of a zone', () => {
    const groups = buildZoneComponents([node('a', 'ONLINE'), node('b', 'ONLINE')]);
    expect(groups.map(group => group.kind)).toEqual(['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound', 'speaker', 'misting', 'ventilation']);
    expect(groups.every(group => group.items.length === 2)).toBe(true);
  });

  it('shows unchecked before the check, except for nodes known to be offline or waiting', () => {
    const groups = buildZoneComponents([node('a', 'ONLINE'), node('b', 'OFFLINE'), node('c', 'PENDING')]);
    expect(statusOf(groups, 'temperature', 'a')?.status).toBe('unchecked');
    expect(statusOf(groups, 'speaker', 'b')?.status).toBe('offline');
    expect(statusOf(groups, 'co2', 'c')?.status).toBe('pending');
  });

  it('marks a sensor ok, fault, stale or noData from the readings at check time', () => {
    const records = [
      reading('a', '2026-10-23T10:05:00Z', { temperature: 28.4 }),
      reading('b', '2026-10-23T08:00:00Z', { temperature: 30 }),
    ];
    const groups = buildZoneComponents(
      [node('a', 'ONLINE'), node('b', 'ONLINE'), node('c', 'ONLINE')],
      check([detail('a', 'ONLINE'), detail('b', 'ONLINE'), detail('c', 'ONLINE')], records),
    );
    expect(statusOf(groups, 'temperature', 'a')).toMatchObject({ status: 'ok', value: 28.4, readingAt: '2026-10-23T10:05:00Z' });
    expect(statusOf(groups, 'humidity', 'a')?.status).toBe('fault');
    expect(statusOf(groups, 'temperature', 'b')).toMatchObject({ status: 'stale', value: 30 });
    expect(statusOf(groups, 'temperature', 'c')?.status).toBe('noData');
  });

  it('uses the node status fetched at check time', () => {
    const groups = buildZoneComponents([node('a', 'ONLINE')], check([detail('a', 'OFFLINE')]));
    expect(statusOf(groups, 'speaker', 'a')?.status).toBe('offline');
    expect(groups.find(group => group.kind === 'speaker')?.faulty).toBe(1);
  });

  it('uses relay states, audio and open alerts for speakers, pumps and the RS485 bus', () => {
    const playing = detail('a', 'ONLINE', {
      relay_states: { misting: true, speaker: true, ventilation: false },
      audio: { current_track: 2, volume: 18, playing: true, loop: true },
    });
    const records = [reading('b', '2026-10-23T10:00:00Z', { temperature: 27, sound_db: 40 })];
    const alerts = [alert('b', 'SPEAKER_FAILURE'), alert('b', 'RS485_BUS_FAILURE'), alert('a', 'MISTING_INEFFECTIVE', 'RESOLVED')];
    const groups = buildZoneComponents([node('a', 'ONLINE'), node('b', 'ONLINE')], check([playing, detail('b', 'ONLINE')], records, alerts));
    expect(statusOf(groups, 'speaker', 'a')).toMatchObject({ status: 'on', detail: playing });
    expect(statusOf(groups, 'misting', 'a')?.status).toBe('on');
    expect(statusOf(groups, 'ventilation', 'a')?.status).toBe('off');
    expect(statusOf(groups, 'speaker', 'b')?.status).toBe('fault');
    // Cảnh báo bus còn mở: cảm biến có số đo mới vẫn hoạt động, cảm biến không có số đo thì lỗi
    expect(statusOf(groups, 'temperature', 'b')).toMatchObject({ status: 'ok', value: 27 });
    expect(statusOf(groups, 'sound', 'b')).toMatchObject({ status: 'ok', value: 40 });
    expect(statusOf(groups, 'humidity', 'b')?.status).toBe('fault');
  });

  it('keeps sensors with fresh readings working while an old RS485 alert is still open', () => {
    // Đúng ca thử ở nhà: bus lỗi một lúc lúc khởi động, cảnh báo còn mở, số đo đã về đủ
    const records = [reading('a', '2026-10-23T10:08:00Z', { temperature: 29, humidity: 80, light_lux: 0.1, nh3_ppm: 0, co2_ppm: 600, sound_db: 45 })];
    const groups = buildZoneComponents([node('a', 'ONLINE')], check([detail('a', 'ONLINE')], records, [alert('a', 'RS485_BUS_FAILURE'), alert('a', 'SENSOR_FAULT')]));
    for (const kind of ['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound']) expect(statusOf(groups, kind, 'a')?.status).toBe('ok');
    // NH3 đọc 0 vẫn là số đo
    expect(statusOf(groups, 'nh3', 'a')?.value).toBe(0);
  });

  it('marks every RS485 sensor without a fresh reading as faulty while the bus alert is open, the noise sensor included', () => {
    const stale = [reading('a', '2026-10-23T08:00:00Z', { temperature: 29, sound_db: 45 })];
    const groups = buildZoneComponents([node('a', 'ONLINE')], check([detail('a', 'ONLINE')], stale, [alert('a', 'RS485_BUS_FAILURE')]));
    expect(statusOf(groups, 'temperature', 'a')).toMatchObject({ status: 'fault', value: 29 });
    expect(statusOf(groups, 'sound', 'a')?.status).toBe('fault');
    // Không còn cảnh báo bus: số đo cũ chỉ là "đã cũ"
    expect(statusOf(buildZoneComponents([node('a', 'ONLINE')], check([detail('a', 'ONLINE')], stale)), 'temperature', 'a')?.status).toBe('stale');
  });

  it('marks the speaker missing when the controller reports no speaker module, unknown for older firmware', () => {
    const groups = (speakerReady?: boolean) => buildZoneComponents([node('a', 'ONLINE')], check([detail('a', 'ONLINE', { speaker_ready: speakerReady })]));
    expect(statusOf(groups(false), 'speaker', 'a')?.status).toBe('missing');
    expect(groups(false).find(group => group.kind === 'speaker')?.faulty).toBe(1);
    expect(statusOf(groups(true), 'speaker', 'a')?.status).toBe('off');
    expect(statusOf(groups(undefined), 'speaker', 'a')?.status).toBe('off');
  });

  it('does not mark the pump as faulty for an open MISTING_INEFFECTIVE alert: it is not a fault of the device', () => {
    const misting = detail('a', 'ONLINE', { relay_states: { misting: true, speaker: false, ventilation: false } });
    const groups = buildZoneComponents([node('a', 'ONLINE')], check([misting], [], [alert('a', 'MISTING_INEFFECTIVE')]));
    expect(statusOf(groups, 'misting', 'a')?.status).toBe('on');
  });

  it('ignores an alert the expert dismissed', () => {
    const misting = detail('a', 'ONLINE', { relay_states: { misting: true, speaker: false, ventilation: false } });
    const dismissed = { ...alert('a', 'ACTUATOR_FAULT', 'DISMISSED'), details: { load: 'misting' as const, fault: 'NO_CURRENT_WHILE_ON' as const } };
    const groups = buildZoneComponents([node('a', 'ONLINE')], check([misting], [], [dismissed]));
    expect(statusOf(groups, 'misting', 'a')?.status).toBe('on');
  });

  it('marks only the load named by an ACTUATOR_FAULT alert as faulty', () => {
    const both = detail('a', 'ONLINE', { relay_states: { misting: true, speaker: false, ventilation: true } });
    const fanFault = { ...alert('a', 'ACTUATOR_FAULT'), details: { load: 'ventilation' as const, fault: 'NO_CURRENT_WHILE_ON' as const } };
    const groups = buildZoneComponents([node('a', 'ONLINE')], check([both], [], [fanFault]));
    expect(statusOf(groups, 'ventilation', 'a')).toMatchObject({ status: 'fault', currentFault: true });
    expect(statusOf(groups, 'misting', 'a')?.status).toBe('on');
    // Phun sương không hiệu quả không phải lỗi của bơm: bơm vẫn chỉ đang bật
    const dry = buildZoneComponents([node('a', 'ONLINE')], check([both], [], [alert('a', 'MISTING_INEFFECTIVE')]));
    expect(statusOf(dry, 'misting', 'a')).toMatchObject({ status: 'on' });
    expect(statusOf(dry, 'misting', 'a')?.currentFault).toBeUndefined();
  });

  it('marks both loads as faulty when the current sensing board cannot be read', () => {
    const both = detail('a', 'ONLINE', { relay_states: { misting: true, speaker: false, ventilation: false } });
    const lost = { ...alert('a', 'ACTUATOR_FAULT'), details: { fault: 'NO_READING' as const } };
    const groups = buildZoneComponents([node('a', 'ONLINE')], check([both], [], [lost]));
    expect(statusOf(groups, 'misting', 'a')).toMatchObject({ status: 'fault', currentFault: true });
    expect(statusOf(groups, 'ventilation', 'a')).toMatchObject({ status: 'fault', currentFault: true });
  });

  it('shows the measured current of the pump and the fan only while the reading is fresh', () => {
    const misting = detail('a', 'ONLINE', { relay_states: { misting: true, speaker: false, ventilation: false } });
    const fresh = buildZoneComponents([node('a', 'ONLINE')], check([misting], [reading('a', '2026-10-23T10:09:00Z', { pump_current_a: 1.18, fan_current_a: 0 })]));
    expect(statusOf(fresh, 'misting', 'a')).toMatchObject({ status: 'on', value: 1.18 });
    expect(statusOf(fresh, 'ventilation', 'a')).toMatchObject({ status: 'off', value: 0 });
    const old = buildZoneComponents([node('a', 'ONLINE')], check([misting], [reading('a', '2026-10-23T09:00:00Z', { pump_current_a: 1.18 })]));
    expect(statusOf(old, 'misting', 'a')?.value).toBeUndefined();
  });

  it('returns no group for a zone without sensor nodes', () => {
    expect(buildZoneComponents([])).toEqual([]);
  });
});

describe('summarizeGroup', () => {
  it('counts running, off, faulty (offline included) and units whose state is unknown, by reason', () => {
    const items = [
      { nodeId: 'a', deviceId: 'a', status: 'on' as const },
      { nodeId: 'b', deviceId: 'b', status: 'ok' as const, value: 28 },
      { nodeId: 'c', deviceId: 'c', status: 'off' as const },
      { nodeId: 'd', deviceId: 'd', status: 'fault' as const },
      { nodeId: 'e', deviceId: 'e', status: 'offline' as const },
      { nodeId: 'f', deviceId: 'f', status: 'noData' as const },
      { nodeId: 'g', deviceId: 'g', status: 'stale' as const },
      { nodeId: 'h', deviceId: 'h', status: 'unchecked' as const },
    ];
    expect(summarizeGroup(items)).toEqual({ running: 2, off: 1, faulty: 2, unknown: { noData: 1, stale: 1, unchecked: 1 } });
  });
});

describe('groupVerdict', () => {
  const unit = (status: 'on' | 'off' | 'fault' | 'pending' | 'noData' | 'stale' | 'unchecked') => ({ nodeId: status, deviceId: status, status });

  it('says no fault only when every unit is known to run or be off', () => {
    expect(groupVerdict(summarizeGroup([unit('on'), unit('off')]))).toBe('allGood');
    expect(groupVerdict(summarizeGroup([unit('on'), unit('pending')]))).toBe('pending');
  });

  it('names why the state is unknown instead of saying no fault', () => {
    expect(groupVerdict(summarizeGroup([unit('pending')]))).toBe('pending');
    expect(groupVerdict(summarizeGroup([unit('noData')]))).toBe('noData');
    expect(groupVerdict(summarizeGroup([unit('stale')]))).toBe('stale');
    expect(groupVerdict(summarizeGroup([unit('pending'), unit('stale')]))).toBe('unknown');
  });

  it('puts a fault first', () => {
    expect(groupVerdict(summarizeGroup([unit('fault'), unit('pending')]))).toBe('faulty');
  });

  it('lists units of unknown state in the caption unless the label already names their reason', () => {
    expect(captionListsUnknown(summarizeGroup([unit('fault'), unit('pending')]))).toBe(true);
    expect(captionListsUnknown(summarizeGroup([unit('on'), unit('pending')]))).toBe(true);
    expect(captionListsUnknown(summarizeGroup([unit('pending'), unit('stale')]))).toBe(true);
    expect(captionListsUnknown(summarizeGroup([unit('pending')]))).toBe(false);
  });
});
