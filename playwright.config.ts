import { defineConfig } from '@playwright/test';

const browserPath = process.env['NORTHSTAR_CHROMIUM_PATH'];
export default defineConfig({
  testDir: './e2e',
  testIgnore: '**/live-storefront.spec.ts',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4310',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: browserPath, args: ['--disable-gpu'] },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: 'mobile', use: { viewport: { width: 320, height: 800 }, hasTouch: true, isMobile: true } },
  ],
  webServer: [
    { command: 'node e2e/fixtures-api.mjs', url: 'http://127.0.0.1:4311/test-ready' },
    {
      command: 'node node_modules/@angular/cli/bin/ng.js serve --host 127.0.0.1 --port 4310 --proxy-config e2e/proxy.conf.json',
      url: 'http://127.0.0.1:4310',
      env: { NORTHSTAR_API_ORIGIN: 'http://127.0.0.1:4311' },
      timeout: 90_000,
    },
  ],
});
