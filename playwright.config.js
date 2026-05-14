import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,          // 90s per test (medicine seeding can be slow)
  retries: 0,
  workers: 1,               // serial — tests share app state in the same browser
  reporter: [
    ['list'],
    ['json', { outputFile: '../test-results/results.json' }],
  ],

  // Auto-start the Vite dev server before tests and stop it after.
  // Uses port 5174 to avoid conflicts with any manually-started server on 5173.
  webServer: {
    command: 'npx vite --port 5174 --host',
    url: 'https://localhost:5174',
    ignoreHTTPSErrors: true,
    reuseExistingServer: true,  // reuse if already running (handy for local dev)
    timeout: 30_000,
  },

  use: {
    baseURL: 'https://localhost:5174',
    ignoreHTTPSErrors: true, // app uses basicSsl self-signed cert
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    headless: true,
  },
  outputDir: '../test-results/artifacts',
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
