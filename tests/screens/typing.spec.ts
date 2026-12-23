import { expect, test, type Page } from '@playwright/test';

const shot = (name: string) => `test-results/screens/${name}`;

/** The page's characters in order, with paragraph breaks as '\n'. */
async function pageText(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.page .c')]
      .sort((a, b) => Number(a.dataset['i']) - Number(b.dataset['i']))
      .map((el) => (el.classList.contains('break') ? '\n' : el.textContent)),
  );
}

async function typeText(page: Page, text: string | readonly string[], stepMs = 0) {
  for (const char of text) {
    if (char === '\n') await page.keyboard.press('Enter');
    else await page.keyboard.insertText(char);
    if (stepMs) await page.clock.runFor(stepMs);
  }
}

const char = (page: Page, index: number) => page.locator(`.page .c[data-i="${String(index)}"]`);

const start = new Date('2026-01-01T09:00:00');

/** Fakes time and freezes it, so only runFor moves the clock. */
async function freezeClock(page: Page) {
  await page.clock.pauseAt(new Date(start.getTime() + 60_000));
}

async function openSample(page: Page, theme = 'paper') {
  await page.goto(`/?os=linux&theme=${theme}`);
  await page.getByRole('button', { name: 'Type a sample page' }).click();
  await expect(page.getByRole('textbox', { name: 'Type the page' })).toBeFocused();
}

async function chooseMistakes(page: Page, mode: 'Move on' | 'Fix each word' | 'Stop until right') {
  await page.getByRole('button', { name: 'Typing settings' }).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  await page.getByRole('radio', { name: mode }).click();
  await page.getByRole('button', { name: 'Typing settings' }).click();
  await page.locator('.page').click();
}

const heading = 'CHAPTER I. Down the Rabbit-Hole';

for (const theme of ['paper', 'sepia', 'ink', 'slate', 'terminal'] as const) {
  test(`mid-page with a mistake in ${theme}`, async ({ page }) => {
    await openSample(page, theme);
    await typeText(page, 'CHAPTER I. Down the Rabbit-Hloe\nAlice was beginning to get very');
    // "Hloe" for "Hole": the two swapped letters are marked, typing moved on.
    await expect(char(page, 28)).toHaveAttribute('data-s', 'wrong');
    await expect(char(page, 29)).toHaveAttribute('data-s', 'wrong');
    await expect(char(page, 30)).toHaveAttribute('data-s', 'correct');
    await expect(char(page, 28)).toHaveText('l');
    await page.screenshot({ path: shot(`typing-${theme}.png`) });
  });
}

test('lines never start with a space', async ({ page }) => {
  await openSample(page);
  const starts = await page.evaluate(() => {
    const tops = new Map<number, HTMLElement>();
    for (const el of document.querySelectorAll<HTMLElement>('.page .c')) {
      const top = Math.round(el.getBoundingClientRect().top);
      if (!tops.has(top)) tops.set(top, el);
    }
    return [...tops.values()].map((el) => el.classList.contains('space'));
  });
  expect(starts).not.toContain(true);
});

test('fix-words refuses to move past a word with a mistake', async ({ page }) => {
  await openSample(page);
  await chooseMistakes(page, 'Fix each word');
  await typeText(page, 'CHAPTER I. Down the Rabbit-Hloe\n');
  await expect(char(page, heading.length)).toHaveAttribute('data-s', 'pending');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await typeText(page, 'ole\n');
  await expect(char(page, 28)).toHaveAttribute('data-s', 'corrected');
  await expect(char(page, heading.length)).toHaveAttribute('data-s', 'correct');
  // The finished word is locked: backspace stops at the start of the new paragraph.
  await page.keyboard.press('Backspace');
  await expect(char(page, heading.length)).toHaveAttribute('data-s', 'correct');
});

test('stop mode keeps the caret until the right key', async ({ page }) => {
  await openSample(page);
  await chooseMistakes(page, 'Stop until right');
  await typeText(page, 'CHAPX');
  await expect(char(page, 4)).toHaveAttribute('data-s', 'wrong');
  await expect(char(page, 5)).toHaveAttribute('data-s', 'pending');
  await typeText(page, 'T');
  await expect(char(page, 4)).toHaveAttribute('data-s', 'corrected');
  await expect(char(page, 5)).toHaveAttribute('data-s', 'pending');
});

test('results match a hand-checked page at five keys a second', async ({ page }) => {
  await page.clock.install({ time: start });
  await openSample(page);
  await freezeClock(page);
  const text = await pageText(page);
  expect(text).toHaveLength(1358);
  // One wrong key ("x" for the "T" of CHAPTER), everything else right, 200 ms apart.
  const typed = [...text];
  typed[4] = 'x';
  await typeText(page, typed, 200);
  const results = page.getByRole('region', { name: 'Page results' });
  await expect(results).toBeVisible();
  // 1,357 correct chars ÷ 5 over 1,357 gaps × 0.2 s = 271.4 s → exactly 60 wpm.
  await expect(results.getByText('Speed').locator('..')).toContainText('60 wpm');
  // 1,357 of 1,358 keys right = 99.93%, shown as 99%, never rounded up to 100%.
  await expect(results.getByText('Accuracy').locator('..')).toContainText('99%');
  await expect(results.getByText('Time').locator('..')).toContainText('4:31');
  await expect(results.getByText('Mistakes').locator('..')).toContainText('1');
  await expect(results.getByText('Missed').locator('..')).toContainText('CHAPTER');
  // Focus is on the way on, and a screen reader reads the numbers with it.
  await expect(page.locator(':focus')).toHaveAccessibleDescription(
    'Speed 60 wpm Accuracy 99% Time 4:31 Mistakes 1',
  );
  await page.screenshot({ path: shot('typing-results.png') });
});

test('pausing stops the clock and keeps the place', async ({ page }) => {
  await page.clock.install({ time: start });
  await openSample(page);
  await freezeClock(page);
  await typeText(page, 'CHAPTER', 200);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await page.screenshot({ path: shot('typing-paused.png') });
  await page.clock.runFor(60_000);
  await page.getByRole('button', { name: 'Resume' }).click();
  await typeText(page, ' ');
  await expect(char(page, 7)).toHaveAttribute('data-s', 'correct');
});

test('the keyboard is never stuck in the page while paused', async ({ page }) => {
  await openSample(page);
  await typeText(page, 'CHA');
  await page.keyboard.press('Escape');
  const resume = page.getByRole('button', { name: 'Resume' });
  await expect(resume).toBeFocused();
  // Tab goes round every button and comes back, without stopping in the text.
  const visited: string[] = [];
  for (let presses = 0; presses < 12; presses += 1) {
    await page.keyboard.press('Tab');
    visited.push(
      await page.evaluate(() => {
        const at = document.activeElement;
        return at?.getAttribute('aria-label') ?? at?.textContent.trim() ?? '';
      }),
    );
    if (visited.at(-1) === 'Resume') break;
  }
  expect(visited).toEqual(expect.arrayContaining(['Typing settings', 'Library', 'Resume']));
  expect(visited).not.toContain('Type the page');
  // Nor does a click on the text take the keys while they do nothing there.
  // On the first line, since the pause card covers the middle.
  await char(page, 0).click();
  await expect(page.locator('textarea')).not.toBeFocused();
  await resume.click();
  await expect(page.getByRole('textbox', { name: 'Type the page' })).toBeFocused();
  await typeText(page, 'P');
  await expect(char(page, 3)).toHaveAttribute('data-s', 'correct');
});

test('text size is in the typing settings', async ({ page }) => {
  await openSample(page);
  await page.getByRole('button', { name: 'Typing settings' }).click();
  const size = page.getByRole('group', { name: 'Text size' }).locator('output');
  await expect(size).toHaveText('22');
  await page.getByRole('button', { name: 'Bigger text' }).click();
  await expect(size).toHaveText('24');
  await expect(page.locator('.page')).toHaveCSS('font-size', '24px');
  await page.screenshot({ path: shot('typing-text-size.png') });
  await page.getByRole('button', { name: 'Smaller text' }).click();
  await page.getByRole('button', { name: 'Smaller text' }).click();
  await expect(size).toHaveText('20');
});

test('typing settings close on a click outside them', async ({ page }) => {
  await openSample(page);
  const settings = page.getByRole('group', { name: 'Text size' });
  await page.getByRole('button', { name: 'Typing settings' }).click();
  await expect(settings).toBeVisible();
  // A click inside the panel keeps it open.
  await page.getByRole('button', { name: 'Bigger text' }).click();
  await expect(settings).toBeVisible();
  // A click on the page closes it; so does the settings button.
  await page.locator('.page').click();
  await expect(settings).toBeHidden();
  await page.getByRole('button', { name: 'Typing settings' }).click();
  await expect(settings).toBeVisible();
  await page.getByRole('button', { name: 'Typing settings' }).click();
  await expect(settings).toBeHidden();
});

test('typing settings keep the advanced ones behind a click', async ({ page }) => {
  await openSample(page);
  await page.getByRole('button', { name: 'Typing settings' }).click();
  const advanced = page.getByRole('button', { name: 'Advanced' });
  await expect(page.getByRole('radiogroup', { name: 'Caret' })).toBeVisible();
  await expect(advanced).toHaveAttribute('aria-expanded', 'false');
  for (const name of ['Smooth caret', 'Skip punctuation'])
    await expect(page.getByRole('switch', { name })).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: 'Mistakes', exact: true })).toHaveCount(0);
  await page.screenshot({ path: shot('typing-settings-basic.png') });
  await advanced.click();
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['Smooth caret', 'Skip punctuation'])
    await expect(page.getByRole('switch', { name })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Mistakes', exact: true })).toBeVisible();
  // Nothing is wider than the panel, so it never scrolls sideways.
  expect(
    await page.locator('.settings').evaluate((panel) => panel.scrollWidth - panel.clientWidth),
  ).toBeLessThanOrEqual(0);
  await page.screenshot({ path: shot('typing-settings-advanced.png') });
  await advanced.click();
  await expect(page.getByRole('switch', { name: 'Smooth caret' })).toHaveCount(0);
});

test('the themes under Caret switch themes and go back to the default', async ({ page }) => {
  await openSample(page, 'ink');
  const html = page.locator('html');
  const text = page.locator('.page');
  const fontOf = () => text.evaluate((el) => getComputedStyle(el).fontFamily);
  const inkFont = await fontOf();
  await page.getByRole('button', { name: 'Typing settings' }).click();
  // The themes sit in the main list, with no heading or sub-menu to open.
  await expect(page.getByRole('heading', { name: 'Look' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Themes' })).toHaveCount(0);
  const choices = page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio');
  await expect(choices.locator('.name')).toHaveText([
    'Paper (default)',
    'Ink',
    'Sepia',
    'Slate',
    'Terminal',
  ]);
  await expect(page.getByRole('radio', { name: 'Ink', exact: true })).toBeChecked();

  const font = page.getByRole('combobox', { name: 'Font' });
  await page.getByRole('radio', { name: 'Terminal' }).click();
  await expect(html).toHaveAttribute('data-theme', 'terminal');
  // Terminal picks JetBrains Mono in the Font menu, where it can still be changed.
  await expect(font).toHaveValue('jetbrains-mono');
  expect(await fontOf()).toContain('JetBrains Mono');
  await page.screenshot({ path: shot('typing-settings-themes.png') });
  await font.selectOption('opendyslexic');
  await expect(html).toHaveAttribute('data-theme', 'terminal');
  expect(await fontOf()).toContain('OpenDyslexic');

  // The arrow keys move through the swatches, wrapping round to the start,
  // and each theme picks its own font again.
  await page.getByRole('radio', { name: 'Terminal' }).press('ArrowRight');
  await expect(html).toHaveAttribute('data-theme', 'paper');
  await expect(page.getByRole('radio', { name: 'Paper (default)' })).toBeFocused();
  await expect(font).toHaveValue('instrument-sans');
  expect(await fontOf()).toBe(inkFont);

  await font.selectOption('literata');
  await page.getByRole('radio', { name: 'Slate' }).click();
  await expect(html).toHaveAttribute('data-theme', 'slate');
  await expect(font).toHaveValue('instrument-sans');
});
