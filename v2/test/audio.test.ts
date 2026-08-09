import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { intensityGains, SCORES } from "../src/renderer/scores";

test("adaptive score definitions cover every finished mode", () => {
  assert.deepEqual(Object.keys(SCORES).sort(), ["battle","crown-run","joker-classic","menu","regicide-eternal"]);
  for (const score of Object.values(SCORES)) {
    assert.equal(score.beatsPerBar,4);
    assert.ok(score.bpm >= 30 && score.bpm <= 300);
    assert.ok(score.loopEndSeconds > score.loopStartSeconds);
  }
  assert.equal(SCORES.menu.loopEndSeconds,192);
  assert.equal(SCORES.menu.calm,"assets/audio/music/menu/the-crown-awaits.ogg");
  assert.equal(SCORES.menu.active,undefined);
  assert.equal(SCORES.battle.loopEndSeconds,120);
  assert.match(SCORES.battle.calm,/\.ogg$/);
  assert.ok(SCORES["joker-classic"].loopEndSeconds>110);
  assert.match(SCORES["joker-classic"].calm,/\.ogg$/);
  assert.equal(SCORES["crown-run"].loopEndSeconds,144);
  assert.match(SCORES["crown-run"].calm,/\.ogg$/);
  assert.equal(SCORES["regicide-eternal"].loopEndSeconds,192);
  assert.match(SCORES["regicide-eternal"].calm,/\.ogg$/);
});

test("music intensity uses bounded equal-power crossfades", () => {
  assert.deepEqual(intensityGains(-1),{calm:1,active:0,crisis:0});
  assert.deepEqual(intensityGains(.5),{calm:0,active:1,crisis:0});
  assert.deepEqual(intensityGains(2),{calm:0,active:0,crisis:1});
  for (const value of [.1,.25,.65,.9]) {
    const gains=Object.values(intensityGains(value));
    assert.ok(gains.every((gain)=>gain>=0&&gain<=1));
    assert.ok(Math.abs(gains.reduce((sum,gain)=>sum+gain*gain,0)-1)<1e-12);
  }
});

test("the production asset manifest excludes rejected art and verifies every audio checksum", () => {
  const assetRoot=path.resolve("assets/v2"),manifest=JSON.parse(readFileSync(path.join(assetRoot,"manifest.json"),"utf8"));
  assert.equal(manifest.schemaVersion,2);
  assert.ok(manifest.assets.length>0);
  assert.ok(manifest.assets.every((asset:{path:string})=>asset.path.startsWith("audio/")));
  assert.ok(manifest.assets.every((asset:{path:string;status:string})=>!asset.path.match(/^audio\/music\/.*\.wav$/)&&asset.status!=="temporary-review-placeholder"));
  assert.equal(manifest.assets.find((asset:{path:string})=>asset.path==="audio/music/menu/the-crown-awaits.ogg")?.status,"production-approved");
  assert.equal(manifest.assets.filter((asset:{path:string;status:string})=>asset.path.startsWith("audio/music/battle/")&&asset.status==="production-approved").length,3);
  assert.equal(manifest.assets.filter((asset:{path:string;status:string})=>asset.path.startsWith("audio/music/classic/")&&asset.status==="production-approved").length,3);
  assert.equal(manifest.assets.filter((asset:{path:string;status:string})=>asset.path.startsWith("audio/music/crown/")&&asset.status==="production-approved").length,3);
  assert.equal(manifest.assets.filter((asset:{path:string;status:string})=>asset.path.startsWith("audio/music/idle/")&&asset.status==="production-approved").length,3);
  for(const asset of manifest.assets){
    const bytes=readFileSync(path.join(assetRoot,asset.path));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),asset.sha256,asset.path);
  }
  const launcher=readFileSync(path.join(assetRoot,"audio/music/menu/the-crown-awaits.ogg")),vorbis=launcher.indexOf(Buffer.from([1,0x76,0x6f,0x72,0x62,0x69,0x73]));
  assert.ok(vorbis>=0);
  assert.equal(launcher[vorbis+11],2);
  assert.equal(launcher.readUInt32LE(vorbis+12),48_000);
});

test("piece-class SFX pools are 48 kHz stereo with safe peak headroom", () => {
  const directory=path.resolve("assets/v2/audio/sfx"),pieces=["pawn","knight","bishop","rook","queen","king"];
  for(const piece of pieces)for(const action of ["move","capture"] as const){
    const variations=action==="move"?2:4;
    for(let index=1;index<=variations;index++){
      const bytes=readFileSync(path.join(directory,`${action}-${piece}-${index}.wav`));
      assert.equal(bytes.toString("ascii",0,4),"RIFF");
      assert.equal(bytes.readUInt16LE(22),2);
      assert.equal(bytes.readUInt32LE(24),48_000);
      let peak=0;for(let offset=44;offset<bytes.length;offset+=2)peak=Math.max(peak,Math.abs(bytes.readInt16LE(offset))/32768);
      assert.ok(peak<=10**(-1/20),`${action}-${piece}-${index} peak ${peak}`);
    }
  }
  for(const name of ["check","checkmate","promotion","explosion","royal","card","ui"]){
    const bytes=readFileSync(path.join(directory,`${name}.wav`));
    assert.equal(bytes.readUInt16LE(22),2,name);
    assert.equal(bytes.readUInt32LE(24),48_000,name);
  }
  for(const piece of pieces)for(let variation=1;variation<=2;variation++){
    const bytes=readFileSync(path.join(directory,`victim-${piece}-${variation}.wav`));assert.equal(bytes.readUInt16LE(22),2);assert.equal(bytes.readUInt32LE(24),48_000);
  }
});
