import { defineConfig } from '@playwright/test';

const chromium = process.env['PLAYWRIGHT_CHROMIUM_PATH'];

export default defineConfig({
  fullyParallel: true,
  projects: [
    { name: 'screens', testDir: 'tests/screens' },
    // The website in site/, put together by scripts/site.ts.
    { name: 'site', testDir: 'tests/site', use: { baseURL: 'http://localhost:1421' } },
    // Timed after the others and one at a time, so no other test competes for the machine.
    // `--project speed --no-deps` runs them alone.
    {
      name: 'speed',
      testDir: 'tests/speed',
      fullyParallel: false,
      dependencies: ['screens', 'site'],
    },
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
  webServer: [
    // A development build (the browser preview's stand-ins are development-only), served ready-made:
    // a cold dev server compiles every module on first request, which under parallel tests pushed
    // some past their time limit.
    {
      command:
        'vite build --mode development --outDir dist-screens && vite preview --outDir dist-screens',
      env: { NODE_ENV: 'development' },
      url: 'http://localhost:1420',
      reuseExistingServer: !process.env['CI'],
    },
    // Served as a project of its own, because the site has nothing to do with the app's Vite config
    // and Vite allows one preview per project.
    {
      command:
        'node scripts/site.ts dist-site && vite preview site --outDir ../dist-site --port 1421 --strictPort',
      url: 'http://localhost:1421',
      reuseExistingServer: !process.env['CI'],
    },
  ],
});
