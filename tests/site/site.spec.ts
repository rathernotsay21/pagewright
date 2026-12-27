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

/** The whole picture of the app shows before any scrolling. */
async function expectAppInFirstWindow(page: Page) {
  await expect(page.getByRole('img', { name: /^Pagewright on the first page/ })).toBeInViewport({
    ratio: 1,
  });
}

// As typed on a plain keyboard, with straight quotes.
const passage =
  'Alice was beginning to get very tired of sitting by her sister on the bank, and of having ' +
  'nothing to do: once or twice she had peeped into the book her sister was reading, but it had ' +
  'no pictures or conversations in it, "and what is the use of a book," thought Alice "without ' +
  'pictures or conversations?"';

for (const [system, label, link, steps] of [
  ['mac', 'Download for Mac', /_universal\.dmg$/, 'Mac'],
  ['windows', 'Download for Windows', /#windows$/, 'Windows'],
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
    await expect(
      steps.getByRole('link', { name: 'Get it from the Microsoft Store' }),
    ).toHaveAttribute('href', 'https://apps.microsoft.com/detail/9MXKBJP1NKL6');
    await expect(steps.getByRole('link', { name: 'Download the setup program' })).toHaveAttribute(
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

  test('a visitor can type the passage and see how it went', async ({ page }) => {
    await page.goto('/');
    await page.locator('.hero').getByRole('link', { name: 'Try it here first' }).click();
    const field = page.getByRole('textbox', { name: 'Type the passage' });
    await expect(field).toBeFocused();
    await expect(
      page.getByRole('heading', { name: 'Go on, type a bit of Alice' }),
    ).toBeInViewport();

    // One slip, put right.
    await page.keyboard.type('Alive');
    const wrong = page.locator('#try-page [data-state=wrong]');
    await expect(wrong).toHaveText(['v']);
    await expectNoProblems(page);
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await expect(wrong).toHaveCount(0);
    await page.keyboard.type(passage.slice(3));

    const results = page.getByRole('group', { name: 'One paragraph down.' });
    await expect(results).toBeFocused();
    await expect(results).toContainText('Accuracy 99%');
    await expect(results).toContainText('Mistakes 1');
    await expect(results).toContainText('Words to practice: Alice');
    await expectNoProblems(page);

    await results.getByRole('button', { name: 'Type it again' }).click();
    await expect(results).toBeHidden();
    await expect(field).toBeFocused();
    await expect(page.locator('#try-page [data-state=pending]')).toHaveCount(passage.length);
  });

  test('the passage takes only typing, and lets go of the keyboard', async ({ page }) => {
    await page.goto('/');
    const typed = page.locator('#try-page [data-state=correct]');
    await page.getByRole('button', { name: 'Start typing' }).click();
    await page.keyboard.type('Ali');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(typed).toHaveText(['A', 'l', 'i']);
    // Wherever the field's own caret goes, the next letter goes at the end.
    await page.keyboard.press('Home');
    await page.keyboard.type('ce');
    await expect(typed).toHaveText(['A', 'l', 'i', 'c', 'e']);
    await page.keyboard.press('Tab');
    const restart = page.getByRole('button', { name: 'Start over' });
    await expect(restart).toBeFocused();
    await restart.click();
    await expect(typed).toHaveCount(0);
  });

  test('the app is in the first window, at every width', async ({ page }) => {
    for (const [width, height] of [
      [1280, 720],
      [1000, 700],
      [820, 1180],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await expectAppInFirstWindow(page);
      await expectNoSidewaysScroll(page);
    }
  });

  test('an update never mixes old styles and scripts with the new page', async ({ page }) => {
    const loaded: string[] = [];
    page.on('request', (request) => {
      if (['stylesheet', 'script'].includes(request.resourceType())) loaded.push(request.url());
    });
    await page.goto('/');
    await expect(page.locator('#try')).toBeVisible();
    expect(loaded).toHaveLength(7);
    expect(loaded.filter((url) => !/\?v=[0-9a-f]{10}$/.test(url))).toEqual([]);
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
    await expectAppInFirstWindow(page);
    await expect(page.getByRole('link', { name: /^Download for/ })).toHaveCount(0);
    const send = page.getByRole('link', { name: 'Send this page to my computer' });
    await expect(send).toHaveAttribute('href', /^mailto:/);
    await send.click();
    await expect(page).toHaveTitle('Shared https://rathernotsay21.github.io/pagewright/');
    await expectNoSidewaysScroll(page);
    await expectNoProblems(page);
    await page.screenshot({ path: 'test-results/screens/site-phone.png', fullPage: true });
  });

  test('the passage takes a phone keyboard, which rewrites the word in progress', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Type the passage' }).tap();
    const keyboard = await page.context().newCDPSession(page);
    const compose = (text: string) =>
      keyboard.send('Input.imeSetComposition', {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      });
    await compose('A');
    await compose('Al');
    await compose('Alo');
    await expect(page.locator('#try-page [data-state=wrong]')).toHaveText(['o']);
    // The keyboard's suggestion takes the place of the whole word.
    await compose('Alice');
    await keyboard.send('Input.insertText', { text: 'Alice ' });
    await expect(page.locator('#try-page [data-state=wrong]')).toHaveCount(0);
    await expect(page.locator('#try-page .next')).toHaveText('w');
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every download is on the page', async ({ page }) => {
    await page.goto('/');
    for (const name of [
      'Download for Mac',
      'Get it from the Microsoft Store',
      'Download the setup program',
      'Download the .deb',
      'Download the .rpm',
    ]) {
      await expect(page.getByRole('link', { name })).toBeVisible();
    }
    await expect(page.getByRole('tab')).toHaveCount(0);
    // Typing needs the script, so nothing offers it.
    await expect(page.getByRole('link', { name: 'Try it here first' })).toHaveCount(0);
    await expect(page.locator('#try')).toBeHidden();
  });
});
