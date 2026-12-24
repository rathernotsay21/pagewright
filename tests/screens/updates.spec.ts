import { expect, test, type Page } from '@playwright/test';

// Pictures for people to review (CI uploads them); the assertions are what pass or fail.
const shot = (name: string) => `test-results/screens/${name}`;

interface UpdateLog {
  checks: number;
  installed: string[];
}

const dayMs = 24 * 60 * 60 * 1000;

const updateLog = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { pagewrightWeb: { updates: UpdateLog } }).pagewrightWeb.updates,
  );

test('the Library asks once; Turn on checks, offers the new version and installs it', async ({
  page,
}) => {
  await page.goto('/?os=linux&welcome=alice&updates=ask&version=0.6.25&update=0.6.26');
  const ask = page.getByRole('region', { name: 'Get new versions?' });
  await expect(ask).toBeVisible({ timeout: 20_000 });
  await expect(ask).toContainText('Nothing else is sent.');
  expect((await updateLog(page)).checks).toBe(0);
  await page.screenshot({ path: shot('updates-ask.png') });

  await ask.getByRole('button', { name: 'Turn on' }).click();
  await expect(ask).toBeHidden();
  const card = page.getByRole('region', { name: 'Pagewright 0.6.26 is out' });
  await expect(card).toContainText('You have 0.6.25.');
  expect((await updateLog(page)).checks).toBe(1);
  await page.screenshot({ path: shot('updates-card.png') });

  await card.getByRole('button', { name: 'Install…' }).click();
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

test('Not now keeps Pagewright offline, and the Library asks again in a month', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/?os=linux&welcome=alice&updates=ask&update=0.6.26');
  const ask = page.getByRole('region', { name: 'Get new versions?' });
  await ask.getByRole('button', { name: 'Not now' }).click({ timeout: 20_000 });
  await expect(ask).toBeHidden();
  await page.keyboard.press('Control+Comma');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('switch', { name: /Check for updates/ })).not.toBeChecked();
  await expect(settings.getByRole('button', { name: 'Check now' })).toBeVisible();
  await settings.getByRole('button', { name: 'Done' }).click();
  await page.clock.fastForward(29 * dayMs);
  await expect(ask).toBeHidden();
  await page.clock.fastForward(dayMs);
  await expect(ask).toBeVisible();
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

test('the new-version note waits while typing, and once closed waits a day', async ({ page }) => {
  await page.clock.install();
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
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('button', { name: 'Install 0.6.26…' })).toBeVisible();
  await settings.getByRole('button', { name: 'Done' }).click();
  await page.clock.fastForward(dayMs);
  await expect(note).toBeVisible();
});

test('a version found earlier is on the Library at launch; Later puts it off a day', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/?os=linux&welcome=alice&updates=on&version=0.6.25&found=0.6.26&update=0.6.26');
  const card = page.getByRole('region', { name: 'Pagewright 0.6.26 is out' });
  const note = page.getByRole('status').filter({ hasText: '0.6.26 is out.' });
  await expect(card).toBeVisible();
  await expect(note).toBeHidden();
  // The last check was a minute ago, so GitHub isn't asked again.
  expect((await updateLog(page)).checks).toBe(0);
  await page.getByRole('radio', { name: 'Recent' }).click();
  await expect(note).toBeVisible();

  await page.getByRole('radio', { name: 'Library' }).click();
  await card.getByRole('button', { name: 'Later' }).click();
  await expect(card).toBeHidden();
  await page.getByRole('radio', { name: 'Recent' }).click();
  await expect(note).toBeHidden();
  await page.getByRole('radio', { name: 'Library' }).click();
  await page.clock.fastForward(dayMs);
  await expect(card).toBeVisible();

  // Later in the window that asks before installing does the same.
  await card.getByRole('button', { name: 'Install…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install Pagewright 0.6.26?' });
  await dialog.getByRole('button', { name: 'Later' }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toBeHidden();
  expect((await updateLog(page)).installed).toEqual([]);
});

test('a version found earlier isn’t offered once it is installed, or with the check off', async ({
  page,
}) => {
  const offer = page.getByRole('region', { name: /is out$/ });
  for (const state of ['updates=on&version=0.6.26', 'version=0.6.25']) {
    await page.goto(`/?os=linux&welcome=alice&found=0.6.26&${state}`);
    await expect(page.getByRole('button', { name: 'Add books' })).toBeVisible();
    await expect(offer).toBeHidden();
  }
});

test('without a connection the daily check tries once an hour', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?os=linux&welcome=alice&updates=on&web=offline');
  await expect(page.getByRole('button', { name: 'Add books' })).toBeVisible();
  await expect.poll(async () => (await updateLog(page)).checks).toBe(1);
  await page.clock.fastForward('59:00');
  expect((await updateLog(page)).checks).toBe(1);
  await page.clock.fastForward('01:00');
  await expect.poll(async () => (await updateLog(page)).checks).toBe(2);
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
