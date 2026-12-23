const { voiceOver } = require('@guidepup/guidepup');
const { execFileSync } = require('node:child_process');
const osa = (...l) => { try { return execFileSync('osascript', l.flatMap((x) => ['-e', x]), { encoding: 'utf8', timeout: 20000 }).trim(); } catch (e) { return 'ERR ' + String(e.stderr || e.message).trim(); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => { try { execFileSync('screencapture', ['-x', `/tmp/vo/${n}.png`]); } catch {} };
const said = () => osa('tell application "VoiceOver" to return content of last phrase');
const item = () => osa('tell application "VoiceOver" to return text under cursor of vo cursor');
const front = () => osa('tell application "System Events" to return name of first application process whose frontmost is true');
const key = (code, mods) => osa(`tell application "System Events" to key code ${code}${mods ? ` using {${mods}}` : ''}`);
const VO = 'control down, option down';
async function step(label, code, mods) {
  const r = key(code, mods); await wait(1300);
  console.log(`${label}: said=[${said()}] cursor=[${item()}]${r ? ' key=' + r : ''}`);
}
(async () => {
  try { await voiceOver.start(); console.log('VoiceOver started'); }
  catch (e) { console.log('START FAILED', e.message, e.cause?.message); }
  await wait(4000);
  console.log('running:', osa('tell application "System Events" to return (name of processes) contains "VoiceOver"'), 'front:', front());
  shot('0-started');
  osa('tell application "Finder" to activate', 'tell application "Finder" to open home'); await wait(3000);
  console.log('== Finder, front:', front(), 'said:', said());
  for (let i = 0; i < 5; i++) await step('VO+Right', 124, VO);
  shot('1-finder');
  osa('tell application "Pagewright" to activate'); await wait(3000);
  console.log('== Pagewright, front:', front(), 'said:', said());
  osa('tell application "System Events" to keystroke "1" using command down'); await wait(3000);
  console.log('Library opened, said:', said(), 'cursor:', item());
  shot('2-library');
  for (let i = 0; i < 12; i++) await step('Tab', 48);
  shot('3-tabbed');
  for (let i = 0; i < 6; i++) await step('VO+Right', 124, VO);
  await step('VO+Shift+Down (interact)', 125, VO + ', shift down');
  for (let i = 0; i < 25; i++) await step('VO+Right', 124, VO);
  shot('4-walked');
  try { await voiceOver.stop(); } catch (e) { console.log('stop', e.message); }
})();
