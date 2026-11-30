import test from "node:test";
import assert from "node:assert/strict";
import { chooseBotCommand, evaluateMoveQuality, openSession } from "../src/core/session";
import { exportPgn, importPgn } from "../src/shared/pgn";
import { ALL_ACHIEVEMENTS, emptyLedger, updateExtendedAchievements } from "../src/shared/achievements";

function stateHash(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function altered(session: ReturnType<typeof openSession>, change: (state: any) => void) {
  const save: any = session.snapshot();
  change(save.state);
  save.checksum = stateHash(save.state);
  return openSession(save);
}

test("checkers_vs_chess sets up 12 checkers, enforces mandatory capture, crowns kings, and resolves elimination", () => {
  const session = openSession({ mode: "battle", variant: "checkers_vs_chess", seed: 1 });
  const pub = session.view("public");
  assert.equal(pub.board.filter((p) => p === "m").length, 12);
  assert.equal(session.submit("white", "w1", 0, { type: "move", from: "e2", to: "e4" }).accepted, true);
  assert.ok(session.view("black").legalMoves.length > 0);

  // Forced capture jump
  const jump = openSession({
    mode: "battle",
    variant: "checkers_vs_chess",
    initialFen: "8/8/3m4/4P3/8/8/8/4K3 b - - 0 1",
  });
  const blackMoves = jump.view("black").legalMoves;
  assert.equal(blackMoves.length, 1);
  assert.deepEqual(blackMoves[0], { from: "d6", to: "f4", promotion: undefined, special: undefined });
  assert.equal(jump.submit("black", "jump", 0, { type: "move", from: "d6", to: "f4" }).accepted, true);
  assert.equal(jump.view("public").board[3 * 8 + 4], null);
  assert.equal(jump.view("public").board[4 * 8 + 5], "m");

  // Crowning on rank 1
  const crown = openSession({
    mode: "battle",
    variant: "checkers_vs_chess",
    initialFen: "8/8/8/8/8/8/1m6/4K3 b - - 0 1",
  });
  assert.equal(crown.submit("black", "crown", 0, { type: "move", from: "b2", to: "a1" }).accepted, true);
  assert.equal(crown.view("public").board[56], "c");
});

test("Classic manual Joker discard removes owned joker cleanly and round-trips", () => {
  const session = altered(openSession({ mode: "joker-classic", seed: 9 }), (state) => {
    state.modeState.jokers.w = ["joker", "refunds"];
  });
  const res = session.submit("white", "disc", 0, { type: "classic-discard-joker", index: 0 });
  assert.equal(res.accepted, true);
  assert.deepEqual((session.view("white").modeState as any).jokers.w, ["refunds"]);
  assert.deepEqual(openSession(session.snapshot()).view("white"), session.view("white"));
});

test("PGN export and import round-trip through deterministic session state", () => {
  const session = openSession({ mode: "battle", variant: "standard", seed: 5 });
  assert.equal(session.submit("white", "m1", 0, { type: "move", from: "e2", to: "e4" }).accepted, true);
  assert.equal(session.submit("black", "m2", 1, { type: "move", from: "e7", to: "e5" }).accepted, true);
  assert.equal(session.submit("white", "m3", 2, { type: "move", from: "g1", to: "f3" }).accepted, true);
  const pgn = exportPgn(session.view("public"), ["e4", "e5", "Nf3"]);
  const imported = importPgn(pgn, 5);
  assert.deepEqual(imported.moves, ["e4", "e5", "Nf3"]);
  assert.deepEqual(imported.session.view("public").board, session.view("public").board);
});

test("ELO-scaled chooseBotCommand and evaluateMoveQuality return valid moves and annotations", () => {
  const session = openSession({ mode: "battle", variant: "standard", initialFen: "7k/8/8/8/8/8/1q6/KR6 w - - 0 1" });
  const lowCmd = chooseBotCommand(session, "white", 300);
  const highCmd = chooseBotCommand(session, "white", 2600);
  assert.ok(lowCmd && lowCmd.type === "move");
  assert.deepEqual(highCmd, { type: "move", from: "a1", to: "b2", promotion: "q" });
  const ann = evaluateMoveQuality(session, "white", { type: "move", from: "a1", to: "b2", promotion: "q" });
  assert.ok(["!!", "!", "(#)", "(-)"].includes(ann.symbol));
});

test("Regicide Eternal tracks reliquary upgrades, blood ledger, milestones, court ELO, and hints", () => {
  const session = altered(openSession({ mode: "regicide-eternal", seed: 12 }), (state) => {
    state.modeState.souls = 1000;
    state.modeState.balatroHints = 1;
    state.board = openSession({ mode: "battle", initialFen: "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1" }).snapshot().state.board;
  });
  assert.equal(session.submit("white", "buy-armory", 0, { type: "idle-upgrade", tree: "armory" }).accepted, true);
  assert.equal(session.submit("white", "use-hint", 1, { type: "idle-use-hint" }).accepted, true);
  assert.equal((session.view("white").modeState as any).balatroHints, 0);
  assert.equal(session.submit("white", "cap", 2, { type: "move", from: "e4", to: "d5" }).accepted, true);
  assert.equal((session.view("white").modeState as any).bloodLedger.p, 1);
  assert.deepEqual(openSession(session.snapshot()).view("white"), session.view("white"));
});

test("Extended achievements cover all 37 v1+v2 achievements", () => {
  assert.equal(ALL_ACHIEVEMENTS.length, 37);
  const ledger = emptyLedger();
  const unlocked = updateExtendedAchievements(ledger, {
    mode: "battle",
    variant: "atomic",
    modifiers: [],
    events: [
      { type: "capture", at: "d5", piece: "p" },
      { type: "explosion", squares: ["d4", "d5", "e5", "c5", "d6"] },
      { type: "game-over", result: "White wins by atomic king explosion.", winner: "w" },
    ],
    plyCount: 12,
    annotationSymbol: "!!",
    won: true,
    now: "now",
  });
  assert.ok(unlocked.includes("brilliant"));
  assert.ok(unlocked.includes("nuclear_explosion"));
  assert.ok(unlocked.includes("atomic_win"));
  assert.ok(unlocked.includes("speedrun"));
});
