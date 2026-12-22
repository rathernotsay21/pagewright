// Test only: drives the installed Windows app through its web view's debugging port, with real key presses.
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode] = process.argv.slice(2);
const pfn = 'Pagewright.PagewrightTyping_erm2w7xfkr54t';
const data = join(process.env.LOCALAPPDATA, 'Packages', pfn, 'LocalState');
const books = 'C:\\Test Books';
mkdirSync('screens', { recursive: true });
mkdirSync(join(books, 'Sub'), { recursive: true });
const results = [];
const ps = (script) =>
  execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', timeout: 60000 }).trim();
const keys = (text) =>
  ps(`$s = New-Object -ComObject WScript.Shell; $null = $s.AppActivate('Pagewright'); Start-Sleep -Milliseconds 300; Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${text.replaceAll("'", "''")}')`);
const typeRaw = (text) => ps(`Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${text.replaceAll("'", "''")}')`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, test, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    let got;
    try { got = await test(); } catch { got = undefined; }
    if (got) return got;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await wait(300);
  }
}
const shot = (name) =>
  ps(`Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $p=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($p).CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $p.Save((Join-Path (Resolve-Path screens) '${name}.jpg'), [System.Drawing.Imaging.ImageFormat]::Jpeg)`);
async function step(name, run) {
  try {
    const note = await run();
    results.push([true, name, note ?? '']);
    console.log(`PASS ${name} ${note ?? ''}`);
  } catch (error) {
    results.push([false, name, String(error).split('\n')[0]]);
    console.log(`FAIL ${name}: ${String(error).slice(0, 600)}`);
    try { shot(`fail-${results.length}`); } catch {}
  }
}
const running = () =>
  Number(ps(`@(Get-Process pagewright -ErrorAction SilentlyContinue).Count`));
// What Open With does: the shell's own open, with the kind the package registered.
const openFile = (path) => {
  writeFileSync('open.ps1', `param([string]$Path, [string]$ProgId)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Shell {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct Info { public int cbSize; public uint fMask; public IntPtr hwnd; public string lpVerb; public string lpFile; public string lpParameters; public string lpDirectory; public int nShow; public IntPtr hInstApp; public IntPtr lpIDList; public string lpClass; public IntPtr hkeyClass; public uint dwHotKey; public IntPtr hIcon; public IntPtr hProcess; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool ShellExecuteExW(ref Info info);
  public static int Open(string file, string cls) { var i = new Info(); i.cbSize = Marshal.SizeOf(typeof(Info)); i.fMask = 0x1; i.lpVerb = "open"; i.lpFile = file; i.lpClass = cls; i.nShow = 1; return ShellExecuteExW(ref i) ? 0 : Marshal.GetLastWin32Error(); }
}
'@
"open result " + [Shell]::Open($Path, $ProgId)`);
  const ext = path.slice(path.lastIndexOf('.'));
  const progId = ps(`(Get-Item 'Registry::HKEY_CURRENT_USER\\Software\\Classes\\${ext}\\OpenWithProgids').Property | Where-Object { $_ -like 'AppX*' -and (Get-ItemProperty "Registry::HKEY_CURRENT_USER\\Software\\Classes\\$_\\Application" -ErrorAction SilentlyContinue).AppUserModelID -like 'Pagewright*' }`);
  console.log('progid', progId, execFileSync('powershell', ['-NoProfile', '-STA', '-File', 'open.ps1', '-Path', path, '-ProgId', progId], { encoding: 'utf8', timeout: 60000 }).trim());
};
// Which package, if any, each process of a name runs as.
const identities = (names) => {
  writeFileSync('ident.ps1', `Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class Pkg {
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a, bool b, int c);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern int GetPackageFullName(IntPtr h, ref uint n, StringBuilder s);
  public static string Of(int pid) { var h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return "?"; uint n = 512; var s = new StringBuilder(512); int r = GetPackageFullName(h, ref n, s); return r == 0 ? s.ToString() : "none(" + r + ")"; }
}
'@
Get-Process ${names} -ErrorAction SilentlyContinue | ForEach-Object { $_.Name + '=' + [Pkg]::Of($_.Id) } | Sort-Object -Unique`);
  return ps(`& ./ident.ps1`).replaceAll('\r\n', ' ');
};
async function launch(open) {
  if (open) openFile(open); else ps(`Start-Process 'shell:AppsFolder\\${pfn}!Pagewright'`);
  let browser;
  try {
    browser = await until('debugging port', () => chromium.connectOverCDP('http://127.0.0.1:9222'), 40000);
  } catch (error) {
    shot('no-port');
    console.log(ps(`Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'pagewright|msedgewebview2' } | ForEach-Object { $_.CommandLine }`));
    throw error;
  }
  const page = await until('page', () => browser.contexts()[0]?.pages().find((p) => p.url().includes('tauri')));
  return { browser, page };
}
const invoke = (page, command, args = {}) =>
  page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a), [command, args]);
const text = (n) => `Chapter 1\n\nThe quick brown fox number ${n} jumps over the lazy dog. ` + 'It was a bright cold day in April. '.repeat(40);

{
  writeFileSync(join(books, 'Café & 100% Fun.txt'), text(1).replaceAll('\n', '\r\n'));
  writeFileSync(join(books, 'Sub', 'Second Book.txt'), text(2));
  writeFileSync(join(books, 'Third Book.txt'), text(3));
  let { browser, page } = await launch();
  await step('opens with Alice on the shelf', async () => {
    await page.getByText(/Alice.s Adventures/).first().waitFor();
    await wait(2500); shot('1-library');
    return identities('pagewright,msedgewebview2');
  });
  await step('knows it is a store copy: no update question, no switch', async () => {
    const info = await invoke(page, 'app_info');
    if (info.updatesItself !== false) throw new Error(JSON.stringify(info));
    if (await page.getByText('Get new versions?').count()) throw new Error('asks about updates');
    keys('^,'); const d = page.getByRole('dialog', { name: 'Settings' }); await d.waitFor({ timeout: 5000 });
    if (await d.getByRole('heading', { name: 'Updates' }).count()) throw new Error('has Updates');
    await wait(500); shot('2-settings'); await page.keyboard.press('Escape');
    return JSON.stringify(info);
  });
  await step('library is in the package folder, and Explorer finds it there', async () => {
    const files = await invoke(page, 'library_files');
    if (!existsSync(files.dataFile) || files.dataFile.toLowerCase() !== join(data, 'library.sqlite3').toLowerCase()) throw new Error(JSON.stringify(files));
    await invoke(page, 'file_reveal', { path: files.dataFile });
    await wait(4000); shot('3-data-folder');
    ps(`(New-Object -ComObject Shell.Application).Windows() | ForEach-Object { $_.Quit() }`);
    return files.dataFile;
  });
  await step('real keys type a page', async () => {
    keys('^1'); await wait(300);
    await page.getByRole('button', { name: /^Alice/ }).first().click();
    await page.getByRole('button', { name: /^(Continue|Start typing)/ }).first().click();
    await page.getByRole('textbox', { name: 'Type the page' }).waitFor();
    const chars = await page.evaluate(() => [...document.querySelectorAll('[data-i]')].slice(0, 40).map((s) => (s.classList.contains('break') ? '{ENTER}' : s.textContent)));
    keys(chars.map((c) => (/^[+^%~(){}[\]]$/.test(c) ? `{${c}}` : c)).join(''));
    await wait(800); shot('4-typing');
    const right = await page.locator("[data-s='correct']").count();
    if (right !== chars.length) throw new Error(`${right} of ${chars.length}`);
    await page.keyboard.press('Escape'); await wait(300); keys('^1'); await wait(500);
  });
  await step('Open With while running adds the book to the same window', async () => {
    openFile(`${books}\\Café & 100% Fun.txt`);
    await page.getByText('Fun').first().waitFor({ timeout: 15000 });
    if (running() !== 1) throw new Error(`${running()} copies`);
  });
  await step('Ctrl+O file dialog adds a book', async () => {
    await page.keyboard.press('Control+1');
    keys('^o'); await wait(2500);
    typeRaw(`${books}\\Third Book.txt`); await wait(300); typeRaw('{ENTER}');
    await page.getByText('Third Book').first().waitFor({ timeout: 15000 });
  });
  await step('a folder is read', async () => JSON.stringify(await invoke(page, 'folder_books', { path: books })));
  await step('backup, restore, undo', async () => {
    const path = `${books}\\My backup.backup`;
    await invoke(page, 'library_back_up', { path });
    if (!existsSync(path)) throw new Error('no backup file outside the package');
    const n = (await invoke(page, 'books_list')).length;
    await invoke(page, 'library_restore', { path });
    await invoke(page, 'library_restore_undo');
    return `${n} ${statSync(path).size}`;
  });
  await step('Gutenberg search', async () => {
    keys('^3'); await wait(1500);
    await page.getByRole('searchbox').or(page.getByRole('textbox')).first().fill('peter rabbit');
    await page.keyboard.press('Enter');
    await page.getByText(/Tale of Peter Rabbit/i).first().waitFor({ timeout: 40000 });
  });
  await step('a link opens the browser, outside the package', async () => {
    ps(`Get-Process msedge,chrome,firefox -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; exit 0`);
    await invoke(page, 'link_open', { url: 'https://www.gutenberg.org/ebooks/11' });
    await until('a browser', () => Number(ps(`@(Get-Process msedge,chrome,firefox -ErrorAction SilentlyContinue).Count`)) > 0, 30000);
    await wait(4000); shot('5-link');
    const who = identities('msedge,chrome,firefox,rundll32');
    ps(`Get-Process msedge,chrome,firefox -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; exit 0`);
    if (/pagewright/i.test(who)) throw new Error(who);
    return who;
  });
  await step('closed, then opened with a file: library kept', async () => {
    await browser.close().catch(() => {});
    ps(`$null = (Get-Process pagewright).CloseMainWindow()`);
    await until('quit', () => running() === 0);
    ({ browser, page } = await launch(`${books}\\Sub\\Second Book.txt`));
    await page.getByText('Second Book').first().waitFor({ timeout: 20000 });
    await page.keyboard.press('Control+1');
    await page.getByText('Third Book').first().waitFor({ timeout: 5000 });
  });
  await step('Start menu shows it', async () => {
    const found = ps(`Get-StartApps | Where-Object Name -like 'Pagewright*' | ForEach-Object { $_.Name + ' ' + $_.AppID }`);
    shot('6-taskbar'); return found;
  });
  await browser.close().catch(() => {});
  ps(`$null = (Get-Process pagewright).CloseMainWindow()`);
}
const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
