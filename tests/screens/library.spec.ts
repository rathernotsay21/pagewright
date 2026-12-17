import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const shot = (name: string) => `test-results/screens/${name}`;
const book = (name: string) => `tests/fixtures/books/${name}`;

/** Adds books through Ctrl+O, as a person would through the open dialog. */
async function addBooks(page: Page, names: readonly string[]) {
  // The shortcut works once the window has drawn.
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+O');
  await (await chooser).setFiles(names.map(book));
}

const panel = (page: Page) => page.getByRole('region', { name: 'Adding books' });

test('an empty library offers to add books or type the sample', async ({ page }) => {
  await page.goto('/?os=linux&theme=paper');
  await expect(page.getByRole('button', { name: 'Choose books…' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Type a sample page' })).toBeVisible();
});

for (const theme of ['paper', 'sepia', 'ink'] as const) {
  test(`adds books and explains the ones it can’t read, in ${theme}`, async ({ page }) => {
    await page.goto(`/?os=linux&theme=${theme}`);
    await addBooks(page, [
      'alice-epub3.epub',
      'alice-epub2-ncx.epub',
      'alice-gutenberg.txt',
      'pride-and-prejudice-1252.txt',
      'alice-two-chapters.pdf',
      'two-column.pdf',
      'drm-locked.epub',
      'scanned.pdf',
    ]);
    await expect(panel(page).getByRole('button', { name: 'Done' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(panel(page)).toContainText('Added 6 books.');
    await expect(panel(page)).toContainText('“drm-locked.epub” is locked with DRM');
    await expect(panel(page)).toContainText('“scanned.pdf” is a scanned PDF');
    const shelf = page.getByRole('list', { name: 'Books' });
    await expect(shelf.getByRole('listitem')).toHaveCount(6);
    await expect(page.getByText('6 books', { exact: true })).toBeVisible();
    // Books with a cover show it; the rest get a typographic one.
    await expect(shelf.locator('img')).toHaveCount(1);
    await page.screenshot({ path: shot(`shelf-adding-${theme}.png`) });
    await panel(page).getByRole('button', { name: 'Done' }).click();
    await expect(panel(page)).toHaveCount(0);
    await page.screenshot({ path: shot(`shelf-${theme}.png`) });
  });
}

test('finds books by title or author, and removes one with Undo', async ({ page }) => {
  await page.goto('/?os=linux');
  await addBooks(page, ['alice-gutenberg.txt', 'pride-and-prejudice-1252.txt', 'two-column.pdf']);
  const shelf = page.getByRole('list', { name: 'Books' });
  await expect(shelf.getByRole('listitem')).toHaveCount(3, { timeout: 20_000 });

  await page.keyboard.press('Control+F');
  const search = page.getByRole('searchbox', { name: 'Search your library' });
  await expect(search).toBeFocused();
  await search.fill('prejudice pride');
  await expect(shelf.getByRole('listitem')).toHaveCount(1);
  await expect(shelf).toContainText('Pride and Prejudice');
  await search.fill('nothing like this');
  await expect(page.getByText('No books match “nothing like this”.')).toBeVisible();
  await search.press('Escape');
  await expect(shelf.getByRole('listitem')).toHaveCount(3);

  await page.getByRole('button', { name: /^Remove Pride and Prejudice/ }).click();
  await expect(shelf.getByRole('listitem')).toHaveCount(2);
  const toast = page.getByRole('status').filter({ hasText: 'Removed' });
  await expect(toast).toContainText('Removed “Pride and Prejudice”.');
  await page.screenshot({ path: shot('shelf-removed.png') });
  await toast.getByRole('button', { name: 'Undo' }).click();
  await expect(shelf.getByRole('listitem')).toHaveCount(3);
});

test('opens a book to type, and adding the same file again opens it', async ({ page }) => {
  await page.goto('/?os=linux');
  await addBooks(page, ['alice-gutenberg.txt']);
  await panel(page).getByRole('button', { name: 'Done' }).click({ timeout: 20_000 });

  await page.getByRole('button', { name: /^Alice's Adventures in Wonderland/ }).click();
  await page.getByRole('button', { name: /^Start typing/ }).click();
  await expect(page.getByText('Page 1 of')).toBeVisible();
  await expect(page.locator('.chapter')).toContainText('CHAPTER I');
  // The chapter's heading is the first thing to type.
  await page.keyboard.type('CHAPTER I.');
  await page.screenshot({ path: shot('typing-a-book.png') });
  await page.keyboard.press('Control+]');
  await expect(page.getByText('Page 2 of')).toBeVisible();

  await page.getByRole('button', { name: 'Back to book' }).click();
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await addBooks(page, ['alice-gutenberg.txt']);
  await expect(page.getByRole('heading', { name: "Alice's Adventures in Wonderland" })).toBeVisible(
    { timeout: 20_000 },
  );
});

test('a shorter page length keeps the reader on the same text', async ({ page }) => {
  await page.goto('/?os=linux');
  await addBooks(page, ['alice-gutenberg.txt']);
  await panel(page).getByRole('button', { name: 'Done' }).click({ timeout: 20_000 });
  await page.getByRole('button', { name: /^Alice's Adventures/ }).click();
  await page.getByRole('button', { name: /^Start typing/ }).click();
  const total = page.locator('.center').getByText(/Page \d+ of \d+/);
  await expect(total).toBeVisible();
  const standard = Number((await total.textContent())?.match(/of (\d+)/)?.[1]);

  await page.getByRole('button', { name: 'Typing settings' }).click();
  await page.getByRole('radio', { name: 'Short' }).click();
  await expect(total).not.toHaveText(`Page 1 of ${String(standard)}`);
  const short = Number((await total.textContent())?.match(/of (\d+)/)?.[1]);
  expect(short).toBeGreaterThan(standard);
});

test('adds books dropped onto the window', async ({ page }) => {
  await page.goto('/?os=linux');
  await expect(page.getByRole('button', { name: 'Choose books…' })).toBeVisible();
  const text = readFileSync(book('alice-gutenberg.txt'), 'latin1');
  const transfer = await page.evaluateHandle((content) => {
    const data = new DataTransfer();
    data.items.add(new File([content], 'alice-gutenberg.txt', { type: 'text/plain' }));
    return data;
  }, text);
  await page.dispatchEvent('main', 'dragenter', { dataTransfer: transfer });
  await expect(page.getByText('Drop to add to your library')).toBeVisible();
  await page.screenshot({ path: shot('drop.png') });
  await page.dispatchEvent('main', 'drop', { dataTransfer: transfer });
  await expect(page.getByText('Drop to add to your library')).toBeHidden();
  await expect(page.getByRole('list', { name: 'Books' }).getByRole('listitem')).toHaveCount(1, {
    timeout: 20_000,
  });
});
