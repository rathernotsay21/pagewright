<script lang="ts">
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import { dailyGoals } from '../app/settings';
  import IconButton from '../ui/IconButton.svelte';
  import { dateOfDay } from './format';
  import { addDays, dayOf, type Day, type Streaks } from './history';
  import type { WeakSpots } from './types';

  interface Props {
    days: ReadonlyMap<string, Day>;
    streaks: Streaks;
    goal: number;
    now: number;
    weak: WeakSpots | undefined;
    ongoal: (goal: number) => void;
    ondrill: () => void;
    onpractice: (word: string) => void;
  }

  let { days, streaks, goal, now, weak, ongoal, ondrill, onpractice }: Props = $props();

  const pagesWord = (count: number) => (count === 1 ? 'page' : 'pages');

  // The last seven days under the streak, today last.
  const narrowDay = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
  const longDay = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const week = $derived(
    Array.from({ length: 7 }, (_, index) => {
      const day = addDays(dayOf(now), index - 6);
      return {
        day,
        met: (days.get(day)?.pages ?? 0) >= goal,
        today: index === 6,
        letter: narrowDay.format(dateOfDay(day)),
      };
    }),
  );
  const metThisWeek = $derived(week.filter((day) => day.met).length);
</script>

<section class="top" aria-label="Today">
  <div class="card tile goal">
    <h2>Daily goal</h2>
    <p class="big">
      {Math.min(streaks.today, goal)} <span class="of">of {goal} {pagesWord(goal)}</span>
    </p>
    <div class="bar" aria-hidden="true">
      <span style:width="{Math.min(1, streaks.today / goal) * 100}%"></span>
    </div>
    <div class="stepper">
      <span>Pages a day</span>
      <IconButton
        label="Fewer pages a day"
        disabled={goal <= dailyGoals.min}
        onclick={() => {
          ongoal(goal - 1);
        }}
      >
        <Minus size={15} strokeWidth={2} />
      </IconButton>
      <span class="goal-value">{goal}</span>
      <IconButton
        label="More pages a day"
        disabled={goal >= dailyGoals.max}
        onclick={() => {
          ongoal(goal + 1);
        }}
      >
        <Plus size={15} strokeWidth={2} />
      </IconButton>
    </div>
  </div>
  <div
    class="card tile"
    title="Days in a row you met your daily goal, in your local time. Today counts once you meet it; until midnight the streak isn’t broken."
  >
    <h2>Streak</h2>
    <p class="big">
      {streaks.current} <span class="of">{streaks.current === 1 ? 'day' : 'days'}</span>
    </p>
    <ol class="week" role="list" aria-label="Goal met on {metThisWeek} of the last 7 days">
      {#each week as day (day.day)}
        <li
          class={{ met: day.met, today: day.today }}
          title="{longDay.format(dateOfDay(day.day))}: {day.met ? 'goal met' : 'goal not met'}"
        >
          <span class="dot" aria-hidden="true"></span>
          <span class="letter" aria-hidden="true">{day.letter}</span>
        </li>
      {/each}
    </ol>
    <p class="note">Best: {streaks.best} {streaks.best === 1 ? 'day' : 'days'}</p>
  </div>
  <div class="card tile words-tile">
    <h2>Most-missed words</h2>
    {#if !weak || weak.words.length === 0}
      <p class="note">Words you miss will collect here, ready to practice.</p>
    {:else}
      <ul class="words" role="list">
        {#each weak.words.slice(0, 6) as word (word.word)}
          <li>
            <button
              type="button"
              class="word"
              title="Missed {word.misses} {word.misses === 1
                ? 'time'
                : 'times'}. Click to practice it."
              onclick={() => {
                onpractice(word.word);
              }}
            >
              {word.word}<span class="misses">
                <span class="visually-hidden">, missed </span>{word.misses}<span
                  class="visually-hidden"
                >
                  {word.misses === 1 ? 'time' : 'times'}
                </span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
      <button
        type="button"
        class="primary"
        title="A one-minute drill of the words you miss, from your own books. Or click a word to practice just that one."
        onclick={ondrill}
      >
        Practice weak words
      </button>
    {/if}
  </div>
</section>

<style>
  .top {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-4);
  }

  .tile {
    display: flex;
    flex-direction: column;
    padding: var(--space-4);
  }

  .tile h2 {
    font-family: inherit;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--color-text-secondary);
  }

  .tile > :last-child {
    margin-top: auto;
  }

  .big {
    margin: 0;
    font-family: var(--font-display);
    font-size: 32px;
    font-weight: 600;
    font-variant-numeric: lining-nums tabular-nums;
    color: var(--color-ink);
  }

  .of {
    font-size: var(--text-sm);
    font-weight: 400;
    color: var(--color-text-secondary);
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .stepper > span:first-child {
    margin-right: auto;
  }

  .goal-value {
    min-width: 2ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
    color: var(--color-ink);
  }

  .week {
    display: flex;
    justify-content: space-between;
    padding: 0;
    margin: var(--space-2) 0 var(--space-1);
  }

  .week li {
    display: grid;
    justify-items: center;
    gap: 3px;
    list-style: none;
  }

  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--color-surface-sunken);
    box-shadow: inset 0 0 0 1px var(--color-line);
  }

  .met .dot {
    background: var(--color-accent);
    box-shadow: none;
  }

  .today:not(.met) .dot {
    box-shadow: inset 0 0 0 1.5px var(--color-accent);
  }

  .letter {
    font-size: 10px;
    line-height: 1;
    color: var(--color-text-secondary);
  }

  .today .letter {
    font-weight: 600;
    color: var(--color-ink);
  }

  .words {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0;
    margin: var(--space-2) 0 var(--space-3);
  }

  .words li {
    list-style: none;
  }

  .word {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 4px 2px var(--space-2);
    border: 0;
    border-radius: 999px;
    background: var(--color-page);
    box-shadow: inset 0 0 0 1px var(--color-line);
    color: var(--color-ink);
    font: inherit;
    font-size: var(--text-xs);
  }

  .word:hover,
  .word:focus-visible {
    background: var(--color-accent-soft);
  }

  .misses {
    min-width: 1.6em;
    padding: 0 var(--space-1);
    border-radius: 999px;
    background: var(--color-accent-soft);
    font-size: var(--text-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: center;
    color: var(--color-accent);
  }

  .primary {
    align-self: flex-start;
    padding: var(--space-2) var(--space-4);
    border: 0;
    border-radius: var(--radius-md);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  @media (max-width: 760px) {
    .top {
      grid-template-columns: 1fr;
    }
  }
</style>
