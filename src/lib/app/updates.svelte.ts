import type { AvailableUpdate, Outcome, Platform, WebProblem } from '../platform/types';
import { dayOf } from '../stats/history';

const dayMs = 24 * 60 * 60 * 1000;
/** The daily check runs at most this often. */
export const checkEveryMs = dayMs;
/** After Not now, the Library asks about updates again this much later. */
export const askAgainMs = 30 * dayMs;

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

/**
 * Whether the Library's question may be asked: never put off, or put off long enough ago. A clock
 * set back past that moment counts as long enough, as for the daily check.
 */
export function askDue(notNowAt: number, now: number): boolean {
  return notNowAt === 0 || now - notNowAt >= askAgainMs || now < notNowAt;
}

/** Whether a new version was put off today: Later keeps it away until the next day. */
export function putOffToday(laterAt: number, now: number): boolean {
  return dayOf(laterAt) === dayOf(now);
}

/** Whether version `a` comes after `b`. False when either isn't plain numbers, such as "preview". */
export function isNewer(a: string, b: string): boolean {
  const [left, right] = [a, b].map((version) => version.split('.').map(Number));
  if (!left || !right || [...left, ...right].some(Number.isNaN)) return false;
  for (let part = 0; part < Math.max(left.length, right.length); part += 1) {
    const difference = (left[part] ?? 0) - (right[part] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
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
  readonly #checked: (at: number, newer: AvailableUpdate | null) => void;
  /** A question to GitHub that is on its way. */
  #asked: Promise<Outcome<AvailableUpdate | null, WebProblem>> | undefined;
  /** GitHub offered this version since the app opened, so it can be fetched without asking again. */
  #fresh = false;

  /**
   * `report` shows a problem where the app shows its others; `checked` saves when GitHub last
   * answered, for the daily check, and the newer version it named. `waiting` is one saved
   * earlier and not installed yet: it is offered again without asking GitHub.
   */
  constructor(
    platform: Platform,
    report: (problem: string) => void,
    checked: (at: number, newer: AvailableUpdate | null) => void,
    waiting: AvailableUpdate | null = null,
  ) {
    this.#platform = platform;
    this.#report = report;
    this.#checked = checked;
    if (waiting) this.state = { kind: 'available', update: waiting };
  }

  /** Busy checking or installing, when another check would only get in the way. */
  get busy(): boolean {
    const { kind } = this.state;
    return kind === 'checking' || kind === 'downloading' || kind === 'installing';
  }

  async check(now = Date.now()) {
    if (this.busy) return;
    // A version already on offer stays there meanwhile, and if GitHub can't be reached.
    const offered = this.state.kind === 'available';
    if (!offered) this.state = { kind: 'checking' };
    const started = this.state;
    const found = await this.#ask(now);
    // Installing began in the meantime, and waits for the same answer.
    if (this.state !== started) return;
    if (found.ok)
      this.state = found.value ? { kind: 'available', update: found.value } : { kind: 'latest' };
    // Not saved as a check, so the daily check tries again within the hour.
    else if (!offered) this.state = { kind: 'failed' };
  }

  /** Asks GitHub for the newest version, or shares the answer already on its way. */
  #ask(now: number) {
    this.#asked ??= this.#platform.checkForUpdate().then((found) => {
      this.#asked = undefined;
      if (found.ok) {
        this.#fresh = found.value !== null;
        this.#checked(now, found.value);
      }
      return found;
    });
    return this.#asked;
  }

  async install(now = Date.now()) {
    if (this.state.kind !== 'available') return;
    const { update } = this.state;
    this.asking = false;
    this.state = { kind: 'downloading', update, percent: null };
    // A version saved from an earlier launch: only GitHub's answer says where to fetch it.
    if (!this.#fresh || this.#asked) {
      const found = await this.#ask(now);
      if (!found.ok) {
        this.state = { kind: 'available', update };
        this.#report(
          `Pagewright couldn’t reach GitHub to download ${update.version}, so nothing changed. Try again when you’re online. (${found.error.message})`,
        );
        return;
      }
      if (!found.value) {
        this.state = { kind: 'latest' };
        this.#report(`${update.version} isn’t offered any more, so nothing changed.`);
        return;
      }
      if (found.value.version !== update.version) {
        // An even newer one came out since. Its changes are shown before it installs.
        this.state = { kind: 'available', update: found.value };
        this.asking = true;
        return;
      }
    }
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
