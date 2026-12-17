<script lang="ts">
  import Dialog from '../ui/Dialog.svelte';

  interface Props {
    version: string;
    open: boolean;
    onclose: () => void;
  }

  let { version, open, onclose }: Props = $props();
</script>

<Dialog title="About Pagewright" {open} {onclose}>
  <p class="version">Version {version}</p>
  <p>Typing practice from the books you love. Your books and statistics stay on this computer.</p>
  <p class="credits">
    Set in Instrument Sans, Literata, Newsreader, iA Writer Quattro and JetBrains Mono, each under
    the SIL Open Font License.
  </p>
</Dialog>

<style>
  p {
    font-size: var(--text-md);
    line-height: 1.5;
  }

  .version,
  .credits {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }
</style>
