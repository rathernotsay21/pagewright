import { expect, test, type Page } from '@playwright/test';

const shot = (name: string) => `test-results/screens/${name}`;

const walking = [
  'I wish to speak a word for Nature, for absolute freedom and wildness, as contrasted with a freedom and culture merely civil, to regard man as an inhabitant, or a part and parcel of Nature, rather than a member of society.',
  'I have met with but one or two persons in the course of my life who understood the art of Walking, that is, of taking walks, who had a genius, so to speak, for sauntering.',
].join('\n\n');

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Paste text as a book' });
const field = (page: Page, name: string) => sheet(page).getByRole('textbox', { name });
const button = (page: Page, name: string) => sheet(page).getByRole('button', { name });

/** Pastes text where the keyboard focus is, as Ctrl+V does. */
async function paste(page: Page, text: string) {
  await page.evaluate((text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    (document.activeElement ?? document.body).dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    );
  }, text);
}

async function openLibrary(page: Page) {
  await page.goto('/?os=linux&welcome=alice');
  await expect(page.getByRole('button', { name: /^Alice/ })).toBeVisible({ timeout: 20_000 });
}

test('pasting on the library makes a book of the text', async ({ page }) => {
  await openLibrary(page);
  await paste(page, walking);
  await expect(field(page, 'Title')).toBeFocused();
  await expect(field(page, 'Text')).toHaveValue(walking);
  await expect(sheet(page)).toContainText('1 page, 76 words');
  await page.keyboard.type('Walking');
  await field(page, 'Author').fill('Henry David Thoreau');
  await page.screenshot({ path: shot('paste-text.png') });

  await button(page, 'Add to library').click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Walking, Henry David Thoreau' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Adding books' })).toContainText('Added 1 book.');

  // The same text under the same name is the same book, so its page opens.
  await paste(page, walking);
  await field(page, 'Title').fill('Walking');
  await field(page, 'Author').fill('Henry David Thoreau');
  await button(page, 'Add to library').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Walking' })).toBeVisible();
});

test('Paste text opens an empty window; Start typing goes straight to the page', async ({
  page,
}) => {
  await openLibrary(page);
  await page.getByRole('button', { name: 'Paste text' }).click();
  await expect(field(page, 'Text')).toBeFocused();
  await expect(button(page, 'Start typing')).toBeDisabled();
  await page.screenshot({ path: shot('paste-text-empty.png') });
  await page.keyboard.type('The sun is but a morning star.');
  await button(page, 'Start typing').click();
  await expect(page.getByRole('textbox', { name: 'Type the page' })).toBeFocused();
  await expect(page.locator('.page')).toContainText('The sun is but a morning star.');
  // Named after its first words.
  await page.keyboard.press('Escape');
  await expect(page.getByText('The sun is but a morning star').first()).toBeVisible();
});

test('text pasted into the empty window asks for its title next', async ({ page }) => {
  await openLibrary(page);
  await page.getByRole('button', { name: 'Paste text' }).click();
  await paste(page, walking);
  await expect(field(page, 'Text')).toHaveValue(walking);
  await expect(field(page, 'Title')).toBeFocused();
  // Left empty, it's named after its first words.
  await expect(field(page, 'Title')).toHaveAttribute('placeholder', /^I wish to speak a word/);
});

test('Esc keeps the text for next time; Cancel lets it go', async ({ page }) => {
  await openLibrary(page);
  const open = page.getByRole('button', { name: 'Paste text' });
  await open.click();
  await page.keyboard.type('Half an idea');
  // Dragging a selection past the window's edge ends in a click outside it.
  await page.mouse.click(5, 5);
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await open.click();
  await expect(field(page, 'Text')).toHaveValue('Half an idea');
  await button(page, 'Cancel').click();
  await open.click();
  await expect(field(page, 'Text')).toHaveValue('');
});

test('pasting into the search field, or in another section, starts nothing', async ({ page }) => {
  await openLibrary(page);
  await page.getByRole('searchbox').focus();
  await paste(page, walking);
  await expect(sheet(page)).toBeHidden();
  await page.getByRole('radio', { name: 'Stats' }).click();
  await paste(page, walking);
  await expect(sheet(page)).toBeHidden();
});

test('the menu offers it, with the system’s shortcut', async ({ page }) => {
  await openLibrary(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Paste text… Ctrl+V' }).click();
  await expect(field(page, 'Text')).toBeFocused();
});
