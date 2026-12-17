import { breakChar } from '../../lib/engine/page';

export type InputAction =
  | { readonly kind: 'type'; readonly text: string }
  | { readonly kind: 'delete' }
  | { readonly kind: 'delete-word' }
  /** Text still being composed by a dead key or input method: let the field show it. */
  | { readonly kind: 'compose' }
  /** Anything else the field might do (paste, autocorrect, undo) is refused. */
  | { readonly kind: 'block' };

/**
 * Turns a `beforeinput` event into what the typing engine should do. The hidden field stays empty,
 * so macOS smart quotes, smart dashes and double-space periods have nothing to rewrite.
 * Composed text reaches the engine only from `compositionend`, once committed.
 */
export function interpretInput(
  inputType: string,
  data: string | null,
  composing: boolean,
): InputAction {
  if (composing || inputType === 'insertCompositionText') return { kind: 'compose' };
  switch (inputType) {
    case 'insertText':
      return data ? { kind: 'type', text: data } : { kind: 'block' };
    case 'insertLineBreak':
    case 'insertParagraph':
      return { kind: 'type', text: breakChar };
    case 'deleteContentBackward':
      return { kind: 'delete' };
    case 'deleteWordBackward':
      return { kind: 'delete-word' };
    default:
      return { kind: 'block' };
  }
}
