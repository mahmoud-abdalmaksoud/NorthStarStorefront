import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/live-storefront.spec.ts',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4312',
    launchOptions: {
      executablePath: process.env['NORTHSTAR_CHROMIUM_PATH'],
      args: ['--disable-gpu'],
    },
  },
  webServer: {
    command: 'node node_modules/@angular/cli/bin/ng.js serve --host 127.0.0.1 --port 4312',
    url: 'http://127.0.0.1:4312/northstar.svg',
    env: { NORTHSTAR_API_ORIGIN: process.env['NORTHSTAR_API_ORIGIN'] || 'http://127.0.0.1:8080' },
    timeout: 90_000,
  },
});
