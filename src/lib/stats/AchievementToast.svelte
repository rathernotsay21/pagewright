<script lang="ts">
  import { achievements, type AchievementId } from './achievements';
  import Badge from './Badge.svelte';

  interface Props {
    id: AchievementId;
    ondismiss: () => void;
  }

  let { id, ondismiss }: Props = $props();
  const achievement = $derived(achievements.find((entry) => entry.id === id));

  $effect(() => {
    const timer = setTimeout(ondismiss, 7000);
    return () => {
      clearTimeout(timer);
    };
  });
</script>

{#if achievement}
  <div class="toast" role="status">
    <Badge {id} earned size={44} />
    <div>
      <p class="title">{achievement.title}</p>
      <p class="how">{achievement.how}</p>
    </div>
    <button type="button" aria-label="Dismiss" onclick={ondismiss}>×</button>
  </div>
{/if}

<style>
  .toast {
    position: fixed;
    right: var(--space-5);
    bottom: var(--space-5);
    z-index: 30;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    max-width: 340px;
    padding: var(--space-3) var(--space-3) var(--space-3) var(--space-3);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow:
      0 0 0 1px var(--color-line),
      0 8px 28px var(--color-shadow);
    animation: rise var(--duration-panel) var(--ease-out);
  }

  .title {
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .how {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  button {
    align-self: flex-start;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font-size: var(--text-lg);
    line-height: 1;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }
  }
</style>
