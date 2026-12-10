import { describe, expect, it } from '@jest/globals'
import type { TelemetryRecord } from '@/types'
import { buildDeviceParts, DEVICE_PART_KINDS, READING_FRESH_MS } from '@/utils/deviceParts.utils'

const NOW = new Date('2026-12-10T08:00:00.000Z').getTime()
const controller = {
  _id: 'node-1',
  status: 'ONLINE' as const,
  relay_states: { misting: true, speaker: false, ventilation: false },
  speaker_ready: true,
  audio: { playing: false },
}

function reading(overrides: Partial<TelemetryRecord> = {}): TelemetryRecord {
  return {
    _id: 'reading-1',
    node_id: 'node-1',
    zone_id: 'zone-1',
    timestamp: new Date(NOW - 60_000).toISOString(),
    temperature: 29,
    humidity: 82,
    light_lux: 3,
    nh3_ppm: 4,
    co2_ppm: 600,
    sound_db: 50,
    pump_current_a: 1.2,
    is_anomaly: false,
    ...overrides,
  }
}

function partOf(parts: ReturnType<typeof buildDeviceParts>, kind: string) {
  return parts.find(part => part.kind === kind)
}

describe('buildDeviceParts', () => {
  it('lists every part in the web order', () => {
    expect(buildDeviceParts(controller, reading(), [], NOW).map(part => part.kind)).toEqual(DEVICE_PART_KINDS)
  })

  it('a fresh reading means the sensor works; relays follow their state with the measured current', () => {
    const parts = buildDeviceParts(controller, reading(), [], NOW)
    expect(partOf(parts, 'temperature')).toMatchObject({ status: 'ok', value: 29 })
    expect(partOf(parts, 'misting')).toMatchObject({ status: 'on', value: 1.2 })
    expect(partOf(parts, 'ventilation')).toMatchObject({ status: 'off' })
    expect(partOf(parts, 'speaker')).toMatchObject({ status: 'off' })
  })

  it('every part follows an offline or pending controller', () => {
    const offline = buildDeviceParts({ ...controller, status: 'OFFLINE' }, reading(), [], NOW)
    expect(offline.every(part => part.status === 'offline')).toBe(true)
    const pending = buildDeviceParts({ ...controller, status: 'PENDING' }, undefined, [], NOW)
    expect(pending.every(part => part.status === 'pending')).toBe(true)
  })

  it('an old reading is stale, a missing value in a fresh reading is a fault, no reading is no data', () => {
    const old = new Date(NOW - READING_FRESH_MS - 1).toISOString()
    expect(partOf(buildDeviceParts(controller, reading({ timestamp: old }), [], NOW), 'humidity')?.status).toBe('stale')
    expect(partOf(buildDeviceParts(controller, reading({ co2_ppm: undefined }), [], NOW), 'co2')?.status).toBe('fault')
    expect(partOf(buildDeviceParts(controller, undefined, [], NOW), 'light')?.status).toBe('noData')
  })

  it('ignores a reading of another controller of the zone', () => {
    expect(partOf(buildDeviceParts(controller, reading({ node_id: 'node-2' }), [], NOW), 'temperature')?.status).toBe('noData')
  })

  it('open device alerts mark the right part; closed ones do not', () => {
    const alerts = [
      { type: 'ACTUATOR_FAULT' as const, status: 'ACTIVE' as const, details: { load: 'ventilation' } },
      { type: 'SPEAKER_FAILURE' as const, status: 'ACKNOWLEDGED' as const },
      { type: 'MISTING_INEFFECTIVE' as const, status: 'RESOLVED' as const },
    ]
    const parts = buildDeviceParts(controller, reading(), alerts, NOW)
    expect(partOf(parts, 'ventilation')).toMatchObject({ status: 'fault', isCurrentFault: true })
    expect(partOf(parts, 'speaker')?.status).toBe('fault')
    expect(partOf(parts, 'misting')?.status).toBe('on')
  })

  it('a speaker module that does not answer is missing', () => {
    expect(partOf(buildDeviceParts({ ...controller, speaker_ready: false }, reading(), [], NOW), 'speaker')?.status).toBe(
      'missing',
    )
  })
})
