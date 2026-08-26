import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { intensityGains, SCORES } from "../src/renderer/scores";
import { eventContactDelay } from "../src/renderer/audio";

function wavInfo(bytes:Buffer){
  let offset=12,channels=0,sampleRate=0,bits=0,dataOffset=0,dataSize=0;
  while(offset+8<=bytes.length){const id=bytes.toString("ascii",offset,offset+4),size=bytes.readUInt32LE(offset+4),body=offset+8;if(id==="fmt "){channels=bytes.readUInt16LE(body+2);sampleRate=bytes.readUInt32LE(body+4);bits=bytes.readUInt16LE(body+14);}if(id==="data"){dataOffset=body;dataSize=size;break;}offset=body+size+(size%2);}
  return{channels,sampleRate,bits,dataOffset,dataSize};
}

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

test("music intensity selects one bounded complete mix", () => {
  assert.deepEqual(intensityGains(-1),{calm:1,active:0,crisis:0});
  assert.deepEqual(intensityGains(.5),{calm:0,active:1,crisis:0});
  assert.deepEqual(intensityGains(2),{calm:0,active:0,crisis:1});
  for (const value of [.1,.25,.65,.9]) {
    const gains=Object.values(intensityGains(value));
    assert.ok(gains.every((gain)=>gain>=0&&gain<=1));
    assert.ok(Math.abs(gains.reduce((sum,gain)=>sum+gain*gain,0)-1)<1e-12);
  }
});

test("steady music intensity never layers complete mixes",()=>{
  for(const value of [0,.2,.3,.5,.7,.9,1]){
    const audible=Object.values(intensityGains(value)).filter((gain)=>gain>.0001);
    assert.equal(audible.length,1,`intensity ${value} leaves ${audible.length} full mixes audible`);
    assert.equal(audible[0],1);
  }
});

test("semantic audio contact follows each presentation preset",()=>{
  assert.equal(eventContactDelay("full",true),450);assert.equal(eventContactDelay("full",false),360);
  assert.equal(eventContactDelay("fast",true),150);assert.equal(eventContactDelay("low-vfx",true),220);assert.equal(eventContactDelay("reduced",true),0);
});

test("the asset manifest separates production files from rejected references and verifies every checksum", () => {
  const assetRoot=path.resolve("assets/v2"),manifest=JSON.parse(readFileSync(path.join(assetRoot,"manifest.json"),"utf8"));
  assert.equal(manifest.schemaVersion,2);
  assert.ok(manifest.assets.length>0);
  assert.ok(manifest.assets.every((asset:{path:string})=>asset.path.startsWith("audio/")||asset.path.startsWith("pieces/")));
  const candidates=manifest.assets.filter((asset:{status:string})=>asset.status==="production-candidate");assert.equal(candidates.length,0);assert.equal(manifest.assets.filter((asset:{path:string;status:string})=>asset.path.startsWith("audio/sfx/")&&asset.status==="production-approved").length,63);
  assert.equal(manifest.assets.filter((asset:{path:string;status:string})=>asset.path.startsWith("pieces/proof/")&&asset.status==="rejected-reference").length,6);
  assert.match(manifest.packagingPolicy,/status begins with production/);
  assert.ok(manifest.assets.every((asset:{path:string})=>!asset.path.endsWith(".png")));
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
  const provenance=JSON.parse(readFileSync(path.join(assetRoot,"pieces/cburnett/PROVENANCE.json"),"utf8"));assert.equal(provenance.selectedLicense,"BSD-3-Clause");for(const source of provenance.upstream){const bytes=readFileSync(path.join(assetRoot,"pieces/cburnett",source.path));assert.equal(createHash("sha1").update(bytes).digest("hex"),source.upstreamSha1);assert.equal(createHash("sha256").update(bytes).digest("hex"),source.sha256);}
});

test("piece-class SFX pools are 48 kHz stereo with safe peak headroom", () => {
  const directory=path.resolve("assets/v2/audio/sfx"),pieces=["pawn","knight","bishop","rook","queen","king"];
  for(const piece of pieces)for(const action of ["move","capture"] as const){
    const variations=action==="move"?2:4;
    for(let index=1;index<=variations;index++){
      const bytes=readFileSync(path.join(directory,`${action}-${piece}-${index}.wav`));
      assert.equal(bytes.toString("ascii",0,4),"RIFF");
      const info=wavInfo(bytes);assert.equal(info.channels,2);assert.equal(info.sampleRate,48_000);assert.ok(info.bits===16||info.bits===24);
      let peak=0;for(let offset=info.dataOffset;offset<info.dataOffset+info.dataSize;offset+=info.bits/8){const raw=info.bits===16?bytes.readInt16LE(offset):((bytes[offset]!|bytes[offset+1]!<<8|bytes[offset+2]!<<16)&0x800000?((bytes[offset]!|bytes[offset+1]!<<8|bytes[offset+2]!<<16)-0x1000000):(bytes[offset]!|bytes[offset+1]!<<8|bytes[offset+2]!<<16));peak=Math.max(peak,Math.abs(raw)/(info.bits===16?32768:0x800000));}
      assert.ok(peak<=10**(-1/20),`${action}-${piece}-${index} peak ${peak}`);
    }
  }
  for(const name of ["check","checkmate","promotion","explosion","royal","card","castle","drop","reward","decree","ascension","upgrade","parallel","elimination","ui"]){
    const bytes=readFileSync(path.join(directory,`${name}.wav`));
    const info=wavInfo(bytes);assert.equal(info.channels,2,name);assert.equal(info.sampleRate,48_000,name);
  }
  for(const piece of pieces)for(let variation=1;variation<=2;variation++){
    const bytes=readFileSync(path.join(directory,`victim-${piece}-${variation}.wav`)),info=wavInfo(bytes);assert.equal(info.channels,2);assert.equal(info.sampleRate,48_000);
  }
});
