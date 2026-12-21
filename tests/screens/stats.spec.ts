import { expect, test } from '@playwright/test';

const shot = (name: string) => `test-results/screens/${name}`;

test('stats show months of practice', async ({ page }) => {
  await page.goto('/?os=linux&practice=demo');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+5');
  await expect(page.getByRole('heading', { name: 'Last 90 days' })).toBeVisible();
  // The sections scroll inside the window; a tall window shows them all at once.
  await page.setViewportSize({ width: 1100, height: 3000 });
  await page.screenshot({ path: shot('stats.png') });
});

test('a typing test counts down, ends on time and joins the history', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?os=linux');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+4');
  await page.getByRole('radio', { name: '30 sec' }).click();
  await expect(page.getByText('the sample from Alice’s Adventures in Wonderland')).toBeVisible();
  await page.getByRole('button', { name: 'Start a 30-second test' }).click();

  const timer = page.getByRole('timer');
  await expect(timer).toHaveText('0:30 left');
  // The clock waits for the first key.
  await page.clock.runFor(5000);
  await expect(timer).toHaveText('0:30 left');
  // "Alise" is a mistake, so the word turns up on the results card to practice.
  await page.keyboard.type('Alise was beginning to get very tired');
  await page.clock.runFor(10_000);
  await expect(timer).toHaveText('0:20 left');
  await page.clock.runFor(21_000);
  const results = page.getByRole('region', { name: 'Test results' });
  await expect(results).toBeVisible();
  await expect(results).toContainText('0:30');
  await page.screenshot({ path: shot('test-results.png') });
  // Typing after the time is up changes nothing.
  await page.keyboard.type('xyz');
  await expect(results).toContainText('0:30');

  // Practice the missed word, then return to the test.
  await results.getByRole('button', { name: 'Alice' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Practice “Alice”' })).toBeVisible();
  await page.keyboard.type(Array.from({ length: 8 }, () => 'Alice').join(' '));
  const drill = page.getByRole('region', { name: 'Drill results' });
  await expect(drill).toBeVisible();
  await drill.getByRole('button', { name: /Back to typing test/ }).click();

  await expect(page.getByRole('heading', { name: 'Latest tests' })).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.getByRole('status').filter({ hasText: 'Against the clock' })).toBeVisible();
  await page.screenshot({ path: shot('test-screen.png') });
});

test('the weak-words drill lasts a minute and builds on missed words', async ({ page }) => {
  await page.clock.install();
  await page.goto('/?os=linux&practice=demo');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+5');
  await page.getByRole('button', { name: 'Practice weak words' }).click();
  await expect(page.getByRole('timer')).toHaveText('1:00 left');
  const missed = [
    'curiosity',
    'remarkable',
    'conversation',
    'particularly',
    'waistcoat',
    'considering',
    'occurred',
    'Antipathies',
    'marmalade',
    'neighbouring',
  ];
  const first = (await page.locator('.typing article').innerText()).trim().split(/\s+/u)[0];
  expect(missed).toContain(first);
  await page.screenshot({ path: shot('drill.png') });
  await page.keyboard.type(`${first ?? ''} `);
  await page.clock.runFor(61_000);
  await expect(page.getByRole('region', { name: 'Drill results' })).toBeVisible();
  await page
    .getByRole('region', { name: 'Drill results' })
    .getByRole('button', { name: /Back to stats/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Weak spots' })).toBeVisible();
});

test('calendar, achievements and weak spots come before the chart, which switches between speed and accuracy', async ({
  page,
}) => {
  await page.goto('/?os=linux&practice=demo');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+5');
  const headings = await page.getByRole('heading', { level: 2 }).allInnerTexts();
  expect(headings[0]).toBe('Practice calendar');
  expect(headings.indexOf('Achievements')).toBeLessThan(headings.indexOf('Weak spots'));
  expect(headings.indexOf('Weak spots')).toBeLessThan(headings.indexOf('Last 90 days'));
  const achievements = page.getByRole('region', { name: 'Achievements' });
  await expect(achievements).toContainText(/\d+ of 10 earned/);
  // Unearned ones count toward the goal.
  await expect(achievements).toContainText(/\d+ of 30 days/);

  const speed = page.getByRole('tab', { name: /Speed/ });
  const accuracy = page.getByRole('tab', { name: /Accuracy/ });
  await expect(speed).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('img', { name: /Words per minute each day/ })).toBeVisible();
  await speed.focus();
  await page.keyboard.press('ArrowRight');
  await expect(accuracy).toHaveAttribute('aria-selected', 'true');
  await expect(accuracy).toBeFocused();
  const chart = page.getByRole('img', { name: /Accuracy each day/ });
  await expect(chart).toBeVisible();

  // Pointing at the chart reads out that day.
  const box = await chart.boundingBox();
  if (!box) throw new Error('no chart');
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2);
  await expect(page.getByRole('status').filter({ hasText: '7-day average' })).toBeVisible();
});

test('the daily goal can be raised and lowered', async ({ page }) => {
  await page.goto('/?os=linux&practice=demo');
  await expect(page.getByRole('radio', { name: 'Library' })).toBeVisible();
  await page.keyboard.press('Control+5');
  const goal = page.getByRole('region', { name: 'Today' });
  await expect(goal).toContainText('of 1 page');
  await goal.getByRole('button', { name: 'More pages a day' }).click();
  await expect(goal).toContainText('of 2 pages');
  await goal.getByRole('button', { name: 'Fewer pages a day' }).click();
  await expect(goal.getByRole('button', { name: 'Fewer pages a day' })).toBeDisabled();
});
