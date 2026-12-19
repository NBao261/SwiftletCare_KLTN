import { execFile, spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { connectAndroidDevice } from './androidDevice'
import {
  ADB,
  AVD_NAME,
  BACKEND_ENV,
  E2E_BACKEND_PORT,
  E2E_METRO_PORT,
  EMULATOR,
  SCREENSHOT_DIR,
  assertLocalDatabase,
} from './androidEnv'

const execFileAsync = promisify(execFile)
const BACKEND_DIR = join(__dirname, '..', '..', '..', 'backend')

async function isAvdRunning(): Promise<boolean> {
  return connectAndroidDevice(AVD_NAME).then(
    () => true,
    () => false,
  )
}

// Bật máy ảo nếu chưa chạy (tách khỏi tiến trình test để máy ảo còn chạy sau khi test xong), rồi chờ boot xong
async function ensureEmulator(): Promise<void> {
  if (await isAvdRunning()) return
  spawn(EMULATOR, ['-avd', AVD_NAME, '-no-snapshot-load'], { detached: true, stdio: 'ignore' }).unref()
  await execFileAsync(ADB, ['wait-for-device'], { timeout: 300_000 })
  const deadline = Date.now() + 300_000
  while (Date.now() < deadline) {
    const device = await connectAndroidDevice(AVD_NAME).catch(() => undefined)
    if (device && (await device.adb('shell', 'getprop', 'sys.boot_completed').catch(() => '')).trim() === '1') return
    await new Promise(resolve => setTimeout(resolve, 3_000))
  }
  throw new Error(`Máy ảo ${AVD_NAME} chưa boot xong sau 5 phút`)
}

// Dựng lại dữ liệu demo trên database e2e để mỗi lần chạy có cảnh báo chờ xác nhận và phiếu chưa bắt đầu
async function reseedDemoData(): Promise<void> {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const env = { ...process.env, ...BACKEND_ENV }
  for (const script of ['seed', 'seed:demo']) {
    await execFileAsync(npm, ['run', script], { cwd: BACKEND_DIR, env, timeout: 180_000, shell: process.platform === 'win32' })
  }
}

const ANIMATION_SETTINGS = ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']

export default async function globalSetup(): Promise<() => Promise<void>> {
  assertLocalDatabase()
  rmSync(SCREENSHOT_DIR, { recursive: true, force: true })
  await ensureEmulator()
  const device = await connectAndroidDevice(AVD_NAME)
  // Máy ảo gọi localhost của máy tính: Metro (tải code app) và backend e2e
  await device.adb('reverse', `tcp:${E2E_METRO_PORT}`, `tcp:${E2E_METRO_PORT}`)
  await device.adb('reverse', `tcp:${E2E_BACKEND_PORT}`, `tcp:${E2E_BACKEND_PORT}`)
  // Tắt chuyển động như mọi test UI Android: viền cam xoay của thẻ nhà chạy mãi thì uiautomator không đọc được cây
  // ("could not get idle state"); app đọc chế độ giảm chuyển động lúc mở nên spec mở lại app sau bước này
  const previous = await Promise.all(
    ANIMATION_SETTINGS.map(async key => (await device.adb('shell', 'settings', 'get', 'global', key)).trim()),
  )
  for (const key of ANIMATION_SETTINGS) await device.adb('shell', 'settings', 'put', 'global', key, '0')
  await reseedDemoData()

  // Test xong trả máy ảo về như cũ
  return async () => {
    for (const [index, key] of ANIMATION_SETTINGS.entries()) {
      const value = previous[index]
      if (value === 'null' || value === '') await device.adb('shell', 'settings', 'delete', 'global', key)
      else await device.adb('shell', 'settings', 'put', 'global', key, value)
    }
  }
}
