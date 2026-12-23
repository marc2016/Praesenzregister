// Playwright-Konfiguration: alle Tests laufen parallel in mehreren Workern
// gegen einen eigenen Testserver mit leerem Datenordner.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.TEST_PORT) || 3100;
const GITHUB_PORT = PORT + 1;
const MONTAG_PORT = PORT + 2; // zweiter Server, an dem "heute" ein Montag ist (Ankündigung § 15)
const SMTP_PORT = PORT + 3; // Mailserver-Attrappe, empfangene E-Mails per HTTP auf SMTP_PORT + 1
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
    { name: 'mobil', use: { ...devices['Pixel 7'] }, testIgnore: /api|konto-api|email-api|parallel/ },
  ],
  webServer: [{
    command: `node tests/e2e/smtp-attrappe.js ${SMTP_PORT} ${SMTP_PORT + 1}`,
    port: SMTP_PORT + 1,
    reuseExistingServer: false,
    stdout: 'ignore',
  }, {
    command: `node tests/e2e/github-attrappe.js ${GITHUB_PORT}`,
    port: GITHUB_PORT,
    reuseExistingServer: false,
    stdout: 'ignore',
  }, {
    command: `node -e "require('fs').rmSync('${DATA_DIR}',{recursive:true,force:true})" && node server/index.js`,
    url: `http://localhost:${PORT}/api/personen`,
    reuseExistingServer: false,
    env: {
      PORT: String(PORT), DATA_DIR, SESSION_SECRET: 'test-geheimnis', HEUTE: '2026-12-09', NACHTRAGEN_TAGE: '14', BEISPIELDATEN: '1',
      GITHUB_CLIENT_ID: 'test-client', GITHUB_CLIENT_SECRET: 'test-geheim',
      // Admins für die Verwaltung (tests/e2e/verwaltung.spec.js); octo-admin nur über GitHub
      ADMIN_EMAILS: 'admin@beispiel.de, Chefin@Beispiel.de ,octo-admin@beispiel.de',
      ORIGIN: `http://localhost:${PORT}`, SMTP_HOST: 'localhost', SMTP_PORT: String(SMTP_PORT), SMTP_FROM: 'Präsenzregister <register@beispiel.de>', SMTP_UNVERSCHLUESSELT: '1',
      GITHUB_URL: `http://localhost:${GITHUB_PORT}`, GITHUB_API_URL: `http://localhost:${GITHUB_PORT}/api`,
    },
    stdout: 'ignore',
    stderr: 'pipe',
  }, {
    command: `node -e "require('fs').rmSync('${DATA_DIR}-montag',{recursive:true,force:true})" && node server/index.js`,
    url: `http://localhost:${MONTAG_PORT}/api/personen`,
    reuseExistingServer: false,
    env: { PORT: String(MONTAG_PORT), DATA_DIR: `${DATA_DIR}-montag`, SESSION_SECRET: 'test-geheimnis', HEUTE: '2026-12-07' },
    stdout: 'ignore',
    stderr: 'pipe',
  }],
});
