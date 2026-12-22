// Test only: walks the app with Narrator on and reads back what it said (Narrator+Ctrl+X copies it).
import { spawn } from 'node:child_process';
import { front, key, launch, openBook, ps, results, shot, step, stopKeys, wait, within } from './lib.mjs';

for (const [path, name] of [['QuickStart', 'SkipQuickStart'], ['NoRoam', 'WinEnterLaunchEnabled']])
  ps(`New-Item 'HKCU:\\Software\\Microsoft\\Narrator\\${path}' -Force | Out-Null; Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Narrator\\${path}' ${name} 1 -Type DWord`);
const { browser, page } = await launch();
await page.getByRole('radio', { name: 'Library' }).waitFor();
await wait(2000);
spawn('C:\\Windows\\System32\\Narrator.exe', { detached: true, stdio: 'ignore' }).unref();
await wait(9000);
shot('narrator-start');
console.log('windows', ps(`Get-Process | Where-Object MainWindowTitle | ForEach-Object { $_.ProcessName + ': ' + $_.MainWindowTitle }`).replaceAll('\r\n', ' | '));
ps(`Get-Process | Where-Object { $_.MainWindowTitle -match 'Narrator' -and $_.ProcessName -notmatch 'pagewright' } | ForEach-Object { (New-Object -ComObject WScript.Shell).AppActivate($_.Id) } | Out-Null; exit 0`);
await front();

const focused = () => page.evaluate(() => {
  const e = document.activeElement;
  return e ? `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 70)}"` : '';
});
async function heard() {
  ps(`Set-Clipboard -Value '-'`);
  await key('press insert+ctrl+x');
  await wait(700);
  return ps(`Get-Clipboard -Raw`).replace(/\s+/g, ' ').trim();
}
async function press(combo, ms = 1300) {
  await key(`press ${combo}`);
  await wait(ms);
  const said = await heard();
  console.log(`   ${combo.padEnd(12)} focus ${await focused()}\n${' '.repeat(16)}SAID ${said}`);
  return said;
}
const walk = async (combo, times) => { for (let i = 0; i < times; i++) await press(combo); };

await step('Narrator speaks', async () => {
  const said = await press('tab');
  if (!said || said === '-') throw new Error('nothing copied');
});
await step('Library with Tab', async () => { await walk('tab', 9); shot('narrator-library'); });
await step('Library in scan mode, by heading and by item', async () => {
  await press('caps+space'); await walk('h', 3); await walk('down', 8); await press('caps+space');
});
await step('book page', async () => {
  await openBook(page, 'Narrator', 'The quick brown fox jumps over the lazy dog.');
  console.log('   on the typing page:', await heard());
  shot('narrator-typing');
});
await step('typing with Narrator on', async () => {
  for (const c of ['T', 'h', 'e', 'space', 'x', 'back', 'q', 'u']) await press(c === 'T' ? 'shift+t' : c, 700);
  console.log('   marks', await page.evaluate(() => [...document.querySelectorAll('[data-i]')].slice(0, 12).map((c) => c.dataset.s).join(' ')));
});
await step('pause card', async () => { await press('esc'); await walk('tab', 5); shot('narrator-pause'); });
await step('finish a page: results card', async () => {
  await page.keyboard.press('Control+1'); await wait(800);
  await openBook(page, 'Short', 'Cat.');
  const all = await page.evaluate(() => [...document.querySelectorAll('[data-i]')].map((c) => (c.classList.contains('break') ? '\n' : c.textContent)).join(''));
  for (const part of all.split(/(\n)/)) if (part) await key(part === '\n' ? 'press enter' : `type ${part}`);
  await wait(2500); console.log('   on finishing:', await heard()); shot('narrator-results');
  await walk('tab', 4);
});
await step('Settings', async () => {
  await page.keyboard.press('Escape'); await page.keyboard.press('Control+1'); await wait(500); await front();
  await press('ctrl+,', 2500); await walk('tab', 8); shot('narrator-settings'); await press('esc');
});
await step('Classics search', async () => {
  await press('ctrl+3', 2500); await press('ctrl+f'); await key('type peter rabbit'); await press('enter', 7000); await walk('tab', 4); shot('narrator-classics');
});
await step('Stats', async () => { await press('ctrl+5', 2500); await walk('tab', 14); shot('narrator-stats'); });
await key('press insert+ctrl+win+n').catch(() => {});
ps(`Stop-Process -Name Narrator -Force -ErrorAction SilentlyContinue; exit 0`);
await within(3000, "closing", browser.close()).catch(() => {});
stopKeys();
console.log(`${results.filter(Boolean).length} passed, ${results.filter((r) => !r).length} failed`);
process.exit(0);
