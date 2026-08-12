import { spawnSync } from "node:child_process";
import { rename, rm } from "node:fs/promises";
import path from "node:path";
import { PPQ, renderSampleBank } from "../tools/music/midi-render.mjs";

const ROOT=path.resolve(import.meta.dirname,".."),SFX=path.join(ROOT,"assets","v2","audio","sfx"),REVIEW=path.join(ROOT,"review","sfx-sample-bank"),BPM=120,SLOT=3,TICKS_PER_SECOND=PPQ*BPM/60;
const base=spawnSync(process.execPath,[path.join(ROOT,"scripts","render-sfx.mjs")],{stdio:"inherit",windowsHide:true});
if(base.status!==0)throw new Error("Base DSP render failed");
const tracks={
  drums:{name:"Impact percussion",channel:9,program:0,notes:[]},
  hit:{name:"Orchestral impact",channel:0,program:55,notes:[]},
  bell:{name:"Tubular bell",channel:1,program:14,notes:[]},
  brass:{name:"Low brass",channel:2,program:60,notes:[]},
  strings:{name:"Strings",channel:3,program:48,notes:[]},
  harp:{name:"Harp",channel:4,program:46,notes:[]},
};
const targets=[];
const add=(track,tick,duration,note,velocity)=>tracks[track].notes.push([tick,duration,note,velocity]);
const strike=(name,category,kind,variation=1)=>{
  const slot=targets.length,tick=Math.round(slot*SLOT*TICKS_PER_SECOND),short=PPQ/5,medium=PPQ/2,pitch=variation%2;
  if(category==="move"){
    if(kind==="pawn"){add("drums",tick,short,variation%2?76:77,72);add("harp",tick+PPQ/7,short,48+pitch,46);}
    if(kind==="knight"){add("strings",tick,medium,55+pitch,72);add("drums",tick+PPQ/6,short,81,56);}
    if(kind==="bishop"){for(const [step,note] of [[0,64],[1,71],[2,76]])add("harp",tick+step*PPQ/9,short,note+pitch,55-step*4);}
    if(kind==="rook"){add("drums",tick,medium,41+pitch,78);add("brass",tick,medium,36+pitch,53);}
    if(kind==="queen"){for(const note of [60,67,72])add("harp",tick,medium,note+pitch,46);add("bell",tick+PPQ/5,medium,72+pitch,48);}
    if(kind==="king"){add("drums",tick,medium,43,72);for(const note of [36,43])add("brass",tick,PPQ,note+pitch,48);}
  }else if(category==="capture"){
    add("drums",tick,medium,variation%2?35:36,105);add("hit",tick,PPQ,44+({pawn:0,knight:3,bishop:5,rook:-5,queen:7,king:-7}[kind]??0)+pitch,kind==="pawn"?74:95);
    if(kind==="pawn")add("drums",tick+PPQ/10,short,38,77);
    if(kind==="knight"){add("drums",tick+PPQ/12,medium,49,84);add("strings",tick,PPQ,57+pitch,75);}
    if(kind==="bishop"){add("drums",tick,medium,52,73);add("bell",tick+PPQ/10,PPQ,76+pitch,67);}
    if(kind==="rook"){add("drums",tick,PPQ,41,104);add("brass",tick,PPQ*2,31+pitch,86);}
    if(kind==="queen"){add("drums",tick,PPQ,57,101);for(const note of [48,55,60])add("brass",tick,PPQ*2,note+pitch,78);add("bell",tick+PPQ/8,PPQ*2,79,68);}
    if(kind==="king"){add("drums",tick,PPQ,57,112);for(const note of [29,36,41])add("brass",tick,PPQ*3,note,88);add("bell",tick+PPQ/8,PPQ*3,67,82);}
  }else if(category==="victim"){
    add("drums",tick,medium,kind==="rook"?41:kind==="queen"||kind==="king"?43:38,55+variation*5);
    if(kind==="knight"||kind==="bishop")add("strings",tick,PPQ,49+pitch,45);
    if(kind==="queen"||kind==="king")add("bell",tick,PPQ*2,kind==="king"?55:67,58);
    if(kind==="rook")add("brass",tick,PPQ,31,52);
  }else{
    if(kind==="check"){add("hit",tick,PPQ,55,91);add("bell",tick+PPQ/8,PPQ*2,79,68);}
    if(kind==="checkmate"){add("drums",tick,PPQ,36,116);add("drums",tick,PPQ,57,108);for(const note of [29,36,41])add("brass",tick,PPQ*3,note,92);add("bell",tick+PPQ/8,PPQ*3,67,85);}
    if(kind==="promotion"){for(const [step,note] of [[0,60],[1,67],[2,72],[3,79]])add("harp",tick+step*PPQ/5,medium,note,69);add("bell",tick+PPQ,PPQ*2,84,76);}
    if(kind==="explosion"){add("drums",tick,PPQ,36,120);add("drums",tick,PPQ,57,114);add("hit",tick,PPQ*2,36,104);}
    if(kind==="royal"){for(const note of [36,43,48])add("brass",tick,PPQ*3,note,72);add("bell",tick+PPQ/5,PPQ*3,72,82);}
    if(kind==="card"){add("drums",tick,short,76,57);for(const [step,note] of [[0,72],[1,79],[2,84]])add("harp",tick+step*PPQ/8,medium,note,56);}
    if(kind==="ui"){add("drums",tick,short,76,42);add("harp",tick,short,84,38);}
  }
  targets.push({name,slot,category});
};

for(const kind of ["pawn","knight","bishop","rook","queen","king"])for(let variation=1;variation<=2;variation++)strike(`move-${kind}-${variation}`,"move",kind,variation);
for(const kind of ["pawn","knight","bishop","rook","queen","king"])for(let variation=1;variation<=4;variation++)strike(`capture-${kind}-${variation}`,"capture",kind,variation);
for(const kind of ["pawn","knight","bishop","rook","queen","king"])for(let variation=1;variation<=2;variation++)strike(`victim-${kind}-${variation}`,"victim",kind,variation);
for(const name of ["check","checkmate","promotion","explosion","royal","card","ui"])strike(name,"semantic",name);

const bars=Math.ceil(targets.length*SLOT/2),bank=await renderSampleBank({bpm:BPM,bars,tracks:Object.values(tracks),outputDirectory:REVIEW,filename:"ultimate-impact-bank"});
for(const {name,slot,category} of targets){
  const source=path.join(SFX,`${name}.wav`),temporary=path.join(SFX,`${name}.sampled.wav`),duration=Number(spawnSync("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",source],{encoding:"utf8",windowsHide:true}).stdout.trim()),sampleGain=category==="move"?.58:category==="victim"?.62:.88,dspGain=category==="move"?.52:.38;
  const mixed=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-i",source,"-ss",String(slot*SLOT),"-t",String(duration),"-i",bank,"-filter_complex",`[0:a]volume=${dspGain}[d];[1:a]volume=${sampleGain}[s];[d][s]amix=inputs=2:duration=first:normalize=0,alimiter=limit=.88[out]`,"-map","[out]","-ar","48000","-ac","2","-c:a","pcm_s24le",temporary],{stdio:"inherit",windowsHide:true});
  if(mixed.status!==0)throw new Error(`Sample mix failed for ${name}`);await rm(source,{force:true});await rename(temporary,source);
}
