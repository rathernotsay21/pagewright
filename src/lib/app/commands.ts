/** Everything the menus and shortcuts can ask the app to do. The macOS menu (src-tauri/src/menu.rs) uses the same ids. */
export const commands = [
  'import-books',
  'paste-text',
  'add-library-folder',
  'find',
  'show-library',
  'show-recent',
  'show-classics',
  'show-test',
  'show-stats',
  'text-bigger',
  'text-smaller',
  'text-reset',
  'toggle-dark-mode',
  'toggle-fullscreen',
  'previous-page',
  'next-page',
  'restart-page',
  'show-settings',
  'show-shortcuts',
  'show-about',
  'quit',
] as const;

export type Command = (typeof commands)[number];

export function isCommand(value: unknown): value is Command {
  return typeof value === 'string' && (commands as readonly string[]).includes(value);
}

export const sections = ['library', 'recent', 'classics', 'test', 'stats'] as const;
export type Section = (typeof sections)[number];

export const sectionLabels: Record<Section, string> = {
  library: 'Library',
  recent: 'Recent',
  classics: 'Free classics',
  test: 'Typing test',
  stats: 'Stats',
};

export const sectionCommands: Record<Section, Command> = {
  library: 'show-library',
  recent: 'show-recent',
  classics: 'show-classics',
  test: 'show-test',
  stats: 'show-stats',
};

export const commandLabels: Record<Command, string> = {
  'import-books': 'Add books…',
  'paste-text': 'Paste text…',
  'add-library-folder': 'Add library folder…',
  find: 'Find in library',
  'show-library': 'Library',
  'show-recent': 'Recent',
  'show-classics': 'Free classics',
  'show-test': 'Typing test',
  'show-stats': 'Stats',
  'text-bigger': 'Bigger text',
  'text-smaller': 'Smaller text',
  'text-reset': 'Actual size',
  'toggle-dark-mode': 'Dark mode',
  'toggle-fullscreen': 'Full screen',
  'previous-page': 'Previous page',
  'next-page': 'Next page',
  'restart-page': 'Restart page',
  'show-settings': 'Settings…',
  'show-shortcuts': 'Keyboard shortcuts',
  'show-about': 'About Pagewright',
  quit: 'Quit Pagewright',
};
