import { defineConfig } from '@playwright/test'
import { BACKEND_ENV, E2E_BACKEND_PORT, E2E_METRO_PORT, assertLocalDatabase } from './tests/helpers/androidEnv'

// Chặn trước khi bật backend: backend e2e và seed:demo chỉ được chạy trên MongoDB ở máy này
assertLocalDatabase()

// E2E app native trên máy ảo Android (mặc định AVD Pixel_9) qua Expo Go; Playwright chỉ làm test runner,
// thao tác bằng adb (uiautomator dump + input). Chạy: npm run test:e2e:android
export default defineConfig({
  testDir: './tests',
  outputDir: './test-results/android',
  globalSetup: './tests/helpers/androidGlobalSetup.ts',
  // Một máy ảo, một phiên đăng nhập: chạy tuần tự
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // Lần đầu Metro dựng bundle Android mất 30–60 giây, mỗi lần đọc cây giao diện mất 1–2 giây
  timeout: 15 * 60_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/android' }]],
  webServer: [
    {
      // Backend riêng cho e2e (cổng 3001, Mongo docker), không dùng backend thường ngày ở cổng 3000
      command: 'npx tsx src/index.ts',
      cwd: '../backend',
      url: `http://localhost:${E2E_BACKEND_PORT}/health`,
      env: BACKEND_ENV,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Metro riêng cho Expo Go, app gọi backend e2e qua adb reverse
      command: `npx expo start --port ${E2E_METRO_PORT} --go`,
      url: `http://localhost:${E2E_METRO_PORT}/status`,
      env: {
        CI: '1',
        BROWSER: 'none',
        EXPO_PUBLIC_API_URL: `http://localhost:${E2E_BACKEND_PORT}`,
        EXPO_PUBLIC_WS_URL: `ws://localhost:${E2E_BACKEND_PORT}`,
        EXPO_PUBLIC_STREAM_URL: 'http://localhost:8888',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
  ],
})
