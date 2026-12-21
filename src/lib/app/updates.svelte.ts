import type { AvailableUpdate, Platform } from '../platform/types';

/** The daily check runs at most this often. */
export const checkEveryMs = 24 * 60 * 60 * 1000;

/** Where the update check and install stand, for Settings and the notes at the bottom. */
export type UpdateState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'latest' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'available'; readonly update: AvailableUpdate }
  | {
      readonly kind: 'downloading';
      readonly update: AvailableUpdate;
      /** 0 to 100; null until the size is known. */
      readonly percent: number | null;
    }
  | { readonly kind: 'installing'; readonly update: AvailableUpdate };

/**
 * Whether the daily check is due: on, and a day since GitHub last answered. A clock set back
 * past the last check counts as due, so the check can't stall until that time comes round.
 */
export function checkDue(on: boolean, lastCheck: number, now: number): boolean {
  return on && (now - lastCheck >= checkEveryMs || now < lastCheck);
}

/** The changes a CHANGELOG entry lists, without their dashes. */
export function changesIn(notes: string): string[] {
  return notes
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s/.test(line))
    .map((line) => line.slice(1).trim());
}

/**
 * Finds and installs new versions. Nothing reaches GitHub unless the person turned on the daily
 * check or pressed Check now.
 */
export class Updates {
  state: UpdateState = $state.raw({ kind: 'idle' });
  /** The dialog that asks before installing is open. */
  asking = $state(false);
  readonly #platform: Platform;
  readonly #report: (problem: string) => void;
  readonly #checked: (at: number) => void;

  /**
   * `report` shows a problem where the app shows its others; `checked` saves when GitHub last
   * answered, for the daily check.
   */
  constructor(
    platform: Platform,
    report: (problem: string) => void,
    checked: (at: number) => void,
  ) {
    this.#platform = platform;
    this.#report = report;
    this.#checked = checked;
  }

  /** Busy checking or installing, when another check would only get in the way. */
  get busy(): boolean {
    const { kind } = this.state;
    return kind === 'checking' || kind === 'downloading' || kind === 'installing';
  }

  async check(now = Date.now()) {
    if (this.busy) return;
    this.state = { kind: 'checking' };
    const found = await this.#platform.checkForUpdate();
    if (!found.ok) {
      // Not saved as a check, so the next daily check tries again within the hour.
      this.state = { kind: 'failed' };
      return;
    }
    this.#checked(now);
    this.state = found.value ? { kind: 'available', update: found.value } : { kind: 'latest' };
  }

  async install() {
    if (this.state.kind !== 'available') return;
    const { update } = this.state;
    this.asking = false;
    this.state = { kind: 'downloading', update, percent: null };
    const installed = await this.#platform.installUpdate((progress) => {
      this.state =
        progress.kind === 'installing'
          ? { kind: 'installing', update }
          : {
              kind: 'downloading',
              update,
              percent:
                progress.total === null || progress.total === 0
                  ? null
                  : Math.min(100, Math.round((progress.downloaded / progress.total) * 100)),
            };
    });
    // On success the app has restarted into the new version; the browser preview stays put.
    if (!installed.ok) {
      this.state = { kind: 'available', update };
      this.#report(
        `Pagewright couldn’t install ${update.version}, so nothing changed. Try again, or download it from the releases page. (${installed.error.message})`,
      );
    }
  }
}
