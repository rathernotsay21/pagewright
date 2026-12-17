export const themeChoices = ['system', 'paper', 'sepia', 'ink'] as const;
export type ThemeChoice = (typeof themeChoices)[number];
export type Theme = Exclude<ThemeChoice, 'system'>;

export interface Settings {
  readonly theme: ThemeChoice;
  readonly readingSize: number;
}

export const readingSizes = { min: 16, max: 32, step: 2, initial: 22 } as const;

export const defaultSettings: Settings = {
  theme: 'system',
  readingSize: readingSizes.initial,
};

export type SettingKey = keyof Settings;

/** Stored values are JSON text keyed by setting name. Anything missing or unreadable falls back to its default. */
export function parseSettings(stored: Readonly<Record<string, string>>): Settings {
  const theme = readJson(stored['theme']);
  const readingSize = readJson(stored['readingSize']);
  return {
    theme: themeChoices.find((choice) => choice === theme) ?? defaultSettings.theme,
    readingSize:
      typeof readingSize === 'number' ? clampReadingSize(readingSize) : defaultSettings.readingSize,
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

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): Theme {
  if (choice !== 'system') return choice;
  return systemPrefersDark ? 'ink' : 'paper';
}
