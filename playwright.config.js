// Playwright-Konfiguration: alle Tests laufen parallel in mehreren Workern
// gegen einen eigenen Testserver mit leerem Datenordner.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.TEST_PORT) || 3100;
const DATA_DIR = process.env.TEST_DATA_DIR || 'test-results/.daten';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 4,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobil', use: { ...devices['Pixel 7'] }, testIgnore: /api|konto-api|parallel/ },
  ],
  webServer: {
    command: `node -e "require('fs').rmSync('${DATA_DIR}',{recursive:true,force:true})" && node server/index.js`,
    url: `http://localhost:${PORT}/api/personen`,
    reuseExistingServer: false,
    env: { PORT: String(PORT), DATA_DIR, SESSION_SECRET: 'test-geheimnis' },
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
