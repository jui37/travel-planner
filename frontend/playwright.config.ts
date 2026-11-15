import { defineConfig, devices } from '@playwright/test'

const BASE_URL = 'http://localhost:4173'

export default defineConfig({
  testDir: './e2e',
  // 共用一個資料庫，平行跑會互相干擾；資料靠隨機 email 隔離，
  // 但仍限制單一 worker 讓失敗訊息好讀
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    // 失敗時留下 trace，CI 紅掉可以下載回來一步一步看
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      // 觸控那支只在 mobile project 跑。沒有這行的話它會在沒有觸控能力的
      // 桌面環境再跑一次而失敗
      testIgnore: /(touch|mobile)\.spec\.ts/,
    },
    {
      // Pixel 5 這個 device descriptor 底層就是 chromium，
      // CI 的 `playwright install chromium` 已經涵蓋，不需要多裝瀏覽器
      name: 'mobile',
      use: { ...devices['Pixel 5'] },
      testMatch: /(touch|mobile)\.spec\.ts/,
    },
  ],
  // 一個指令把整個棧帶起來：本機與 CI 共用同一份設定
  webServer: [
    {
      command: 'uv run uvicorn app.main:app --port 8000',
      cwd: '../backend',
      url: 'http://localhost:8000/api/health',
      // 每條測試都註冊一個新帳號，一輪會超過後端預設的每小時 20 次。
      // 只有這裡啟動的後端放寬；正式環境的預設值不變。
      // 注意：本機若沿用已開著的開發伺服器（reuseExistingServer），這個設定
      // 不會生效——那個伺服器要自己帶 REGISTER_LIMIT_PER_HOUR 啟動
      env: { REGISTER_LIMIT_PER_HOUR: '1000' },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'npm run build && npm run preview -- --port 4173',
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
