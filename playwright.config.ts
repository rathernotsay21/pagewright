import { defineConfig } from '@playwright/test';

const chromium = process.env['PLAYWRIGHT_CHROMIUM_PATH'];

export default defineConfig({
  testDir: 'tests/screens',
  fullyParallel: true,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:1420',
    viewport: { width: 1200, height: 800 },
    deviceScaleFactor: 1,
    // Screens are pictured at rest, not mid-animation.
    reducedMotion: 'reduce',
    // Lets a machine with a preinstalled Chromium use it instead of downloading Playwright's.
    ...(chromium ? { launchOptions: { executablePath: chromium } } : {}),
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:1420',
    reuseExistingServer: !process.env['CI'],
  },
});
