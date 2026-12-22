import { expect, test } from '@playwright/test';

// Pictures for people to review (CI uploads them); the assertions are what pass or fail.
const shot = (name: string) => `test-results/screens/${name}`;

for (const os of ['macos', 'linux'] as const) {
  test(`library on ${os}`, async ({ page }) => {
    await page.goto(`/?os=${os}`);
    await expect(page.getByRole('radio', { name: 'Library' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'clay');
    await page.screenshot({ path: shot(`library-${os}.png`) });
  });
}

test('a typing theme colors only the typing screen; the rest stays in Terracotta', async ({
  page,
}) => {
  const html = page.locator('html');
  await page.goto('/?os=linux&theme=terminal');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'clay');
  await page.getByRole('button', { name: 'Type a sample page' }).click();
  await expect(page.getByRole('textbox', { name: 'Type the page' })).toBeFocused();
  await expect(html).toHaveAttribute('data-theme', 'terminal');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Back to library' }).click();
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'clay');
  await page.getByRole('radio', { name: 'Stats' }).click();
  await expect(html).toHaveAttribute('data-theme', 'clay');
});

test('starts in Terracotta on paper, whatever the system appearance', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/?os=linux');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'clay');
});

test('Dark mode in the menu turns the app Terracotta dark and typing Ink, and back', async ({
  page,
}) => {
  const html = page.locator('html');
  await page.goto('/?os=linux');
  await page.getByRole('button', { name: 'Menu' }).click();
  const dark = page.getByRole('menuitemcheckbox', { name: 'Dark mode' });
  await expect(dark).toHaveAttribute('aria-checked', 'false');
  await dark.click();
  await expect(html).toHaveAttribute('data-theme', 'clay-dark');
  await page.screenshot({ path: shot('library-dark.png') });
  await page.getByRole('button', { name: 'Type a sample page' }).click();
  await expect(html).toHaveAttribute('data-theme', 'ink');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Back to library' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(dark).toHaveAttribute('aria-checked', 'true');
  await dark.click();
  await expect(html).toHaveAttribute('data-theme', 'clay');
  await page.getByRole('button', { name: 'Type a sample page' }).click();
  await expect(html).toHaveAttribute('data-theme', 'paper');
});

test('switches sections from the toolbar, the keyboard and the arrow keys', async ({ page }) => {
  await page.goto('/?os=linux');
  await page.getByRole('radio', { name: 'Free classics' }).click();
  await expect(page.getByRole('region', { name: 'Starter shelf' })).toBeVisible();
  await page.keyboard.press('Control+4');
  await expect(page.getByRole('radio', { name: 'Typing test' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Free classics' })).toBeFocused();
});

test('the Linux menu button offers the library commands with their shortcuts', async ({ page }) => {
  await page.goto('/?os=linux&theme=paper');
  await page.getByRole('button', { name: 'Menu' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(14);
  await expect(menu.getByRole('menuitem', { name: /Recent/ })).toContainText('Ctrl+2');
  await page.screenshot({ path: shot('linux-menu.png') });
  // Add books, Paste text, Add library folder, Find, Library, then Recent.
  for (let step = 0; step < 5; step += 1) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'Recent' })).toHaveAttribute('aria-checked', 'true');
  await expect(menu).toBeHidden();
});

test('the Mac build has no menu button, since the menu bar holds the commands', async ({
  page,
}) => {
  await page.goto('/?os=macos');
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0);
});

test('shows keyboard shortcuts and About', async ({ page }) => {
  await page.goto('/?os=linux&theme=paper');
  await page.keyboard.press('Control+/');
  const shortcuts = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(shortcuts).toContainText('F11');
  await page.screenshot({ path: shot('shortcuts.png') });
  await page.keyboard.press('Escape');
  await expect(shortcuts).toBeHidden();

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'About Pagewright' }).click();
  const about = page.getByRole('dialog', { name: 'About Pagewright' });
  await expect(about).toContainText('Typing practice from the books you love.');
  await expect(about.locator('p')).toHaveCount(2);
});

test('text size steps stay between 16 and 32 px', async ({ page }) => {
  await page.goto('/?os=linux');
  const size = () =>
    page.evaluate(() => document.documentElement.style.getPropertyValue('--reading-size'));
  await expect.poll(size).toBe('22px');
  for (let i = 0; i < 10; i++) await page.keyboard.press('Control+=');
  await expect.poll(size).toBe('32px');
  await page.keyboard.press('Control+0');
  await expect.poll(size).toBe('22px');
});
