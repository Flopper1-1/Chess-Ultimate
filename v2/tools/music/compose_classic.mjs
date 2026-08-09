import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { BAR, PPQ, renderLoop } from "./midi-render.mjs";

const BPM=104,BARS=48,root=path.resolve(import.meta.dirname,"../.."),out=path.join(root,"review/audio-clean/classic");
await mkdir(out,{recursive:true});
const harmony=[
  [38,41,45,48,52],[43,46,50,53,57],[45,49,52,55,58],[38,41,45,48,52],
  [34,38,41,45,48],[43,46,50,53,57],[45,49,52,55,58],[45,48,52,55,58],
  [38,41,45,48,52],[41,45,48,52,55],[43,46,50,53,57],[45,49,52,55,58],
  [38,41,45,48,52],[36,40,43,47,50],[34,38,41,45,48],[45,49,52,55,58],
  [43,46,50,53,57],[38,41,45,48,52],[41,45,48,52,55],[45,49,52,55,58],
  [34,38,41,45,48],[36,40,43,47,50],[43,46,50,53,57],[45,49,52,55,58],
  [38,41,45,48,52],[34,38,41,45,48],[43,46,50,53,57],[45,49,52,55,58],
  [41,45,48,52,55],[36,40,43,47,50],[34,38,41,45,48],[45,49,52,55,58],
  [38,41,45,48,52],[43,46,50,53,57],[41,45,48,52,55],[45,49,52,55,58],
  [34,38,41,45,48],[38,41,45,48,52],[43,46,50,53,57],[45,49,52,55,58],
  [38,41,45,48,52],[36,40,43,47,50],[34,38,41,45,48],[45,49,52,55,58],
  [43,46,50,53,57],[41,45,48,52,55],[34,38,41,45,48],[45,49,52,55,58],
];
const notes=()=>[],hit=(target,bar,beat,note,velocity,duration=PPQ*.72)=>target.push([bar*BAR+beat*PPQ,duration,note,velocity]),voicing=(target,bar,beat,pitches,velocity,duration=PPQ*1.7)=>pitches.forEach((note)=>hit(target,bar,beat,note,velocity,duration));
const phrase=(target,bar,pitches,velocity)=>{const swing=[0,.67,1,1.67,2,2.67,3,3.67];pitches.forEach((note,index)=>note!==null&&hit(target,bar,swing[index],note,velocity,PPQ*.48));};

function calm(){
  const piano=notes(),bass=notes(),vibes=notes(),brushes=notes();
  harmony.forEach((chord,bar)=>{voicing(piano,bar,0,chord.slice(1).map((n)=>n+12),35);voicing(piano,bar,2,chord.slice(2).map((n)=>n+12),31,PPQ*1.45);hit(bass,bar,0,chord[0],48,PPQ*1.8);hit(bass,bar,2,chord[2],44,PPQ*1.7);for(const beat of [0,1,2,3])hit(brushes,bar,beat,42,25,PPQ*.18);});
  for(const bar of [0,14,24,38,46])phrase(vibes,bar,[74,null,72,69,null,67,69,null],50);
  return [{name:"Velvet Electric Piano",channel:0,program:4,notes:piano},{name:"Upright Bass",channel:1,program:32,notes:bass},{name:"Ossuary Vibraphone",channel:2,program:11,notes:vibes},{name:"Brush Kit",channel:9,program:40,notes:brushes}];
}
function active(){
  const piano=notes(),bass=notes(),trumpet=notes(),drums=notes();
  harmony.forEach((chord,bar)=>{for(const beat of [0,1.67,3])voicing(piano,bar,beat,chord.slice(1).map((n)=>n+12),beat===0?43:37,PPQ*.62);for(let beat=0;beat<4;beat++)hit(bass,bar,beat,chord[beat%chord.length],52,PPQ*.78);for(const beat of [0,1,2,3])hit(drums,bar,beat,51,33,PPQ*.18);hit(drums,bar,1,38,41,PPQ*.16);hit(drums,bar,3,38,45,PPQ*.16);});
  for(const bar of [4,12,20,32,44])phrase(trumpet,bar,[62,65,69,null,67,65,64,null],58);
  return [{name:"Noir Piano",channel:0,program:0,notes:piano},{name:"Walking Bass",channel:1,program:32,notes:bass},{name:"Muted Royal Brass",channel:2,program:59,notes:trumpet},{name:"Velvet Drum Kit",channel:9,program:40,notes:drums}];
}
function crisis(){
  const guitar=notes(),bass=notes(),sax=notes(),organ=notes(),drums=notes();
  harmony.forEach((chord,bar)=>{for(const beat of [0,.67,2,2.67])voicing(guitar,bar,beat,chord.slice(2).map((n)=>n+12),45,PPQ*.46);for(let beat=0;beat<4;beat++)hit(bass,bar,beat,chord[(beat+1)%chord.length],56,PPQ*.7);if(bar%8<4)voicing(organ,bar,0,[chord[1]+12,chord[3]+12],31,BAR);for(const beat of [0,1,2,3])hit(drums,bar,beat,51,43,PPQ*.2);hit(drums,bar,0,36,57,PPQ*.16);hit(drums,bar,1,38,54,PPQ*.16);hit(drums,bar,2.67,36,48,PPQ*.16);hit(drums,bar,3,38,59,PPQ*.16);});
  for(const bar of [2,10,18,26,34,42,46])phrase(sax,bar,[69,72,74,72,69,67,65,null],64);
  return [{name:"Midnight Jazz Guitar",channel:0,program:26,notes:guitar},{name:"Running Contrabass",channel:1,program:32,notes:bass},{name:"Ossuary Tenor",channel:2,program:66,notes:sax},{name:"Smoke Organ",channel:3,program:17,notes:organ},{name:"Noir Crisis Kit",channel:9,program:40,notes:drums}];
}
const mixes=[await renderLoop({title:"Velvet Ossuary - Smoke",bpm:BPM,bars:BARS,tracks:calm(),outputDirectory:out,filename:"atmosphere",volume:1.92}),await renderLoop({title:"Velvet Ossuary - Wager",bpm:BPM,bars:BARS,tracks:active(),outputDirectory:out,filename:"pulse",volume:2.04}),await renderLoop({title:"Velvet Ossuary - Chain",bpm:BPM,bars:BARS,tracks:crisis(),outputDirectory:out,filename:"crisis",volume:1.52})];
await writeFile(path.join(out,"composition.json"),`${JSON.stringify({schemaVersion:1,mode:"joker-classic",method:"Original hand-authored swung MIDI; deterministic sampled rendering; no generative AI",key:"D minor",structure:"six aligned eight-bar noir sections",renderer:"MuseScore Studio 4.7.4.260706075",soundLibrary:"MS Basic.sf3",soundLibraryLicense:"MIT with bundled attribution",mixes},null,2)}\n`);
console.log(mixes.map(({ogg})=>ogg).join("\n"));
