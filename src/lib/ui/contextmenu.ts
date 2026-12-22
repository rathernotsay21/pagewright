/**
 * The webview's own right-click menu offers browser things (Save image as, Reload, Inspect) that
 * don't belong in an app. It stays only in text boxes the person edits, for cut, copy and paste.
 * The typing area is left out: pasting there would type the page for them.
 */
export function keepsSystemMenu(target: EventTarget | null): boolean {
  // Every text area but the typing one is in a dialog.
  if (target instanceof HTMLTextAreaElement) return target.closest('dialog') !== null;
  return (
    target instanceof HTMLInputElement &&
    ['search', 'text'].includes(target.type) &&
    !target.readOnly &&
    !target.disabled
  );
}

/** Turns the webview's menu off everywhere else. Returns a function that turns it back on. */
export function blockSystemMenu(root: Document = document): () => void {
  const oncontextmenu = (event: MouseEvent) => {
    if (!keepsSystemMenu(event.target)) event.preventDefault();
  };
  root.addEventListener('contextmenu', oncontextmenu);
  return () => {
    root.removeEventListener('contextmenu', oncontextmenu);
  };
}
