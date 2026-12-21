import { defineConfig } from '@playwright/test';

const chromium = process.env['PLAYWRIGHT_CHROMIUM_PATH'];

export default defineConfig({
  fullyParallel: true,
  projects: [
    { name: 'screens', testDir: 'tests/screens' },
    // Timed after the screens and one at a time, so no other test competes for the machine.
    // `--project speed --no-deps` runs them alone.
    { name: 'speed', testDir: 'tests/speed', fullyParallel: false, dependencies: ['screens'] },
  ],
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
  // A development build (the browser preview's stand-ins are development-only), served ready-made:
  // a cold dev server compiles every module on first request, which under parallel tests pushed
  // some past their time limit.
  webServer: {
    command:
      'vite build --mode development --outDir dist-screens && vite preview --outDir dist-screens',
    env: { NODE_ENV: 'development' },
    url: 'http://localhost:1420',
    reuseExistingServer: !process.env['CI'],
  },
});
