import { existsSync } from 'node:fs'
import { join } from 'node:path'

// Cấu hình chạy app native trên máy ảo Android (Expo Go) với backend riêng cho e2e, không đụng backend thường ngày (cổng 3000)
export const AVD_NAME = process.env.E2E_AVD ?? 'Pixel_9'
export const E2E_BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 3001)
export const E2E_METRO_PORT = Number(process.env.E2E_METRO_PORT ?? 8082)
// Mongo trong docker-compose (tài khoản dev của docker-compose.yml), database riêng cho e2e mobile
export const E2E_MONGODB_URI =
  process.env.E2E_MONGODB_URI ?? 'mongodb://admin:swiftletcare_dev@localhost:27017/swiftletcare_mobile_e2e?authSource=admin'
export const EXPO_GO_PACKAGE = 'host.exp.exponent'
export const APP_URL = `exp://127.0.0.1:${E2E_METRO_PORT}`

// Ảnh chụp sau mỗi màn chính để người kiểm xem lại giao diện
export const SCREENSHOT_DIR = join(__dirname, '..', '..', 'test-results', 'technician-flow')

// Tài khoản Farm Technician của `npm run seed` + `seed:demo` ở backend (được giao nhà A, B, C)
export const TECHNICIAN = { email: 'tech@swiftletcare.dev', password: process.env.DEMO_PASSWORD ?? 'Test1234!' }

const LOCAL_MONGO = /^mongodb:\/\/(?:[^@/]*@)?(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?]|$)/

// Test ghi dữ liệu (xác nhận cảnh báo, bắt đầu phiếu) và dựng lại dữ liệu demo: chỉ cho database trên máy
export function assertLocalDatabase(): void {
  if (!LOCAL_MONGO.test(E2E_MONGODB_URI)) {
    throw new Error(
      'E2E_MONGODB_URI phải là MongoDB trên máy này: test dựng lại dữ liệu demo bằng seed:demo, sẽ xoá dữ liệu ở đó',
    )
  }
}

// adb và emulator của Android SDK: lấy từ ANDROID_HOME nếu có, không thì từ PATH
function sdkTool(folder: string, name: string): string {
  const home = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT
  const file = home ? join(home, folder, process.platform === 'win32' ? `${name}.exe` : name) : ''
  return file && existsSync(file) ? file : name
}

export const ADB = sdkTool('platform-tools', 'adb')
export const EMULATOR = sdkTool('emulator', 'emulator')

// Biến môi trường của backend e2e: database và broker trên máy, không gửi thư, push hay Telegram thật, client MQTT tên riêng.
// dotenv không ghi đè biến đã đặt, nên chuỗi rỗng ở đây thắng giá trị trong backend/.env của người chạy; Telegram tắt
// để backend e2e không cùng long polling một bot với backend thường ngày (Telegram trả 409, bot dev mất tin)
export const BACKEND_ENV = {
  PORT: String(E2E_BACKEND_PORT),
  MONGODB_URI: E2E_MONGODB_URI,
  MQTT_BROKER_URL: 'mqtt://localhost:1883',
  MQTT_CLIENT_ID: 'swiftletcare-backend-mobile-e2e',
  TELEGRAM_BOT_TOKEN: '',
  SMTP_HOST: '',
  SMTP_USER: '',
  SMTP_PASS: '',
  FIREBASE_PROJECT_ID: '',
  FIREBASE_SERVICE_ACCOUNT_PATH: '',
}
