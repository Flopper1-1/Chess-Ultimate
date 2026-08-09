import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { BAR, PPQ, renderLoop } from "./midi-render.mjs";

const BPM=96,BARS=48,root=path.resolve(import.meta.dirname,"../.."),out=path.join(root,"review/audio-clean/battle");
await mkdir(out,{recursive:true});
const harmony=[
  [38,45,50,53,57],[34,41,46,50,53],[31,38,43,46,50],[33,40,45,49,52],
  [38,45,50,53,57],[36,43,48,52,55],[34,41,46,50,53],[33,40,45,49,52],
  [38,45,50,53,57],[34,41,46,50,53],[36,43,48,52,55],[33,40,45,49,52],
  [31,38,43,46,50],[34,41,46,50,53],[40,47,52,55,58],[33,40,45,49,52],
  [38,45,50,53,57],[36,43,48,52,55],[31,38,43,46,50],[33,40,45,49,52],
  [38,45,50,53,57],[41,48,53,57,60],[34,41,46,50,53],[33,40,45,49,52],
  [31,38,43,46,50],[39,46,51,55,58],[34,41,46,50,53],[33,40,45,49,52],
  [38,45,50,53,57],[36,43,48,52,55],[40,47,52,55,58],[33,40,45,49,52],
  [38,45,50,53,57],[34,41,46,50,53],[41,48,53,57,60],[36,43,48,52,55],
  [31,38,43,46,50],[38,45,50,53,57],[40,47,52,55,58],[33,40,45,49,52],
  [38,45,50,53,57],[36,43,48,52,55],[34,41,46,50,53],[33,40,45,49,52],
  [31,38,43,46,50],[41,48,53,57,60],[40,47,52,55,58],[33,40,45,49,52],
];

const notes=()=>[];
const chord=(target,bar,pitches,velocity,duration=BAR)=>pitches.forEach((pitch)=>target.push([bar*BAR,duration,pitch,velocity]));
const strike=(target,bar,beat,note,velocity,duration=PPQ*.42)=>target.push([bar*BAR+beat*PPQ,duration,note,velocity]);
const motif=(target,bar,pitches,velocity)=>pitches.forEach((pitch,index)=>pitch!==null&&target.push([bar*BAR+index*PPQ,PPQ*.78,pitch,velocity+(index%3)*2]));

function calm(){
  const organ=notes(),low=notes(),choir=notes(),bells=notes();
  harmony.forEach((pitches,bar)=>{chord(organ,bar,pitches,bar>=32?48:42);low.push([bar*BAR,BAR,pitches[0],52]);if([8,16,32,40].includes(bar))chord(choir,bar,[pitches[2]+12,pitches[4]+12],31,BAR*2);});
  [[0,74],[16,70],[32,74],[46,69]].forEach(([bar,note])=>strike(bells,bar,0,note,55,PPQ*2));
  return [{name:"Iron Cathedral Organ",channel:0,program:19,notes:organ},{name:"Low Court Strings",channel:1,program:42,notes:low},{name:"Distant War Choir",channel:2,program:52,notes:choir},{name:"Iron Bells",channel:3,program:14,notes:bells}];
}

function active(){
  const strings=notes(),cello=notes(),horn=notes(),drums=notes();
  harmony.forEach((pitches,bar)=>{chord(strings,bar,pitches.slice(2).map((note)=>note+12),42);for(let beat=0;beat<4;beat++)strike(cello,bar,beat,pitches[beat%2],54,PPQ*.62);strike(drums,bar,0,36,72);strike(drums,bar,2,41,64);if(bar%8===7){strike(drums,bar,3,45,72);strike(drums,bar,3.5,47,76);}});
  for(const bar of [2,18,34,42])motif(horn,bar,[62,65,64,69,null,67,65,null],62);
  return [{name:"War Strings",channel:0,program:49,notes:strings},{name:"Cello Engine",channel:1,program:42,notes:cello},{name:"Cathedral Horn",channel:2,program:60,notes:horn},{name:"War Drums",channel:9,program:0,notes:drums}];
}

function crisis(){
  const strings=notes(),brass=notes(),choir=notes(),timpani=notes(),drums=notes();
  harmony.forEach((pitches,bar)=>{chord(strings,bar,pitches.slice(1).map((note)=>note+12),50);chord(brass,bar,[pitches[0]+12,pitches[2]+12,pitches[4]+12],46);for(const beat of [0,1.5,2,3.5])strike(drums,bar,beat,beat===0?36:beat===2?41:45,beat===0?82:69);if(bar%4===0)strike(timpani,bar,0,pitches[0],72,PPQ);if([8,10,24,26,40,42].includes(bar))chord(choir,bar,[pitches[2]+12,pitches[4]+12],38,BAR*2);});
  for(const bar of [6,22,38,46])motif(strings,bar,[74,77,76,81,79,77,76,null],70);
  return [{name:"Crisis Strings",channel:0,program:48,notes:strings},{name:"Royal Brass",channel:1,program:61,notes:brass},{name:"War Choir",channel:2,program:52,notes:choir},{name:"Timpani",channel:3,program:47,notes:timpani},{name:"Siege Drums",channel:9,program:0,notes:drums}];
}

const mixes=[
  await renderLoop({title:"Iron Cathedral - Tension",bpm:BPM,bars:BARS,tracks:calm(),outputDirectory:out,filename:"atmosphere",volume:1.12}),
  await renderLoop({title:"Iron Cathedral - War Pulse",bpm:BPM,bars:BARS,tracks:active(),outputDirectory:out,filename:"pulse",volume:1.02}),
  await renderLoop({title:"Iron Cathedral - Crisis",bpm:BPM,bars:BARS,tracks:crisis(),outputDirectory:out,filename:"crisis",volume:.92}),
];
await writeFile(path.join(out,"composition.json"),`${JSON.stringify({schemaVersion:1,mode:"battle",method:"Original hand-authored MIDI; deterministic sampled rendering; no generative AI",key:"D minor",structure:"six aligned eight-bar sections",renderer:"MuseScore Studio 4.7.4.260706075",soundLibrary:"MS Basic.sf3",soundLibraryLicense:"MIT with bundled attribution",mixes},null,2)}\n`);
console.log(mixes.map(({ogg})=>ogg).join("\n"));
