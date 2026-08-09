import assert from "node:assert/strict";
import test from "node:test";
import { activeActors, chooseBotCommand, openSession, sessionFen, VARIANT_MODIFIERS, type GameSession, type PieceType } from "../src/core/session";

const viewerFor=(session:GameSession):"white"|"black"=>session.view("public").turn==="w"?"white":"black";
function stateHash(value:unknown):string{const text=JSON.stringify(value);let hash=2166136261;for(let index=0;index<text.length;index++){hash^=text.charCodeAt(index);hash=Math.imul(hash,16777619);}return(hash>>>0).toString(16).padStart(8,"0");}
function altered(session:GameSession,change:(state:any)=>void):GameSession{const save:any=session.snapshot();change(save.state);save.checksum=stateHash(save.state);return openSession(save);}

test("standard chess starts with twenty legal moves", () => {
  const session = openSession({ mode: "battle", variant: "standard", seed: 7 });
  assert.equal(session.view("white").legalMoves.length, 20);
  assert.equal(session.view("black").legalMoves.length, 0);
});

test("standard sessions expose a UCI-compatible FEN for Stockfish",()=>{
  assert.equal(sessionFen(openSession({mode:"battle",variant:"standard",seed:1})),"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
});

test("bot search takes the highest-value hanging piece", () => {
  const session=openSession({mode:"battle",variant:"standard",initialFen:"7k/8/8/8/8/8/1q6/KR6 w - - 0 1"});
  assert.deepEqual(chooseBotCommand(session,"white"),{type:"move",from:"a1",to:"b2",promotion:"q"});
});

test("standard chess matches canonical perft through depth three", () => {
  const count=(session:GameSession,depth:number):number=>{
    if(depth===0)return 1;const view=session.view(viewerFor(session));let total=0;
    for(const move of view.legalMoves){const child=openSession(session.snapshot()),actor=viewerFor(child),result=child.submit(actor,`${depth}:${move.from}:${move.to}:${move.promotion??""}`,child.view("public").sequence,move.drop?{type:"drop",piece:move.drop as Exclude<PieceType,"k">,to:move.to}:{type:"move",from:move.from!,to:move.to,promotion:(move.promotion as "q"|"r"|"b"|"n")??"q"});assert.equal(result.accepted,true);total+=count(child,depth-1);}return total;
  };
  const session=openSession({mode:"battle",variant:"standard",seed:1});
  assert.equal(count(session,1),20);assert.equal(count(session,2),400);assert.equal(count(session,3),8902);
});

test("all state changes require the expected sequence and seat", () => {
  const session = openSession({ mode: "battle", seed: 7 });
  assert.equal(session.submit("black", "wrong", 0, { type: "move", from: "e7", to: "e5" }).error, "wrong-seat");
  const result = session.submit("white", "m1", 0, { type: "move", from: "e2", to: "e4" });
  assert.equal(result.accepted, true);
  assert.equal(result.sequence, 1);
  assert.equal(session.submit("black", "late", 0, { type: "move", from: "e7", to: "e5" }).error, "stale-sequence");
  assert.equal(session.submit("black", "m1", 1, { type: "move", from: "e7", to: "e5" }).error, "duplicate-command");
});

test("fool's mate finishes the game", () => {
  const session = openSession({ mode: "battle", seed: 3 });
  const moves = [["white","f2","f3"],["black","e7","e5"],["white","g2","g4"],["black","d8","h4"]] as const;
  moves.forEach(([actor, from, to], sequence) => {
    assert.equal(session.submit(actor, `m${sequence}`, sequence, { type: "move", from, to }).accepted, true);
  });
  const view = session.view("public");
  assert.equal(view.status, "complete");
  assert.equal(view.winner, "b");
  assert.match(view.result!, /checkmate/i);
});

test("save snapshots are deterministic and corruption is rejected", () => {
  const session = openSession({ mode: "battle", variant: "atomic", seed: 42 });
  session.submit("white", "m1", 0, { type: "move", from: "e2", to: "e4" });
  const save = session.snapshot();
  assert.deepEqual(openSession(save).view("white"), session.view("white"));
  assert.throws(() => openSession({ ...save, checksum: "bad" }), /corrupt/);
});

test("invalid modifier combinations fail before a match starts", () => {
  assert.throws(() => openSession({ mode: "battle", variant: "antichess", modifiers: ["atomic"] }), /Invalid modifier/);
  assert.doesNotThrow(() => openSession({ mode: "battle", variant: "standard", modifiers: ["atomic", "fog_of_war"] }));
});

test("every advertised Battle base and modifier subset opens a legal position",()=>{
  for(const [variant,allowed] of Object.entries(VARIANT_MODIFIERS))for(let mask=0;mask<2**allowed.length;mask++){
    const modifiers=allowed.filter((_,index)=>mask&(1<<index)),session=openSession({mode:"battle",variant:variant as keyof typeof VARIANT_MODIFIERS,modifiers:[...modifiers],seed:17}),actor=activeActors(session)[0];
    assert.ok(session.view(actor).legalMoves.length>0,`${variant} [${modifiers.join(", ")}]`);
  }
});

test("classic hands are private and gate movement", () => {
  const session = openSession({ mode: "joker-classic", seed: 1 });
  const white = session.view("white");
  const black = session.view("black");
  assert.equal(Array.isArray((white.modeState as any).hands.w), true);
  assert.deepEqual((white.modeState as any).hands.b, { count: 5 });
  assert.deepEqual((black.modeState as any).hands.w, { count: 5 });
});

test("fog produces seat-filtered boards", () => {
  const session = openSession({ mode: "battle", variant: "fog_of_war", seed: 2 });
  assert.ok(session.view("white").board.filter(Boolean).length < 32);
  assert.equal(session.view("public").board.filter(Boolean).length, 0);
});

test("idle offline progress is capped, idempotent, and rejects clock rollback", () => {
  const original = openSession({ mode: "regicide-eternal", seed: 4 }, { clock: { now: () => 0 } }).snapshot();
  const claimed = openSession(original, { clock: { now: () => 9 * 60 * 60 * 1000 } });
  assert.equal(claimed.view("white").modeState.offlineAward, 480);
  const claimedSave = claimed.snapshot();
  const repeated = openSession(claimedSave, { clock: { now: () => 9 * 60 * 60 * 1000 } });
  assert.equal(repeated.view("white").modeState.offlineAward, 0);
  const rollback = openSession(claimedSave, { clock: { now: () => 1 } });
  assert.equal(rollback.view("white").modeState.offlineAward, 0);
  assert.equal(rollback.view("white").modeState.souls, claimed.view("white").modeState.souls);
});

test("idle dynasty advances to another legal match", () => {
  const session = openSession({ mode: "regicide-eternal", seed: 5 });
  for (const [actor, from, to] of [["white","f2","f3"],["black","e7","e5"],["white","g2","g4"],["black","d8","h4"]] as const) {
    const result = session.submit(actor, crypto.randomUUID(), session.view("public").sequence, { type: "move", from, to });
    assert.equal(result.accepted, true);
  }
  assert.equal(session.view("public").modeState.seasonMatch, 2);
  const next = session.submit("system", crypto.randomUUID(), session.view("public").sequence, { type: "idle-next-match" });
  assert.equal(next.accepted, true);
  assert.equal(session.view("public").status, "active");
  assert.equal(session.view("white").legalMoves.length, 20);
});

test("idle Parallel Court resolves deterministic legal play through the session seam",()=>{
  const make=()=>altered(openSession({mode:"regicide-eternal",seed:44,modeOptions:{doctrine:"aggressive"}}),state=>{state.modeState.upgrades.parallel=1;});const first=make(),second=make(),one=first.submit("system","parallel",0,{type:"idle-parallel"}),two=second.submit("system","parallel",0,{type:"idle-parallel"});
  assert.equal(one.accepted,true);assert.deepEqual(one.events,two.events);const event=one.events.find((candidate)=>candidate.type==="parallel");assert.ok(event&&event.moves>0&&event.moves<=800);assert.equal((first.view("white").modeState as any).parallelSummary.completed,1);assert.ok((first.view("white").modeState as any).souls>0);assert.deepEqual(openSession(first.snapshot()).view("white"),first.view("white"));
});
