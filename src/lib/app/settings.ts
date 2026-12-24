import type { BreakKey, ErrorMode } from '../engine/session';
import type { PageLength } from '../import/paginate';
import type { AvailableUpdate } from '../platform/types';

/** The five themes, in menu order. Paper is the default; an old "system" value reads as Paper. */
export const themes = ['paper', 'ink', 'sepia', 'slate', 'terminal'] as const;
export type Theme = (typeof themes)[number];

/** How each theme looks in its menu swatch: its page and text colors, and its name. */
export const themeLooks: { readonly [T in Theme]: { label: string; page: string; ink: string } } = {
  paper: { label: 'Paper', page: '#f8f5ef', ink: '#1e1c19' },
  ink: { label: 'Ink', page: '#1c1b19', ink: '#ece6db' },
  sepia: { label: 'Sepia', page: '#f3e9d6', ink: '#2f2418' },
  slate: { label: 'Slate', page: '#2c333d', ink: '#d3dae3' },
  terminal: { label: 'Terminal', page: '#0a0d0a', ink: '#4af07a' },
};

/** Choosing a theme also picks its font in the Font menu, where it can still be changed. */
export const themeFonts: { readonly [T in Theme]: ReadingFont } = {
  paper: 'instrument-sans',
  ink: 'instrument-sans',
  sepia: 'instrument-sans',
  slate: 'instrument-sans',
  terminal: 'jetbrains-mono',
};

export const errorModes = ['free', 'fix-words', 'stop'] as const satisfies readonly ErrorMode[];
export const breakKeys = ['return', 'space'] as const satisfies readonly BreakKey[];
export const caretStyles = ['line', 'block', 'underline', 'none'] as const;
export type CaretStyle = (typeof caretStyles)[number];
export const statsRates = ['word', 'line', 'page', 'off'] as const;
export type StatsRate = (typeof statsRates)[number];
export const mistakeDisplays = ['typed', 'expected'] as const;
export type MistakeDisplay = (typeof mistakeDisplays)[number];
export const idleSeconds = [3, 5, 10] as const;
export const pageLengths = ['short', 'standard', 'long'] as const satisfies readonly PageLength[];
export const dailyGoals = { min: 1, max: 20 } as const;
export const testLengths = [30, 60, 120, 300] as const;
export type TestLength = (typeof testLengths)[number];

export const readingFonts = {
  'instrument-sans': { label: 'Instrument Sans', family: "'Instrument Sans'" },
  literata: { label: 'Literata', family: "'Literata'" },
  newsreader: { label: 'Newsreader', family: "'Newsreader'" },
  'ia-writer-quattro': { label: 'iA Writer Quattro', family: "'iA Writer Quattro'" },
  'jetbrains-mono': { label: 'JetBrains Mono', family: "'JetBrains Mono'" },
  opendyslexic: { label: 'OpenDyslexic', family: "'OpenDyslexic'" },
} as const;
export type ReadingFont = keyof typeof readingFonts;
const readingFontChoices = Object.keys(readingFonts) as ReadingFont[];

/** A book's own theme and font, chosen while typing it. */
export interface BookLook {
  readonly theme: Theme;
  readonly readingFont: ReadingFont;
}

export interface Settings {
  readonly theme: Theme;
  readonly readingSize: number;
  readonly readingFont: ReadingFont;
  readonly errorMode: ErrorMode;
  readonly breakKey: BreakKey;
  readonly caretStyle: CaretStyle;
  readonly smoothCaret: boolean;
  readonly statsRate: StatsRate;
  /** Show the letter actually typed (TypeLit's literal mistypes) or the book's letter. */
  readonly mistakeDisplay: MistakeDisplay;
  readonly colorblindMistakes: boolean;
  readonly ignoreAccents: boolean;
  readonly ignoreCase: boolean;
  readonly skipPunctuation: boolean;
  readonly idleSeconds: (typeof idleSeconds)[number];
  readonly autoNextPage: boolean;
  /** About 500, 900 or 1,600 characters a page. */
  readonly pageLength: PageLength;
  /** Folders whose new books are added at launch. */
  readonly libraryFolders: readonly string[];
  /** Files in library folders that couldn't be added, so each launch doesn't report them again. */
  readonly refusedFiles: readonly string[];
  /** Book pages a day that keep the streak going. */
  readonly dailyGoal: number;
  /** The typing test's length, in seconds. */
  readonly testLength: TestLength;
  /** The free classics that come with Pagewright, shown above the Gutenberg search. */
  readonly showStarterShelf: boolean;
  /** Terracotta dark around the app instead of Terracotta on paper. */
  readonly darkMode: boolean;
  /** Whether the first launch has put Alice on the shelf, so it happens only once. */
  readonly welcomeBookAdded: boolean;
  /** Themes and fonts chosen while typing a book, by book id. Other books use `theme` and `readingFont`. */
  readonly bookLooks: Readonly<Record<string, BookLook>>;
  /** When the library was last backed up, in milliseconds since 1970; 0 for never. */
  readonly lastBackupAt: number;
  /** Ask GitHub once a day whether a newer version is out. Off until the person says yes. */
  readonly checkForUpdates: boolean;
  /** Whether the check was turned on, or off in Settings: the Library doesn't ask about it again. */
  readonly updatesAsked: boolean;
  /** When the Library's question got Not now, in milliseconds since 1970; 0 for never. */
  readonly updatesNotNowAt: number;
  /** When the update check last reached GitHub, in milliseconds since 1970; 0 for never. */
  readonly lastUpdateCheck: number;
  /** The newer version the last check found, offered at each launch until it is installed. */
  readonly foundUpdate: AvailableUpdate | null;
  /** When a new version was last put off with Later, in milliseconds since 1970; 0 for never. */
  readonly updateLaterAt: number;
}

export const readingSizes = { min: 16, max: 32, step: 2, initial: 22 } as const;

export const defaultSettings: Settings = {
  theme: 'paper',
  readingSize: readingSizes.initial,
  readingFont: 'instrument-sans',
  errorMode: 'free',
  breakKey: 'return',
  caretStyle: 'line',
  smoothCaret: true,
  statsRate: 'word',
  mistakeDisplay: 'typed',
  colorblindMistakes: false,
  ignoreAccents: false,
  ignoreCase: false,
  skipPunctuation: false,
  idleSeconds: 5,
  autoNextPage: false,
  pageLength: 'standard',
  libraryFolders: [],
  refusedFiles: [],
  dailyGoal: 1,
  testLength: 60,
  showStarterShelf: true,
  darkMode: false,
  welcomeBookAdded: false,
  bookLooks: {},
  lastBackupAt: 0,
  checkForUpdates: false,
  updatesAsked: false,
  updatesNotNowAt: 0,
  lastUpdateCheck: 0,
  foundUpdate: null,
  updateLaterAt: 0,
};

export type SettingKey = keyof Settings;

type Reader<T> = (value: unknown) => T | undefined;

const oneOf =
  <T>(choices: readonly T[]): Reader<T> =>
  (value) =>
    choices.find((choice) => choice === value);

const flag: Reader<boolean> = (value) => (typeof value === 'boolean' ? value : undefined);

const time: Reader<number> = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

const paths: Reader<readonly string[]> = (value) =>
  Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item !== ''))]
    : undefined;

const readers: { readonly [K in SettingKey]: Reader<Settings[K]> } = {
  theme: oneOf(themes),
  readingSize: (value) => (typeof value === 'number' ? clampReadingSize(value) : undefined),
  readingFont: oneOf(readingFontChoices),
  errorMode: oneOf(errorModes),
  breakKey: oneOf(breakKeys),
  caretStyle: oneOf(caretStyles),
  smoothCaret: flag,
  statsRate: oneOf(statsRates),
  mistakeDisplay: oneOf(mistakeDisplays),
  colorblindMistakes: flag,
  ignoreAccents: flag,
  ignoreCase: flag,
  skipPunctuation: flag,
  idleSeconds: oneOf(idleSeconds),
  autoNextPage: flag,
  pageLength: oneOf(pageLengths),
  libraryFolders: paths,
  refusedFiles: paths,
  dailyGoal: (value) =>
    typeof value === 'number' && Number.isInteger(value)
      ? Math.min(dailyGoals.max, Math.max(dailyGoals.min, value))
      : undefined,
  testLength: oneOf(testLengths),
  showStarterShelf: flag,
  darkMode: flag,
  welcomeBookAdded: flag,
  bookLooks: (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
    const looks: Record<string, BookLook> = {};
    for (const [id, look] of Object.entries(value as Record<string, unknown>)) {
      if (typeof look !== 'object' || look === null) continue;
      const { theme, readingFont } = look as Record<string, unknown>;
      const chosenTheme = oneOf(themes)(theme);
      const chosenFont = oneOf(readingFontChoices)(readingFont);
      if (chosenTheme && chosenFont) looks[id] = { theme: chosenTheme, readingFont: chosenFont };
    }
    return looks;
  },
  lastBackupAt: time,
  checkForUpdates: flag,
  updatesAsked: flag,
  updatesNotNowAt: time,
  lastUpdateCheck: time,
  foundUpdate: (value) => {
    if (typeof value !== 'object' || value === null) return undefined;
    const { version, notes } = value as Record<string, unknown>;
    return typeof version === 'string' && typeof notes === 'string'
      ? { version, notes }
      : undefined;
  },
  updateLaterAt: time,
};

function read<K extends SettingKey>(key: K, stored: Readonly<Record<string, string>>): Settings[K] {
  return readers[key](readJson(stored[key])) ?? defaultSettings[key];
}

/** Stored values are JSON text keyed by setting name. Anything missing or unreadable falls back to its default. */
export function parseSettings(stored: Readonly<Record<string, string>>): Settings {
  return {
    theme: read('theme', stored),
    readingSize: read('readingSize', stored),
    readingFont: read('readingFont', stored),
    errorMode: read('errorMode', stored),
    breakKey: read('breakKey', stored),
    caretStyle: read('caretStyle', stored),
    smoothCaret: read('smoothCaret', stored),
    statsRate: read('statsRate', stored),
    mistakeDisplay: read('mistakeDisplay', stored),
    colorblindMistakes: read('colorblindMistakes', stored),
    ignoreAccents: read('ignoreAccents', stored),
    ignoreCase: read('ignoreCase', stored),
    skipPunctuation: read('skipPunctuation', stored),
    idleSeconds: read('idleSeconds', stored),
    autoNextPage: read('autoNextPage', stored),
    pageLength: read('pageLength', stored),
    libraryFolders: read('libraryFolders', stored),
    refusedFiles: read('refusedFiles', stored),
    dailyGoal: read('dailyGoal', stored),
    testLength: read('testLength', stored),
    showStarterShelf: read('showStarterShelf', stored),
    darkMode: read('darkMode', stored),
    welcomeBookAdded: read('welcomeBookAdded', stored),
    bookLooks: read('bookLooks', stored),
    lastBackupAt: read('lastBackupAt', stored),
    checkForUpdates: read('checkForUpdates', stored),
    updatesAsked: read('updatesAsked', stored),
    updatesNotNowAt: read('updatesNotNowAt', stored),
    lastUpdateCheck: read('lastUpdateCheck', stored),
    foundUpdate: read('foundUpdate', stored),
    updateLaterAt: read('updateLaterAt', stored),
  };
}

export function serializeSetting(value: Settings[SettingKey]): string {
  return JSON.stringify(value);
}

function readJson(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    // A hand-edited or damaged value is treated like a missing one.
    return undefined;
  }
}

export function clampReadingSize(size: number): number {
  const stepped = Math.round(size / readingSizes.step) * readingSizes.step;
  return Math.min(readingSizes.max, Math.max(readingSizes.min, stepped));
}

export function stepReadingSize(size: number, direction: 'bigger' | 'smaller' | 'reset'): number {
  switch (direction) {
    case 'bigger':
      return clampReadingSize(size + readingSizes.step);
    case 'smaller':
      return clampReadingSize(size - readingSizes.step);
    case 'reset':
      return readingSizes.initial;
  }
}
