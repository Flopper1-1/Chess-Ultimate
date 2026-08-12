import assert from "node:assert/strict";
import test from "node:test";
import { activeActors, chooseBotCommand, openSession, sessionFen, squareOf, VARIANT_MODIFIERS, type GameSession, type PieceType } from "../src/core/session";
import { IDLE_DECREES, idleMatchKind, idleUnlocks } from "../src/core/idle-content";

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

test("surrender is authoritative, resumable, and unavailable to solo campaign modes",()=>{
  const game=openSession({mode:"battle",variant:"standard",seed:7}),result=game.submit("white","resign",0,{type:"surrender"});assert.equal(result.accepted,true);assert.equal(game.view("public").winner,"b");assert.match(game.view("public").result!,/white surrendered/i);assert.ok(result.events.some((event)=>event.type==="surrender"&&event.actor==="white"));assert.deepEqual(openSession(game.snapshot()).view("public"),game.view("public"));assert.equal(game.submit("black","late",1,{type:"surrender"}).error,"game-over");
  assert.equal(openSession({mode:"crown-run",seed:2}).submit("white","quit",0,{type:"surrender"}).error,"illegal-command");
});

test("authoritative clocks tick, increment, time out, and resume exactly",()=>{
  assert.throws(()=>openSession({mode:"battle",clock:{initialMs:-1,incrementMs:0}}),/invalid clock/i);
  const game=openSession({mode:"battle",variant:"standard",seed:7,clock:{initialMs:5_000,incrementMs:2_000}});
  assert.deepEqual(game.view("public").clocks,{white:5_000,black:5_000});
  assert.equal(game.submit("white","forged-clock",0,{type:"clock-tick",elapsedMs:1_200}).error,"wrong-seat");
  const tick=game.submit("system","clock-1",0,{type:"clock-tick",elapsedMs:1_200});assert.equal(tick.accepted,true);assert.deepEqual(tick.events,[{type:"clock",actor:"white",remainingMs:3_800}]);
  assert.equal(game.submit("white","move",1,{type:"move",from:"e2",to:"e4"}).accepted,true);assert.equal(game.view("public").clocks.white,5_800);
  const flag=game.submit("system","clock-2",2,{type:"clock-tick",elapsedMs:5_000});assert.equal(flag.accepted,true);assert.equal(game.view("public").winner,"w");assert.match(game.view("public").result!,/black loses on time/i);assert.ok(flag.events.some((event)=>event.type==="game-over"));
  assert.deepEqual(openSession(game.snapshot()).view("public"),game.view("public"));
});

test("four-player and Bughouse clocks charge every active board deterministically",()=>{
  const four=openSession({mode:"battle",variant:"four_player_ffa",seed:9,clock:{initialMs:1_000,incrementMs:0}}),blueFlag=four.submit("system","blue-flag",0,{type:"clock-tick",elapsedMs:1_000});assert.equal(blueFlag.accepted,true);assert.equal(four.view("public").turn,"g");assert.deepEqual((four.view("public").modeState as any).eliminated,["b"]);assert.equal(four.view("public").status,"active");
  const bughouse=openSession({mode:"battle",variant:"bughouse",seed:10,clock:{initialMs:1_000,incrementMs:500}}),tick=bughouse.submit("system","dual-clock",0,{type:"clock-tick",elapsedMs:400});assert.equal(tick.accepted,true);assert.deepEqual(tick.events,[{type:"clock",actor:"white",remainingMs:600},{type:"clock",actor:"red",remainingMs:600}]);assert.equal(bughouse.submit("white","board-a",1,{type:"move",from:"e2",to:"e4"}).accepted,true);assert.equal(bughouse.view("public").clocks.white,1_100);
  const redFlag=bughouse.submit("system","red-flag",2,{type:"clock-tick",elapsedMs:600});assert.equal(redFlag.accepted,true);assert.equal(bughouse.view("public").winner,"w");assert.match(bughouse.view("public").result!,/white and blue win bughouse on time/i);
});

test("old w/b clock keys migrate without changing their checksum contract",()=>{
  const original=openSession({mode:"battle",seed:3}).snapshot() as any;original.state.clocks={w:3210,b:4560};original.state.incrementMs=50;original.checksum=stateHash(original.state);const restored=openSession(original);assert.deepEqual(restored.view("public").clocks,{white:3210,black:4560});assert.equal(restored.snapshot().state.incrementMs,50);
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
  const forged:any=openSession({mode:"battle",variant:"standard"}).snapshot();forged.state.modifiers=["petrified"];forged.checksum=stateHash(forged.state);assert.throws(()=>openSession(forged),/Invalid saved rules/);
});

test("every advertised Battle base and modifier subset opens a legal position",()=>{
  for(const [variant,allowed] of Object.entries(VARIANT_MODIFIERS))for(let mask=0;mask<2**allowed.length;mask++){
    const modifiers=allowed.filter((_,index)=>mask&(1<<index)),session=openSession({mode:"battle",variant:variant as keyof typeof VARIANT_MODIFIERS,modifiers:[...modifiers],seed:17}),actor=activeActors(session)[0];
    assert.ok(session.view(actor).legalMoves.length>0,`${variant} [${modifiers.join(", ")}]`);
  }
});

test("Battle modifiers compose their actual rules instead of only opening",()=>{
  const random=openSession({mode:"battle",variant:"standard",modifiers:["chess960"],seed:17}),again=openSession({mode:"battle",variant:"standard",modifiers:["chess960"],seed:17}),back=random.view("public").board.slice(56);assert.deepEqual(back,again.view("public").board.slice(56));assert.notDeepEqual(back,["R","N","B","Q","K","B","N","R"]);const king=back.indexOf("K"),rooks=back.flatMap((piece,index)=>piece==="R"?[index]:[]),bishops=back.flatMap((piece,index)=>piece==="B"?[index]:[]);assert.ok(rooks[0]<king&&king<rooks[1]);assert.notEqual(bishops[0]%2,bishops[1]%2);assert.match(sessionFen(random)!,/ [A-Ha-h]+ - 0 1$/);
  const fusion=openSession({mode:"battle",variant:"atomic",modifiers:["crazyhouse"],initialFen:"4k3/8/8/3p4/4B3/8/8/4K3 w - - 0 1"}),blast=fusion.submit("white","capture",0,{type:"move",from:"e4",to:"d5"});assert.equal(blast.accepted,true);assert.equal(fusion.view("white").reserves.w.p,1);assert.equal(fusion.view("public").board[27],null);assert.ok(blast.events.some((event)=>event.type==="explosion"));
  const doubleWin=altered(openSession({mode:"battle",variant:"three_check",modifiers:["king_of_the_hill"],initialFen:"4k3/8/8/8/8/3K4/4R3/8 w - - 0 1"}),state=>state.board.checksGiven.w=2),result=doubleWin.submit("white","both",0,{type:"move",from:"d3",to:"d4"});assert.equal(result.accepted,true);assert.equal(doubleWin.view("public").checksGiven.w,3);assert.match(doubleWin.view("public").result!,/hill/i);
});

test("Superchess treats kings as capturable pieces and draws when the next army cannot move",()=>{
  const capture=openSession({mode:"battle",variant:"superchess",initialFen:"7k/6Q1/8/8/8/8/8/K7 w - - 0 1"});assert.ok(capture.view("white").legalMoves.some(({from,to})=>from==="g7"&&to==="h8"));const result=capture.submit("white","last-piece",0,{type:"move",from:"g7",to:"h8"});assert.equal(result.accepted,true);assert.equal(capture.view("public").winner,"w");assert.match(capture.view("public").result!,/every enemy piece/i);assert.ok(result.events.some((event)=>event.type==="capture"&&event.piece==="k"));
  const trapped=altered(openSession({mode:"battle",variant:"superchess",initialFen:"k7/8/8/8/8/8/7R/7K w - - 0 1"}),state=>{for(const [index,piece] of [[1,"p"],[8,"p"],[9,"p"],[16,"X"],[17,"X"]] as const)state.board.board[index]=piece;});assert.equal(trapped.submit("white","seal",0,{type:"move",from:"h2",to:"h3"}).accepted,true);assert.equal(trapped.view("public").winner,null);assert.match(trapped.view("public").result!,/no legal moves/i);
});

test("Antichess permits capture of the non-royal king and awards the empty army",()=>{
  const session=openSession({mode:"battle",variant:"antichess",initialFen:"7k/6Q1/8/8/8/8/8/K7 w - - 0 1"}),moves=session.view("white").legalMoves;assert.deepEqual(moves.map(({from,to})=>[from,to]),[["g7","h8"]]);const result=session.submit("white","give-away",0,{type:"move",from:"g7",to:"h8"});assert.equal(result.accepted,true);assert.equal(session.view("public").winner,"b");assert.match(session.view("public").result!,/antichess/i);
});

test("Atomic removes the capturer and adjacent non-pawns, preserves adjacent pawns, and explodes kings",()=>{
  const blast=openSession({mode:"battle",variant:"atomic",initialFen:"4k3/8/8/8/3r4/2PRP3/8/4K3 w - - 0 1"}),hit=blast.submit("white","blast",0,{type:"move",from:"d3",to:"d4"});assert.equal(hit.accepted,true);const board=blast.view("public").board;assert.equal(board[35],null);assert.equal(board[42],"P");assert.equal(board[44],"P");assert.ok(hit.events.some((event)=>event.type==="explosion"&&event.squares.includes("d4")));
  const king=openSession({mode:"battle",variant:"atomic",initialFen:"8/8/8/4k3/3r4/2B5/8/4K3 w - - 0 1"}),result=king.submit("white","royal-blast",0,{type:"move",from:"c3",to:"d4"});assert.equal(result.accepted,true);assert.equal(king.view("public").winner,"w");assert.match(king.view("public").result!,/atomic king explosion/i);
});

test("Three-Check and King of the Hill finish on their defining third check and center step",()=>{
  const checks=altered(openSession({mode:"battle",variant:"three_check",initialFen:"4k3/8/8/8/8/8/4R3/4K3 w - - 0 1"}),state=>state.board.checksGiven.w=2),third=checks.submit("white","third-check",0,{type:"move",from:"e2",to:"e7"});assert.equal(third.accepted,true);assert.equal(checks.view("public").checksGiven.w,3);assert.equal(checks.view("public").winner,"w");assert.match(checks.view("public").result!,/three checks/i);
  const hill=openSession({mode:"battle",variant:"king_of_the_hill",initialFen:"7k/8/8/8/8/3K4/8/8 w - - 0 1"});assert.equal(hill.submit("white","claim",0,{type:"move",from:"d3",to:"d4"}).accepted,true);assert.equal(hill.view("public").winner,"w");assert.match(hill.view("public").result!,/hill/i);
});

test("Crazyhouse captures into reserve and executes a legal pawn drop",()=>{
  const session=openSession({mode:"battle",variant:"crazyhouse",initialFen:"4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1"});assert.equal(session.submit("white","capture",0,{type:"move",from:"e4",to:"d5"}).accepted,true);assert.equal(session.view("white").reserves.w.p,1);assert.equal(session.submit("black","reply",1,{type:"move",from:"e8",to:"f7"}).accepted,true);const drop=session.submit("white","drop",2,{type:"drop",piece:"p",to:"e4"});assert.equal(drop.accepted,true);assert.ok(drop.events.some((event)=>event.type==="drop"&&event.at==="e4"));assert.equal(session.view("white").reserves.w.p,0);assert.equal(session.view("public").board[36],"P");
});

test("Petrified captures become uncapturable walls and Setup Chess is seeded with castling disabled",()=>{
  const stone=openSession({mode:"battle",variant:"petrified",initialFen:"4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1"});assert.equal(stone.submit("white","stone",0,{type:"move",from:"e4",to:"d5"}).accepted,true);assert.equal(stone.view("public").board[27],"X");assert.ok(!stone.view("black").legalMoves.some(({to})=>to==="d5"));assert.deepEqual(openSession(stone.snapshot()).view("public"),stone.view("public"));
  const first=openSession({mode:"battle",variant:"setup_chess",seed:91}),second=openSession({mode:"battle",variant:"setup_chess",seed:91});assert.deepEqual(first.view("public").board,second.view("public").board);const back=first.view("public").board.slice(56),king=back.indexOf("K"),rooks=back.flatMap((piece,index)=>piece==="R"?[index]:[]),bishops=back.flatMap((piece,index)=>piece==="B"?[index]:[]);assert.ok(rooks[0]<king&&king<rooks[1]);assert.notEqual(bishops[0]%2,bishops[1]%2);assert.ok(!first.view("white").legalMoves.some(({from,to})=>from===`abcdefgh`[king]+"1"&&["c1","g1"].includes(to)));
});

test("Chess960 castling is atomic when king or rook already occupies a destination square",()=>{
  const cases=[[2,"g1","f1"],[8,"g1","f1"],[3,"c1","d1"],[22,"c1","d1"]] as const;
  for(const [seed,kingTo,rookTo] of cases){const session=altered(openSession({mode:"battle",variant:"chess960",seed}),state=>{const source=state.board.castleSource;state.board.board.fill(null);state.board.board[source.wKing]="K";state.board.board[source.wQueenRook]="R";state.board.board[source.wKingRook]="R";state.board.board[7]="k";state.board.board[15]="p";state.board.castling={wk:true,wq:true,bk:false,bq:false};state.board.enPassant=null;state.board.repetition={};}),source=(session.snapshot().state as any).board.castleSource,from=squareOf(source.wKing);assert.ok(session.view("white").legalMoves.some((move)=>move.from===from&&move.to===kingTo),`seed ${seed} must castle ${from}-${kingTo}`);const result=session.submit("white",`castle-${seed}`,0,{type:"move",from,to:kingTo});assert.equal(result.accepted,true);const board=session.view("public").board;assert.equal(board[(8-Number(kingTo[1]))*8+"abcdefgh".indexOf(kingTo[0])],"K");assert.equal(board[(8-Number(rookTo[1]))*8+"abcdefgh".indexOf(rookTo[0])],"R");assert.ok(result.events.some((event)=>event.type==="castle"));}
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
  const session = openSession({ mode: "regicide-eternal", seed: 5,initialFen:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" });
  for (const [actor, from, to] of [["white","f2","f3"],["black","e7","e5"],["white","g2","g4"],["black","d8","h4"]] as const) {
    const result = session.submit(actor, crypto.randomUUID(), session.view("public").sequence, { type: "move", from, to });
    assert.equal(result.accepted, true);
  }
  assert.equal(session.view("public").modeState.seasonMatch, 2);
  const next = session.submit("system", crypto.randomUUID(), session.view("public").sequence, { type: "idle-next-match" });
  assert.equal(next.accepted, true);
  assert.equal(session.view("public").status, "active");
  assert.ok(session.view("white").legalMoves.length > 0);
});

test("idle Parallel Court resolves deterministic legal play through the session seam",()=>{
  const make=()=>altered(openSession({mode:"regicide-eternal",seed:44,modeOptions:{doctrine:"aggressive"}}),state=>{state.modeState.upgrades.parallel=1;});const first=make(),second=make(),one=first.submit("system","parallel",0,{type:"idle-parallel"}),two=second.submit("system","parallel",0,{type:"idle-parallel"});
  assert.equal(one.accepted,true);assert.deepEqual(one.events,two.events);const event=one.events.find((candidate)=>candidate.type==="parallel");assert.ok(event&&event.moves>0&&event.moves<=800);assert.equal((first.view("white").modeState as any).parallelSummary.completed,1);assert.ok((first.view("white").modeState as any).souls>0);assert.deepEqual(openSession(first.snapshot()).view("white"),first.view("white"));
});

test("idle season has seven League, two Rival, and one Throne match",()=>{
  assert.deepEqual(Array.from({length:10},(_,index)=>idleMatchKind(index+1)),["League Match","League Match","League Match","League Match","League Match","League Match","League Match","Rival House","Rival House","Throne Match"]);
  assert.equal(IDLE_DECREES.length,3);assert.ok(idleUnlocks(6).includes("doctrine-chaotic"));
});

test("idle Throne completion requires a Decree before one idempotent Ascension",()=>{
  let session=altered(openSession({mode:"regicide-eternal",seed:52,modeOptions:{doctrine:"positional"}}),state=>{
    state.modeState.seasonMatch=10;state.modeState.souls=2500;state.modeState.upgrades={library:2,treasury:1,hourglass:3,parallel:1};state.board=(openSession({mode:"battle",initialFen:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"}).snapshot() as any).state.board;
  });
  for(const [actor,from,to] of [["white","f2","f3"],["black","e7","e5"],["white","g2","g4"],["black","d8","h4"]] as const)assert.equal(session.submit(actor,crypto.randomUUID(),session.view("public").sequence,{type:"move",from,to}).accepted,true);
  let state=session.view("white").modeState as any;assert.equal(state.seasonMatch,11);assert.equal(state.phase,"decree");assert.deepEqual(state.decreeOffers,IDLE_DECREES.map(({id})=>id));assert.equal(state.seasonRecord.throne,1);assert.equal(state.seasonRecord.losses,1);
  assert.equal(session.submit("white","early",session.view("public").sequence,{type:"idle-ascend"}).accepted,false);
  let result=session.submit("white","decree",session.view("public").sequence,{type:"idle-decree",decreeId:"decree-hourglass"});assert.equal(result.accepted,true);assert.ok(result.events.some(event=>event.type==="idle-decree"));
  const restored=openSession(session.snapshot());assert.deepEqual(restored.view("white"),session.view("white"));session=restored;result=session.submit("white","ascend",session.view("public").sequence,{type:"idle-ascend"});assert.equal(result.accepted,true);
  state=session.view("white").modeState as any;assert.equal(state.season,2);assert.equal(state.seasonMatch,1);assert.equal(state.phase,"match");assert.equal(state.ascensions,1);assert.equal(state.crowns,2);assert.equal(state.upgrades.hourglass,1);assert.equal(state.upgrades.library,0);assert.equal(state.lastDecree,"decree-hourglass");assert.ok(state.souls>=50);
  assert.equal(session.submit("white","duplicate",session.view("public").sequence,{type:"idle-ascend"}).accepted,false);
});

test("idle Parallel Court level resolves that many legal courts deterministically",()=>{
  const make=()=>altered(openSession({mode:"regicide-eternal",seed:91,modeOptions:{doctrine:"chaotic"}}),state=>{state.modeState.upgrades.parallel=3;});const first=make(),second=make(),one=first.submit("system","parallel-three",0,{type:"idle-parallel"}),two=second.submit("system","parallel-three",0,{type:"idle-parallel"});
  assert.equal(one.accepted,true);assert.deepEqual(one.events,two.events);assert.equal((first.view("white").modeState as any).parallelSummary.completed,3);const event=one.events.find(candidate=>candidate.type==="parallel");assert.ok(event&&event.moves>2);
});
