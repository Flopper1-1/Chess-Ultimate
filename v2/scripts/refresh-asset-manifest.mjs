import { createHash } from "node:crypto";
import { readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const assetRoot = path.join(root, "assets", "v2");

async function filesUnder(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(absolute));
    else files.push(absolute);
  }
  return files;
}

const audioRoot = path.join(assetRoot, "audio");
const assets = [];
for (const absolute of (await filesUnder(audioRoot)).sort()) {
  const relative = path.relative(assetRoot, absolute).replaceAll("\\", "/");
  if (relative.startsWith("audio/music/") && !relative.endsWith(".ogg") && relative !== "audio/music/menu/MS-Basic-LICENSE.md") continue;
  const bytes = await readFile(absolute);
  const isSfx = relative.startsWith("audio/sfx/");
  const isMusic = relative.startsWith("audio/music/");
  const isApprovedLauncher = relative === "audio/music/menu/the-crown-awaits.ogg";
  const isApprovedBattle = /^audio\/music\/battle\/(?:atmosphere|pulse|crisis)\.ogg$/.test(relative);
  const isApprovedClassic = /^audio\/music\/classic\/(?:atmosphere|pulse|crisis)\.ogg$/.test(relative);
  const isApprovedCrown = /^audio\/music\/crown\/(?:atmosphere|pulse|crisis)\.ogg$/.test(relative);
  const isApprovedIdle = /^audio\/music\/idle\/(?:atmosphere|pulse|crisis)\.ogg$/.test(relative);
  const isSoundLibraryNotice = relative === "audio/music/menu/MS-Basic-LICENSE.md";
  assets.push({
    path: relative,
    status: isApprovedLauncher || isApprovedBattle || isApprovedClassic || isApprovedCrown || isApprovedIdle || isSoundLibraryNotice || isSfx ? "production-approved" : "production",
    source: isSoundLibraryNotice ? "MuseScore Studio 4.7.4 distribution" : "Chess Ultimate v2",
    generationMethod: isApprovedLauncher
      ? "original hand-authored MIDI rendered with MS Basic.sf3; three-pass circular render; 100 ms boundary microfade; FFmpeg libvorbis q7 encode"
      : isApprovedBattle
        ? "original three-mix hand-authored MIDI score rendered with MS Basic.sf3; three-pass circular render; 100 ms boundary microfade; FFmpeg libvorbis q7 encode"
      : isApprovedClassic
        ? "original three-mix hand-authored swung MIDI score rendered with MS Basic.sf3; three-pass circular render; 100 ms boundary microfade; FFmpeg libvorbis q7 encode"
      : isApprovedCrown
        ? "original three-mix hand-authored dark-fantasy MIDI score rendered with MS Basic.sf3; three-pass circular render; 100 ms boundary microfade; FFmpeg libvorbis q7 encode"
      : isApprovedIdle
        ? "original three-mix hand-authored gothic ceremonial MIDI score rendered with MS Basic.sf3; three-pass circular render; 100 ms boundary microfade; FFmpeg libvorbis q7 encode"
      : isSoundLibraryNotice
        ? "license and attribution notice shipped with the sampled render"
        : isSfx
      ? "project-authored deterministic 48 kHz DSP rendered by scripts/render-sfx.mjs; one transient/body/signature family per cue with no generated audio or sampled orchestral stack"
      : "deterministic offline PCM composition rendered by scripts/render-audio.mjs",
    license: isSfx ? "project-authored original DSP" : isApprovedLauncher || isApprovedBattle || isApprovedClassic || isApprovedCrown || isApprovedIdle || isSoundLibraryNotice ? "original composition; MS Basic/MuseScore_General samples under MIT with bundled attribution" : "project-authored original asset",
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}

const pieceFiles=[
  "pieces/cburnett/LICENSE-BSD-3-CLAUSE.md",
  "pieces/cburnett/PROVENANCE.json",
  "pieces/proof/knight-base.svg",
  "pieces/proof/knight-detail.svg",
  "pieces/proof/knight-head.svg",
  "pieces/proof/pawn-base.svg",
  "pieces/proof/pawn-body.svg",
  "pieces/proof/pawn-head.svg",
];
for(const relative of pieceFiles){
  const bytes=await readFile(path.join(assetRoot,relative)),metadata=relative.endsWith(".svg");
  assets.push({
    path:relative,
    status:metadata?"rejected-reference":"production-notice",
    source:metadata?"Chess Ultimate v2 authored vector geometry; Cburnett retained as an audited proportion reference":"Chess Ultimate v2 provenance records",
    generationMethod:metadata?"manually drawn and layered SVG; no generative image model":"license/provenance documentation",
    license:metadata?"project-authored original asset":"BSD-3-Clause; bundled notice and provenance",
    sha256:createHash("sha256").update(bytes).digest("hex"),
  });
}

const manifest = {
  schemaVersion: 2,
  generatedBy: "scripts/refresh-asset-manifest.mjs",
  packagingPolicy: "Only entries whose status begins with production are copied into a renderer build. Rejected concept references remain local and are never packaged.",
  assets,
};
const manifestPath=path.join(assetRoot,"manifest.json"),text=`${JSON.stringify(manifest,null,2)}\n`;
let current="";try{current=await readFile(manifestPath,"utf8");}catch{}
if(current!==text){
  const temporary=`${manifestPath}.${process.pid}.tmp`;await writeFile(temporary,text,"utf8");
  for(let attempt=0;;attempt++)try{await rename(temporary,manifestPath);break;}catch(error){if(attempt===9)throw error;await new Promise(resolve=>setTimeout(resolve,25*(attempt+1)));}
  await rm(temporary,{force:true});
}
