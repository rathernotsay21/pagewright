<script lang="ts">
  import { formatMinutes } from './format';
  import type { CalendarDay } from './history';

  interface Props {
    weeks: readonly (readonly CalendarDay[])[];
  }

  let { weeks }: Props = $props();

  const cell = 11;
  const gap = 3;
  const top = 16;
  const left = 26;

  const dateOf = (day: string) => {
    const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
    return new Date(year, month - 1, date, 12);
  };
  const monthName = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const longDate = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  /** A month's name over the first week that starts in it. */
  const months = $derived(
    weeks.flatMap((week, index) => {
      const first = week[0];
      if (!first) return [];
      const date = dateOf(first.day);
      return date.getDate() <= 7 ? [{ index, label: monthName.format(date) }] : [];
    }),
  );

  const practiced = $derived(weeks.flat().filter((day) => day.level > 0).length);

  function describe(day: CalendarDay): string {
    const date = longDate.format(dateOf(day.day));
    if (day.level === 0) return `${date}: no typing`;
    const pages = day.pages === 1 ? '1 page' : `${String(day.pages)} pages`;
    return `${date}: ${pages}, ${formatMinutes(day.activeMs)} typing`;
  }
</script>

<figure class="calendar">
  <svg
    viewBox="0 0 {left + weeks.length * (cell + gap)} {top + 7 * (cell + gap)}"
    role="img"
    aria-label="Practice calendar for the past year: {practiced} days with typing"
  >
    {#each months as month (month.index)}
      <text class="label" x={left + month.index * (cell + gap)} y="10">{month.label}</text>
    {/each}
    {#each [1, 3, 5] as weekday (weekday)}
      <text class="label" x="0" y={top + weekday * (cell + gap) + 9}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday]}
      </text>
    {/each}
    {#each weeks as week, column (week[0]?.day ?? column)}
      {#each week as day, row (day.day)}
        {#if !day.future}
          <rect
            class="day level-{day.level}"
            x={left + column * (cell + gap)}
            y={top + row * (cell + gap)}
            width={cell}
            height={cell}
            rx="2.5"
          >
            <title>{describe(day)}</title>
          </rect>
        {/if}
      {/each}
    {/each}
  </svg>
  <!-- The key to the colors; the calendar's label already says what it shows. -->
  <figcaption aria-hidden="true">
    Less
    {#each [0, 1, 2, 3, 4] as level (level)}
      <span class="swatch level-{level}" aria-hidden="true"></span>
    {/each}
    More time
  </figcaption>
</figure>

<style>
  .calendar {
    margin: 0;
  }

  svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .label {
    fill: var(--color-text-secondary);
    font-size: 10px;
  }

  .level-0 {
    fill: var(--color-heat-0, var(--color-surface-sunken));
    background: var(--color-heat-0, var(--color-surface-sunken));
  }

  .level-1 {
    fill: var(
      --color-heat-1,
      color-mix(in srgb, var(--color-accent) 30%, var(--color-surface-sunken))
    );
    background: var(
      --color-heat-1,
      color-mix(in srgb, var(--color-accent) 30%, var(--color-surface-sunken))
    );
  }

  .level-2 {
    fill: var(
      --color-heat-2,
      color-mix(in srgb, var(--color-accent) 55%, var(--color-surface-sunken))
    );
    background: var(
      --color-heat-2,
      color-mix(in srgb, var(--color-accent) 55%, var(--color-surface-sunken))
    );
  }

  .level-3 {
    fill: var(
      --color-heat-3,
      color-mix(in srgb, var(--color-accent) 78%, var(--color-surface-sunken))
    );
    background: var(
      --color-heat-3,
      color-mix(in srgb, var(--color-accent) 78%, var(--color-surface-sunken))
    );
  }

  .level-4 {
    fill: var(--color-heat-4, var(--color-accent));
    background: var(--color-heat-4, var(--color-accent));
  }

  figcaption {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 3px;
    margin-top: var(--space-2);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .swatch {
    width: 10px;
    height: 10px;
    border-radius: 2px;
  }

  .swatch:first-of-type {
    margin-left: var(--space-1);
  }

  .swatch:last-of-type {
    margin-right: var(--space-1);
  }
</style>
