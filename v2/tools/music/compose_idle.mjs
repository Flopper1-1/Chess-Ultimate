import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { BAR, PPQ, renderLoop } from "./midi-render.mjs";

const BPM=60,BARS=48,root=path.resolve(import.meta.dirname,"../.."),out=path.join(root,"review/audio-clean/idle");
await mkdir(out,{recursive:true});

const D=[26,33,38,41,45],G=[31,38,43,46,50],B=[34,41,46,50,53],A=[33,40,45,49,52],C=[36,43,48,52,55],E=[27,34,39,43,46],F=[29,36,41,45,48];
const harmony=[
  D,D,G,A,D,B,G,A,
  D,C,B,A,G,E,A,A,
  D,F,C,G,B,G,A,D,
  E,B,G,A,D,C,G,A,
  D,B,F,C,E,G,A,A,
  G,E,B,A,D,G,A,D,
];
const notes=()=>[],hit=(target,bar,beat,note,velocity,duration=PPQ*.8)=>target.push([bar*BAR+beat*PPQ,duration,note,velocity]),chord=(target,bar,pitches,velocity,duration=BAR)=>pitches.forEach((note)=>hit(target,bar,0,note,velocity,duration));
const toll=(target,bar,note,velocity)=>{hit(target,bar,0,note,velocity,PPQ*2.6);hit(target,bar,2.75,note+7,Math.max(20,velocity-8),PPQ*1.1);};

function calm(){
  const organ=notes(),strings=notes(),choir=notes(),bells=notes();
  harmony.forEach((voicing,bar)=>{chord(organ,bar,[voicing[0],voicing[1],voicing[2],voicing[4]],bar%8===0?43:36);chord(strings,bar,voicing.slice(2).map((note)=>note+12),30);if([8,24,40].includes(bar))chord(choir,bar,[voicing[2]+12,voicing[4]+12],25,BAR*3);});
  [[0,62],[12,65],[24,60],[36,58],[46,57]].forEach(([bar,note])=>toll(bells,bar,note,43));
  return[{name:"Obsidian Pipe Organ",channel:0,program:19,notes:organ},{name:"Bowed Court Strings",channel:1,program:48,notes:strings},{name:"Stone Choir",channel:2,program:52,notes:choir},{name:"Dynasty Bells",channel:3,program:14,notes:bells}];
}

function active(){
  const organ=notes(),cello=notes(),viola=notes(),bells=notes(),drums=notes();
  harmony.forEach((voicing,bar)=>{chord(organ,bar,[voicing[0],voicing[2],voicing[4]],40);for(const beat of [0,2])hit(cello,bar,beat,voicing[beat===0?0:1],49,PPQ*1.35);for(const beat of [1,3])hit(viola,bar,beat,voicing[2]+12,36,PPQ*.7);hit(drums,bar,0,36,51,PPQ*.22);hit(drums,bar,2,41,43,PPQ*.25);if(bar%8===6)toll(bells,bar,voicing[4]+12,45);});
  return[{name:"Clockwork Organ",channel:0,program:19,notes:organ},{name:"Hourglass Cello",channel:1,program:42,notes:cello},{name:"Parallel Viola",channel:2,program:41,notes:viola},{name:"Rival Bells",channel:3,program:14,notes:bells},{name:"Ritual Pulse",channel:9,program:0,notes:drums}];
}

function crisis(){
  const organ=notes(),tremolo=notes(),brass=notes(),choir=notes(),timpani=notes(),drums=notes();
  harmony.forEach((voicing,bar)=>{chord(organ,bar,voicing,47);chord(tremolo,bar,voicing.slice(1).map((note)=>note+12),44);chord(brass,bar,[voicing[0]+12,voicing[2]+12,voicing[4]+12],39);if(bar%4===0)hit(timpani,bar,0,voicing[0]+12,65,PPQ*1.2);for(const beat of [0,1.5,2,3.5])hit(drums,bar,beat,beat===0?36:45,beat===0?67:51,PPQ*.2);if([8,10,24,26,40,42].includes(bar))chord(choir,bar,[voicing[1]+12,voicing[3]+12,voicing[4]+12],34,BAR*2);});
  return[{name:"Throne Organ",channel:0,program:19,notes:organ},{name:"Ascending Tremolo",channel:1,program:44,notes:tremolo},{name:"Rival Brass",channel:2,program:61,notes:brass},{name:"Ascension Choir",channel:3,program:52,notes:choir},{name:"Throne Timpani",channel:4,program:47,notes:timpani},{name:"Ceremonial Drums",channel:9,program:0,notes:drums}];
}

const mixes=[
  await renderLoop({title:"Obsidian Court - Vigil",bpm:BPM,bars:BARS,tracks:calm(),outputDirectory:out,filename:"atmosphere",volume:1.38}),
  await renderLoop({title:"Obsidian Court - Dynasty",bpm:BPM,bars:BARS,tracks:active(),outputDirectory:out,filename:"pulse",volume:1.2}),
  await renderLoop({title:"Obsidian Court - Throne",bpm:BPM,bars:BARS,tracks:crisis(),outputDirectory:out,filename:"crisis",volume:1.0}),
];
await writeFile(path.join(out,"composition.json"),`${JSON.stringify({schemaVersion:1,mode:"regicide-eternal",method:"Original hand-authored MIDI; deterministic sampled rendering; no generative AI",key:"D minor",structure:"six aligned eight-bar dynasty sections",renderer:"MuseScore Studio 4.7.4.260706075",soundLibrary:"MS Basic.sf3",soundLibraryLicense:"MIT with bundled attribution",mixes},null,2)}\n`);
console.log(mixes.map(({ogg})=>ogg).join("\n"));
