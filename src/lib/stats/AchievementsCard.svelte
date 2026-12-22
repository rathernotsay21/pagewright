<script lang="ts">
  import type { BookSummary } from '../library/types';
  import { achievements, towardEach, type AchievementId } from './achievements';
  import Badge from './Badge.svelte';
  import { formatAccuracy, fullDate } from './format';
  import type { Earned, Typed } from './types';

  interface Props {
    history: readonly Typed[];
    earned: readonly Earned[];
    books: readonly BookSummary[];
    currentStreak: number;
  }

  let { history, earned, books, currentStreak }: Props = $props();

  const earnedAt = $derived(new Map(earned.map((entry) => [entry.id, entry.earnedAt])));
  const earnedCount = $derived(achievements.filter(({ id }) => earnedAt.has(id)).length);
  const furthestBook = $derived(
    books.reduce((most, book) => (book.progress < 1 ? Math.max(most, book.progress) : most), 0),
  );
  const toward = $derived(towardEach({ history, furthestBook, currentStreak }));

  function towardText(id: AchievementId, done: number): string {
    switch (id) {
      case 'first-book':
        return `Furthest book ${String(Math.floor(done * 100))}%`;
      case 'streak-7':
        return `${String(done)} of 7 days`;
      case 'streak-30':
        return `${String(done)} of 30 days`;
      case 'pages-100':
        return `${String(done)} of 100 pages`;
      case 'wpm-60':
        return `Best ${String(done)} of 60 wpm`;
      case 'clean-page':
        return `Best ${formatAccuracy(done)} of 98%`;
      default:
        return '';
    }
  }
</script>

<section class="card" aria-labelledby="achievements">
  <header>
    <h2 id="achievements">Achievements</h2>
    <p class="meta">{earnedCount} of {achievements.length} earned</p>
  </header>
  <ul class="badges" role="list">
    {#each achievements as achievement (achievement.id)}
      {const at = $derived(earnedAt.get(achievement.id))}
      {const progress = $derived(at === undefined ? toward[achievement.id] : undefined)}
      {const started = $derived(progress !== undefined && progress.done > 0)}
      <li class={{ locked: at === undefined }} title={achievement.how}>
        <Badge id={achievement.id} earned={at !== undefined} size={44} />
        <p class="badge-title">{achievement.title}</p>
        <p class="visually-hidden">{achievement.how}</p>
        {#if at !== undefined}
          <p class="badge-note">
            <span class="visually-hidden">Earned </span>{fullDate.format(at)}
          </p>
        {:else if progress && started}
          <div class="bar small" aria-hidden="true">
            <span style:width="{(progress.done / progress.of) * 100}%"></span>
          </div>
          <p class="badge-note">{towardText(achievement.id, progress.done)}</p>
        {:else}
          <p class="visually-hidden">Not earned yet</p>
          <p class="badge-note" aria-hidden="true">{achievement.how}</p>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  .badges {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: var(--space-4) var(--space-3);
    padding: 0;
    margin: 0;
  }

  .badges li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-2);
    border-radius: var(--radius-md);
    list-style: none;
    text-align: center;
  }

  .locked :global(.badge) {
    opacity: 0.7;
  }

  .badges .bar {
    width: 72%;
    margin: var(--space-1) 0 0;
  }

  .badge-title {
    margin: var(--space-1) 0 0;
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.25;
  }

  .badge-note {
    margin: 0;
    font-size: var(--text-xs);
    line-height: 1.35;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .locked .badge-title {
    color: var(--color-text-secondary);
  }

  @media (max-width: 760px) {
    .badges {
      grid-template-columns: repeat(3, 1fr);
    }
  }
</style>
