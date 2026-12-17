import { describe, expect, it } from 'vitest';
import { interpretInput, interpretKey } from './input';

describe('interpretInput', () => {
  it.each([
    ['insertText', 'a', false, { kind: 'type', text: 'a' }],
    ['insertText', '’', false, { kind: 'type', text: '’' }],
    ['insertText', null, false, { kind: 'block' }],
    ['insertLineBreak', null, false, { kind: 'type', text: '\n' }],
    ['insertParagraph', null, false, { kind: 'type', text: '\n' }],
    ['deleteContentBackward', null, false, { kind: 'delete' }],
    ['deleteWordBackward', null, false, { kind: 'delete-word' }],
    ['insertCompositionText', 'ê', true, { kind: 'compose' }],
    // Some engines report the committing insert while still composing; compositionend feeds it.
    ['insertText', 'ê', true, { kind: 'compose' }],
    ['insertFromComposition', 'é', false, { kind: 'block' }],
    ['insertReplacementText', 'the', false, { kind: 'block' }],
    ['insertFromPaste', 'a whole page', false, { kind: 'block' }],
    ['historyUndo', null, false, { kind: 'block' }],
    ['deleteSoftLineBackward', null, false, { kind: 'block' }],
  ])('%s %o (composing: %s)', (inputType, data, composing, action) => {
    expect(interpretInput(inputType, data, composing)).toEqual(action);
  });
});

describe('interpretKey', () => {
  const none = { ctrlKey: false, altKey: false, metaKey: false };

  it('deletes a character on Backspace, even with nothing in the field', () => {
    expect(interpretKey('Backspace', none, false)).toEqual({ kind: 'delete' });
  });

  it('deletes a word with Ctrl, Option or Command', () => {
    expect(interpretKey('Backspace', { ...none, ctrlKey: true }, false)).toEqual({
      kind: 'delete-word',
    });
    expect(interpretKey('Backspace', { ...none, altKey: true }, false)).toEqual({
      kind: 'delete-word',
    });
    expect(interpretKey('Backspace', { ...none, metaKey: true }, false)).toEqual({
      kind: 'delete-word',
    });
  });

  it('leaves Backspace to the input method while composing, and other keys alone', () => {
    expect(interpretKey('Backspace', none, true)).toBeUndefined();
    expect(interpretKey('a', none, false)).toBeUndefined();
  });
});
