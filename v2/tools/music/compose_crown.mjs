import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { BAR, PPQ, renderLoop } from "./midi-render.mjs";

const BPM=80,BARS=48,root=path.resolve(import.meta.dirname,"../.."),out=path.join(root,"review/audio-clean/crown");
await mkdir(out,{recursive:true});

const D=[38,45,50,53,57],B=[34,41,46,50,53],F=[41,48,53,57,60],C=[36,43,48,52,55],G=[31,38,43,46,50],A=[33,40,45,49,52],E=[39,46,51,55,58];
const harmony=[
  D,B,G,A,D,C,B,A,
  D,F,C,G,B,G,A,A,
  D,B,F,C,G,B,A,A,
  G,E,B,A,D,C,G,A,
  D,F,B,G,E,B,A,A,
  G,B,D,C,E,G,A,D,
];
const notes=()=>[],hit=(target,bar,beat,note,velocity,duration=PPQ*.75)=>target.push([bar*BAR+beat*PPQ,duration,note,velocity]),chord=(target,bar,pitches,velocity,duration=BAR)=>pitches.forEach((note)=>hit(target,bar,0,note,velocity,duration));
const phrase=(target,bar,pitches,velocity)=>pitches.forEach((note,index)=>note!==null&&hit(target,bar,index*.5,note,velocity+(index%2)*3,PPQ*.42));

function calm(){
  const strings=notes(),harp=notes(),horn=notes(),choir=notes(),bells=notes();
  harmony.forEach((voicing,bar)=>{chord(strings,bar,voicing.slice(1).map((note)=>note+12),bar>=32?39:35);hit(harp,bar,0,voicing[0]+12,42,PPQ*1.6);hit(harp,bar,2,voicing[2]+12,36,PPQ*1.35);if(bar%8===0)chord(horn,bar,[voicing[0]+12,voicing[2]+12],39,BAR*2);if([16,32,40].includes(bar))chord(choir,bar,[voicing[2]+12,voicing[4]+12],29,BAR*2);});
  [[0,74],[12,72],[24,77],[36,70],[46,69]].forEach(([bar,note])=>hit(bells,bar,0,note,47,PPQ*2.4));
  return[{name:"Palace Strings",channel:0,program:48,notes:strings},{name:"Broken Harp",channel:1,program:46,notes:harp},{name:"Distant House Horn",channel:2,program:60,notes:horn},{name:"Veiled Choir",channel:3,program:52,notes:choir},{name:"Crown Bell",channel:4,program:14,notes:bells}];
}

function active(){
  const strings=notes(),cello=notes(),oboe=notes(),horn=notes(),drums=notes();
  harmony.forEach((voicing,bar)=>{chord(strings,bar,voicing.slice(2).map((note)=>note+12),42);for(const beat of [0,1,2,3])hit(cello,bar,beat,voicing[beat%3],beat===0?55:47,PPQ*.62);hit(drums,bar,0,36,64,PPQ*.18);hit(drums,bar,2,41,53,PPQ*.22);if(bar%8===7){hit(drums,bar,3,45,57,PPQ*.16);hit(drums,bar,3.5,47,62,PPQ*.16);}if(bar%8===4)chord(horn,bar,[voicing[0]+12,voicing[2]+12],43,BAR*1.5);});
  for(const [bar,motif] of [[2,[74,72,69,null,67,69,72,null]],[18,[77,74,72,null,70,72,69,null]],[34,[74,77,79,77,74,72,69,null]],[44,[81,79,77,74,72,69,67,null]]])phrase(oboe,bar,motif,55);
  return[{name:"Road Strings",channel:0,program:49,notes:strings},{name:"Iron Cello",channel:1,program:42,notes:cello},{name:"Veils Oboe",channel:2,program:68,notes:oboe},{name:"Ash Horn",channel:3,program:60,notes:horn},{name:"Court Drums",channel:9,program:0,notes:drums}];
}

function crisis(){
  const tremolo=notes(),brass=notes(),choir=notes(),timpani=notes(),drums=notes();
  harmony.forEach((voicing,bar)=>{chord(tremolo,bar,voicing.slice(1).map((note)=>note+12),49);chord(brass,bar,[voicing[0]+12,voicing[2]+12,voicing[4]+12],44);for(const beat of [0,1.5,2,3.5])hit(drums,bar,beat,beat===0?36:beat===2?41:45,beat===0?76:61,PPQ*.18);if(bar%4===0)hit(timpani,bar,0,voicing[0],69,PPQ*1.1);if([8,10,24,26,40,42].includes(bar))chord(choir,bar,[voicing[2]+12,voicing[4]+12],36,BAR*2);});
  for(const [bar,motif] of [[6,[74,77,81,79,77,74,72,null]],[22,[69,72,74,77,76,74,72,null]],[38,[77,81,84,81,79,77,74,null]],[46,[81,79,77,74,72,69,66,62]]])phrase(tremolo,bar,motif,66);
  return[{name:"King Tremolo",channel:0,program:44,notes:tremolo},{name:"Royal Brass",channel:1,program:61,notes:brass},{name:"Shattered Choir",channel:2,program:52,notes:choir},{name:"Throne Timpani",channel:3,program:47,notes:timpani},{name:"Boss Drums",channel:9,program:0,notes:drums}];
}

const mixes=[
  await renderLoop({title:"Road to the Broken Crown - Palace",bpm:BPM,bars:BARS,tracks:calm(),outputDirectory:out,filename:"atmosphere",volume:1.34}),
  await renderLoop({title:"Road to the Broken Crown - Trial",bpm:BPM,bars:BARS,tracks:active(),outputDirectory:out,filename:"pulse",volume:1.18}),
  await renderLoop({title:"Road to the Broken Crown - King",bpm:BPM,bars:BARS,tracks:crisis(),outputDirectory:out,filename:"crisis",volume:1.02}),
];
await writeFile(path.join(out,"composition.json"),`${JSON.stringify({schemaVersion:1,mode:"crown-run",method:"Original hand-authored MIDI; deterministic sampled rendering; no generative AI",key:"D minor",structure:"six aligned eight-bar palace sections",renderer:"MuseScore Studio 4.7.4.260706075",soundLibrary:"MS Basic.sf3",soundLibraryLicense:"MIT with bundled attribution",mixes},null,2)}\n`);
console.log(mixes.map(({ogg})=>ogg).join("\n"));
