import type { Platform } from '../platform/types';
import { earnedBy, type AchievementId } from './achievements';
import { byDay, streaksOf } from './history';
import type { Earned, Typed, WeakSpots } from './types';

/** The typing record the Stats and Typing test sections show, read when they open. */
export class StatsRecord {
  /** Undefined until first read. */
  history: Typed[] | undefined = $state.raw();
  weak: WeakSpots | undefined = $state.raw();
  earned: Earned[] = $state.raw([]);

  readonly #platform: Platform;
  readonly #problem: (message: string) => void;

  constructor(platform: Platform, problem: (message: string) => void) {
    this.#platform = platform;
    this.#problem = problem;
  }

  async read() {
    const [typed, spots, had] = await Promise.all([
      this.#platform.history(),
      this.#platform.weakSpots(),
      this.#platform.achievements(),
    ]);
    this.history = typed.ok ? typed.value : [];
    this.weak = spots.ok ? spots.value : undefined;
    this.earned = had.ok ? had.value : [];
    if (!typed.ok)
      this.#problem(`Pagewright couldn’t read your statistics: ${typed.error.message}`);
  }

  /** The weak spots as read, or read now if they haven't been. */
  async weakSpots(): Promise<WeakSpots | undefined> {
    if (this.weak) return this.weak;
    const spots = await this.#platform.weakSpots();
    return spots.ok ? spots.value : undefined;
  }

  /** Records achievements newly earned, and returns them so each is announced once. */
  async newlyEarned(standing: {
    booksFinished: number;
    goal: number;
    chapterFinished: boolean;
  }): Promise<AchievementId[]> {
    const [typed, had] = await Promise.all([
      this.#platform.history(),
      this.#platform.achievements(),
    ]);
    if (!typed.ok || !had.ok) return [];
    const known = new Set(had.value.map((entry) => entry.id)); // eslint-disable-line svelte/prefer-svelte-reactivity -- a local lookup
    const streaks = streaksOf(byDay(typed.value), standing.goal, Date.now());
    const fresh = earnedBy({
      history: typed.value,
      booksFinished: standing.booksFinished,
      bestStreak: streaks.best,
      chapterFinished: standing.chapterFinished,
    }).filter((id) => !known.has(id));
    const announced: AchievementId[] = [];
    for (const id of fresh) {
      const added = await this.#platform.earn(id);
      if (added.ok && added.value) announced.push(id);
    }
    return announced;
  }
}
