import { defineConfig } from '@playwright/test'

const executablePath = process.env.AUDIT_PAIRS_CHROMIUM
export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  timeout: 30_000,
  workers: 2,
  use: {
    viewport: { width: 1366, height: 940 },
    baseURL: 'http://127.0.0.1:4189/',
    launchOptions: executablePath ? { executablePath } : {},
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm exec -- vite preview --host 127.0.0.1 --port 4189 --strictPort',
    url: 'http://127.0.0.1:4189/',
    reuseExistingServer: false,
  },
})
