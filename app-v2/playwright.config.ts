import { defineConfig, devices } from '@playwright/test';

const PORT = 5180;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'off',
    screenshot: 'off',
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--no-sandbox'] },
  },
  projects: [
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'tablet-820', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1000 } } },
    { name: 'mobile-390', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run preview -- --port 5180',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 60_000,
    cwd: '.',
  },
});
