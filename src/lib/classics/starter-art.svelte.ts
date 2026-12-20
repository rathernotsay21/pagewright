import { SvelteMap } from 'svelte/reactivity';
import { decoded } from '../library/decoded';
import type { Platform } from '../platform/types';
import { starters } from './starter';

/**
 * The starter shelf's cover art, read and decoded once per launch, ahead of the Free classics
 * tab opening, so the tab shows its covers at once instead of flashing them in every visit.
 */
export class StarterArt {
  /** Object URLs by cover file; null where the file couldn't be read. */
  readonly urls = new SvelteMap<string, string | null>();

  readonly #platform: Pick<Platform, 'readStarter'>;
  #reading: Promise<void> | undefined;

  constructor(platform: Pick<Platform, 'readStarter'>) {
    this.#platform = platform;
  }

  /** Reads every cover; later calls wait on the first. */
  read(): Promise<void> {
    this.#reading ??= Promise.all(
      starters.flatMap(({ cover }) => (cover ? [this.#readOne(cover)] : [])),
    ).then(() => undefined);
    return this.#reading;
  }

  async #readOne(cover: string): Promise<void> {
    const read = await this.#platform.readStarter(cover);
    if (!read.ok) {
      this.urls.set(cover, null);
      return;
    }
    const url = URL.createObjectURL(new Blob([new Uint8Array(read.value)], { type: 'image/jpeg' }));
    await decoded(url);
    this.urls.set(cover, url);
  }
}
