// Test only: starts the installed app, reads it through the web view's debugging port and presses real keys.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright-core');
export const here = dirname(fileURLToPath(import.meta.url));
export const out = process.env.TEST_OUT ?? 'screens';
export const books = 'C:\\Test Books';
mkdirSync(out, { recursive: true });
mkdirSync(books, { recursive: true });

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const ps = (script, timeout = 60000) =>
  execFileSync(
    'powershell',
    ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}`],
    { encoding: 'utf8', timeout },
  ).trim();
export async function until(what, test, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    let got;
    try { got = await test(); } catch { got = undefined; }
    if (got) return got;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(300);
  }
}

const presses = join(here, 'keys.exe');
execFileSync(
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  ['/nologo', '/platform:x64', `/out:${presses}`, join(here, 'keys.cs')],
  { stdio: 'inherit' },
);
const presser = spawn(presses, { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = [];
createInterface({ input: presser.stdout }).on('line', (l) => answers.shift()?.(l));
/** One command for keys.cs; resolves with its answer. */
export const key = (line) =>
  new Promise((r) => {
    answers.push(r);
    presser.stdin.write(`${line}\n`, 'utf8');
  });
/** The same keys as a keyboard plugged into the virtual machine would send them (see vm/press.sh). */
export async function plugged(text) {
  const share = '\\\\host.lan\\Data';
  rmSync(`${share}\\pressed`, { force: true });
  writeFileSync(`${share}\\press.part`, text);
  renameSync(`${share}\\press.part`, `${share}\\press.txt`);
  await until('the plugged keys', () => existsSync(`${share}\\pressed`), 60000);
  await wait(text.length * 120 + 3000); // the share can show an old `pressed` for a while
}
export const stopKeys = () => presser.kill();

export const shot = (name) => {
  try {
    ps(`Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $p=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($p).CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $p.Save((Join-Path (Resolve-Path '${out}') '${name}.jpg'), [System.Drawing.Imaging.ImageFormat]::Jpeg)`);
  } catch (e) {
    console.log(`no picture ${name}: ${String(e).slice(0, 200)}`);
  }
};
export const results = [];
/** Fails instead of waiting for ever when the app stops answering. */
export const within = (ms, what, promise) =>
  Promise.race([promise, wait(ms).then(() => { throw new Error(`no answer in ${ms} ms: ${what}`); })]);
export async function step(name, run) {
  try {
    const note = (await within(150000, name, run())) ?? '';
    results.push(true);
    console.log(`PASS ${name} ${note}`);
  } catch (error) {
    results.push(false);
    console.log(`FAIL ${name}: ${String(error?.stack ?? error).slice(0, 4000)}`);
    shot(`fail-${results.length}`);
  }
}

const exe = join(process.env.LOCALAPPDATA, 'Pagewright', 'pagewright.exe');
export async function launch(args = []) {
  spawn(exe, args, { detached: true, stdio: 'ignore' }).unref();
  const browser = await until('debugging port', () => chromium.connectOverCDP('http://127.0.0.1:9222'), 60000);
  const page = await until('page', () => browser.contexts()[0]?.pages().find((p) => p.url().includes('tauri')));
  return { browser, page };
}
export const invoke = (page, command, args = {}) =>
  page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a), [command, args]);
export const front = async () => key(`front ${ps('(Get-Process pagewright).MainWindowHandle')}`);

/** Writes a text file as a book and opens its first page to type, through Open With. */
export async function openBook(page, name, text) {
  const path = join(books, `${name}.txt`);
  writeFileSync(path, `${text}\r\n\r\nThis book is named ${name}.\r\n`);
  const second = spawn(exe, [path], { detached: true, stdio: 'ignore' });
  second.unref();
  await page.getByRole('heading', { name }).first().waitFor({ timeout: 12000 }).catch(async (error) => {
    const left = await invoke(page, 'opened_files_take').catch(String);
    throw new Error(`not opened: second copy exit ${second.exitCode}, copies ${ps('@(Get-Process pagewright).Count')}, waiting ${JSON.stringify(left)}, page ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300)} ${String(error).slice(0, 60)}`);
  });
  await page.getByRole('button', { name: /^(Continue|Start typing)/ }).first().click();
  await page.getByRole('textbox', { name: 'Type the page' }).waitFor();
  await front();
  await wait(400);
  await page.evaluate(() => {
    window.typed = [];
    if (window.listening) return;
    window.listening = true;
    const note = {
      keydown: (e) => `k:${e.key}/${e.code}${e.isComposing ? '*' : ''}`,
      beforeinput: (e) => `b:${e.inputType}:${e.data}${e.isComposing ? '*' : ''}`,
      compositionstart: (e) => `start:${e.data}`,
      compositionupdate: (e) => `update:${e.data}`,
      compositionend: (e) => `end:${e.data}`,
    };
    for (const t of Object.keys(note))
      document.addEventListener(t, (e) => window.typed.push(note[t](e)), true);
  });
}

/** What the page shows: its letters and how each was judged. */
export const state = (page) =>
  page.evaluate(() => {
    const cs = [...document.querySelectorAll('[data-i]')];
    const by = (s) => cs.filter((c) => c.dataset.s === s).length;
    return {
      right: by('correct'),
      fixed: by('corrected'),
      wrong: by('wrong'),
      start: cs.slice(0, 60).map((c) => (c.classList.contains('break') ? '↵' : c.textContent)).join(''),
      marks: cs.slice(0, 60).map((c) => (c.dataset.p ? `<${c.dataset.p}>` : (c.dataset.s ?? '?')[0])).join(''),
      rest: document.querySelector('.composing')?.textContent?.trim() ?? '',
      log: window.typed ?? [],
    };
  });

export async function leave(page) {
  await key('press esc');
  await wait(300);
  await page.keyboard.press('Control+1');
  await wait(500);
}
