import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const shot = (name: string) => `test-results/screens/${name}`;
const book = (name: string) => `tests/fixtures/books/${name}`;

/** Adds books through Ctrl+O, as a person would through the open dialog. */
async function addBooks(page: Page, names: readonly string[]) {
  // Listen first: Playwright turns on file-chooser catching in the background, and a key press
  // straight after can beat it, leaving the dialog uncaught. The check below gives it time, and
  // the shortcut works once the window has drawn.
  const chooser = page.waitForEvent('filechooser');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+O');
  await (await chooser).setFiles(names.map(book));
}

const panel = (page: Page) => page.getByRole('region', { name: 'Adding books' });

test('an empty library offers to add books or type the sample', async ({ page }) => {
  await page.goto('/?os=linux&theme=paper');
  await expect(page.getByRole('button', { name: 'Choose books…' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Type a sample page' })).toBeVisible();
});

test('adds books and explains the ones it can’t read', async ({ page }) => {
  await page.goto('/?os=linux');
  await addBooks(page, [
    'alice-epub3.epub',
    'alice-epub2-ncx.epub',
    'alice-azw3.azw3',
    'alice-mobi6.mobi',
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
  await expect(panel(page)).toContainText('Added 8 books.');
  await expect(panel(page)).toContainText('“drm-locked.epub” is locked with DRM');
  await expect(panel(page)).toContainText('“scanned.pdf” is a scanned PDF');
  const shelf = page.getByRole('list', { name: 'Books' });
  await expect(shelf.getByRole('listitem')).toHaveCount(8);
  await expect(page.getByText('8 books', { exact: true })).toBeVisible();
  // Books with a cover show it; the rest get a typographic one.
  await expect(shelf.locator('img')).toHaveCount(3);
  await page.screenshot({ path: shot('shelf-adding.png') });
  await panel(page).getByRole('button', { name: 'Done' }).click();
  await expect(panel(page)).toHaveCount(0);
  await page.screenshot({ path: shot('shelf.png') });
  await shelf.getByRole('button').first().click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await page.screenshot({ path: shot('book-menu.png') });
});

test('a first launch puts Alice on the shelf, without the adding panel', async ({ page }) => {
  await page.goto('/?os=linux&welcome=alice');
  const shelf = page.getByRole('list', { name: 'Books' });
  await expect(shelf.getByRole('listitem')).toHaveCount(1, { timeout: 20_000 });
  await expect(shelf).toContainText('Alice’s Adventures in Wonderland');
  await expect(panel(page)).toHaveCount(0);
  await page.screenshot({ path: shot('first-launch.png') });
});

test('a clean import closes its panel by itself; one with problems waits for Done', async ({
  page,
}) => {
  // It waits out the 4-second close three times.
  test.slow();
  await page.goto('/?os=linux');
  await addBooks(page, ['alice-gutenberg.txt']);
  await expect(panel(page)).toContainText('Added 1 book.', { timeout: 20_000 });
  // Keep the pointer away so it doesn't hold the panel open.
  await page.mouse.move(0, 0);
  await expect(panel(page)).toHaveCount(0, { timeout: 8_000 });

  await addBooks(page, ['pride-and-prejudice-1252.txt']);
  await expect(panel(page)).toContainText('Added 1 book.', { timeout: 20_000 });
  // While the pointer rests on it, the panel stays.
  await panel(page).hover();
  await page.waitForTimeout(5_000);
  await expect(panel(page)).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(panel(page)).toHaveCount(0, { timeout: 8_000 });

  await addBooks(page, ['drm-locked.epub']);
  await expect(panel(page)).toContainText('is locked with DRM', { timeout: 20_000 });
  await page.waitForTimeout(5_000);
  await expect(panel(page).getByRole('button', { name: 'Done' })).toBeVisible();
});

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

const picture = (name: string) => `tests/fixtures/pictures/${name}`;

test('right-clicking a book opens its own menu, not the browser’s', async ({ page }) => {
  await page.goto('/?os=linux');
  await addBooks(page, ['alice-gutenberg.txt', 'pride-and-prejudice-1252.txt']);
  await panel(page).getByRole('button', { name: 'Done' }).click({ timeout: 20_000 });
  const shelf = page.getByRole('list', { name: 'Books' });
  const alice = shelf.getByRole('button', { name: /^Alice's Adventures in Wonderland/ });
  const menu = page.getByRole('menu', { name: "Alice's Adventures in Wonderland options" });

  // The browser's own menu is off everywhere but text boxes, where it offers copy and paste.
  const blocked = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    });
  expect(await blocked('main')).toBe(true);
  expect(await blocked('input[type="search"]')).toBe(false);

  await alice.click({ button: 'right' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Start typing',
    'Reset progress…',
    'Show file in folder',
    'Change cover…',
    'Remove from library',
  ]);
  await expect(menu.getByRole('menuitem', { name: 'Reset progress…' })).toBeDisabled();
  // A browser can't open the file manager.
  await expect(menu.getByRole('menuitem', { name: 'Show file in folder' })).toBeDisabled();
  await expect(menu.getByRole('menuitem', { name: 'Start typing' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Change cover…' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // From the keyboard: Shift+F10 opens it on the focused book.
  await alice.focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(alice).toBeFocused();

  // Change cover takes pictures only.
  await expect(shelf.locator('img')).toHaveCount(0);
  await alice.click({ button: 'right' });
  let chooser = page.waitForEvent('filechooser');
  await menu.getByRole('menuitem', { name: 'Change cover…' }).click();
  await (await chooser).setFiles(picture('not-a-picture.png'));
  const problem = page.getByRole('status').filter({ hasText: 'isn’t a picture' });
  await expect(problem).toBeVisible();
  // The message goes away with the screen it was about.
  await page.keyboard.press('Control+2');
  await expect(problem).toHaveCount(0);
  await page.keyboard.press('Control+1');
  await expect(problem).toHaveCount(0);
  await alice.click({ button: 'right' });
  chooser = page.waitForEvent('filechooser');
  await menu.getByRole('menuitem', { name: 'Change cover…' }).click();
  await (await chooser).setFiles(picture('cover.png'));
  await expect(shelf.locator('img')).toHaveCount(1);

  // Start typing, then come back: the book can now be continued or reset.
  await alice.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Start typing' }).click();
  await expect(page.getByText('Page 1 of')).toBeVisible();
  await page.keyboard.type('CHAPTER');
  await page.getByRole('button', { name: 'Back to book' }).click();
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await alice.click({ button: 'right' });
  await expect(menu.getByRole('menuitem').first()).toHaveText('Continue typing');
  await page.screenshot({ path: shot('book-menu.png') });
  await menu.getByRole('menuitem', { name: 'Reset progress…' }).click();
  const reset = page.getByRole('dialog', { name: 'Reset progress?' });
  await expect(reset).toContainText("“Alice's Adventures in Wonderland” will start again");
  await reset.getByRole('button', { name: 'Reset progress' }).click();
  await expect(reset).toBeHidden();

  await expect(page.getByRole('status').filter({ hasText: 'isn’t a picture' })).toHaveCount(0);

  // The book in the Continue strip has the same menu.
  await page
    .getByRole('region', { name: 'Continue reading' })
    .getByRole('button', { name: /^Open Alice/ })
    .click({ button: 'right' });
  await expect(menu).toBeVisible();
  // Right-clicking another book moves the menu to it.
  await shelf
    .getByRole('button', { name: /^Pride and Prejudice/ })
    // Clear of the open menu, which covers the middle of the cover.
    .click({ button: 'right', position: { x: 125, y: 190 } });
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('menu', { name: 'Pride and Prejudice options' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Remove from library, with Undo, like the × button.
  await alice.click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Remove from library' }).click();
  await expect(shelf.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('status').filter({ hasText: 'Removed' })).toContainText(
    "Removed “Alice's Adventures in Wonderland”.",
  );
});

test('the library folders dialog fits a long folder path', async ({ page }) => {
  const folder = '/home/reader/Documents/Pagewright books/Classics and favourites/To type next';
  await page.goto(`/?os=linux&folders=${encodeURIComponent(folder)}`);
  await addBooks(page, ['alice-epub3.epub']);
  await page.getByRole('button', { name: 'Folders' }).click();
  const dialog = page.getByRole('dialog', { name: 'Library folders' });
  await expect(dialog.getByText(folder)).toBeVisible();
  // Nothing spills past the dialog's edge: no sideways scrolling, Done and Stop watching in view.
  const spill = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(spill).toBe(0);
  const box = await dialog.boundingBox();
  for (const name of ['Done', 'Stop watching']) {
    const button = await dialog.getByRole('button', { name }).boundingBox();
    expect(button && box && button.x + button.width <= box.x + box.width).toBe(true);
  }
  await page.screenshot({ path: shot('library-folders.png') });
});
