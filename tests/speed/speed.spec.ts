import { expect, test, type Page } from '@playwright/test';

/*
 * Speed checks on a big library: 300 books with covers, one of about 1,300 pages, and three
 * years of practice. Each step is timed in the page, from just before the action to the frame
 * that shows its result, and must stay within its budget.
 *
 * The budgets are for a CI machine running Chromium. They sit well above what a laptop measures
 * (see docs/speed.md) so only a real slowdown fails them, not a busy runner.
 */
const budgets = {
  /** From opening the window to the shelf with its first covers. */
  launch: 600,
  /** Switching sections, from the shortcut to the new section drawn. */
  section: 250,
  /** Stats with three years of practice. */
  stats: 300,
  /** A book's page, and its first page to type. */
  open: 300,
  /** The next page, from the shortcut to its text. */
  pageTurn: 150,
  /** A letter typed, from the key to the frame that shows it (frames come every 16 ms). */
  keystroke: 100,
};

/** The page's clock, in ms since it opened. */
const now = (page: Page) => page.evaluate(() => performance.now());

/**
 * Runs `act`, then resolves with the ms from just before it to the frame where `shown` holds.
 * `shown` runs in the page, given `arg`.
 */
async function timed(
  page: Page,
  act: () => Promise<void>,
  shown: (arg: number) => boolean,
  arg = 0,
) {
  const start = await now(page);
  await act();
  // Polled every frame; the time is read on the frame where it holds.
  const end = await page.waitForFunction(shown, arg, { polling: 'raf' });
  await end.dispose();
  return (await now(page)) - start;
}

/** The longest delay from a key or click to the next frame painted, during `act` (Event Timing). */
async function latency(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const events: number[] = [];
    (window as unknown as { latencies: number[] }).latencies = events;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) events.push(entry.duration);
    }).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit);
  });
  await act();
  // Event timings arrive after the frame they end on.
  await page.waitForTimeout(250);
  const durations = await page.evaluate(
    () => (window as unknown as { latencies: number[] }).latencies,
  );
  // Nothing recorded means every event painted within 16 ms.
  return Math.max(16, ...durations);
}

function report(name: string, ms: number, budget: number) {
  test.info().annotations.push({
    type: 'speed',
    description: `${name}: ${String(Math.round(ms))} ms (budget ${String(budget)} ms)`,
  });
  expect(ms, `${name} took ${String(Math.round(ms))} ms`).toBeLessThanOrEqual(budget);
}

test('a library of 300 books opens and moves quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?os=linux&shelf=300&practice=years');
  const launch = await page.waitForFunction(
    () => {
      const covers = [...document.querySelectorAll<HTMLImageElement>('.shelf img')].slice(0, 16);
      return covers.length === 16 && covers.every((cover) => cover.complete) && performance.now();
    },
    undefined,
    { polling: 'raf' },
  );
  report('Launch', Number(await launch.jsonValue()), budgets.launch);
  await page.waitForTimeout(1000);

  const sections: [string, string, () => boolean][] = [
    ['Recent', 'Control+2', () => document.querySelector('h1')?.textContent === 'Recent'],
    ['Library', 'Control+1', () => document.querySelectorAll('.shelf li').length > 0],
    [
      'Free classics',
      'Control+3',
      () => document.querySelector('h1')?.textContent === 'Free classics',
    ],
    ['Library again', 'Control+1', () => document.querySelectorAll('.shelf li').length > 0],
  ];
  for (const [name, keys, shown] of sections) {
    report(
      `${name} section`,
      await timed(page, () => page.keyboard.press(keys), shown),
      budgets.section,
    );
  }
  const stats = await timed(
    page,
    () => page.keyboard.press('Control+5'),
    () => [...document.querySelectorAll('h2')].some((h) => h.textContent === 'Personal bests'),
  );
  report('Stats', stats, budgets.stats);
});

test('a 1,300-page book opens, turns pages and types quickly', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?os=linux&shelf=300&practice=years');
  const card = page.getByRole('button', { name: /^A Very Long Book/ });
  await expect(card).toBeVisible();
  await page.waitForTimeout(1000);

  const bookPage = await timed(
    page,
    () => card.click(),
    () => document.querySelector('h1')?.textContent === 'A Very Long Book',
  );
  report('Book page', bookPage, budgets.open);
  await expect(page.getByText(/Pages\s*0 \/ 1[0-9]{3}/)).toBeVisible();

  const typing = await timed(
    page,
    () => page.getByRole('button', { name: /^Start typing|^Continue/ }).click(),
    () => document.querySelector('.typing') !== null,
  );
  report('First page to type', typing, budgets.open);
  await page.waitForTimeout(500);

  for (const [key, target] of [
    [']', 2],
    [']', 3],
    ['[', 2],
  ] as const) {
    const ms = await timed(
      page,
      () => page.keyboard.press(`Control+${key}`),
      (shownPage) => document.body.textContent.includes(`Page ${String(shownPage)} of`),
      target,
    );
    report(`Page turn to ${String(target)}`, ms, budgets.pageTurn);
  }

  const keystroke = await latency(page, async () => {
    for (const key of 'The') await page.keyboard.press(key);
  });
  report('Keystroke', keystroke, budgets.keystroke);
});
