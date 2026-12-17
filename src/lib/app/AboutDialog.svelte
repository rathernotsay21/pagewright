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
    Set in Instrument Sans, Literata, Newsreader, iA Writer Quattro, JetBrains Mono and
    OpenDyslexic, each under the SIL Open Font License.
  </p>
  <p class="credits">
    The free classics come from Project Gutenberg (gutenberg.org), whose volunteers made these
    ebooks; they are shared under the Project Gutenberg License. The Bitcoin paper is Satoshi
    Nakamoto’s, released under the MIT license. “Science, the Endless Frontier” is Vannevar Bush’s
    1945 report, from the National Science Foundation’s reprint. Searching and downloading uses
    Project Gutenberg’s public catalog.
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
