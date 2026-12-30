import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: 'http://127.0.0.1:4380', trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROME },
  },
  webServer: {
    command: 'node dist/api/src/server.js',
    env: { PORT: '4380', LOG_LEVEL: 'silent', MYSQL_URL: '' },
    url: 'http://127.0.0.1:4380/healthz',
    reuseExistingServer: false,
  },
})
