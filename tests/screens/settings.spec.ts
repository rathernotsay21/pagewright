import { expect, test } from '@playwright/test';

// Pictures for people to review (CI uploads them); the assertions are what pass or fail.
const shot = (name: string) => `test-results/screens/${name}`;

test('Settings opens from the menu and with Ctrl+comma', async ({ page }) => {
  await page.goto('/?os=linux');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: /^Settings…/ }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toBeVisible();
  await expect(settings.getByText('Last backup: never')).toBeVisible();
  // The browser preview can't reach a file manager.
  await expect(settings.getByRole('button', { name: 'Show data folder' })).toHaveCount(0);
  await page.screenshot({ path: shot('settings.png') });

  const starter = settings.getByRole('switch', { name: /Starter shelf/ });
  await expect(starter).toBeChecked();
  await starter.click();
  await expect(starter).not.toBeChecked();
  await settings.getByRole('button', { name: 'Done' }).click();
  await expect(settings).toBeHidden();

  await page.keyboard.press('Control+Comma');
  await expect(settings).toBeVisible();
  await expect(starter).not.toBeChecked();
});

test('Library folders opened from Settings go back to Settings', async ({ page }) => {
  await page.goto('/?os=linux');
  await page.keyboard.press('Control+Comma');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Edit…' }).click();
  const folders = page.getByRole('dialog', { name: 'Library folders' });
  await expect(folders).toBeVisible();
  await expect(settings).toBeHidden();
  await folders.getByRole('button', { name: 'Done' }).click();
  await expect(settings).toBeVisible();
});

test('Reset statistics asks first, then starts the stats over', async ({ page }) => {
  await page.goto('/?os=linux&practice=demo');
  await page.getByRole('radio', { name: 'Stats' }).click();
  await expect(page.getByText('Finish a page or take a typing test')).toHaveCount(0);

  await page.keyboard.press('Control+Comma');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Reset…' }).click();
  const confirm = page.getByRole('dialog', { name: 'Reset statistics?' });
  await expect(confirm).toBeVisible();
  await page.screenshot({ path: shot('settings-reset-stats.png') });
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(settings).toBeVisible();

  await settings.getByRole('button', { name: 'Reset…' }).click();
  await confirm.getByRole('button', { name: 'Reset statistics' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Statistics start over' })).toBeVisible();
  await expect(settings).toBeVisible();
  await settings.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Finish a page or take a typing test')).toBeVisible();
});

test('a damaged library says how to restore a backup, and is kept', async ({ page }) => {
  await page.goto('/?os=linux&library=damaged');
  const problem = page.getByRole('status').filter({ hasText: 'Your library file is damaged' });
  await expect(problem).toBeVisible();
  await page.screenshot({ path: shot('library-damaged.png') });
  // It lasts, so it stays up from section to section.
  await page.keyboard.press('Control+2');
  await page.keyboard.press('Control+1');
  await expect(problem).toBeVisible();

  await page.keyboard.press('Control+Comma');
  await page
    .getByRole('dialog', { name: 'Settings' })
    .getByRole('button', { name: 'Restore…' })
    .click();
  const confirm = page.getByRole('dialog', { name: 'Restore this backup?' });
  await expect(confirm).toContainText('which Pagewright can’t read');
  await page.screenshot({ path: shot('settings-restore-damaged.png') });
  await confirm.getByRole('button', { name: 'Restore', exact: true }).click();

  // There's no library to switch back to, so no Undo.
  const restored = page.getByRole('status').filter({ hasText: /^Restored the .+ backup\./ });
  await expect(restored).toContainText('in the data folder as library-damaged.sqlite3');
  await expect(restored.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await page.screenshot({ path: shot('library-damaged-restored.png') });
});

test('Restoring a backup asks first, then offers Undo', async ({ page }) => {
  await page.goto('/?os=linux');
  await page.keyboard.press('Control+Comma');
  await page
    .getByRole('dialog', { name: 'Settings' })
    .getByRole('button', { name: 'Restore…' })
    .click();
  const confirm = page.getByRole('dialog', { name: 'Restore this backup?' });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText('pagewright-backup.backup')).toBeVisible();
  await page.screenshot({ path: shot('settings-restore.png') });
  await confirm.getByRole('button', { name: 'Restore', exact: true }).click();

  // The app reloads to read the restored library, then says what happened.
  const restored = page.getByRole('status').filter({ hasText: /^Restored the .+ backup\./ });
  await expect(restored).toBeVisible();
  await restored.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Your library is back as it was' }),
  ).toBeVisible();
});
