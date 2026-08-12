import test from "node:test";
import assert from "node:assert/strict";
import { inspectLegacyExport } from "../src/shared/migration";
import { openSession } from "../src/core/session";

test("migration classifies saves, all achievements, idle data, and malformed records",()=>{
  const achievements=Object.fromEntries(Array.from({length:61},(_,index)=>[`achievement-${index}`,{unlockedAt:`2025-01-${String(index%28+1).padStart(2,"0")}`} ]));
  const data={schemaVersion:1 as const,exportedAt:"2026-01-01",sourceVersion:"1.8.5-bridge",values:{
    "chessUltimate_saves_v1:battle:standard":[{id:"one"}],
    "chessUltimate_saves_v1:balatro:standard":"broken",
    chessUltimate_global_progress_v1:{achievements},idle_chess_state:{gold:8},idle_chess_ledger:[],idle_chess_balatro:[],
    chessUltimate_terraria_achievements:{one:true},mystery_key:"preserve me"
  }};
  const {report}=inspectLegacyExport(data);
  assert.equal(report.achievementCount,61);assert.equal(report.malformed.length,2);assert.equal(report.convertedSaves.length,0);assert.equal(report.legacyOnly.length,1);assert.deepEqual(report.unsupported,["mystery_key"]);
  assert.equal(report.hash,inspectLegacyExport(structuredClone(data)).report.hash);
});

test("migration converts supported Battle and Classic positions without changing the source",()=>{
  const position={board:["r",null,null,null,"k",null,null,"r",...Array(48).fill(null),"R",null,null,null,"K",null,null,"R"],turn:"b",castling:{wk:true,wq:false,bk:false,bq:true},castlingSource:{wKing:60,bKing:4,wRookQueen:56,wRookKing:63,bRookQueen:0,bRookKing:7},enPassant:44,halfmoveClock:7,fullmoveNumber:12,checksGiven:{w:2,b:1},reserves:{w:{p:1,n:0,b:0,r:0,q:0},b:{p:0,n:2,b:0,r:0,q:0}}},battle={id:"battle-one",name:"Battle archive",edition:"battle",variant:"standard+atomic",savedAt:"2026-01-02T00:00:00.000Z",gameMode:"local_multiplayer",status:{over:false},gameCore:{kind:"chess",game:{variant:"standard+atomic",position,history:[],positionCount:[]}}},cardGame={players:{w:{hand:[{type:"p"},{type:"q"}],jokers:[{defId:"pawn_shop"}],luck:[{defId:"clover_3"}],openingFree:0,checklistStacks:1,dsOddsBonus:2,lastPiecePlayed:"p"},b:{hand:[{type:"k"}],jokers:[],luck:[],openingFree:0,checklistStacks:0,dsOddsBonus:0,lastPiecePlayed:null}},pendingReward:null,rewardQueue:[],checkStreak:{w:1,b:0},dsEffects:{}},classic={...battle,id:"classic-one",name:"Classic archive",edition:"balatro",variant:"standard",gameMode:"bot",gameCore:{kind:"chess",game:{variant:"standard",position,history:[],positionCount:[]}},extra:{cardGame}},values={"chessUltimate_saves_v1:battle:standard":[battle],"chessUltimate_saves_v1:balatro:standard":[classic]},source={schemaVersion:1 as const,exportedAt:"2026-01-03T00:00:00.000Z",sourceVersion:"1.8.5-bridge",values},before=JSON.stringify(source),{conversion,report}=inspectLegacyExport(source);
  assert.equal(JSON.stringify(source),before);assert.equal(report.convertedSaves.length,2);assert.equal(report.malformed.length,0);
  const battleView=openSession(conversion.saves[0]!.snapshot).view("public");assert.equal(battleView.turn,"b");assert.deepEqual(battleView.modifiers,["atomic"]);assert.equal(battleView.reserves.w.p,1);
  const classicView=openSession(conversion.saves[1]!.snapshot).view("white");assert.deepEqual((classicView.modeState as any).hands.w,["p","q"]);assert.deepEqual((classicView.modeState as any).jokers.w,["pawn_shop"]);assert.deepEqual((classicView.modeState as any).luck.w,["clover_3"]);
});

test("migration preserves incompatible multiplayer saves in the report instead of fabricating them",()=>{
  const source={schemaVersion:1 as const,exportedAt:"2026-01-01",sourceVersion:"1.8.5-bridge",values:{"chessUltimate_saves_v1:battle:bughouse":[{id:"bug",edition:"battle",variant:"bughouse",gameCore:{kind:"bughouse"}}]}},{conversion,report}=inspectLegacyExport(source);assert.equal(conversion.saves.length,0);assert.match(report.malformed[0]!.reason,/legacy-only/);
});

test("migration maps Idle economy and records into a resumable Regicide snapshot",()=>{
  const source={schemaVersion:1 as const,exportedAt:"2026-01-01T00:00:00.000Z",sourceVersion:"1.8.5-bridge",values:{idle_chess_state:{gold:4321,prestigeCount:3,upgrades:{depth:2,goldMult:4,extraBoards:5}},idle_chess_ledger:{whiteWins:7,blackWins:2,draws:3},idle_chess_balatro:["legacy-card"]}},{conversion}=inspectLegacyExport(source),idle=conversion.idle!;const view=openSession(idle.snapshot,{clock:{now:()=>Date.parse(source.exportedAt)}}).view("public"),state=view.modeState as any;assert.equal(state.souls,4321);assert.equal(state.crowns,3);assert.deepEqual(state.upgrades,{library:2,treasury:4,hourglass:0,parallel:3});assert.deepEqual(state.careerRecord,{wins:7,draws:3,losses:2});assert.deepEqual(idle.balatro,["legacy-card"]);
});

test("migration rejects unknown schemas without discarding input",()=>{
  assert.throws(()=>inspectLegacyExport({schemaVersion:2,values:{}}),/Unsupported migration schema/);
});
