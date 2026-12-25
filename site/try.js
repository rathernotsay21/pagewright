// The passage visitors can type. It runs on the app's own typing engine, which scripts/site.ts
// copies to engine/. The passage itself is in index.html.

import { cleanWords, formatAccuracy, formatDuration, formatWpm } from './engine/format.js';
import { buildPage, wordTexts } from './engine/page.js';
import { TypingSession } from './engine/session.js';

const part = (name) => document.getElementById(`try-${name}`);
const section = document.getElementById('try');
const field = part('field');

const passage = part('text').textContent.trim().replace(/\s+/g, ' ');
const chars = buildPage({ paragraphs: [passage] }, { skipPunctuation: false });
const letters = chars.map(() => document.createElement('span'));

/** The app's settings, as they are when it's new. */
const options = {
  errorMode: 'free',
  breakKey: 'return',
  idleMs: 5000,
  ignoreAccents: false,
  ignoreCase: false,
};

let session;
/** What the field held when it was last read, a character per entry. */
let typed;

/** A letter as it stands: a wrong one shows what was typed, except a space, which has no shape. */
function show(index) {
  letters[index].dataset.state = session.states[index];
  letters[index].textContent = session.typedAs[index]?.trim() || chars[index].char;
}

function refresh() {
  letters.forEach((letter, index) => {
    letter.classList.toggle('next', index === session.cursor);
  });
  const { wpm, accuracy } = session.numbers(performance.now());
  part('live-wpm').textContent = formatWpm(wpm);
  part('live-accuracy').textContent = formatAccuracy(accuracy);
  part('start').textContent = session.started ? 'Start over' : 'Start typing';
}

function begin() {
  session = new TypingSession(chars, options);
  typed = [];
  field.value = '';
  chars.forEach((_, index) => {
    show(index);
  });
  part('foot').hidden = false;
  part('results').hidden = true;
  refresh();
}

function finish() {
  const { wpm, accuracy, activeMs, mistakes } = session.numbers(performance.now());
  part('wpm').textContent = formatWpm(wpm);
  part('accuracy').textContent = formatAccuracy(accuracy);
  part('time').textContent = formatDuration(activeMs);
  part('mistakes').textContent = String(mistakes);
  const words = wordTexts(chars);
  const inOrder = [...session.missedWords].sort((a, b) => a - b);
  const missed = cleanWords(inOrder.map((word) => words[word]));
  part('missed').hidden = missed.length === 0;
  part('missed').textContent = `Words to practice: ${missed.slice(0, 12).join(', ')}`;
  part('foot').hidden = true;
  part('results').hidden = false;
  part('results').focus();
}

/**
 * Passes on what changed in the field, which keeps everything typed so far. Phone keyboards
 * rewrite the word in progress instead of sending keys, so there are no keystrokes to go by.
 */
function read() {
  if (session.finished) return;
  const now = performance.now();
  const next = Array.from(field.value.normalize('NFC'));
  let same = 0;
  while (same < typed.length && typed[same] === next[same]) same += 1;
  const results = typed.slice(same).map(() => session.deleteChar(now));
  if (next.length > same) results.push(session.type(next.slice(same).join(''), now));
  typed = next;
  for (const { changed = [] } of results) changed.forEach(show);
  refresh();
  if (session.finished) finish();
}

/** Keeps the field's own caret at the end, where the next letter goes, whatever moved it. */
function stayAtEnd(event) {
  const end = field.value.length;
  if (event.isComposing || (field.selectionStart === end && field.selectionEnd === end)) return;
  field.setSelectionRange(end, end);
}

function type() {
  field.focus({ preventScroll: true });
}

field.addEventListener('input', read);
field.addEventListener('keydown', stayAtEnd);
field.addEventListener('click', stayAtEnd);
field.addEventListener('beforeinput', (event) => {
  // One paragraph has no use for Return, and pasting or undoing isn't typing.
  if (/^insert(FromPaste|FromDrop|LineBreak|Paragraph)|^history/.test(event.inputType)) {
    event.preventDefault();
  }
});
for (const name of ['start', 'again']) {
  part(name).addEventListener('click', () => {
    begin();
    type();
  });
}
for (const link of document.querySelectorAll('.to-try')) {
  link.hidden = false;
  link.addEventListener('click', (event) => {
    // On a phone the keyboard would cover the passage before it's been seen.
    if (document.documentElement.classList.contains('phone')) return;
    event.preventDefault();
    section.scrollIntoView();
    type();
  });
}

part('page').append(...letters);
begin();
section.hidden = false;
