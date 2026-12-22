// Draws the Mac installer window's background from src-tauri/dmg/background.html, at normal and
// double size. Run after changing it: node scripts/dmg-background.ts
// Needs Playwright's Chromium, or another one named in PLAYWRIGHT_CHROMIUM_PATH.
import { chromium } from '@playwright/test';

const folder = new URL('../src-tauri/dmg/', import.meta.url);
const executablePath = process.env['PLAYWRIGHT_CHROMIUM_PATH'];
const browser = await chromium.launch(executablePath ? { executablePath } : {});

for (const scale of [1, 2]) {
  const page = await browser.newPage({
    viewport: { width: 660, height: 480 },
    deviceScaleFactor: scale,
  });
  await page.goto(new URL('background.html', folder).href);
  await page.evaluate(() => document.fonts.ready);
  const name = scale === 1 ? 'background.png' : 'background@2x.png';
  await page.screenshot({ path: new URL(name, folder).pathname });
}

await browser.close();
