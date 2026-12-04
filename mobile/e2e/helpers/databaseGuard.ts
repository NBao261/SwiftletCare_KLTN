import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Test đăng nhập dùng dữ liệu thật: chỉ chạy với database trên máy hoặc của CI, không với Atlas dùng chung
// (cùng luật với frontend/e2e/globalSetup.ts). Muốn chạy với database khác thì đặt E2E_ALLOW_REMOTE_DB=1
const LOCAL_HOSTS = /^mongodb:\/\/(?:[^@/]*@)?(localhost|127\.0\.0\.1|mongodb|\[::1\])(?::\d+)?(?:[/?]|$)/

// Lý do không được chạy test cần backend, hoặc null khi backend/.env trỏ database trên máy (CI không có file này)
export function remoteDatabaseReason(): string | null {
  if (process.env.E2E_ALLOW_REMOTE_DB === '1') return null
  const envFile = join(__dirname, '..', '..', '..', 'backend', '.env')
  if (!existsSync(envFile)) return null
  // Lấy dòng MONGODB_URI cuối như dotenv (dòng sau đè dòng trước); bỏ dấu nháy bao quanh, kẻo chặn nhầm database local
  const lines = [...readFileSync(envFile, 'utf8').matchAll(/^MONGODB_URI=(.*)$/gm)]
  const uri = (lines.at(-1)?.[1]?.trim() ?? '').replace(/^["']|["']$/g, '')
  if (!uri || LOCAL_HOSTS.test(uri)) return null
  return (
    'backend/.env trỏ MONGODB_URI (dòng cuối) tới một database không ở máy này (ví dụ Atlas dùng chung). ' +
    'Đổi sang MongoDB local, hoặc đặt E2E_ALLOW_REMOTE_DB=1 nếu thật sự muốn.'
  )
}
