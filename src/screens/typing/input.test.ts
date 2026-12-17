import { describe, expect, it } from 'vitest';
import { interpretInput } from './input';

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
