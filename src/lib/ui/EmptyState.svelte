<script lang="ts">
  interface Props {
    message: string;
  }

  let { message }: Props = $props();
</script>

<div class="empty">
  <p>{message}</p>
</div>

<style>
  .empty {
    display: grid;
    place-items: center;
    height: 100%;
    padding: var(--space-7);
  }

  p {
    max-width: 32ch;
    font-size: var(--text-lg);
    color: var(--color-text-secondary);
    text-align: center;
    text-wrap: balance;
  }
</style>
