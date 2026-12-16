import { createRequire } from 'node:module'
import { join } from 'node:path'

// Bộ điều khiển giả cho test điều khiển tay: nối broker EMQX trên máy bằng tài khoản riêng của thiết bị (device ID + mật khẩu
// broker), như firmware. Gửi heartbeat và số đo đều đặn để backend coi là ONLINE, nhận lệnh `cmd` RELAY / CLEAR_OVERRIDE và báo lại
// `relay/status` như firmware ≥ 1.6.0 (chế độ từng relay). Không có bộ điều khiển mờ: chế độ tự động giữ mọi relay TẮT.
// Thư viện mqtt lấy từ backend/ — e2e đã cần backend cài sẵn, mobile không phải thêm gói chỉ cho test
const BROKER_URL = process.env.E2E_BROKER_URL ?? 'mqtt://localhost:1883'
// Backend coi thiết bị mất kết nối sau 30 giây không có heartbeat
const HEARTBEAT_MS = 5_000
const TELEMETRY_MS = 5_000
const RELAY_NAMES = ['misting', 'ventilation', 'speaker'] as const
type RelayName = (typeof RELAY_NAMES)[number]

// Số đo cố định trong khoảng thường gặp của nhà yến, để ô số đo trên app có giá trị đọc được
export const FAKE_READING = { temperature: 28.6, humidity: 84.2, light_lux: 0.1, nh3_ppm: 6.5, co2_ppm: 720, sound_db: 44.5 }

interface MqttClient {
  on(event: 'connect', listener: () => void): void
  on(event: 'message', listener: (topic: string, payload: Buffer) => void): void
  on(event: 'error', listener: (error: Error) => void): void
  subscribe(topics: string[], options: { qos: 0 | 1 }): void
  publish(topic: string, message: string, options: { qos: 0 | 1 }): void
  end(force: boolean, options: object, callback: () => void): void
}

interface MqttModule {
  connect(url: string, options: Record<string, unknown>): MqttClient
}

interface RelayState {
  on: boolean
  mode: 'AUTO' | 'MANUAL'
  until: number
}

function loadMqtt(): MqttModule {
  const backendRequire = createRequire(join(__dirname, '..', '..', '..', 'backend', 'package.json'))
  return backendRequire('mqtt') as MqttModule
}

export interface FakeController {
  // Lệnh relay đã nhận, theo thứ tự — test kiểm lệnh đã tới thiết bị
  readonly receivedCommands: { type: string; payload: Record<string, unknown> }[]
  // Gửi một cảnh báo của thiết bị (topic alert), như firmware phát hiện tại chỗ
  publishAlert(type: string, message: string): void
  stop(): Promise<void>
}

export function startFakeController(deviceId: string, brokerSecret: string): Promise<FakeController> {
  const topic = (suffix: string) => `swiftletcare/dev/${deviceId}/${suffix}`
  const started = Date.now()
  const relays: Record<RelayName, RelayState> = {
    misting: { on: false, mode: 'AUTO', until: 0 },
    ventilation: { on: false, mode: 'AUTO', until: 0 },
    speaker: { on: false, mode: 'AUTO', until: 0 },
  }
  const receivedCommands: FakeController['receivedCommands'] = []
  let appliedConfigVersion: number | undefined
  let justConnected = true

  const relayStates = () => Object.fromEntries(RELAY_NAMES.map(name => [name, relays[name].on]))
  const controlMode = () => (RELAY_NAMES.some(name => relays[name].mode === 'MANUAL') ? 'MANUAL' : 'AUTO')

  const client = loadMqtt().connect(BROKER_URL, {
    clientId: deviceId,
    username: deviceId,
    password: brokerSecret,
    clean: true,
    reconnectPeriod: 2_000,
  })

  const publishRelayStatus = () =>
    client.publish(
      topic('relay/status'),
      JSON.stringify({
        deviceId,
        relay_states: relayStates(),
        control_mode: controlMode(),
        relays: Object.fromEntries(
          RELAY_NAMES.map(name => [
            name,
            relays[name].mode === 'MANUAL'
              ? { mode: 'MANUAL', remaining_ms: Math.max(0, relays[name].until - Date.now()) }
              : { mode: 'AUTO' },
          ]),
        ),
      }),
      { qos: 1 },
    )

  const publishHeartbeat = () => {
    client.publish(
      topic('heartbeat'),
      JSON.stringify({
        deviceId,
        firmwareVersion: '2.4.1',
        rssi: -55,
        freeHeap: 150_000,
        uptime: Date.now() - started,
        resetReason: 'POWERON',
        ip: '0.0.0.0',
        ...(appliedConfigVersion !== undefined ? { appliedConfigVersion } : {}),
        timestamp: Date.now(),
        ...(justConnected ? { justConnected: true } : {}),
      }),
      { qos: 0 },
    )
    justConnected = false
  }

  const publishTelemetry = () =>
    client.publish(
      topic('telemetry'),
      JSON.stringify({
        deviceId,
        ...FAKE_READING,
        relay_states: relayStates(),
        control_mode: controlMode(),
        timestamp: Date.now(),
      }),
      { qos: 0 },
    )

  // Lệnh từ backend: envelope { commandId, type, issuedAt, payload }
  const handleCommand = (raw: string) => {
    const command = JSON.parse(raw) as { type?: string; payload?: Record<string, unknown> }
    const payload = command.payload ?? {}
    receivedCommands.push({ type: command.type ?? '', payload })
    if (command.type === 'RELAY') {
      const name = payload.relayName as RelayName
      if (!RELAY_NAMES.includes(name)) return
      relays[name] = { on: Boolean(payload.state), mode: 'MANUAL', until: Date.now() + Number(payload.durationMs ?? 0) }
      publishRelayStatus()
    } else if (command.type === 'CLEAR_OVERRIDE') {
      const only = payload.relayName as RelayName | undefined
      for (const name of RELAY_NAMES) {
        if (!only || only === name) relays[name] = { on: false, mode: 'AUTO', until: 0 }
      }
      publishRelayStatus()
    }
  }

  // Hết thời lượng điều khiển tay thì tự về AUTO như firmware
  const expireOverrides = () => {
    const expired = RELAY_NAMES.filter(name => relays[name].mode === 'MANUAL' && relays[name].until <= Date.now())
    for (const name of expired) relays[name] = { on: false, mode: 'AUTO', until: 0 }
    if (expired.length > 0) publishRelayStatus()
  }

  return new Promise((resolve, reject) => {
    const timers: NodeJS.Timeout[] = []
    const failTimer = setTimeout(
      () => reject(new Error(`Bộ điều khiển giả ${deviceId} không nối được broker ${BROKER_URL}`)),
      20_000,
    )
    client.on('error', error => process.stderr.write(`[${deviceId}] ${error.message}\n`))
    client.on('message', (messageTopic, payload) => {
      if (messageTopic.endsWith('/config')) {
        const version = (JSON.parse(payload.toString()) as { config_version?: unknown }).config_version
        if (Number.isInteger(version)) appliedConfigVersion = version as number
        return
      }
      if (messageTopic.endsWith('/cmd')) handleCommand(payload.toString())
    })
    client.on('connect', () => {
      client.subscribe([topic('config'), topic('cmd')], { qos: 1 })
      if (timers.length > 0) return
      clearTimeout(failTimer)
      publishHeartbeat()
      publishTelemetry()
      timers.push(setInterval(publishHeartbeat, HEARTBEAT_MS), setInterval(publishTelemetry, TELEMETRY_MS))
      timers.push(setInterval(expireOverrides, 1_000))
      resolve({
        receivedCommands,
        publishAlert: (type, message) =>
          client.publish(
            topic('alert'),
            JSON.stringify({ deviceId, type, message, eventId: `${deviceId}-${type}-${Date.now()}`, timestamp: Date.now() }),
            { qos: 1 },
          ),
        stop: () =>
          new Promise(done => {
            timers.forEach(timer => clearInterval(timer))
            client.end(true, {}, () => done())
          }),
      })
    })
  })
}
