import { expect, test, type Page } from '@playwright/test';

const shot = (name: string) => `test-results/screens/${name}`;
const title = "Alice's Adventures in Wonderland";

/** Adds a book through Ctrl+O and opens its page. */
async function openBook(page: Page, file: string, title: string, query = '') {
  await page.goto(`/?os=linux${query}`);
  // Listen before the check, so file-chooser catching is on before the key (see library.spec.ts).
  const chooser = page.waitForEvent('filechooser');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+O');
  await (await chooser).setFiles(file);
  await page
    .getByRole('region', { name: 'Adding books' })
    .getByRole('button', { name: 'Done' })
    .click({ timeout: 20_000 });
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

const openAlice = (page: Page, query = '') =>
  openBook(page, 'tests/fixtures/books/alice-gutenberg.txt', title, query);

/** Types the page on screen to its end, with one wrong letter near the start. */
async function typePage(page: Page) {
  const text = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.page .c')]
      .sort((a, b) => Number(a.dataset['i']) - Number(b.dataset['i']))
      .map((el) => (el.classList.contains('break') ? '\n' : el.textContent)),
  );
  for (const [index, char] of text.entries()) {
    if (char === '\n') await page.keyboard.press('Enter');
    else await page.keyboard.insertText(index === 3 ? 'x' : char);
  }
  await expect(page.getByRole('region', { name: 'Page results' })).toBeVisible();
}

const stat = (page: Page, name: string) =>
  page
    .locator('.stats div')
    .filter({ has: page.locator('dt', { hasText: new RegExp(`^${name}$`) }) })
    .locator('dd');

test('the book page', async ({ page }) => {
  await openAlice(page, '&length=short');
  await expect(stat(page, 'Pages')).toHaveText(/^0 \/ \d+$/);
  await page.getByRole('button', { name: 'Show pages of CHAPTER I. Down the Rabbit-Hole' }).click();
  await expect(page.getByRole('button', { name: 'Page 1, current' })).toBeVisible();
  await page.screenshot({ path: shot('book.png') });
});

test('a long chapter name is cut short instead of widening the page', async ({ page }) => {
  // No. 49's name is 148 characters long.
  await openBook(page, 'src-tauri/classics/the-federalist-papers.epub', 'The Federalist Papers');
  const parts = [
    page.getByRole('heading', { name: 'The Federalist Papers' }),
    page.getByRole('button', { name: /^FEDERALIST No\. 49\. Method of Guarding/ }),
    page.getByRole('button', { name: /^Skip FEDERALIST No\. 49\. Method of Guarding/ }),
  ];
  for (const width of [1200, 720]) {
    await page.setViewportSize({ width, height: 800 });
    for (const part of parts) {
      const box = await part.boundingBox();
      if (!box) throw new Error('not on the page');
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
  await page.screenshot({ path: shot('book-long-chapter.png') });
});

test('typing pages records progress, and the results compare with the book average', async ({
  page,
}) => {
  await openAlice(page, '&length=short');
  const pages = Number((await stat(page, 'Pages').textContent())?.match(/\/ (\d+)/)?.[1]);
  await page.getByRole('button', { name: /^Start typing/ }).click();
  await typePage(page);
  const results = page.getByRole('region', { name: 'Page results' });
  // The first page has nothing to compare with.
  await expect(results).not.toContainText('your average');
  await page.screenshot({ path: shot('book-results-first.png') });

  await results.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText(`Page 2 of ${String(pages)}`)).toBeVisible();
  await typePage(page);
  await expect(results).toContainText(/(above|below) your average|Same as your average/);
  await page.screenshot({ path: shot('book-results-average.png') });

  await page.getByRole('button', { name: 'Back to book' }).click();
  await expect(stat(page, 'Pages')).toHaveText(`2 / ${String(pages)}`);
  await expect(stat(page, 'Average')).toHaveText(/\d+ wpm · \d+%/);
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('Page 3');
  await page.getByRole('button', { name: 'Show pages of CHAPTER I. Down the Rabbit-Hole' }).click();
  await expect(page.getByRole('button', { name: 'Page 1, typed' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Page 2, typed' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Page 3, current' })).toBeVisible();
  await page.screenshot({ path: shot('book-progress.png') });

  // The library shows the progress on the cover and offers to continue.
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  const strip = page.getByRole('region', { name: 'Continue reading' });
  await expect(strip).toContainText(`Page 3 of ${String(pages)}`);
  await expect(page.getByRole('button', { name: /% typed$/ })).toBeVisible();
  await page.screenshot({ path: shot('library-continue.png') });
  await strip.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(`Page 3 of ${String(pages)}`)).toBeVisible();

  // Longer pages keep what was typed: the first standard page is mostly typed already.
  await page.getByRole('button', { name: 'Typing settings' }).click();
  await page.getByRole('radio', { name: 'Standard' }).click();
  await expect(page.getByText(/Page 2 of \d+/)).toBeVisible();
  await page.getByRole('button', { name: 'Back to book' }).click();
  await expect(stat(page, 'Pages')).toHaveText(/^1 \/ \d+$/);

  // Recent lists the book once, however many pages were typed.
  await page.getByRole('radio', { name: 'Recent' }).click();
  const today = page.getByRole('region', { name: 'Today' });
  await expect(today.getByRole('listitem')).toHaveCount(1);
  await expect(today).toContainText(title);
  await expect(today).toContainText(/\d+% typed/);
  await page.screenshot({ path: shot('recent.png') });
  await today.getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
});

test('skipping a chapter and resetting progress', async ({ page }) => {
  await openAlice(page, '&length=short');
  const total = Number((await stat(page, 'Pages').textContent())?.match(/\/ (\d+)/)?.[1]);
  const chapters = await stat(page, 'Chapters').textContent();

  await page.getByRole('button', { name: /^Skip CHAPTER II\./ }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'CHAPTER II.' })).toContainText(
    'Skipped',
  );
  const fewer = Number((await stat(page, 'Pages').textContent())?.match(/\/ (\d+)/)?.[1]);
  expect(fewer).toBeLessThan(total);
  await expect(stat(page, 'Chapters')).not.toHaveText(chapters ?? '');
  await page.getByRole('button', { name: /^Include CHAPTER II\./ }).click();
  await expect(stat(page, 'Pages')).toHaveText(`0 / ${String(total)}`);

  await page.getByRole('button', { name: /^Start typing/ }).click();
  await typePage(page);
  await page.getByRole('button', { name: 'Back to book' }).click();
  await expect(stat(page, 'Pages')).toHaveText(`1 / ${String(total)}`);

  await page.getByRole('button', { name: 'Reset progress' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reset progress?' });
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: shot('book-reset.png') });
  await dialog.getByRole('button', { name: 'Reset progress' }).click();
  await expect(stat(page, 'Pages')).toHaveText(`0 / ${String(total)}`);
  await expect(page.getByRole('button', { name: /^Start typing/ })).toContainText('Page 1');

  await page.getByRole('button', { name: 'Book info' }).click();
  await expect(page.getByRole('dialog', { name: 'Book info' })).toContainText(
    'alice-gutenberg.txt',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Book info' })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('list', { name: 'Books' })).toBeVisible();
});

test('a page left part-way reopens at the same letter and shows in Recent', async ({ page }) => {
  await openAlice(page, '&length=short');
  await page.getByRole('button', { name: /^Start typing/ }).click();
  await page.keyboard.insertText('CHAPTER I. Dx');
  const at = (i: number) => page.locator(`.page .c[data-i="${String(i)}"]`);
  await expect(at(12)).toHaveAttribute('data-s', 'wrong');

  // Leave the page, then come back to it.
  await page.getByRole('button', { name: 'Back to book' }).click();
  await page.getByRole('button', { name: 'Show pages of CHAPTER I. Down the Rabbit-Hole' }).click();
  await expect(page.getByRole('button', { name: 'Page 1, current, started' })).toBeVisible();
  await page.screenshot({ path: shot('book-page-started.png') });

  await page.getByRole('radio', { name: 'Recent' }).click();
  const today = page.getByRole('region', { name: 'Today' });
  await expect(today.getByRole('listitem')).toHaveCount(1);
  await expect(today).toContainText('0% typed');
  await page.screenshot({ path: shot('recent-in-progress.png') });
  await today.getByRole('button').click();

  await page.getByRole('button', { name: /^Continue/ }).click();
  await expect(at(11)).toHaveAttribute('data-s', 'correct');
  await expect(at(12)).toHaveAttribute('data-s', 'wrong');
  await expect(at(13)).toHaveAttribute('data-s', 'pending');
  await expect(page.getByText('Timer paused')).toBeVisible();
  // Typing carries on from the next letter.
  await page.keyboard.insertText('w');
  await expect(at(13)).toHaveAttribute('data-s', 'correct');

  // Restarting the page forgets it.
  await page.keyboard.press('Control+R');
  await expect(at(0)).toHaveAttribute('data-s', 'pending');
  await page.getByRole('button', { name: 'Back to book' }).click();
  await page.getByRole('button', { name: 'Show pages of CHAPTER I. Down the Rabbit-Hole' }).click();
  await expect(page.getByRole('button', { name: 'Page 1, current' })).toBeVisible();
});

test('each book keeps its own theme; other books and the sample use the default', async ({
  page,
}) => {
  await openAlice(page, '&welcome=alice');
  const html = page.locator('html');
  const settings = page.getByRole('button', { name: 'Typing settings' });
  await page.getByRole('button', { name: /^Start typing/ }).click();
  await expect(html).toHaveAttribute('data-theme', 'paper');
  await settings.click();
  await page.getByRole('radio', { name: 'Terminal' }).click();
  await expect(html).toHaveAttribute('data-theme', 'terminal');
  await page.getByRole('button', { name: 'Back to book' }).click();
  // Pages outside typing stay in Terracotta on paper.
  await expect(html).toHaveAttribute('data-theme', 'clay');

  // The other book (the first-launch Alice) still types in the default.
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await page.getByRole('button', { name: /^Alice’s Adventures in Wonderland/ }).click();
  await page.getByRole('button', { name: /^Start typing/ }).click();
  await expect(html).toHaveAttribute('data-theme', 'paper');
  await page.getByRole('button', { name: 'Back to book' }).click();

  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click();
  await page.getByRole('button', { name: /^(Start|Continue) typing/ }).click();
  await expect(html).toHaveAttribute('data-theme', 'terminal');
  await settings.click();
  await expect(page.getByRole('combobox', { name: 'Font' })).toHaveValue('jetbrains-mono');
});
