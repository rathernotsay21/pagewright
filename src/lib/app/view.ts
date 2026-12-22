/**
 * What fills the window: the sections, the current book's page, or a page being typed
 * (`attempt` restarts it; `sample` types the built-in sample instead of the book).
 */
export type View =
  | { kind: 'sections' }
  | { kind: 'book' }
  | { kind: 'typing'; page: number; attempt: number; sample: boolean }
  | { kind: 'run'; run: Run; attempt: number };

/** A timed test, or a drill: typed like a page, but saved with statistics only. */
export interface Run {
  readonly kind: 'test' | 'drill';
  /** Its length; 0 for a drill that ends with its text. */
  readonly seconds: number;
  readonly bookId: number | null;
  readonly title: string;
  readonly chapter: string;
  readonly paragraphs: readonly string[];
  /** Where its back button goes. */
  readonly back: View;
  readonly backLabel: string;
}

/** The dialog open over the window, if any. */
export type DialogName =
  'none' | 'about' | 'shortcuts' | 'folders' | 'settings' | 'reset-stats' | 'paste';
