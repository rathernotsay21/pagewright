// Test only: Windows' own input methods, a keyboard with dead keys, and UniKey.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { front, key, launch, leave, openBook, plugged, ps, results, shot, state, step, stopKeys, wait, within } from './lib.mjs';

const { browser, page } = await launch();
console.log('OS', ps('(Get-CimInstance Win32_OperatingSystem).Caption + " " + [Environment]::OSVersion.Version'), await page.evaluate(() => navigator.userAgent));
await wait(3000);
shot('start');
await front();
console.log('TIPS', (await key('tips')).split(' | ').join('\n     '));

await step('Open With while running', async () => { await openBook(page, 'Plain', 'Cat.'); await leave(page); });

const tips = {
  telex: '042a {c2cb2cf0-af47-413e-9780-8bc3a3c16068} {5fb02ec5-0a77-4684-b4fa-def8a2195628}',
  pinyin: '0804 {81d4e9c9-1d3b-41bc-9e6c-4b40bf79e35e} {fa550b04-5ad7-411f-a5ac-ca038ec515d7}',
  korean: '0412 {a028ae76-01b1-46c2-99c4-acd9858ae02f} {b5fe1f02-d5f2-4445-9c03-c568f23c99a1}',
  japanese: '0411 {03b5835f-f03c-411b-9ce2-aa23e1171e36} {a76c93d9-5523-4e90-aafa-4db112f9ac76}',
};
const vietnamese = 'Trăm năm trong cõi người ta, những điều đau đớn.';
const telex = 'type Trawm nawm trong coix nguwowif ta, nhuwxng ddieeuf ddau ddowns.';
const cases = [
  ['English', 'layout 00000409', 'The quick brown fox jumps.', ['type The quick brown fox jumps.']],
  ['US International', 'layout 00020409', 'Le café “déjà” vu, it’s über.', [`type Le caf'e " d'ej\`a"  vu, it' s "uber.`]],
  ['Polish', 'layout 00000415', 'Zażółć gęślą jaźń.', ['type Za', 'press altgr+z altgr+o altgr+l altgr+c', 'type  g', 'press altgr+e altgr+s', 'type l', 'press altgr+a', 'type  ja', 'press altgr+x altgr+n', 'type .']],
  ['Vietnamese Telex', `tip ${tips.telex}`, vietnamese, ['native', telex]],
  ['Pinyin', `tip ${tips.pinyin}`, '你好世界。我们学习。', ['native', 'type nihao', 'peek', 'type  shijie .women xuexi .']],
  ['Korean', `tip ${tips.korean}`, '안녕하세요 한국어 책 가방.', ['native', 'type dkssudgktpdy gksrnrdj cor rkqkd.']],
  ['Japanese', `tip ${tips.japanese}`, '日本語を勉強します。', ['native', 'type nihongowo', 'peek', 'type  ', 'press enter', 'type benkyousimasu.', 'type  ', 'press enter']],
];
const show = (s) => `\n   page  ${s.start}\n   marks ${s.marks}\n   log ${s.log.join(' ')}`;
const judge = (s, text, note) => {
  const want = [...text].length;
  if (s.right !== want || s.wrong) throw new Error(`${s.right} right, ${s.fixed} fixed, ${s.wrong} wrong of ${want}\n   ${note}`);
  return note;
};

for (const [name, method, text, moves] of process.env.ONLY ? [] : cases)
  await step(name, async () => {
    await openBook(page, name, text);
    let set = await key(method);
    await wait(1200);
    // Windows 10 downloads the Japanese input method when the language is added.
    for (let i = 0; name === 'Japanese' && process.env.VM && i < 12; i++) {
      if (/-> open=1/.test(await key('native'))) break;
      await wait(8000); await key('layout 00000409'); set = await key(method); await wait(1000);
    }
    let note = `${set}; ${await key('active')}; ${await key('window')}`;
    for (const move of moves) {
      if (move !== 'peek') { const said = await key(move); if (said !== 'ok') note += ` [${move}: ${said}]`; continue; }
      await wait(500);
      shot(`${name}-composing`);
      const s = await state(page);
      note += ` PEEK ${s.marks.slice(0, 40)} rest=${s.rest}`;
    }
    await wait(800);
    shot(name);
    const s = await state(page);
    await key('layout 00000409');
    await leave(page);
    return judge(s, text, note + show(s));
  });

// The same keys in Notepad and in the app's search box, to tell Pagewright's doing from Windows'.
for (const [name, method, , moves] of (process.env.ONLY ? [] : cases).filter(([n]) => /Telex|Korean|Japanese/.test(n))) {
  await step(`${name} in Notepad`, async () => {
    spawn('notepad.exe', { detached: true, stdio: 'ignore' }).unref();
    await wait(2500);
    const set = await key(method); await wait(1000);
    let note = `${set} ${await key('window')}`;
    for (const move of moves) if (move !== 'peek') { const said = await key(move); if (said !== 'ok') note += ` [${said}]`; }
    await wait(500); shot(`notepad ${name}`);
    note += ` TEXT ${await key('text')}`;
    await key('layout 00000409');
    ps('Get-Process notepad -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0');
    return note;
  });
  await step(`${name} in the search box`, async () => {
    await front(); await page.keyboard.press('Control+1'); await page.keyboard.press('Control+f'); await wait(400);
    const set = await key(method); await wait(1000);
    for (const move of moves) if (move !== 'peek') await key(move);
    await wait(500);
    const value = await page.evaluate(() => document.activeElement?.value);
    await key('layout 00000409'); await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
    return `${set} TEXT ${value}`;
  });
}

// Vietnamese programs that don't use Windows' input methods: they take back the letter and type another.
const about = (name) => ps(`Add-Type 'using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices; public class W { delegate bool P(IntPtr h, IntPtr l); [DllImport("user32")] static extern bool EnumWindows(P p, IntPtr l); [DllImport("user32")] static extern bool EnumChildWindows(IntPtr h, P p, IntPtr l); [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); [DllImport("user32", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n); [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h); public static string All(uint id) { var o = new List<string>(); P one = null; one = (h, l) => { uint q; GetWindowThreadProcessId(h, out q); if (q == id) { var s = new StringBuilder(200); GetWindowText(h, s, 200); o.Add(h + (IsWindowVisible(h) ? "+" : "-") + s); if (l == IntPtr.Zero) EnumChildWindows(h, (c, m) => one(c, (IntPtr)1), IntPtr.Zero); } return true; }; EnumWindows(one, IntPtr.Zero); return string.Join(" | ", o); } }'; Get-Process ${name} -ErrorAction SilentlyContinue | ForEach-Object { $_.Id; [W]::All($_.Id) }; Get-ChildItem HKCU:\\Software -Recurse -Depth 2 -ErrorAction SilentlyContinue | Where-Object Name -match 'unikey|openkey' | Out-String -Width 300`);
for (const [name, exe] of [['UniKey', process.env.UNIKEY], ['OpenKey', process.env.OPENKEY]]) {
  if (!exe || !existsSync(exe)) { console.log(`no ${name}`, exe); continue; }
  const process_ = exe.split('\\').pop().replace(/\.exe$/i, '');
  spawn(exe, { detached: true, stdio: 'ignore' }).unref();
  await wait(4000); shot(`${name} started`);
  try { console.log(name, about(process_)); } catch (e) { console.log(name, String(e).slice(0, 600)); }
  const ways = [['typed', () => key(telex)], ['after Ctrl+Shift', async () => { await key('press ctrl+shift'); await wait(500); await key(telex); }]];
  if (process.env.VM) ways.push(['plugged in', () => plugged(telex.slice(5))], ['plugged in after Ctrl+Shift', async () => { await key('press ctrl+shift'); await wait(500); await plugged(telex.slice(5)); }]);
  for (const [way, send] of ways) {
    await step(`${name} search box, ${way}`, async () => {
      await front(); await page.keyboard.press('Control+1'); await page.keyboard.press('Control+f'); await wait(400);
      await send(); await wait(800); shot(`${name} search ${way}`);
      const value = await page.evaluate(() => document.activeElement?.value);
      await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
      return value;
    });
  }
  await step(`${name} on a page`, async () => {
    await front(); await openBook(page, `${name} page`, vietnamese);
    await page.evaluate(() => {
      window.seen = []; const field = document.activeElement; const t0 = performance.now();
      for (const type of ['keydown', 'beforeinput', 'compositionstart', 'compositionend'])
        field.addEventListener(type, (e) => window.seen.push(`${Math.round(performance.now() - t0)}/${Math.round(e.timeStamp - t0)} ${type[0]} ${e.key ?? e.inputType} ${e.data ?? ''}`), true);
    });
    await (process.env.VM ? plugged(telex.slice(5)) : key(telex)); await wait(800); shot(`${name} page`);
    console.log('SEEN', (await page.evaluate(() => window.seen)).join(' ; '));
    const s = await state(page);
    await leave(page);
    return judge(s, vietnamese, show(s));
  });
  ps(`Get-Process ${process_} -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0`);
}
for (const tap of ['shift+alt', 'alt', 'f10'])
  await step(`typing goes on after ${tap}`, async () => {
    const text = 'The cat sat.';
    await key('press esc esc'); await openBook(page, `After ${tap.replace('+', ' ')}`, text);
    await key('type The '); await key(`press ${tap}`); await wait(1500);
    shot(`after-${tap}`);
    const frozen = await within(3000, 'the page', state(page)).then(() => 'answers', () => 'FROZEN');
    await key('type cat sat.'); await wait(800);
    const s = await within(5000, 'the page after more keys', state(page));
    const note = `${frozen} after the tap ${show(s)}`;
    await leave(page);
    if (frozen === 'FROZEN') throw new Error(note);
    return judge(s, text, note);
  });
await within(3000, 'closing', browser.close()).catch(() => {});
stopKeys();
console.log(`${results.filter(Boolean).length} passed, ${results.filter((r) => !r).length} failed`);
process.exit(0);
