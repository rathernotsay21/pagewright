import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** WCAG 2.2 A and AA, plus axe's best practices (one level-one heading, headings in order). */
const rules = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function expectNoProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(rules).analyze();
  const found = violations.map(
    (violation) =>
      `${violation.id}: ${violation.help}\n${violation.nodes.map((node) => `  ${node.target.join(' ')}`).join('\n')}`,
  );
  expect(found).toEqual([]);
}

test('the library, its menu and Settings', async ({ page }) => {
  await page.goto('/?os=linux&welcome=alice&updates=ask');
  await expect(page.getByRole('button', { name: /^Alice/ })).toBeVisible();
  await expectNoProblems(page);

  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expectNoProblems(page);

  await page.getByRole('menuitem', { name: /^Settings…/ }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await expectNoProblems(page);
});

test('the paste window, in light and dark', async ({ page }) => {
  await page.goto('/?os=linux&welcome=alice');
  await expect(page.getByRole('button', { name: /^Alice/ })).toBeVisible();
  for (const dark of [false, true]) {
    if (dark) {
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('menuitemcheckbox', { name: 'Dark mode' }).click();
    }
    await page.getByRole('button', { name: 'Paste text' }).click();
    const sheet = page.getByRole('dialog', { name: 'Paste text as a book' });
    await expect(sheet).toBeVisible();
    await expectNoProblems(page);
    await page.keyboard.type('The sun is but a morning star.');
    await expect(sheet).toContainText('1 page, 7 words');
    await expectNoProblems(page);
    if (dark) await page.screenshot({ path: 'test-results/screens/paste-text-dark.png' });
    await sheet.getByRole('button', { name: 'Cancel' }).click();
  }
});

test('each section, in light and dark', async ({ page }) => {
  await page.goto('/?os=linux&welcome=alice&practice=demo');
  for (const dark of [false, true]) {
    if (dark) {
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('menuitemcheckbox', { name: 'Dark mode' }).click();
    }
    for (const section of ['Recent', 'Free classics', 'Typing test', 'Stats']) {
      await page.getByRole('radio', { name: section }).click();
      await expect(page.getByRole('heading', { level: 1, name: section })).toBeAttached();
      await expectNoProblems(page);
    }
  }
});

test('a book page and its typing page in every theme', async ({ page }) => {
  await page.goto('/?os=linux&welcome=alice');
  await page.getByRole('button', { name: /^Alice/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expectNoProblems(page);

  for (const theme of ['paper', 'ink', 'sepia', 'slate', 'terminal']) {
    await page.goto(`/?os=linux&theme=${theme}`);
    await page.getByRole('button', { name: 'Type a sample page' }).click();
    await expect(page.getByRole('textbox', { name: 'Type the page' })).toBeFocused();
    await expectNoProblems(page);
  }

  await page.getByRole('button', { name: 'Typing settings' }).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  await expectNoProblems(page);
});

test('the top bar fades while typing, unless the system asks for more contrast', async ({
  page,
}) => {
  await page.goto('/?os=linux');
  await page.getByRole('button', { name: 'Type a sample page' }).click();
  const bar = page.locator('.chrome');
  await page.keyboard.type('Chap');
  await expect(bar).toHaveCSS('opacity', '0.3');

  await page.emulateMedia({ contrast: 'more' });
  await page.keyboard.type('ter');
  await expect(bar).toHaveCSS('opacity', '1');
  await expectNoProblems(page);
});

test('focus returns where it was', async ({ page }) => {
  await page.goto('/?os=linux&welcome=alice');
  const card = page.getByRole('button', { name: /^Alice/ });
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.getByRole('button', { name: 'Library', exact: true }).click();
  await expect(card).toBeFocused();

  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await page.getByRole('menuitem', { name: /^Settings…/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
  await expect(menu).toBeFocused();
});

test('a closed dialog holds nothing', async ({ page }) => {
  // WebKitGTK loses labels and named sections that were in a dialog before it opened, and Orca
  // then says nothing for the switches in Settings. So dialogs are filled as they open.
  await page.goto('/?os=linux');
  const inside = page.locator('dialog:not([open]) *');
  await expect(page.getByRole('tab').or(page.getByRole('radio')).first()).toBeVisible();
  await expect(inside).toHaveCount(0);
  await page.keyboard.press('Control+,');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('switch', { name: /^Dark mode/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await expect(inside).toHaveCount(0);
});
