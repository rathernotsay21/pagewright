import { expect, test, type Page } from '@playwright/test';

// Pictures for people to review (CI uploads them); the assertions are what pass or fail.
const shot = (name: string) => `test-results/screens/${name}`;

interface UpdateLog {
  checks: number;
  installed: string[];
}

const updateLog = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { pagewrightWeb: { updates: UpdateLog } }).pagewrightWeb.updates,
  );

test('the Library asks once; Turn on checks, offers the new version and installs it', async ({
  page,
}) => {
  await page.goto('/?os=linux&welcome=alice&updates=ask&update=0.6.26');
  const ask = page.getByRole('region', { name: 'Get new versions?' });
  await expect(ask).toBeVisible({ timeout: 20_000 });
  await expect(ask).toContainText('Nothing else is sent.');
  expect((await updateLog(page)).checks).toBe(0);
  await page.screenshot({ path: shot('updates-ask.png') });

  await ask.getByRole('button', { name: 'Turn on' }).click();
  await expect(ask).toBeHidden();
  const note = page.getByRole('status').filter({ hasText: '0.6.26 is out.' });
  await expect(note).toBeVisible();
  expect((await updateLog(page)).checks).toBe(1);
  await page.screenshot({ path: shot('updates-note.png') });

  await note.getByRole('button', { name: 'Install…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install Pagewright 0.6.26?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveText([
    'Stats load faster with years of practice',
    'Fixed: Ctrl+F in a long library',
  ]);
  await expect(dialog).toContainText('Your computer asks for your password');
  await page.screenshot({ path: shot('updates-install.png') });

  await dialog.getByRole('button', { name: 'Install and restart' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('status').filter({ hasText: /^Downloading 0\.6\.26…/ }),
  ).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Installing 0.6.26…' })).toBeVisible();
  expect((await updateLog(page)).installed).toEqual(['0.6.26']);

  // Asked once: a reload doesn't ask again (the preview keeps settings for the page's life only,
  // so this checks the setting instead).
  await page.keyboard.press('Control+Comma');
  await expect(
    page
      .getByRole('dialog', { name: 'Settings' })
      .getByRole('switch', { name: /Check for updates/ }),
  ).toBeChecked();
});

test('Not now keeps Pagewright offline', async ({ page }) => {
  await page.goto('/?os=linux&welcome=alice&updates=ask&update=0.6.26');
  const ask = page.getByRole('region', { name: 'Get new versions?' });
  await ask.getByRole('button', { name: 'Not now' }).click({ timeout: 20_000 });
  await expect(ask).toBeHidden();
  await page.keyboard.press('Control+Comma');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('switch', { name: /Check for updates/ })).not.toBeChecked();
  await expect(settings.getByRole('button', { name: 'Check now' })).toBeVisible();
  expect((await updateLog(page)).checks).toBe(0);
});

test('Settings checks now, says when this is the latest, and offers a new version', async ({
  page,
}) => {
  await page.goto('/?os=linux');
  await page.keyboard.press('Control+Comma');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('heading', { name: 'Updates' })).toBeVisible();
  await expect(settings.getByRole('status')).toHaveText('Pagewright preview · Check now');
  await settings.getByRole('button', { name: 'Check now' }).click();
  await expect(settings.getByRole('status')).toHaveText(
    'Pagewright preview · You have the latest version',
  );
  await page.screenshot({ path: shot('settings-updates.png') });

  await page.goto('/?os=linux&update=0.6.26');
  await page.keyboard.press('Control+Comma');
  await settings.getByRole('button', { name: 'Check now' }).click();
  const install = settings.getByRole('button', { name: 'Install 0.6.26…' });
  await expect(install).toBeVisible();
  await install.click();
  await expect(settings).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Install Pagewright 0.6.26?' })).toBeVisible();
});

test('Settings says when GitHub can’t be reached', async ({ page }) => {
  await page.goto('/?os=linux&web=offline');
  await page.keyboard.press('Control+Comma');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Check now' }).click();
  await expect(settings.getByRole('status')).toHaveText('Couldn’t reach GitHub. Try again');
  await settings.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(async () => (await updateLog(page)).checks).toBe(2);
});

test('the new-version note waits while typing, and once closed stays closed', async ({ page }) => {
  await page.goto('/?os=linux&updates=on&update=0.6.26');
  const note = page.getByRole('status').filter({ hasText: '0.6.26 is out.' });
  await expect(note).toBeVisible();

  await page.getByRole('button', { name: 'Type a sample page' }).click();
  await expect(page.getByRole('textbox', { name: 'Type the page' })).toBeFocused();
  await expect(note).toBeHidden();
  await page.getByRole('button', { name: 'Back to library' }).click();
  await expect(note).toBeVisible();

  await note.getByRole('button', { name: 'Close' }).click();
  await expect(note).toBeHidden();
  await page.getByRole('radio', { name: 'Stats' }).click();
  await expect(note).toBeHidden();
  // Settings still offers it.
  await page.keyboard.press('Control+Comma');
  await expect(
    page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Install 0.6.26…' }),
  ).toBeVisible();
});

test('the Snap Store’s copy leaves updates to the store', async ({ page }) => {
  // The daily check is on, as after restoring a backup from a copy that updates itself.
  await page.goto('/?os=linux&store=snap&updates=on&update=0.6.26');
  await expect(page.getByRole('button', { name: 'Type a sample page' })).toBeVisible();
  await page.keyboard.press('Control+Comma');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('status')).toHaveText('Pagewright preview');
  await expect(settings.getByRole('heading', { name: 'Updates' })).toBeHidden();
  expect((await updateLog(page)).checks).toBe(0);

  await page.goto('/?os=linux&store=snap&updates=ask');
  await expect(page.getByRole('button', { name: 'Type a sample page' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Get new versions?' })).toBeHidden();
});
