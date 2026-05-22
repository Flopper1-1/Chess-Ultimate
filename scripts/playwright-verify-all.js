/**
 * Playwright visual verification — all 6 Chess Ultimate game modes.
 * Run: node scripts/playwright-verify-all.js
 */

const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots', 'all-modes');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function url(f) { return `file:///${ROOT.replace(/\\/g, '/')}/${f}`; }
function slug(name) { return name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase(); }

const MODES = [
  { file: 'index.html',  name: 'Battle Edition' },
  { file: 'index2.html', name: "Joker's Gambit" },
  { file: 'index3.html', name: 'Wilderness' },
  { file: 'index4.html', name: 'Terraria Chess' },
  { file: 'index5.html', name: 'Kerbal Chess' },
  { file: 'index6.html', name: 'Regicide Eternal' },
];

const BOT_SCRIPT = fs.readFileSync(path.join(ROOT, 'autoplay-bot.js'), 'utf8');

async function verifyMode(page, mode) {
  const { file, name } = mode;
  const bugs = [], notes = [];
  const pre = slug(name);

  console.log(`\n${'─'.repeat(54)}`);
  console.log(`  ${name}  (${file})`);
  console.log(`${'─'.repeat(54)}`);

  const pageErrors = [];
  const consoleErrors = [];
  const onPageError = e => pageErrors.push(e.message);
  const onConsole  = m => { if (m.type() === 'error') consoleErrors.push(m.text()); };
  page.on('pageerror', onPageError);
  page.on('console',   onConsole);

  try {
    await page.goto(url(file), { waitUntil: 'domcontentloaded', timeout: 15000 });

    // Wait for splash animations to finish (index2/3/4 have ~2.2s fade-out)
    await sleep(3500);

    await page.screenshot({ path: path.join(SHOTS, `${pre}-01-loaded.png`) });
    console.log(`📸 ${pre}-01-loaded.png`);

    // Basic DOM check
    const dom = await page.evaluate(() => {
      const title = document.title;
      const bg = getComputedStyle(document.body).backgroundColor;
      const cells   = document.querySelectorAll('[class*="cell"],[class*="sq"],[class*="square"]').length;
      const pieces  = document.querySelectorAll('[class*="piece"]').length;
      const boards  = document.querySelectorAll('[class*="board"],[id*="board"]').length;
      // Splash still visible?
      const splash  = document.querySelector('#introSplash,#splash,.splash');
      const splashVisible = splash ? getComputedStyle(splash).opacity !== '0' &&
                                     getComputedStyle(splash).display !== 'none' : false;
      return { title, bg, cells, pieces, boards, splashVisible };
    });
    console.log(`  title: "${dom.title}"`);
    console.log(`  cells=${dom.cells} pieces=${dom.pieces} boards=${dom.boards} splashVisible=${dom.splashVisible}`);
    // background may be on a child container or CSS var — only flag if page is truly blank
    if ((dom.bg === 'rgba(0, 0, 0, 0)' || dom.bg === '') && dom.cells === 0 && dom.boards === 0) bugs.push(`${name}: blank page — no background, no board elements`);

    // If splash still up, click to dismiss it
    if (dom.splashVisible) {
      await page.mouse.click(500, 400);
      await sleep(800);
      console.log(`  dismissed splash`);
    }

    // Try to reach the game board by clicking "any start/play button" or the body
    // but AVOID close/menu/back buttons
    const startClicked = await page.evaluate(() => {
      const dangerous = /close|quit|exit|back|menu|reset/i;
      const good = /new\s*game|start|play|begin|deal|mission|launch/i;
      // Try good buttons first
      const btns = Array.from(document.querySelectorAll('button,[role="button"],[class*="btn"]'));
      for (const b of btns) {
        const t = (b.textContent || b.title || b.id || '').trim();
        if (good.test(t) && !dangerous.test(t) && b.offsetParent !== null) {
          b.click(); return `clicked: "${t.slice(0,30)}"`;
        }
      }
      // Fall back to clicking the body center (advances splash/intro states)
      document.body.click(); return 'clicked body';
    });
    console.log(`  ${startClicked}`);
    await sleep(2000);

    await page.screenshot({ path: path.join(SHOTS, `${pre}-02-ingame.png`) });
    console.log(`📸 ${pre}-02-ingame.png`);

    // For Kerbal: inject bot and play full game
    if (file === 'index5.html') {
      await page.addScriptTag({ content: BOT_SCRIPT });
      const botOk = await page.evaluate(() => typeof window.ChessBot !== 'undefined');
      if (!botOk) { bugs.push(`${name}: ChessBot injection failed`); }
      else {
        await page.evaluate(() => { window.ChessBot.speed = 300; window.ChessBot.start(); });
        const deadline = Date.now() + 30000;
        while (Date.now() < deadline) {
          await sleep(2000);
          const over = await page.evaluate(() => window.G?.over);
          if (over) break;
        }
        const sci = await page.evaluate(() => ({ w: window.G?.science?.w, b: window.G?.science?.b, msg: window.G?.gameOverMsg }));
        console.log(`  game result: ${JSON.stringify(sci)}`);
        await page.screenshot({ path: path.join(SHOTS, `${pre}-03-gameover.png`) });
        console.log(`📸 ${pre}-03-gameover.png`);
      }
    }

    // For Battle Edition: check board loaded and click a piece
    if (file === 'index.html') {
      // Click "START NEW GAME" if present, else a board cell
      await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => /start.*game/i.test(b.textContent));
        if (btn) btn.click();
      });
      await sleep(1500);
      await page.screenshot({ path: path.join(SHOTS, `${pre}-03-game.png`) });
      console.log(`📸 ${pre}-03-game.png`);
    }

    // For index2/3/4: try clicking a square after splash clears
    if (['index2.html', 'index3.html', 'index4.html'].includes(file)) {
      // Click a few board squares
      const squares = await page.evaluate(() => {
        const sel = '[class*="cell"],[class*="sq"],[class*="square"],td';
        const els = Array.from(document.querySelectorAll(sel)).filter(e => e.offsetParent !== null);
        return els.slice(8, 14).map(e => {
          const r = e.getBoundingClientRect();
          return { x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) };
        }).filter(p => p.x > 50 && p.y > 50);
      });
      for (const sq of squares.slice(0, 3)) {
        await page.mouse.click(sq.x, sq.y);
        await sleep(300);
      }
      await sleep(600);
      await page.screenshot({ path: path.join(SHOTS, `${pre}-03-moves.png`) });
      console.log(`📸 ${pre}-03-moves.png`);
    }

    // For Regicide (index6): just screenshot — don't click anything
    if (file === 'index6.html') {
      await sleep(2000);
      await page.screenshot({ path: path.join(SHOTS, `${pre}-03-idle.png`) });
      console.log(`📸 ${pre}-03-idle.png`);
    }

    // Collect errors
    pageErrors.forEach(e => bugs.push(`${name} JS error: ${e.slice(0, 150)}`));
    consoleErrors
      .filter(e => !e.includes('favicon') && !e.includes('discord') && !e.includes('ERR_FILE_NOT_FOUND'))
      .slice(0, 3)
      .forEach(e => notes.push(`${name} console error: ${e.slice(0, 100)}`));

  } catch (err) {
    bugs.push(`${name} EXCEPTION: ${err.message.slice(0, 150)}`);
    console.log(`  ❌ exception: ${err.message.slice(0, 100)}`);
  } finally {
    page.off('pageerror', onPageError);
    page.off('console',   onConsole);
  }

  return { name, file, bugs, notes, ok: bugs.length === 0 };
}

async function run() {
  console.log('══════════════════════════════════════════════════════');
  console.log('  Chess Ultimate — All 6 Modes Visual Verification');
  console.log('══════════════════════════════════════════════════════');

  const app = await electron.launch({ args: [ROOT], cwd: ROOT, env: { ...process.env }, timeout: 20000 });

  const results = [];
  let page;

  try {
    page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await sleep(500);

    for (const mode of MODES) {
      // If page closed (Regicide crash etc), open a new one
      try {
        await page.evaluate(() => true);
      } catch (_) {
        page = await app.firstWindow().catch(() => null);
        if (!page) { results.push({ name: mode.name, file: mode.file, bugs: [`Window closed before ${mode.name}`], notes: [], ok: false }); continue; }
      }

      const result = await verifyMode(page, mode);
      results.push(result);
    }
  } finally {
    await app.close().catch(() => {});
  }

  // ── Report ────────────────────────────────────────────────────
  console.log('\n\n══════════════════════════════════════════════════════');
  console.log('  RESULTS');
  console.log('══════════════════════════════════════════════════════');
  for (const r of results) {
    const icon = r.ok ? '✅' : '❌';
    console.log(`${icon}  ${r.name.padEnd(22)} (${r.file})`);
    r.bugs.forEach(b  => console.log(`      BUG:  ${b}`));
    r.notes.forEach(n => console.log(`      NOTE: ${n}`));
  }
  const totalBugs = results.reduce((n, r) => n + r.bugs.length, 0);
  console.log(`\n${totalBugs === 0 ? '✅ All modes passed.' : `❌ ${totalBugs} bug(s) found.`}`);
  console.log(`Screenshots: ${SHOTS}`);
  if (totalBugs > 0) process.exit(1);
}

run().catch(err => { console.error('Fatal:', err.message); process.exit(1); });
