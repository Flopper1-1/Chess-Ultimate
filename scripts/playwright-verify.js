/**
 * Playwright visual verification for Kerbal Chess (index5.html)
 * Uses Playwright's _electron API to launch and drive the Electron app,
 * navigate directly to index5.html, inject the autoplay bot, play a game,
 * and save screenshots to ./screenshots/
 *
 * Run: node scripts/playwright-verify.js
 */

const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const SCREENSHOTS_DIR = path.join(ROOT, 'screenshots');
const BOT_SCRIPT = fs.readFileSync(path.join(ROOT, 'autoplay-bot.js'), 'utf8');

if (!fs.existsSync(SCREENSHOTS_DIR)) fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function shotPath(name) { return path.join(SCREENSHOTS_DIR, name); }

async function run() {
  console.log('── Launching Electron app via Playwright ──');

  const app = await electron.launch({
    args: [ROOT],
    cwd: ROOT,
    env: { ...process.env },
    timeout: 20000,
  });

  const BUGS = [];
  const FINDINGS = [];

  try {
    // Wait for any window to appear
    const launcherPage = await app.firstWindow();
    await launcherPage.waitForLoadState('domcontentloaded');
    console.log(`Launcher loaded: ${launcherPage.url()}`);

    // Capture console errors from all pages
    app.on('window', page => {
      page.on('console', msg => {
        if (msg.type() === 'error') BUGS.push(`Console error: ${msg.text()}`);
      });
      page.on('pageerror', err => BUGS.push(`Page error: ${err.message}`));
    });
    launcherPage.on('console', msg => {
      if (msg.type() === 'error') BUGS.push(`Launcher error: ${msg.text()}`);
    });

    await launcherPage.screenshot({ path: shotPath('01-launcher.png') });
    console.log('📸 01-launcher.png');

    // Navigate directly to index5.html in the launcher window
    // (avoids IPC dance through the launcher UI)
    console.log('Navigating to index5.html...');
    await launcherPage.goto(`file:///${ROOT.replace(/\\/g, '/')}/index5.html`);
    await launcherPage.waitForLoadState('domcontentloaded');
    await sleep(2000); // let game init + first render

    const page = launcherPage;

    await page.screenshot({ path: shotPath('02-game-loaded.png') });
    console.log('📸 02-game-loaded.png');

    // Verify game state
    const initState = await page.evaluate(() => {
      return {
        hasG: !!window.G,
        turn: window.G?.turn,
        ap: window.G?.ap,
        over: window.G?.over,
        whitePieces: window.G?.surface?.filter(p => p && p[0] === 'w').length,
        blackPieces: window.G?.surface?.filter(p => p && p[0] === 'b').length,
        exposedFns: ['doSurfaceMove','doOrbitMove','allLegal','legalMovesFrom','orbitMoves','newGame','renderAll']
          .filter(fn => typeof window[fn] === 'function'),
      };
    });
    console.log('Init state:', JSON.stringify(initState, null, 2));

    if (!initState.hasG) {
      BUGS.push('CRITICAL: window.G is null after page load — game did not initialize');
    }
    if (initState.exposedFns.length < 5) {
      BUGS.push(`Only ${initState.exposedFns.length}/7 window functions exposed: ${initState.exposedFns.join(', ')}`);
    }

    // Check board renders correctly
    const boardRender = await page.evaluate(() => {
      // Look for board cells / piece elements
      const allEls = document.querySelectorAll('*');
      let boardCells = 0, pieceEls = 0;
      for (const el of allEls) {
        const cls = el.className || '';
        if (typeof cls === 'string') {
          if (cls.includes('cell') || cls.includes('sq') || el.dataset?.sq !== undefined) boardCells++;
          if (cls.includes('piece')) pieceEls++;
        }
      }
      const canvas = document.querySelectorAll('canvas').length;
      const tables = document.querySelectorAll('table').length;
      const svgs = document.querySelectorAll('svg').length;
      const boardArea = document.querySelector('.boards-area, #board, .board');
      return { boardCells, pieceEls, canvas, tables, svgs, hasBoardArea: !!boardArea, bodyBg: getComputedStyle(document.body).backgroundColor };
    });
    console.log('Board render check:', JSON.stringify(boardRender));

    if (!boardRender.hasBoardArea && boardRender.boardCells === 0 && boardRender.canvas === 0) {
      FINDINGS.push('⚠️  No board area element found — board may not be rendering');
    }

    // Inject autoplay bot via addScriptTag so top-level `const` lands on window
    console.log('\nInjecting autoplay bot...');
    await page.addScriptTag({ content: BOT_SCRIPT });
    const botOk = await page.evaluate(() => typeof window.ChessBot !== 'undefined' && typeof window.ChessBot.start === 'function');
    if (!botOk) {
      BUGS.push('CRITICAL: ChessBot not available after injection');
      throw new Error('Bot injection failed');
    }
    console.log('✅ Bot injected.');

    // Play 3 individual steps and screenshot each
    console.log('\nPlaying 3 individual moves...');
    for (let i = 1; i <= 3; i++) {
      const stateBefore = await page.evaluate(() => ({
        surface: window.G?.surface?.slice(),
        turn: window.G?.turn,
        ap: window.G?.ap,
      }));

      await page.evaluate(() => window.ChessBot.step());
      await sleep(1200);

      const stateAfter = await page.evaluate(() => ({
        turn: window.G?.turn,
        ap: window.G?.ap,
        over: window.G?.over,
        science: window.G?.science,
        log: window.G?.log?.slice(-3),
      }));

      // Check board actually changed
      const surfaceChanged = await page.evaluate((before) => {
        const after = window.G?.surface;
        if (!after || !before) return null;
        return before.some((p, i) => p !== after[i]);
      }, stateBefore.surface);

      await page.screenshot({ path: shotPath(`03-step-${i}.png`) });
      console.log(`📸 03-step-${i}.png  after=${JSON.stringify(stateAfter)}  boardChanged=${surfaceChanged}`);

      if (surfaceChanged === false && !stateAfter.over) {
        BUGS.push(`Step ${i}: Board did not change after ChessBot.step() — move may not have applied`);
      }
      if (stateAfter.over) {
        console.log('Game ended early at step', i, ':', stateAfter);
        break;
      }
    }

    // Run bot at speed for up to 60s
    console.log('\nRunning bot at full speed...');
    await page.evaluate(() => { window.ChessBot.speed = 250; window.ChessBot.start(); });

    const deadline = Date.now() + 60000;
    let screenshotN = 4;
    let lastLogLen = 0;
    let prevSciW = 0, prevSciB = 0;

    while (Date.now() < deadline) {
      await sleep(2000);

      const s = await page.evaluate(() => ({
        over: window.G?.over,
        turn: window.G?.turn,
        ap: window.G?.ap,
        science: window.G?.science,
        msg: window.G?.gameOverMsg,
        logLen: window.G?.log?.length,
        log: window.G?.log?.slice(-2),
      }));

      // Screenshot on science milestones
      if (s.science) {
        if (s.science.w !== prevSciW || s.science.b !== prevSciB) {
          prevSciW = s.science.w; prevSciB = s.science.b;
          const fname = `0${screenshotN++}-sci-w${s.science.w}-b${s.science.b}.png`;
          await page.screenshot({ path: shotPath(fname) });
          console.log(`📸 ${fname}`);
        }
      }

      // Check log is advancing (game not frozen)
      if (s.logLen && s.logLen === lastLogLen && !s.over) {
        FINDINGS.push(`⚠️  Game log stopped advancing at length ${s.logLen} — possible freeze`);
      }
      lastLogLen = s.logLen || lastLogLen;

      if (s.over) {
        await sleep(600);
        await page.screenshot({ path: shotPath(`0${screenshotN++}-game-over.png`) });
        console.log(`\n✅ GAME OVER: "${s.msg}"`);
        console.log(`📸 game-over.png`);

        // Check overlay is visible
        const overlayVisible = await page.evaluate(() => {
          const ov = document.getElementById('goOverlay');
          return ov ? ov.classList.contains('show') : null;
        });
        if (overlayVisible === false) {
          BUGS.push('Game over but #goOverlay does not have class "show" — overlay not displaying');
        } else if (overlayVisible === null) {
          BUGS.push('#goOverlay element not found in DOM');
        } else {
          FINDINGS.push('✅ Game over overlay displayed correctly');
        }
        break;
      }

      process.stdout.write(`  [${Math.round((Date.now()-deadline+60000)/1000)}s] turn=${s.turn} sci=W${s.science?.w||0}/B${s.science?.b||0} log=${s.logLen}\r`);
    }

    // Final state screenshot
    await page.screenshot({ path: shotPath(`0${screenshotN++}-final-state.png`) });
    console.log(`\n📸 final-state.png`);

    // Start a new game and verify reset works
    console.log('\nTesting newGame() reset...');
    await page.evaluate(() => { window.ChessBot.stop(); window.newGame(); });
    await sleep(1000);
    const resetState = await page.evaluate(() => ({
      turn: window.G?.turn,
      ap: window.G?.ap,
      over: window.G?.over,
      science: window.G?.science,
      whitePieces: window.G?.surface?.filter(p => p && p[0]==='w').length,
    }));
    console.log('After newGame():', JSON.stringify(resetState));
    if (resetState.over) BUGS.push('newGame() left G.over=true — reset broken');
    if (resetState.turn !== 'w') BUGS.push(`newGame() set turn="${resetState.turn}" instead of "w"`);
    if (resetState.whitePieces !== 16) BUGS.push(`newGame() has ${resetState.whitePieces} white pieces, expected 16`);
    if (resetState.science?.w !== 0 || resetState.science?.b !== 0) BUGS.push('newGame() did not reset science to 0');

    await page.screenshot({ path: shotPath(`0${screenshotN++}-after-reset.png`) });
    console.log(`📸 after-reset.png`);

  } finally {
    await app.close();
  }

  // ── Report ──────────────────────────────────────────────────────
  console.log('\n╔══════════════════════════════════════════════════╗');
  console.log('║  PLAYWRIGHT VISUAL VERIFICATION REPORT           ║');
  console.log('╚══════════════════════════════════════════════════╝');
  console.log(`Screenshots saved to: ${SCREENSHOTS_DIR}`);

  if (BUGS.length) {
    console.log(`\n❌ BUGS (${BUGS.length}):`);
    BUGS.forEach((b, i) => console.log(`  ${i+1}. ${b}`));
  } else {
    console.log('\n✅ No bugs detected.');
  }

  if (FINDINGS.length) {
    console.log(`\nFindings:`);
    FINDINGS.forEach(f => console.log(' ', f));
  }

  if (BUGS.length > 0) process.exit(1);
}

run().catch(err => {
  console.error('\n❌ Fatal error:', err.message);
  if (err.stack) console.error(err.stack.split('\n').slice(1, 4).join('\n'));
  process.exit(1);
});
