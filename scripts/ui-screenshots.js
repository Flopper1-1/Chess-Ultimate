const { _electron: electron } = require('playwright');
const path = require('path');
const fs   = require('fs');
const ROOT  = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots', 'ui-check');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function fileUrl(f) { return `file:///${ROOT.replace(/\\/g,'/')}/${f}`; }

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: false });
  console.log('📸', name);
}

async function scrollToBoard(page) {
  await page.evaluate(() => {
    const sel = '.board-wrap,.board-area,.boards-area,#board,[class*="board-wrap"],[class*="board-area"]';
    const el = document.querySelector(sel);
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
  });
  await sleep(300);
}

async function run() {
  const app = await electron.launch({ args: [ROOT], cwd: ROOT, env: { ...process.env }, timeout: 20000 });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.setViewportSize({ width: 1280, height: 800 });

  // ── Battle Edition ──────────────────────────────────────────
  console.log('\n--- Battle Edition ---');
  await page.goto(fileUrl('index.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(2500);
  await shot(page, 'battle-01-menu.png');
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find(b => /start.*game|new.*game/i.test(b.textContent));
    if (b) b.click();
  });
  await sleep(2000);
  await scrollToBoard(page);
  await shot(page, 'battle-02-board.png');

  // ── Joker's Gambit ──────────────────────────────────────────
  console.log('\n--- Jokers Gambit ---');
  await page.goto(fileUrl('index2.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(2500);
  await shot(page, 'joker-01-menu.png');
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find(b => /start.*game|new.*game/i.test(b.textContent));
    if (b) b.click();
  });
  await sleep(2000);
  await scrollToBoard(page);
  await shot(page, 'joker-02-board.png');
  // scroll down to card hand
  await page.evaluate(() => {
    const hand = document.querySelector('#pieceHand,[id*="hand"],[class*="card-zone"]');
    if (hand) hand.scrollIntoView({ behavior: 'instant', block: 'center' });
  });
  await sleep(300);
  await shot(page, 'joker-03-cards.png');

  // ── Wilderness ──────────────────────────────────────────────
  console.log('\n--- Wilderness ---');
  await page.goto(fileUrl('index3.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(2500);
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find(b => /start.*game|new.*game/i.test(b.textContent));
    if (b) b.click();
  });
  await sleep(2000);
  await scrollToBoard(page);
  await shot(page, 'wilderness-board.png');

  // ── Terraria Chess ──────────────────────────────────────────
  console.log('\n--- Terraria Chess ---');
  await page.goto(fileUrl('index4.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(2500);
  await shot(page, 'terraria-01-menu.png');
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find(b => /start.*game|new.*game/i.test(b.textContent));
    if (b) b.click();
  });
  await sleep(1500);
  // Place Your Army modal — click Start Battle
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find(b => /start.*battle/i.test(b.textContent) && b.offsetParent);
    if (b) b.click();
  });
  await sleep(1500);
  await scrollToBoard(page);
  await shot(page, 'terraria-02-board.png');

  // ── Kerbal Space Chess ──────────────────────────────────────
  console.log('\n--- Kerbal Chess ---');
  await page.goto(fileUrl('index5.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(2500);
  await shot(page, 'kerbal-board.png');

  // ── Regicide Eternal ────────────────────────────────────────
  console.log('\n--- Regicide Eternal ---');
  await page.goto(fileUrl('index6.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(5000); // idle game needs more time
  await shot(page, 'regicide-board.png');

  await app.close();
  console.log('\nDone. Screenshots in:', SHOTS);
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
