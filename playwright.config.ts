import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:5173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npm run dev:api', url: 'http://localhost:3000/api/health', reuseExistingServer: !process.env.CI, timeout: 120000 },
    { command: 'npm run dev:web', url: 'http://localhost:5173', reuseExistingServer: !process.env.CI, timeout: 120000 },
  ],
});
