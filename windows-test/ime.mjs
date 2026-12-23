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

for (const [name, method, text, moves] of cases)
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
for (const [name, method, , moves] of cases.filter(([n]) => /Telex|Korean|Japanese/.test(n))) {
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

const unikey = process.env.UNIKEY;
if (unikey && existsSync(unikey)) {
  spawn(unikey, { detached: true, stdio: 'ignore' }).unref();
  await wait(3000);
  const dialog = ps(`(Get-Process UniKeyNT).MainWindowHandle`);
  console.log('UniKey window', dialog, await key(`front ${dialog}`), await key('window'), await key('press enter'));
  await wait(1000);
  const ways = [['45 ms', () => key(telex)], ['5 ms', async () => { await key('gap 5'); await key(telex); await key('gap 45'); }]];
  if (process.env.VM) ways.push(['a plugged-in keyboard', () => plugged(telex.slice(5))]);
  for (const [way, send] of ways) {
    await step(`UniKey in Notepad, ${way}`, async () => {
      spawn('notepad.exe', { detached: true, stdio: 'ignore' }).unref();
      await wait(2500); await send(); await wait(800);
      const text = await key('text');
      ps('Get-Process notepad -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0');
      return text;
    });
    await step(`UniKey, ${way}`, async () => {
      await front(); await openBook(page, `UniKey ${way}`, vietnamese);
      await send(); await wait(800); shot(`unikey ${way}`);
      const s = await state(page);
      await leave(page);
      return judge(s, vietnamese, show(s));
    });
  }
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
