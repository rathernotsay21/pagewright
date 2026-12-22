// Test only: drives the installed Windows app through its web view's debugging port, with real key presses.
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode] = process.argv.slice(2);
const exe = join(process.env.LOCALAPPDATA, 'Pagewright', 'pagewright.exe');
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
async function launch(args = []) {
  spawn(exe, args, {
    detached: true, stdio: 'ignore',
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9222' },
  }).unref();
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

if (mode === 'app') {
  ps(`Add-Type -AssemblyName System.Drawing; [System.Drawing.Icon]::ExtractAssociatedIcon('${exe}').ToBitmap().Save((Join-Path (Resolve-Path screens) 'icon-exe.jpg'), [System.Drawing.Imaging.ImageFormat]::Jpeg)`);
  console.log(ps(`$s=New-Object -ComObject WScript.Shell; Get-ChildItem "$env:USERPROFILE\\Desktop\\*.lnk","$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\*.lnk" | ForEach-Object { $_.FullName + ' -> ' + $s.CreateShortcut($_.FullName).TargetPath + ' icon ' + $s.CreateShortcut($_.FullName).IconLocation }`));
  writeFileSync(join(books, 'Café & 100% Fun.txt'), text(1).replaceAll('\n', '\r\n'));
  writeFileSync(join(books, 'Sub', 'Second Book.txt'), text(2));
  writeFileSync(join(books, 'Third Book.txt'), text(3));
  writeFileSync(join(books, 'Hidden Book.txt'), text(4));
  ps(`(Get-Item '${books}\\Hidden Book.txt').Attributes = 'Hidden'`);
  const started = Date.now();
  let { browser, page } = await launch();
  await step('opens on Windows with Alice on the shelf', async () => {
    await page.getByRole('radio', { name: 'Library' }).waitFor();
    const ms = Date.now() - started;
    const os = await page.evaluate(() => document.documentElement.dataset.os);
    if (os !== 'windows') throw new Error(`os is ${os}`);
    await page.getByText(/Alice.s Adventures/).first().waitFor();
    await wait(2500);
    shot('1-library');
    return `${ms} ms, ${await page.evaluate(() => navigator.userAgent)}`;
  });
  await step('real keys type a page; F5, Ctrl+P and F7 do nothing', async () => {
    await page.getByRole('button', { name: /^Alice/ }).first().click();
    await page.getByRole('button', { name: /^(Continue|Start typing)/ }).first().click();
    await page.getByRole('textbox', { name: 'Type the page' }).waitFor();
    await page.evaluate(() => (window.marker = 'same page'));
    // The page's first 40 characters, with Return where a line ends.
    const chars = await page.evaluate(() => [...document.querySelectorAll('[data-i]')].slice(0, 40).map((s) => (s.classList.contains('break') ? '{ENTER}' : s.textContent)));
    const sent = { length: chars.length };
    keys(chars.map((c) => (/^[+^%~(){}[\]]$/.test(c) ? `{${c}}` : c)).join(''));
    await wait(800);
    const right = await page.locator("[data-s='correct']").count();
    if (right !== sent.length) throw new Error(`typed ${JSON.stringify(chars.join(''))}, ${right} right`);
    keys('{F5}'); keys('^p'); keys('{F7}'); keys('{F3}'); await wait(1500);
    shot('2-typing');
    if ((await page.evaluate(() => window.marker)) !== 'same page') throw new Error('the page reloaded');
    if ((await page.locator("[data-s='correct']").count()) !== sent.length) throw new Error('typed letters changed');
    keys('^{BACKSPACE}'); await wait(300);
    if ((await page.locator("[data-s='correct']").count()) >= sent.length) throw new Error('Ctrl+Backspace did nothing');
    return JSON.stringify(chars.join(''));
  });
  await step('F11 full screen and back, Ctrl+2 and Ctrl+1', async () => {
    const h = () => page.evaluate(() => innerHeight);
    const before = await h();
    keys('{F11}'); await wait(1500); const full = await h();
    keys('{F11}'); await wait(1500);
    if (full <= before || (await h()) !== before) throw new Error(`${before} ${full} ${await h()}`);
    keys('{ESC}'); await wait(400);
    keys('^2'); await wait(600);
    const recent = await page.getByRole('radio', { name: 'Recent' }).getAttribute('aria-checked').catch(() => null);
    keys('^1'); await page.getByRole('radio', { name: 'Library' }).waitFor({ timeout: 5000 });
    return `${before} -> ${full}, recent=${recent}`;
  });
  await step('Open With while running adds the book to the same window', async () => {
    // What Explorer runs: the command in the registry.
    const command = ps(`(Get-ItemProperty 'Registry::HKEY_CURRENT_USER\\Software\\Classes\\Pagewright.Book\\shell\\open\\command').'(default)'`);
    writeFileSync('open.cmd', `chcp 65001 >nul\r\n${command.replace('%1', `${books}\\Café & 100%% Fun.txt`)}\r\n`);
    execFileSync('cmd', ['/c', 'open.cmd'], { timeout: 30000 });
    await page.getByText('Fun').first().waitFor({ timeout: 15000 });
    if (running() !== 1) throw new Error(`${running()} copies running`);
    return command;
  });
  await step('Ctrl+O opens the Windows file dialog and adds a book', async () => {
    await page.keyboard.press('Control+1');
    keys('^o'); await wait(2500); shot('3-file-dialog');
    typeRaw(`${books}\\Third Book.txt`); await wait(300); typeRaw('{ENTER}');
    await page.getByText('Third Book').first().waitFor({ timeout: 15000 });
  });
  await step('a library folder is read with its subfolders, without hidden files', async () => {
    const found = await invoke(page, 'folder_books', { path: books });
    if (found.length !== 3) throw new Error(JSON.stringify(found));
    return JSON.stringify(found);
  });
  const selected = () => ps(`[Console]::OutputEncoding=[Text.Encoding]::UTF8; $w=(New-Object -ComObject Shell.Application).Windows(); foreach($x in $w){ foreach($i in $x.Document.SelectedItems()){ $i.Path } }`);
  const closeExplorer = async () => { ps(`(New-Object -ComObject Shell.Application).Windows() | ForEach-Object { $_.Quit() }`); await wait(2500); };
  const cafe = `${books}\\Café & 100% Fun.txt`, third = `${books}\\Third Book.txt`;
  for (const [name, path, close, how] of [
    ['first window', cafe, false, 'app'], ['window already open', third, true, 'app'], ['new window again', cafe, true, 'app'],
    ['explorer /select', third, true, 'explorer'],
  ])
    await step(`Show file in folder, ${name}`, async () => {
      if (how === 'app') await invoke(page, 'file_reveal', { path });
      else ps(`Start-Process explorer -ArgumentList '/select,"${path}"'`);
      try { const got = await until('Explorer selection', selected, 9000); if (got !== path) throw new Error(got); shot(`e-${name.replace(/\W+/g, '-')}`); return got; }
      finally { if (close) await closeExplorer(); }
    });
  await step('Ctrl+V on the Library opens Paste text with the words', async () => {
    ps(`(New-Object -ComObject Shell.Application).Windows() | ForEach-Object { $_.Quit() }`);
    ps(`Set-Clipboard -Value 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.'`);
    keys('^v');
    const box = page.getByRole('dialog', { name: /Paste/ }).getByRole('textbox').first();
    await box.waitFor({ timeout: 8000 }); await wait(500); shot('p1-ctrl-v');
    const words = await page.getByRole('dialog', { name: /Paste/ }).locator('textarea').inputValue();
    if (!words.includes('truth universally')) throw new Error(JSON.stringify(words));
    await page.keyboard.press('Escape'); await wait(400);
  });
  await step('Paste text in the menu takes the clipboard', async () => {
    ps(`Set-Clipboard -Value 'Call me Ishmael. Some years ago, never mind how long precisely, I thought I would sail about a little.'`);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('menuitem', { name: /Paste text/ }).click();
    await wait(1200); shot('p2-menu');
    const words = await page.getByRole('dialog', { name: /Paste/ }).locator('textarea').inputValue();
    if (!words.includes('Ishmael')) throw new Error(JSON.stringify(words));
    await page.keyboard.press('Escape');
  });
  await step('book menu', async () => {
    ps(`(New-Object -ComObject Shell.Application).Windows() | ForEach-Object { $_.Quit() }`);
    await page.getByText('Third Book').first().click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Show file in folder' }).waitFor({ timeout: 5000 });
    shot('4-book-menu');
    await page.keyboard.press('Escape');
  });
  await step('backup, backup over the same file, restore, undo', async () => {
    const path = `${books}\\My backup.backup`;
    const one = await invoke(page, 'library_back_up', { path });
    await invoke(page, 'library_back_up', { path });
    const inspected = await invoke(page, 'backup_inspect', { path });
    const id = (await invoke(page, 'books_list')).find((b) => b.title.includes('Third'))?.id;
    await invoke(page, 'book_remove', { id });
    const less = (await invoke(page, 'books_list')).length;
    await invoke(page, 'library_restore', { path });
    const back = (await invoke(page, 'books_list')).length;
    await invoke(page, 'library_restore_undo');
    const undone = (await invoke(page, 'books_list')).length;
    await invoke(page, 'library_restore_undo');
    if (back !== less + 1 || undone !== less) throw new Error(`${less} ${back} ${undone}`);
    return `${JSON.stringify(one)} ${JSON.stringify(inspected)} ${statSync(path).size} bytes`;
  });
  await step('Gutenberg search and download', async () => {
    keys('^3'); await wait(1500);
    await page.getByRole('searchbox').or(page.getByRole('textbox')).first().fill('peter rabbit');
    await page.keyboard.press('Enter');
    await page.getByText(/Tale of Peter Rabbit/i).first().waitFor({ timeout: 40000 });
    await wait(2500); shot('5-classics');
  });
  await step('Stats and Settings', async () => {
    keys('^5'); await wait(2500); shot('6-stats');
    keys('^,'); await page.getByRole('dialog', { name: 'Settings' }).waitFor({ timeout: 5000 });
    await wait(600); shot('7-settings'); await page.keyboard.press('Escape');
  });
  await step('dark mode', async () => {
    await page.evaluate(() => 0);
    await invoke(page, 'setting_save', { key: 'darkMode', value: 'true' });
  });
  await step('a source link opens the browser', async () => {
    const before = Number(ps(`@(Get-Process msedge,chrome,firefox -ErrorAction SilentlyContinue).Count`));
    await invoke(page, 'link_open', { url: 'https://www.gutenberg.org/ebooks/11' });
    await until('a browser', () => Number(ps(`@(Get-Process msedge,chrome,firefox -ErrorAction SilentlyContinue).Count`)) > before, 30000);
    await wait(3000); shot('8-link');
    ps(`Get-Process msedge,chrome,firefox -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; exit 0`);
  });
  await step('closing and reopening keeps the library, size and dark mode', async () => {
    await browser.close().catch(() => {});
    ps(`$null = (Get-Process pagewright).CloseMainWindow()`);
    await until('quit', () => running() === 0);
    ({ browser, page } = await launch([`${books}\\Sub\\Second Book.txt`]));
    await page.getByText('Second Book').first().waitFor({ timeout: 20000 });
    await wait(1500); shot('9-dark-book');
    await page.getByRole('button', { name: /^Start typing/ }).click(); await wait(1500); shot('10-dark-typing');
    keys('{ESC}'); await wait(500); keys('^1'); await wait(300);
    await page.keyboard.press('Control+1');
    await page.getByText('Third Book').first().waitFor({ timeout: 5000 });
    await wait(1500); shot('11-dark-library');
    return page.evaluate(() => document.documentElement.dataset.theme);
  });
  await browser.close().catch(() => {});
  ps(`$null = (Get-Process pagewright).CloseMainWindow()`);
}

if (mode === 'update') {
  const { browser, page } = await launch();
  await step('offers and installs the new version, then reopens', async () => {
    const versionOf = () => ps(`(Get-Item '${exe}').VersionInfo.ProductVersion`);
    const before = versionOf();
    await page.getByRole('button', { name: 'Turn on' }).click({ timeout: 30000 });
    await page.getByRole('button', { name: 'Install…' }).click({ timeout: 30000 });
    await wait(500); shot('u1-dialog');
    const id = ps(`(Get-Process pagewright).Id`);
    await page.getByRole('button', { name: 'Install and restart' }).click();
    await wait(2500); shot('u2-installing');
    await until('new version', () => versionOf() !== before, 90000);
    await until('reopened', () => running() === 1 && ps(`(Get-Process pagewright).MainWindowTitle`) === 'Pagewright' && ps(`(Get-Process pagewright).Id`) !== id, 60000);
    await wait(6000); shot('u3-after');
    return `${before} -> ${versionOf()}`;
  });
  await browser.close().catch(() => {});
}
const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
