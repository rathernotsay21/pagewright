import AxeBuilder from '@axe-core/playwright';
import { devices, expect, test, type Page } from '@playwright/test';

const agents = {
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  ubuntu: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0',
  fedora: 'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0',
};

async function expectNoProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(', ')}`),
  ).toEqual([]);
}

/** Nothing reaches past the right edge of the window. */
async function expectNoSidewaysScroll(page: Page) {
  const { page: width, window } = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    window: innerWidth,
  }));
  expect(width).toBeLessThanOrEqual(window);
}

for (const [system, label, link, steps] of [
  ['mac', 'Download for Mac', /_universal\.dmg$/, 'Mac'],
  ['windows', 'Download for Windows', /_x64-setup\.exe$/, 'Windows'],
  ['ubuntu', 'Download for Linux', /#debian$/, 'Ubuntu, Debian, Pop!_OS'],
  ['fedora', 'Download for Linux', /#fedora$/, 'Fedora'],
] as const) {
  test.describe(system, () => {
    test.use({ userAgent: agents[system] });

    test('offers the right download and shows its steps', async ({ page }) => {
      await page.goto('/');
      const button = page.locator('.hero').getByRole('link', { name: label });
      await expect(button).toHaveAttribute('href', link);
      await expect(page.getByRole('tab', { selected: true })).toHaveText(steps);
      await expect(page.getByRole('tabpanel')).toHaveCount(1);
      await expect(page.getByRole('tabpanel', { name: steps })).toBeVisible();
    });
  });
}

test.describe('on a computer', () => {
  test.use({ userAgent: agents.mac });

  test('the links to other systems open their steps', async ({ page }) => {
    await page.goto('/');
    await page.locator('.hero').getByRole('link', { name: 'Windows' }).click();
    const steps = page.getByRole('tabpanel', { name: 'Windows' });
    await expect(steps).toContainText('Run anyway');
    await expect(page.getByRole('heading', { name: 'Download Pagewright' })).toBeInViewport();
    await expect(steps.getByRole('link', { name: 'Download for Windows' })).toHaveAttribute(
      'href',
      /_x64-setup\.exe$/,
    );
  });

  test('the steps can be reached by address and with the arrow keys', async ({ page }) => {
    await page.goto('/#fedora');
    await expect(page.getByRole('tab', { selected: true })).toHaveText('Fedora');
    await page.getByRole('tab', { name: 'Fedora' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Mac' })).toBeFocused();
    await expect(page.getByRole('tabpanel', { name: 'Mac' })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('tabpanel', { name: 'Fedora' })).toBeVisible();
  });

  test('the demo plays from its button', async ({ page }) => {
    await page.goto('/');
    const video = page.locator('video');
    await expect(video).toHaveJSProperty('paused', true);
    await page.getByRole('button', { name: /^Play the demo/ }).click();
    await expect(video).toHaveJSProperty('controls', true);
    await expect(page.getByRole('button', { name: /^Play the demo/ })).toBeHidden();
    await expect(video).toHaveJSProperty('paused', false);
  });

  test('it has no accessibility problems', async ({ page }) => {
    await page.goto('/');
    await page.locator('#mac summary').click();
    await expectNoProblems(page);
    await expectNoSidewaysScroll(page);
    await page.screenshot({ path: 'test-results/screens/site.png', fullPage: true });
  });
});

test.describe('on a phone', () => {
  const { userAgent, viewport, isMobile, hasTouch } = devices['iPhone 15'];
  test.use({ userAgent, viewport, isMobile, hasTouch });

  test('it offers to send the page to a computer', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {
        value: (data: ShareData) => {
          document.title = `Shared ${data.url ?? ''}`;
          return Promise.resolve();
        },
      });
    });
    await page.goto('/');
    await expect(page.getByRole('link', { name: /^Download for/ })).toHaveCount(0);
    const send = page.getByRole('link', { name: 'Send this page to my computer' });
    await expect(send).toHaveAttribute('href', /^mailto:/);
    await send.click();
    await expect(page).toHaveTitle('Shared https://rathernotsay21.github.io/pagewright/');
    await expectNoSidewaysScroll(page);
    await expectNoProblems(page);
    await page.screenshot({ path: 'test-results/screens/site-phone.png', fullPage: true });
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every download is on the page', async ({ page }) => {
    await page.goto('/');
    for (const name of [
      'Download for Mac',
      'Download for Windows',
      'Download the .deb',
      'Download the .rpm',
    ]) {
      await expect(page.getByRole('link', { name })).toBeVisible();
    }
    await expect(page.getByRole('tab')).toHaveCount(0);
  });
});
