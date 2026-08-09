import test from "node:test";
import assert from "node:assert/strict";
import { inspectLegacyExport } from "../src/shared/migration";

test("migration classifies saves, all achievements, idle data, and malformed records",()=>{
  const achievements=Object.fromEntries(Array.from({length:61},(_,index)=>[`achievement-${index}`,{unlockedAt:`2025-01-${String(index%28+1).padStart(2,"0")}`} ]));
  const data={schemaVersion:1 as const,exportedAt:"2026-01-01",sourceVersion:"1.8.5-bridge",values:{
    "chessUltimate_saves_v1:battle:standard":[{id:"one"}],
    "chessUltimate_saves_v1:balatro:standard":"broken",
    chessUltimate_global_progress_v1:{achievements},idle_chess_state:{gold:8},idle_chess_ledger:[],idle_chess_balatro:[],
    chessUltimate_terraria_achievements:{one:true},mystery_key:"preserve me"
  }};
  const {report}=inspectLegacyExport(data);
  assert.equal(report.achievementCount,61);assert.equal(report.malformed.length,1);assert.equal(report.legacyOnly.length,1);assert.deepEqual(report.unsupported,["mystery_key"]);
  assert.equal(report.hash,inspectLegacyExport(structuredClone(data)).report.hash);
});

test("migration rejects unknown schemas without discarding input",()=>{
  assert.throws(()=>inspectLegacyExport({schemaVersion:2,values:{}}),/Unsupported migration schema/);
});
