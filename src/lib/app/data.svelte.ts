import type { ChosenBackup, Platform } from '../platform/types';

/** A short note at the bottom of the window, with a button where there is something to undo. */
export interface Note {
  readonly message: string;
  readonly action?: { readonly label: string; readonly run: () => void };
}

/** How long a note stays on screen. */
export const noteMs = 10000;

/** Where a restore leaves word for the reloaded app, so it can offer Undo. */
const restoredKey = 'pagewright:restored';

type Restored =
  | {
      readonly undone: false;
      readonly madeAt: number | null;
      /** The damaged library's new name, where the restore replaced one. */
      readonly damagedKept: string | null;
    }
  | { readonly undone: true };

const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

// Canadian English writes dates year first: 2026-12-21.
const isoDay = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The name a new backup is offered under: the day it was made, in local time. */
export function backupName(at: number): string {
  return `pagewright-${isoDay.format(at)}.backup`;
}

/**
 * Backing up, restoring and resetting statistics, for the Settings window. A restore replaces
 * the whole library, so the app reloads afterwards to read it fresh.
 */
export class LibraryData {
  /** A backup or restore is under way. */
  busy = $state(false);
  /** Whether a restore kept the library it replaced. */
  keptLibrary = $state(false);
  /** A backup picked and checked, waiting for the person to confirm. */
  chosen: ChosenBackup | undefined = $state.raw();
  note: Note | undefined = $state.raw();
  #timer: ReturnType<typeof setTimeout> | undefined;
  readonly #platform: Platform;
  readonly #report: (problem: string) => void;
  readonly #reload: () => void;
  readonly #storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

  /**
   * `report` shows a problem where the app shows its others. `reload` and `storage` stand in for
   * the page's own in tests.
   */
  constructor(
    platform: Platform,
    report: (problem: string) => void,
    reload: () => void = () => {
      location.reload();
    },
    storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = sessionStorage,
  ) {
    this.#platform = platform;
    this.#report = report;
    this.#reload = reload;
    this.#storage = storage;
  }

  show(note: Note | undefined) {
    clearTimeout(this.#timer);
    this.note = note;
    if (note)
      this.#timer = setTimeout(() => {
        this.note = undefined;
      }, noteMs);
  }

  async refresh() {
    const files = await this.#platform.libraryFiles();
    if (files.ok) this.keptLibrary = files.value.keptLibrary;
  }

  /** Returns when the backup was made, or undefined when cancelled or it failed. */
  async backUp(now = Date.now()): Promise<number | undefined> {
    this.busy = true;
    const made = await this.#platform.backUp(backupName(now));
    this.busy = false;
    if (!made.ok) {
      this.#report(`Pagewright couldn’t back up your library: ${made.error.message}`);
      return undefined;
    }
    if (!made.value) return undefined;
    const { books } = made.value;
    this.show({ message: `Backed up ${String(books)} ${books === 1 ? 'book' : 'books'}.` });
    return now;
  }

  /** Asks for a backup and, if it can be restored, holds it for the person to confirm. */
  async choose() {
    const chosen = await this.#platform.chooseBackup();
    if (!chosen.ok) {
      this.#report(chosen.error.message);
      return;
    }
    if (chosen.value) this.chosen = chosen.value;
  }

  async restore(backup: ChosenBackup) {
    this.chosen = undefined;
    this.busy = true;
    const restored = await this.#platform.restoreBackup(backup.path);
    this.busy = false;
    if (!restored.ok) {
      this.#report(`Pagewright couldn’t restore that backup: ${restored.error.message}`);
      return;
    }
    const { damagedKept } = restored.value;
    this.#leave({ undone: false, madeAt: backup.summary.madeAt, damagedKept });
  }

  /** Puts back the library the last restore replaced. */
  async switchBack() {
    this.busy = true;
    const undone = await this.#platform.undoRestore();
    this.busy = false;
    if (!undone.ok) {
      this.#report(`Pagewright couldn’t put your library back: ${undone.error.message}`);
      return;
    }
    this.#leave({ undone: true });
  }

  #leave(restored: Restored) {
    this.#storage.setItem(restoredKey, JSON.stringify(restored));
    this.#reload();
  }

  /** After the reload, says what the restore did, with Undo. */
  announce() {
    const text = this.#storage.getItem(restoredKey);
    if (text === null) return;
    this.#storage.removeItem(restoredKey);
    let restored: Restored;
    try {
      restored = JSON.parse(text) as Restored;
    } catch {
      return;
    }
    if (restored.undone) {
      this.show({ message: 'Your library is back as it was before the restore.' });
      return;
    }
    const from =
      restored.madeAt === null ? 'the backup' : `the ${day.format(restored.madeAt)} backup`;
    if (restored.damagedKept !== null) {
      this.show({
        message: `Restored ${from}. The damaged library is in the data folder as ${restored.damagedKept}.`,
      });
      return;
    }
    this.show({
      message: `Restored ${from}.`,
      action: { label: 'Undo', run: () => void this.switchBack() },
    });
  }

  /** Returns whether statistics were reset. */
  async resetStats(): Promise<boolean> {
    const reset = await this.#platform.resetStats();
    if (!reset.ok) {
      this.#report(`Pagewright couldn’t reset your statistics: ${reset.error.message}`);
      return false;
    }
    this.show({ message: 'Statistics start over from today.' });
    return true;
  }

  async revealDataFolder() {
    const files = await this.#platform.libraryFiles();
    const dataFile = files.ok ? files.value.dataFile : null;
    if (dataFile === null) return;
    const shown = await this.#platform.revealFile(dataFile);
    if (!shown.ok) this.#report(`Pagewright couldn’t show the data folder: ${shown.error.message}`);
  }
}
