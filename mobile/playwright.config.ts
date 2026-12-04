import { defineConfig, devices } from '@playwright/test'
import { E2E_API_URL, E2E_WEB_PORT } from './e2e/helpers/e2eEnv'

// Test thao tác màn hình của app mobile trên bản web của Expo (react-native-web), cỡ màn hình điện thoại.
// Không thay được chạy trên máy thật: camera QR, WebView, push và file-system không chạy trên web.
export default defineConfig({
  testDir: './e2e',
  // Một backend dùng chung cho mọi test: chạy tuần tự để test không giẫm dữ liệu của nhau
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Lần mở đầu Metro phải dựng cả bundle web nên chờ lâu hơn mặc định
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${E2E_WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
  },
  projects: [{ name: 'android-chromium', use: { ...devices['Pixel 7'] } }],
  // Cổng riêng cho e2e, không dùng lại `expo start` thường ngày (cổng 8081, đọc mobile/.env trỏ staging)
  webServer: {
    command: `npx expo start --web --port ${E2E_WEB_PORT}`,
    url: `http://localhost:${E2E_WEB_PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      CI: '1',
      BROWSER: 'none',
      // Biến đặt sẵn thắng mobile/.env: app gọi backend trên máy, không bao giờ gọi staging
      EXPO_PUBLIC_API_URL: E2E_API_URL,
      EXPO_PUBLIC_WS_URL: E2E_API_URL.replace(/^http/, 'ws'),
      EXPO_PUBLIC_STREAM_URL: 'http://localhost:8888',
    },
  },
})
