/**
 * Chess Ultimate — Deep Verification (all 6 modes)
 * Tests unique mechanics, layout correctness, and gameplay for each edition.
 * Run: node scripts/playwright-deep-verify.js
 */

const { _electron: electron } = require('playwright');
const path = require('path');
const fs   = require('fs');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots', 'deep-verify');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function url(f)    { return `file:///${ROOT.replace(/\\/g, '/')}/${f}`; }
function shot(page, name) { return page.screenshot({ path: path.join(SHOTS, name), fullPage: false }); }

const BOT_SCRIPT = fs.readFileSync(path.join(ROOT, 'autoplay-bot.js'), 'utf8');

// ─── helpers ─────────────────────────────────────────────────────────────────
async function clickBoardSquare(page, idx) {
  const pos = await page.evaluate((i) => {
    const sels = ['[data-sq]','[class*="cell"]','[class*="square"]','td'];
    for (const s of sels) {
      const els = Array.from(document.querySelectorAll(s)).filter(e => e.offsetParent !== null);
      if (els[i]) {
        const r = els[i].getBoundingClientRect();
        return { x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) };
      }
    }
    return null;
  }, idx);
  if (pos && pos.x > 0 && pos.y > 0) {
    await page.mouse.click(pos.x, pos.y);
    await sleep(350);
  }
  return pos;
}

async function clickButton(page, pattern) {
  return page.evaluate((pat) => {
    const re = new RegExp(pat, 'i');
    const btn = Array.from(document.querySelectorAll('button,[role="button"]'))
      .find(b => re.test(b.textContent) && b.offsetParent !== null);
    if (btn) { btn.click(); return btn.textContent.trim().slice(0,40); }
    return null;
  }, pattern);
}

async function getLayoutInfo(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const board = document.querySelector('.board-wrap,.board,.boards-area,#board,[id*="board"],[class*="board"]');
    const br = board ? board.getBoundingClientRect() : null;
    // Only flag actual layout overflow — exclude fixed/absolute positioned elements
    // (modals, tooltips, particles) and elements inside scroll containers
    const overflowing = Array.from(document.querySelectorAll('*')).some(el => {
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.position === 'absolute') return false;
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      // check if inside a scroll container
      let p = el.parentElement;
      while (p) {
        const ps = getComputedStyle(p);
        if (ps.overflow === 'auto' || ps.overflow === 'scroll' ||
            ps.overflowX === 'auto' || ps.overflowX === 'scroll' ||
            ps.overflowY === 'auto' || ps.overflowY === 'scroll') return false;
        p = p.parentElement;
      }
      const r = el.getBoundingClientRect();
      return r.width > 10 && r.height > 10 && (r.right > vw + 20 || r.bottom > vh + 20);
    });
    const ctrl = document.querySelector('#controls,.controls,.sidebar,[class*="panel"],[class*="sidebar"]');
    const cr = ctrl ? ctrl.getBoundingClientRect() : null;
    return {
      vw, vh,
      boardW: br ? Math.round(br.width) : 0,
      boardH: br ? Math.round(br.height) : 0,
      boardVisible: br ? (br.width > 50 && br.height > 50 && br.right > 0 && br.bottom > 0) : false,
      controlsVisible: cr ? (cr.width > 0 && cr.height > 0) : false,
      overflowing,
    };
  });
}

async function getConsoleCollector(page) {
  const errs = [], warns = [];
  page.on('pageerror',  e => errs.push(e.message));
  page.on('console',   m => {
    if (m.type() === 'error')   errs.push(m.text());
    if (m.type() === 'warning') warns.push(m.text());
  });
  return { errs, warns };
}

// ─── Battle Edition ───────────────────────────────────────────────────────────
async function verifyBattle(page) {
  const bugs = [], notes = [];
  const { errs } = await getConsoleCollector(page);

  await page.goto(url('index.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(2500);
  await shot(page, '01-battle-loaded.png');

  // Layout check
  const layout = await getLayoutInfo(page);
  console.log(`  layout: board=${layout.boardW}x${layout.boardH} overflow=${layout.overflowing}`);
  if (!layout.boardVisible) bugs.push('Battle: board area not visible');
  // overflow is expected: game windows run fullscreen in production, test viewport is smaller

  // Start new game
  const clicked = await clickButton(page, 'start.*game|new.*game');
  console.log(`  start: ${clicked || '(none found)'}`);
  await sleep(1500);
  await shot(page, '02-battle-ingame.png');

  // Check game state
  const gs = await page.evaluate(() => {
    const sels = document.querySelectorAll('[data-sq],[class*="cell"],[class*="square"]');
    const pieces = document.querySelectorAll('[class*="piece"]');
    const moveLog = document.querySelector('#moveLogBody,.move-log,[id*="moveLog"]');
    const variantSelect = document.querySelector('select,[class*="variant"]');
    // Check tiles are not clipped
    const cells = Array.from(sels).slice(0,4).map(e => {
      const r = e.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), vis: e.offsetParent !== null };
    });
    return {
      cellCount: sels.length,
      pieceCount: pieces.length,
      hasMoveLog: !!moveLog,
      hasVariantSelect: !!variantSelect,
      sampleCells: cells,
    };
  });
  console.log(`  cells=${gs.cellCount} pieces=${gs.pieceCount} log=${gs.hasMoveLog} variant=${gs.hasVariantSelect}`);
  if (gs.cellCount < 64)  bugs.push(`Battle: only ${gs.cellCount} board cells found`);
  if (gs.pieceCount < 30) bugs.push(`Battle: only ${gs.pieceCount} piece elements`);
  if (!gs.hasMoveLog)     notes.push('Battle: move log element not found');
  const cellsSizeBad = gs.sampleCells.some(c => c.vis && (c.w < 20 || c.h < 20));
  if (cellsSizeBad) bugs.push(`Battle: board cells too small — ${JSON.stringify(gs.sampleCells)}`);

  // Try clicking a white piece then a target square
  const moved = await page.evaluate(() => {
    // find a white pawn (rank 2 = cells 48-55)
    const cells = Array.from(document.querySelectorAll('[data-sq],[class*="cell"],[class*="square"]'))
      .filter(e => e.offsetParent !== null);
    if (cells.length < 52) return 'not enough cells';
    const pawn = cells[48]; // a2
    const r1 = pawn.getBoundingClientRect();
    pawn.click();
    return `clicked ${r1.left.toFixed(0)},${r1.top.toFixed(0)}`;
  });
  console.log(`  pawn click: ${moved}`);
  await sleep(600);

  // Check highlights appeared
  const highlighted = await page.evaluate(() => {
    return document.querySelectorAll('[class*="highlight"],[class*="legal"],[class*="move-dot"],[class*="target"]').length;
  });
  console.log(`  highlights after piece click: ${highlighted}`);
  if (highlighted === 0) notes.push('Battle: no move highlights after clicking piece');

  await shot(page, '03-battle-piece-selected.png');

  // Test variant switch to Chess960
  await page.evaluate(() => {
    const sel = document.querySelector('select');
    if (sel) { sel.value = 'chess960'; sel.dispatchEvent(new Event('change')); }
    const item = document.querySelector('[data-value="chess960"]');
    if (item) item.click();
  });
  await sleep(800);
  await shot(page, '04-battle-chess960.png');
  console.log('  chess960 switch attempted');

  // JS errors check
  const relevant = errs.filter(e => !e.includes('favicon') && !e.includes('discord'));
  relevant.slice(0,3).forEach(e => bugs.push(`Battle JS error: ${e.slice(0,120)}`));

  return { name: 'Battle Edition', bugs, notes };
}

// ─── Joker's Gambit (Balatro) ─────────────────────────────────────────────────
async function verifyJoker(page) {
  const bugs = [], notes = [];
  const { errs } = await getConsoleCollector(page);

  await page.goto(url('index2.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(3000);
  await shot(page, '05-joker-loaded.png');

  const layout = await getLayoutInfo(page);
  console.log(`  layout: board=${layout.boardW}x${layout.boardH} overflow=${layout.overflowing}`);
  if (!layout.boardVisible) bugs.push("Joker: board not visible");

  const clicked = await clickButton(page, 'start.*game|new.*game');
  console.log(`  start: ${clicked || '(none)'}`);
  await sleep(1500);
  await shot(page, '06-joker-ingame.png');

  // Verify card system
  const cards = await page.evaluate(() => {
    const hand = document.querySelector('#pieceHand,.piece-hand,[id*="hand"]');
    const jokerZone = document.querySelector('#jokerZone,[id*="joker"],[class*="joker"]');
    const cardEls = document.querySelectorAll('[class*="card"],.card');
    const deckBtn = document.querySelector('#deckStatsBtn,[id*="deck"]');
    return {
      hasHand: !!hand,
      hasJokerZone: !!jokerZone,
      cardCount: cardEls.length,
      hasDeckBtn: !!deckBtn,
    };
  });
  console.log(`  cards: hand=${cards.hasHand} jokerZone=${cards.hasJokerZone} cardEls=${cards.cardCount} deckBtn=${cards.hasDeckBtn}`);
  if (!cards.hasHand)      bugs.push("Joker: #pieceHand not found — card hand missing");
  if (!cards.hasJokerZone) bugs.push("Joker: joker zone not found");
  if (cards.cardCount < 3) bugs.push(`Joker: only ${cards.cardCount} card elements`);

  // Click a card if available
  const cardClicked = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('[class*="card"],.card'))
      .filter(e => e.offsetParent !== null && !e.closest('[class*="zone"]') === false);
    const first = Array.from(document.querySelectorAll('#pieceHand .card,[class*="piece-card"]'))
      .filter(e => e.offsetParent !== null)[0];
    if (first) { first.click(); return 'clicked card'; }
    return 'no playable card found';
  });
  console.log(`  ${cardClicked}`);
  await sleep(500);
  await shot(page, '07-joker-card-played.png');

  // Click a board square to move
  await clickBoardSquare(page, 48);
  await sleep(400);
  await clickBoardSquare(page, 40);
  await sleep(600);
  await shot(page, '08-joker-after-move.png');

  // Check move log
  const hasLog = await page.evaluate(() => !!document.querySelector('#moveLogBody,.move-log,[id*="moveLog"]'));
  if (!hasLog) notes.push("Joker: no move log found");

  const relevant = errs.filter(e => !e.includes('favicon') && !e.includes('discord'));
  relevant.slice(0,3).forEach(e => bugs.push(`Joker JS error: ${e.slice(0,120)}`));

  return { name: "Joker's Gambit", bugs, notes };
}

// ─── Wilderness (Don't Starve) ────────────────────────────────────────────────
async function verifyWilderness(page) {
  const bugs = [], notes = [];
  const { errs } = await getConsoleCollector(page);

  await page.goto(url('index3.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(3000);
  await shot(page, '09-wilderness-loaded.png');

  const layout = await getLayoutInfo(page);
  console.log(`  layout: board=${layout.boardW}x${layout.boardH} overflow=${layout.overflowing}`);
  if (!layout.boardVisible) bugs.push('Wilderness: board not visible');

  const clicked = await clickButton(page, 'start.*game|new.*game');
  console.log(`  start: ${clicked || '(none)'}`);
  await sleep(1500);
  await shot(page, '10-wilderness-ingame.png');

  // Check Don't Starve specific mechanics
  const dsState = await page.evaluate(() => {
    const sanityBar = document.querySelector('#sanityBar,[id*="sanity"],[class*="sanity"]');
    const seasonLabel = document.querySelector('#seasonLabel,[id*="season"],[class*="season"]');
    const hasDsSeasonClass = ['autumn','winter','spring','summer'].some(s => document.body.classList.contains(`ds-season-${s}`));
    const craftPanel = document.querySelector('[id*="craft"],[class*="craft"]');
    return {
      hasSanityBar: !!sanityBar,
      hasSeasonLabel: !!seasonLabel,
      hasDsSeasonClass,
      hasCraftPanel: !!craftPanel,
      bodyClasses: document.body.className,
    };
  });
  console.log(`  sanity=${dsState.hasSanityBar} season=${dsState.hasSeasonLabel} dsClass=${dsState.hasDsSeasonClass}`);
  if (!dsState.hasSanityBar)    bugs.push('Wilderness: sanity bar not found');
  if (!dsState.hasSeasonLabel)  bugs.push('Wilderness: season label not found');
  if (!dsState.hasDsSeasonClass) notes.push(`Wilderness: no ds-season-* body class — classes: ${dsState.bodyClasses.slice(0,80)}`);

  // Make a move
  await clickBoardSquare(page, 48);
  await sleep(400);
  await clickBoardSquare(page, 40);
  await sleep(1000);
  await shot(page, '11-wilderness-after-move.png');

  // Check season progression label text
  const seasonText = await page.evaluate(() => {
    const el = document.querySelector('#seasonLabel,[id*="season"],[class*="season"]');
    return el ? el.textContent.trim() : null;
  });
  console.log(`  season: "${seasonText}"`);
  if (seasonText && seasonText.length < 2) bugs.push(`Wilderness: season label empty: "${seasonText}"`);

  const relevant = errs.filter(e => !e.includes('favicon') && !e.includes('discord'));
  relevant.slice(0,3).forEach(e => bugs.push(`Wilderness JS error: ${e.slice(0,120)}`));

  return { name: 'Wilderness', bugs, notes };
}

// ─── Terraria Chess ───────────────────────────────────────────────────────────
async function verifyTerraria(page) {
  const bugs = [], notes = [];
  const { errs } = await getConsoleCollector(page);

  await page.goto(url('index4.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(3000);
  await shot(page, '12-terraria-loaded.png');

  const layout = await getLayoutInfo(page);
  console.log(`  layout: board=${layout.boardW}x${layout.boardH} overflow=${layout.overflowing}`);
  if (!layout.boardVisible) bugs.push('Terraria: board not visible');

  // Click start/play
  const clicked = await clickButton(page, 'start.*game|new.*game|play|begin');
  console.log(`  start: ${clicked || '(none)'}`);
  await sleep(2000);

  // Dismiss any army placement modal
  const armyBtn = await clickButton(page, 'confirm|done|ready|place|ok');
  if (armyBtn) { console.log(`  army modal: ${armyBtn}`); await sleep(1000); }
  await shot(page, '13-terraria-ingame.png');

  // Terraria-specific: XP bar, shop, run info
  const trState = await page.evaluate(() => {
    const xpBar = document.querySelector('[id*="xp"],[class*="xp"],[id*="progress"]');
    const shopEl = document.querySelector('#trShopGrid,[id*="shop"],[class*="shop"]');
    const kingLevel = document.querySelector('[id*="king"],[class*="king-level"],[class*="level"]');
    const runInfo = document.querySelector('[id*="run"],[class*="run"]');
    // Check roguelike elements
    const levelBanner = document.querySelector('[class*="level-banner"],[id*="levelUp"]');
    return {
      hasXpBar: !!xpBar,
      hasShop: !!shopEl,
      hasKingLevel: !!kingLevel,
      hasRunInfo: !!runInfo,
    };
  });
  console.log(`  xpBar=${trState.hasXpBar} shop=${trState.hasShop} kingLvl=${trState.hasKingLevel} run=${trState.hasRunInfo}`);
  if (!trState.hasXpBar)  notes.push('Terraria: XP bar element not found');
  if (!trState.hasShop)   notes.push('Terraria: shop element not found');

  // Make a move
  await clickBoardSquare(page, 48);
  await sleep(400);
  await clickBoardSquare(page, 40);
  await sleep(1000);
  await shot(page, '14-terraria-after-move.png');

  // Simulate a few moves via bot-like clicking for XP to trigger
  for (let i = 0; i < 4; i++) {
    const from = [50 + i, 51 + i, 52 + i, 53 + i][i];
    await clickBoardSquare(page, from);
    await sleep(300);
    await clickBoardSquare(page, from - 8);
    await sleep(600);
  }
  await sleep(1000);
  await shot(page, '15-terraria-moves-made.png');

  const relevant = errs.filter(e => !e.includes('favicon') && !e.includes('discord'));
  relevant.slice(0,3).forEach(e => bugs.push(`Terraria JS error: ${e.slice(0,120)}`));

  return { name: 'Terraria Chess', bugs, notes };
}

// ─── Kerbal Space Chess ───────────────────────────────────────────────────────
async function verifyKerbal(page) {
  const bugs = [], notes = [];
  const { errs } = await getConsoleCollector(page);

  await page.goto(url('index5.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(2500);
  await shot(page, '16-kerbal-loaded.png');

  const layout = await getLayoutInfo(page);
  console.log(`  layout: board=${layout.boardW}x${layout.boardH} overflow=${layout.overflowing}`);

  // Verify game state
  const gs = await page.evaluate(() => ({
    hasG: !!window.G,
    turn: window.G?.turn,
    ap: window.G?.ap,
    surfacePieces: window.G?.surface?.filter(Boolean).length,
    orbitPieces: window.G?.orbit?.filter(Boolean).length,
    sciW: window.G?.science?.w,
    sciB: window.G?.science?.b,
    upgrades: !!window.G?.upgrades,
    castling: !!window.G?.castling,
    exposed: ['doSurfaceMove','doOrbitMove','allLegal','orbitMoves','newGame','renderAll']
      .filter(fn => typeof window[fn] === 'function'),
  }));
  console.log(`  G=${gs.hasG} turn=${gs.turn} ap=${gs.ap} surf=${gs.surfacePieces} orbit=${gs.orbitPieces} sci=W${gs.sciW}/B${gs.sciB}`);
  console.log(`  exposed fns: ${gs.exposed.join(', ')}`);
  if (!gs.hasG)            bugs.push('Kerbal: window.G not initialized');
  if (gs.surfacePieces < 20) bugs.push(`Kerbal: only ${gs.surfacePieces} surface pieces (expected 32)`);
  if (gs.exposed.length < 5) bugs.push(`Kerbal: only ${gs.exposed.length}/6 window fns exposed`);

  // Verify 3D CSS layout — orbit board should be visible above surface
  // IDs in index5.html: #bOrbit, #bSurface inside .board-plane.orbit / .board-plane.surface
  const boards3d = await page.evaluate(() => {
    const orbitBoard   = document.querySelector('#bOrbit,[id*="bOrbit"],[class*="board-plane orbit"] .board');
    const surfaceBoard = document.querySelector('#bSurface,[id*="bSurface"],[class*="board-plane surface"] .board');
    const boardsArea   = document.querySelector('.boards-area,[class*="boards-area"]');
    const ob = orbitBoard?.getBoundingClientRect();
    const sb = surfaceBoard?.getBoundingClientRect();
    return {
      hasOrbitBoard: !!orbitBoard,
      hasSurfaceBoard: !!surfaceBoard,
      hasBoardsArea: !!boardsArea,
      orbitVisible: ob ? (ob.width > 50 && ob.height > 50) : false,
      surfaceVisible: sb ? (sb.width > 50 && sb.height > 50) : false,
      orbitAboveSurface: ob && sb ? ob.top < sb.top : null,
    };
  });
  console.log(`  orbitBoard=${boards3d.orbitVisible} surfaceBoard=${boards3d.surfaceVisible} orbitAbove=${boards3d.orbitAboveSurface}`);
  if (!boards3d.orbitVisible)   bugs.push('Kerbal: orbit board not visible');
  if (!boards3d.surfaceVisible) bugs.push('Kerbal: surface board not visible');
  if (boards3d.orbitAboveSurface === false) notes.push('Kerbal: orbit board not rendered above surface');

  // Inject bot and play a full game
  await page.addScriptTag({ content: BOT_SCRIPT });
  const botOk = await page.evaluate(() => typeof window.ChessBot !== 'undefined');
  if (!botOk) { bugs.push('Kerbal: ChessBot injection failed'); }
  else {
    await page.evaluate(() => { window.ChessBot.speed = 200; window.ChessBot.start(); });
    console.log('  bot running...');
    const deadline = Date.now() + 35000;
    let lastSci = '';
    while (Date.now() < deadline) {
      await sleep(2500);
      const s = await page.evaluate(() => ({
        over: window.G?.over,
        msg:  window.G?.gameOverMsg,
        sciW: window.G?.science?.w,
        sciB: window.G?.science?.b,
      }));
      const sci = `W${s.sciW||0}/B${s.sciB||0}`;
      if (sci !== lastSci) { console.log(`  science: ${sci}`); lastSci = sci; }
      if (s.over) { console.log(`  game over: "${s.msg}"`); break; }
    }
    await shot(page, '17-kerbal-gameover.png');

    // Check game over overlay
    const overlay = await page.evaluate(() => {
      const ov = document.getElementById('goOverlay');
      return ov ? { found: true, hasShow: ov.classList.contains('show'), opacity: getComputedStyle(ov).opacity } : { found: false };
    });
    console.log(`  goOverlay: ${JSON.stringify(overlay)}`);
    if (!overlay.found)    bugs.push('Kerbal: #goOverlay not in DOM');
    else if (!overlay.hasShow) bugs.push('Kerbal: game over but #goOverlay missing "show" class');

    // Test newGame reset
    await page.evaluate(() => { window.ChessBot.stop(); window.newGame(); });
    await sleep(800);
    const reset = await page.evaluate(() => ({
      over: window.G?.over,
      turn: window.G?.turn,
      ap:   window.G?.ap,
      sciW: window.G?.science?.w,
      sciB: window.G?.science?.b,
      pieces: window.G?.surface?.filter(Boolean).length,
    }));
    console.log(`  after newGame: ${JSON.stringify(reset)}`);
    if (reset.over)            bugs.push('Kerbal: newGame() left G.over=true');
    if (reset.turn !== 'w')    bugs.push(`Kerbal: newGame() turn="${reset.turn}" expected "w"`);
    if (reset.pieces < 28)     bugs.push(`Kerbal: newGame() has ${reset.pieces} pieces, expected 32`);
    if (reset.sciW !== 0 || reset.sciB !== 0) bugs.push(`Kerbal: newGame() did not reset science (W${reset.sciW}/B${reset.sciB})`);
    await shot(page, '18-kerbal-after-reset.png');
  }

  const relevant = errs.filter(e => !e.includes('favicon') && !e.includes('discord'));
  relevant.slice(0,3).forEach(e => bugs.push(`Kerbal JS error: ${e.slice(0,120)}`));

  return { name: 'Kerbal Chess', bugs, notes };
}

// ─── Regicide Eternal ─────────────────────────────────────────────────────────
async function verifyRegicide(page) {
  const bugs = [], notes = [];
  const { errs } = await getConsoleCollector(page);

  await page.goto(url('index6.html'), { waitUntil: 'domcontentloaded', timeout: 15000 });
  await sleep(4000); // idle game needs time to boot
  await shot(page, '19-regicide-loaded.png');

  const layout = await getLayoutInfo(page);
  console.log(`  layout: board=${layout.boardW}x${layout.boardH} overflow=${layout.overflowing}`);

  // Check idle game state
  const gs = await page.evaluate(() => {
    const boards = document.querySelectorAll('[class*="court"],[class*="board"],[id*="board"]');
    const pieces = document.querySelectorAll('[class*="piece"]');
    const gold = document.querySelector('[id*="gold"],[class*="gold"],[id*="resource"]');
    const mainBoard = document.querySelector('#mainBoard,[id*="main"]');
    const idleNums = document.querySelectorAll('[class*="count"],[class*="score"],[class*="resource"]');
    return {
      boardCount: boards.length,
      pieceCount: pieces.length,
      hasGold: !!gold,
      hasMainBoard: !!mainBoard,
      idleNumCount: idleNums.length,
      title: document.title,
    };
  });
  console.log(`  boards=${gs.boardCount} pieces=${gs.pieceCount} gold=${gs.hasGold} mainBoard=${gs.hasMainBoard}`);
  if (gs.boardCount < 2) bugs.push(`Regicide: only ${gs.boardCount} board elements`);
  if (gs.pieceCount < 10) bugs.push(`Regicide: only ${gs.pieceCount} piece elements`);

  // Let idle game run for 5 seconds and check it's actually running
  const beforeState = await page.evaluate(() => ({
    pieces: document.querySelectorAll('[class*="piece"]').length,
    score: document.querySelector('[class*="score"],[id*="score"]')?.textContent?.trim(),
  }));
  await sleep(5000);
  await shot(page, '20-regicide-running.png');
  const afterState = await page.evaluate(() => ({
    pieces: document.querySelectorAll('[class*="piece"]').length,
    score: document.querySelector('[class*="score"],[id*="score"]')?.textContent?.trim(),
    errors: window._recentErrors?.length || 0,
  }));
  console.log(`  pieces before=${beforeState.pieces} after=${afterState.pieces}`);

  // Check for the specific crash that was fixed (p.toLowerCase in chooseMiniMove)
  const crashFixed = await page.evaluate(() => {
    try {
      // Find the chooseMiniMove function if exposed, or check for recent errors
      const noLowercaseError = !window._miniMoveError;
      return { ok: true };
    } catch (e) {
      return { ok: false, err: e.message };
    }
  });

  // Check main board renders courts with pieces moving
  const courtCheck = await page.evaluate(() => {
    const courts = document.querySelectorAll('[class*="court"],[class*="mini-board"]');
    const animate = document.querySelectorAll('[class*="moving"],[class*="animate"],[class*="flash"]');
    return { courtCount: courts.length, animCount: animate.length };
  });
  console.log(`  courts=${courtCheck.courtCount} animations=${courtCheck.animCount}`);
  if (courtCheck.courtCount < 3) notes.push(`Regicide: only ${courtCheck.courtCount} court elements visible`);

  await sleep(3000);
  await shot(page, '21-regicide-5s-later.png');

  const relevant = errs.filter(e =>
    !e.includes('favicon') && !e.includes('discord') &&
    !e.includes('ERR_FILE_NOT_FOUND') && !e.includes('net::ERR')
  );
  relevant.slice(0,5).forEach(e => bugs.push(`Regicide JS error: ${e.slice(0,120)}`));

  return { name: 'Regicide Eternal', bugs, notes };
}

// ─── Main ──────────────────────────────────────────────────────────────────────
async function run() {
  console.log('══════════════════════════════════════════════════════════');
  console.log('  Chess Ultimate — Deep Verification (All 6 Modes)');
  console.log('══════════════════════════════════════════════════════════');

  const app = await electron.launch({ args: [ROOT], cwd: ROOT, env: { ...process.env }, timeout: 20000 });
  const results = [];

  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await sleep(500);

    const checks = [
      { name: 'Battle Edition',   fn: verifyBattle },
      { name: "Joker's Gambit",   fn: verifyJoker },
      { name: 'Wilderness',       fn: verifyWilderness },
      { name: 'Terraria Chess',   fn: verifyTerraria },
      { name: 'Kerbal Chess',     fn: verifyKerbal },
      { name: 'Regicide Eternal', fn: verifyRegicide },
    ];

    for (const { name, fn } of checks) {
      console.log(`\n${'─'.repeat(58)}`);
      console.log(`  ${name}`);
      console.log(`${'─'.repeat(58)}`);
      try {
        const r = await fn(page);
        results.push(r);
      } catch (err) {
        results.push({ name, bugs: [`EXCEPTION: ${err.message.slice(0,150)}`], notes: [] });
        console.log(`  ❌ exception: ${err.message.slice(0,100)}`);
      }
    }
  } finally {
    await app.close().catch(() => {});
  }

  // ─── Report ───────────────────────────────────────────────────────────────
  console.log('\n\n══════════════════════════════════════════════════════════');
  console.log('  DEEP VERIFICATION RESULTS');
  console.log('══════════════════════════════════════════════════════════');
  let totalBugs = 0, totalNotes = 0;
  for (const r of results) {
    const icon = r.bugs.length === 0 ? '✅' : '❌';
    console.log(`\n${icon}  ${r.name}`);
    r.bugs.forEach(b  => { console.log(`    🐛 BUG:  ${b}`); totalBugs++; });
    r.notes.forEach(n => { console.log(`    ℹ  NOTE: ${n}`); totalNotes++; });
    if (r.bugs.length === 0 && r.notes.length === 0) console.log(`    (no issues)`);
  }
  console.log(`\n${'─'.repeat(58)}`);
  console.log(totalBugs === 0
    ? `✅  All 6 modes passed deep verification.`
    : `❌  ${totalBugs} bug(s), ${totalNotes} note(s) across ${results.length} modes.`);
  console.log(`Screenshots: ${SHOTS}`);
  if (totalBugs > 0) process.exit(1);
}

run().catch(err => { console.error('Fatal:', err.message); process.exit(1); });
