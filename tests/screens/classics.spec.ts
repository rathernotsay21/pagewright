import { expect, test, type Page } from '@playwright/test';

const shot = (name: string) => `test-results/screens/${name}`;

async function openClassics(page: Page, query = '') {
  await page.goto(`/?os=linux${query}`);
  await page.getByRole('radio', { name: 'Free classics' }).click();
}

const starter = (page: Page) => page.getByRole('region', { name: 'Starter shelf' });
const results = (page: Page) => page.getByRole('region', { name: 'Project Gutenberg results' });
const fetched = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { pagewrightWeb: { fetched: string[] } }).pagewrightWeb.fetched,
  );

for (const theme of ['paper', 'ink'] as const) {
  test(`shows the starter shelf, in ${theme}`, async ({ page }) => {
    await openClassics(page, `&theme=${theme}`);
    await expect(
      starter(page).getByRole('region', { name: 'Books' }).getByRole('listitem'),
    ).toHaveCount(30);
    await expect(
      starter(page).getByRole('region', { name: 'Papers' }).getByRole('listitem'),
    ).toHaveCount(5);
    // Cover art for 29 books and Relativity; the rest get generated covers.
    const art = starter(page).locator('.cover img');
    await expect(art).toHaveCount(30);
    await expect
      .poll(() =>
        art.evaluateAll((images) =>
          images.every((image) => (image as HTMLImageElement).naturalWidth > 0),
        ),
      )
      .toBe(true);
    await page.screenshot({ path: shot(`classics-${theme}.png`) });
  });
}

test('adds a starter book with its proper title, then opens it', async ({ page }) => {
  await openClassics(page);
  await page.getByRole('button', { name: 'Add Meditations' }).click();
  await page.getByRole('button', { name: 'Open Meditations' }).click({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Meditations' })).toBeVisible();
  await expect(page.getByText('Marcus Aurelius', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Book info' }).click();
  const info = page.getByRole('dialog', { name: 'Book info' });
  await expect(info).toContainText('Project Gutenberg ebook #2680');
  await page.screenshot({ path: shot('classics-book-info.png') });
  await info.getByRole('button', { name: 'Project Gutenberg ebook #2680' }).click();
  expect(
    await page.evaluate(
      () => (window as unknown as { pagewrightWeb: { opened: string[] } }).pagewrightWeb.opened,
    ),
  ).toEqual(['https://www.gutenberg.org/ebooks/2680']);
});

test('hides and shows the starter shelf', async ({ page }) => {
  await openClassics(page);
  await starter(page).getByRole('button', { name: 'Hide' }).click();
  await expect(starter(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'show the starter shelf' }).click();
  await expect(starter(page)).toBeVisible();
  await openClassics(page, '&starter=hidden');
  await expect(starter(page)).toHaveCount(0);
});

test('searches Project Gutenberg, pages on scroll, and downloads a book', async ({ page }) => {
  await openClassics(page);
  await page.getByRole('searchbox', { name: 'Search Project Gutenberg' }).fill('alice');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(results(page).getByRole('listitem')).toHaveCount(23);
  // Only the first page is asked for until the reader scrolls to the end.
  expect((await fetched(page)).filter((url) => url.includes('search.opds'))).toHaveLength(1);
  await expect(starter(page)).toHaveCount(0);
  // Alice has a cover; the others get generated ones.
  await expect(results(page).locator('img')).toHaveCount(1, { timeout: 10_000 });
  await page.screenshot({ path: shot('classics-results.png') });
  await results(page).getByRole('listitem').last().scrollIntoViewIfNeeded();
  await expect(results(page).getByRole('listitem')).toHaveCount(48, { timeout: 10_000 });
  await page.getByRole('button', { name: 'Add Through the Looking-Glass' }).click();
  await page.getByRole('button', { name: 'Open Through the Looking-Glass' }).waitFor({
    timeout: 20_000,
  });
  expect(await fetched(page)).toContain('https://www.gutenberg.org/ebooks/12.epub.noimages');
  await page.getByRole('radio', { name: 'Library' }).click();
  await expect(page.getByRole('list', { name: 'Books' }).getByRole('listitem')).toHaveCount(1);
});

test('filters by title and language', async ({ page }) => {
  await openClassics(page);
  await page.getByRole('searchbox', { name: 'Search Project Gutenberg' }).fill('alice');
  await page.getByRole('combobox', { name: 'Search in' }).selectOption('title');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('fr');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(results(page).getByRole('listitem')).toHaveCount(1);
  expect(await fetched(page)).toContain(
    'https://www.gutenberg.org/ebooks/search.opds/?query=t.alice%20l.fr&sort_order=downloads',
  );
});

test('explains when Project Gutenberg can’t be reached', async ({ page }) => {
  await openClassics(page, '&web=offline');
  await page.getByRole('searchbox', { name: 'Search Project Gutenberg' }).fill('alice');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('couldn’t reach Project Gutenberg');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.screenshot({ path: shot('classics-offline.png') });
});
