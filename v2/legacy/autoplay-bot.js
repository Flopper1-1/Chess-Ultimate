/**
 * Chess Ultimate – Kerbal Chess (index5.html) Autoplay Bot
 *
 * Paste this entire file into DevTools console while index5.html is open,
 * OR open DevTools > Sources > Snippets, create a new snippet, paste, and Run.
 *
 * Commands (run in console after loading):
 *   ChessBot.start()        – bot plays White continuously until game over
 *   ChessBot.stop()         – pause the bot
 *   ChessBot.step()         – play exactly one White turn then pause
 *   ChessBot.speed = 800    – ms between moves (default 800)
 *   ChessBot.newGame()      – start a fresh game and begin playing
 */

const ChessBot = window.ChessBot = (() => {
  // ── piece helpers (mirror index5.html internals) ──────────────────
  const pType  = p => p ? p[1] : null;
  const pColor = p => p ? p[0] : null;
  const sq     = (f, r) => r * 8 + f;

  // piece values for scoring
  const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

  // center squares bonus
  const CENTER_BONUS = new Set([27, 28, 35, 36, 18, 19, 20, 21, 26, 29, 34, 37, 42, 43, 44, 45]);

  function scoreMove(move, board) {
    let score = 0;
    // captures
    if (move.captured) score += (VAL[pType(move.captured)] || 0) * 10;
    // center control
    if (CENTER_BONUS.has(move.to)) score += 1;
    // advancement for pawns
    const p = board[move.from];
    if (pType(p) === 'P') {
      const toRank = Math.floor(move.to / 8);
      score += pColor(p) === 'w' ? toRank : (7 - toRank);
    }
    // promotion
    if (move.promo) score += 8;
    // small random tiebreak
    score += Math.random() * 0.5;
    return score;
  }

  function scoreOrbitMove(move) {
    let score = 0;
    if (move.capture) score += 30;
    score += Math.random() * 0.5;
    return score;
  }

  function playWhiteTurn() {
    const G = window.G;
    if (!G || G.over || G.gameOver) { stop(); console.log('[ChessBot] Game over.'); return; }
    if (G.turn !== 'w') return; // not our turn

    // Read G.ap live each iteration — doSurfaceMove fires endTurn synchronously,
    // which runs doBotTurn and flips turn back to 'w' with fresh ap.
    // A stale local `ap` variable would cause an infinite spin on the new turn.
    while (window.G && !window.G.over && window.G.turn === 'w' && window.G.ap > 0) {
      const g = window.G;

      // try orbit moves first if we have orbit pieces
      let didOrbit = false;
      for (let i = 0; i < 64; i++) {
        if (g.orbit[i] && pColor(g.orbit[i]) === 'w') {
          const moves = window.orbitMoves(g.orbit, i, 'w', g.inertia, g.upgrades['w']);
          if (!moves.length) continue;
          const best = moves.reduce((a, b) => scoreOrbitMove(b) > scoreOrbitMove(a) ? b : a);
          window.doOrbitMove(best);
          didOrbit = true;
          break;
        }
      }
      if (didOrbit) continue;

      // surface moves
      const legal = window.allLegal(g.surface, 'w', g.ep, g.castling);
      if (!legal.length) break;
      const best = legal.reduce((a, b) => scoreMove(b, g.surface) > scoreMove(a, g.surface) ? b : a);
      window.doSurfaceMove(best);
    }
  }

  let _timer = null;
  let _running = false;

  const bot = {
    speed: 800,

    start() {
      if (_running) return;
      _running = true;
      console.log('[ChessBot] Started. Playing White.');
      _tick();
    },

    stop() {
      _running = false;
      if (_timer) { clearTimeout(_timer); _timer = null; }
      console.log('[ChessBot] Stopped.');
    },

    step() {
      bot.stop();
      const G = window.G;
      if (!G || G.over) { console.log('[ChessBot] No active game.'); return; }
      playWhiteTurn();
      console.log('[ChessBot] Stepped one White turn.');
    },

    newGame() {
      window.newGame();
      bot.start();
    },
  };

  function _tick() {
    if (!_running) return;
    const G = window.G;
    if (!G) { _timer = setTimeout(_tick, bot.speed); return; }
    if (G.over || G.gameOver) { bot.stop(); return; }
    if (G.turn === 'w') {
      playWhiteTurn();
    }
    _timer = setTimeout(_tick, bot.speed);
  }

  return bot;
})();

console.log(
  '%c[ChessBot] Loaded! Commands: ChessBot.start() | ChessBot.stop() | ChessBot.step() | ChessBot.newGame()',
  'color: #4a9bd4; font-weight: bold;'
);
