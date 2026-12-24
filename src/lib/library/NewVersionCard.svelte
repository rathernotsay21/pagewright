<script lang="ts">
  interface Choice {
    readonly label: string;
    readonly run: () => void;
  }

  interface Props {
    title: string;
    detail: string;
    yes: Choice;
    no: Choice;
  }

  let { title, detail, yes, no }: Props = $props();
</script>

<!-- Above the books: the question about checking for new versions, or a new version to install. -->
<section aria-label={title}>
  <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
    <path d="M11 3v11M6.5 9.5 11 14l4.5-4.5M4 18h14" />
  </svg>
  <div class="text" role="status">
    <h2>{title}</h2>
    <p>{detail}</p>
  </div>
  <div class="answers">
    <button type="button" class="no" onclick={no.run}>{no.label}</button>
    <button type="button" class="yes" onclick={yes.run}>{yes.label}</button>
  </div>
</section>

<style>
  section {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }

  svg {
    flex: none;
    align-self: flex-start;
    margin-top: 1px;
    fill: none;
    stroke: var(--color-accent);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .text {
    display: grid;
    flex: 1;
    gap: 2px;
    min-width: 0;
  }

  h2 {
    font-size: var(--text-md);
    font-weight: 600;
  }

  p {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .answers {
    display: flex;
    flex: none;
    gap: var(--space-2);
  }

  button {
    border: 0;
    border-radius: var(--radius-md);
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .yes {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }

  .no {
    background: var(--color-surface-sunken);
    color: var(--color-ink);
  }
</style>
