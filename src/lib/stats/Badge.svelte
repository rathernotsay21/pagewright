<script lang="ts">
  import type { AchievementId } from './achievements';

  interface Props {
    id: AchievementId;
    earned: boolean;
    size?: number;
  }

  let { id, earned, size = 56 }: Props = $props();
</script>

<!-- Each badge is a medallion with its own emblem, drawn for Pagewright. Unearned ones are grey. -->
<svg
  class={['badge', { earned }]}
  width={size}
  height={size}
  viewBox="0 0 64 64"
  aria-hidden="true"
  fill="none"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <circle class="disc" cx="32" cy="32" r="30" />
  <circle class="ring" cx="32" cy="32" r="25.5" />
  <g class="mark" stroke-width="2.5">
    {#if id === 'first-page'}
      <path d="M23 17h13l7 7v23H23z" />
      <path d="M36 17v7h7" />
      <path d="M27 31h11M27 36h11M27 41h7" />
    {:else if id === 'first-chapter'}
      <path d="M21 19h22v26H21z" />
      <path d="M36 19v21l4-3 4 3" class="accent" />
      <path d="M25 27h7M25 32h7" />
    {:else if id === 'first-book'}
      <path d="M20 21c4-2 8-2 12 1 4-3 8-3 12-1v23c-4-2-8-2-12 1-4-3-8-3-12-1z" />
      <path d="M32 22v23" />
      <path d="M24 28h4M24 33h4M36 28h4M36 33h4" class="accent" />
    {:else if id === 'streak-7'}
      {#each [0, 1, 2, 3, 4, 5, 6] as step (step)}
        <circle
          cx={32 + 13 * Math.cos(Math.PI * (1.1 + (step * 0.8) / 6))}
          cy={34 + 13 * Math.sin(Math.PI * (1.1 + (step * 0.8) / 6))}
          r="2.4"
          class="dot"
        />
      {/each}
      <path d="M26 38l4 4 9-9" class="accent" />
    {:else if id === 'streak-30'}
      <path d="M19 22h26v22H19z" />
      <path d="M19 28h26M25 18v6M39 18v6" />
      {#each [0, 1, 2, 3, 4] as column (column)}
        {#each [0, 1] as row (row)}
          <rect x={22.5 + column * 4} y={31.5 + row * 5} width="2" height="2" class="cell" />
        {/each}
      {/each}
    {:else if id === 'pages-100'}
      <path d="M26 21h17v22H26z" />
      <path d="M23 24v22h17" />
      <path d="M20 27v22h17" />
      <path d="M30 28h9M30 33h9M30 38h6" class="accent" />
    {:else if id === 'wpm-60'}
      <path d="M17 40a15 15 0 0 1 30 0" />
      <path d="M20 33l3 1.5M32 25v3M44 33l-3 1.5" />
      <path d="M32 40l8-10" class="accent" />
      <circle cx="32" cy="40" r="2.2" class="dot" />
    {:else if id === 'clean-page'}
      <circle cx="32" cy="32" r="13" />
      <circle cx="32" cy="32" r="8" />
      <circle cx="32" cy="32" r="2.8" class="dot accent-fill" />
    {:else if id === 'first-test'}
      <circle cx="32" cy="35" r="12" />
      <path d="M29 19h6M32 19v4M42 24l2-2" />
      <path d="M32 35V28" class="accent" />
      <path d="M32 35l5 3" class="accent" />
    {:else}
      <path d="M19 24h26v18H19z" />
      <path d="M23 28h18v10H23z" />
      <path d="M28 35l4-6 4 6M29.5 33h5" class="accent" />
    {/if}
  </g>
</svg>

<style>
  .badge {
    flex: none;
    color: var(--color-text-secondary);
  }

  .disc {
    fill: var(--color-surface-sunken);
  }

  .ring {
    stroke: var(--color-line);
    stroke-width: 1.5;
    stroke-dasharray: 2 3;
  }

  .mark {
    stroke: currentColor;
  }

  .dot,
  .cell {
    fill: currentColor;
    stroke: none;
  }

  .earned {
    color: var(--color-ink);
  }

  .earned .disc {
    fill: var(--color-accent-soft);
  }

  .earned .ring {
    stroke: var(--color-accent);
    stroke-dasharray: none;
  }

  .earned .accent {
    stroke: var(--color-accent);
  }

  .earned .accent-fill {
    fill: var(--color-accent);
  }
</style>
