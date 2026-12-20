/**
 * Resolves once the picture at `url` is decoded, so a cover that shows it afterwards
 * draws in one go instead of filling in. Never rejects: a broken picture is the
 * cover's own problem, and it falls back to a made-up cover.
 */
export async function decoded(url: string): Promise<void> {
  if (typeof Image === 'undefined') return;
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    // Not a picture the webview can draw, or decode() isn't there: show it anyway.
  }
}

/** Resolves after `ms`, for waiting on something only so long. */
export function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
