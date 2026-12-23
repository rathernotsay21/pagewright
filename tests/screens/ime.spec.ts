import { expect, test, type CDPSession, type Page } from '@playwright/test';

// Vietnamese, Korean, Chinese and Japanese input methods hold text "composing" until it's
// committed. Chromium's DevTools protocol drives an input method the way a real one does.

const shot = (name: string) => `test-results/screens/${name}`;
const char = (page: Page, index: number) => page.locator(`.page .c[data-i="${String(index)}"]`);

async function openKieu(page: Page) {
  await page.goto('/?os=linux&theme=paper');
  const chooser = page.waitForEvent('filechooser');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+O');
  await (await chooser).setFiles('tests/fixtures/books/truyen-kieu.txt');
  await page
    .getByRole('region', { name: 'Adding books' })
    .getByRole('button', { name: 'Done' })
    .click({ timeout: 20_000 });
  await page.getByRole('button', { name: /^truyen-kieu/ }).click();
  await page.getByRole('button', { name: /Start typing/ }).click();
  await expect(page.getByRole('textbox', { name: 'Type the page' })).toBeFocused();
}

async function compose(cdp: CDPSession, text: string) {
  await cdp.send('Input.imeSetComposition', {
    text,
    selectionStart: text.length,
    selectionEnd: text.length,
  });
}

test('Vietnamese Telex lights each letter as it is composed, before Space', async ({ page }) => {
  await openKieu(page);
  const cdp = await page.context().newCDPSession(page);
  // The page starts with the chapter heading "Truyện Kiều"; type "Truyện" the Telex way.
  for (const step of ['T', 'Tr', 'Tru', 'Truy', 'Truye', 'Truyê', 'Truyên']) {
    await compose(cdp, step);
  }
  await expect(char(page, 0)).toHaveAttribute('data-p', 'right');
  await expect(char(page, 4)).toHaveAttribute('data-p', 'partial');
  await expect(char(page, 5)).toHaveAttribute('data-p', 'right');
  await expect(char(page, 0)).toHaveAttribute('data-s', 'pending');
  await page.screenshot({ path: shot('ime-vietnamese-composing.png') });

  await compose(cdp, 'Truyện');
  await expect(char(page, 4)).toHaveAttribute('data-p', 'right');
  // Space commits the word: it now counts, and the composing marks go.
  await cdp.send('Input.insertText', { text: 'Truyện' });
  await expect(char(page, 4)).toHaveAttribute('data-s', 'correct');
  await expect(char(page, 4)).not.toHaveAttribute('data-p');
  await page.keyboard.insertText(' ');
  await expect(char(page, 6)).toHaveAttribute('data-s', 'correct');

  // A wrong letter shows at once.
  await compose(cdp, 'Kx');
  await expect(char(page, 8)).toHaveAttribute('data-p', 'wrong');
  await compose(cdp, 'K');
  await expect(char(page, 8)).not.toHaveAttribute('data-p');
});

test('letters UniKey changes with its own Backspace are not mistakes', async ({ page }) => {
  await openKieu(page);
  /** One key press as UniKey sends it: all of it at once. */
  const send = (keys: string[]) =>
    page.evaluate((all) => {
      const field = document.activeElement;
      for (const key of all) {
        const options = { key, bubbles: true, cancelable: true };
        field?.dispatchEvent(new KeyboardEvent('keydown', options));
        if (key === 'Backspace') continue;
        field?.dispatchEvent(
          new InputEvent('beforeinput', { ...options, inputType: 'insertText', data: key }),
        );
      }
    }, keys);
  for (const key of 'Truye') await send([key]);
  await send(['Backspace', 'ê']);
  await expect(char(page, 4)).toHaveAttribute('data-p', 'partial');
  await expect(char(page, 4)).toHaveText('ê');
  await send(['n']);
  await send(['Backspace', 'Backspace', 'ệ', 'n']);
  await expect(char(page, 4)).toHaveAttribute('data-s', 'correct');
  await expect(char(page, 4)).not.toHaveAttribute('data-p');
  await expect(page.getByText('100%')).toBeVisible();
});

test('pinyin waits beside the caret until it is converted', async ({ page }) => {
  await openKieu(page);
  const cdp = await page.context().newCDPSession(page);
  // Over Latin text, any Latin preedit is judged; Chinese text isn't in the fixture, so check the
  // bubble with kana, which can't be judged against Latin letters.
  await compose(cdp, 'とら');
  const bubble = page.locator('.composing');
  await expect(bubble).toHaveText('とら');
  // The input method's list of choices opens under the field, so the field reaches the bottom of
  // the line and the bubble stays above it.
  const line = await char(page, 0).boundingBox();
  const field = await page.getByRole('textbox', { name: 'Type the page' }).boundingBox();
  const above = await bubble.boundingBox();
  if (!line || !field || !above) throw new Error('not on screen');
  expect(field.y + field.height).toBeCloseTo(line.y + line.height, 0);
  expect(above.y + above.height).toBeLessThanOrEqual(line.y);
  await page.screenshot({ path: shot('ime-composing-bubble.png') });
  await cdp.send('Input.insertText', { text: 'とら' });
  await expect(page.locator('.composing')).toHaveCount(0);
  await expect(char(page, 0)).toHaveAttribute('data-s', 'wrong');
});
