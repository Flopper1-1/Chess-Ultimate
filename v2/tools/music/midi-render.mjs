import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const PPQ = 480;
export const BAR = PPQ * 4;

function vlq(value) {
  const bytes = [value & 127];
  while ((value >>= 7)) bytes.unshift((value & 127) | 128);
  return bytes;
}

function chunk(name, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  return Buffer.concat([Buffer.from(name), length, data]);
}

function midiTrack({ name, channel, program, notes }, endTick) {
  const label = Buffer.from(name);
  const events = [
    { tick: 0, order: 0, data: [0xff,0x03,label.length,...label] },
    { tick: 0, order: 1, data: [0xc0|channel,program] },
    { tick: 0, order: 2, data: [0xb0|channel,7,100] },
    { tick: 0, order: 3, data: [0xb0|channel,91,64] },
  ];
  for (const [tick,duration,note,velocity] of notes) {
    events.push(
      { tick, order: 5, data: [0x90|channel,note,velocity] },
      { tick: tick + duration, order: 4, data: [0x80|channel,note,0] },
    );
  }
  events.sort((a,b) => a.tick-b.tick || a.order-b.order);
  let previous = 0;
  const bytes = [];
  for (const event of events) {
    bytes.push(...vlq(event.tick-previous),...event.data);
    previous = event.tick;
  }
  bytes.push(...vlq(Math.max(0,endTick-previous)),0xff,0x2f,0);
  return chunk("MTrk",Buffer.from(bytes));
}

function makeMidi(bpm, bars, tracks, cycles) {
  const loopTicks = bars * BAR;
  const expanded = tracks.map((definition) => ({
    ...definition,
    notes: Array.from({length:cycles},(_,cycle) => definition.notes.map(([tick,duration,note,velocity]) => [tick+cycle*loopTicks,duration,note,velocity])).flat(),
  }));
  const tempo = Math.round(60_000_000/bpm), endTick = loopTicks*cycles;
  const tempoBytes = [0,0xff,0x51,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255,0,0xff,0x58,4,4,2,24,8,...vlq(endTick),0xff,0x2f,0];
  const parts = [chunk("MTrk",Buffer.from(tempoBytes)),...expanded.map((track) => midiTrack(track,endTick))];
  const header = Buffer.alloc(6);
  header.writeUInt16BE(1,0);
  header.writeUInt16BE(parts.length,2);
  header.writeUInt16BE(PPQ,4);
  return Buffer.concat([chunk("MThd",header),...parts]);
}

function museScorePath() {
  const candidates = [
    process.env.MUSESCORE_PATH,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA,"ChessUltimateDevTools/MuseScorePortable-4.7.4/App/MuseScore/bin/MuseScore4.exe"),
    "C:\\Program Files\\MuseScore 4\\bin\\MuseScore4.exe",
  ].filter(Boolean);
  return candidates.find((candidate) => spawnSync(candidate,["--version"],{windowsHide:true,timeout:10_000}).status===0);
}

function wavBoundary(bytes) {
  let offset = 12;
  while (offset+8<bytes.length && bytes.toString("ascii",offset,offset+4)!=="data") offset += 8+bytes.readUInt32LE(offset+4);
  if (offset+8>=bytes.length) throw new Error("Rendered WAV has no PCM data chunk");
  const size=bytes.readUInt32LE(offset+4);offset+=8;
  const sample=(at)=>{const value=bytes[at]|bytes[at+1]<<8|bytes[at+2]<<16;return value&0x800000?value-0x1000000:value;};
  const last=offset+size-6;
  return Math.max(Math.abs(sample(offset)-sample(last)),Math.abs(sample(offset+3)-sample(last+3)))/0x800000;
}

export async function renderLoop({ title, bpm, bars, tracks, outputDirectory, filename, volume=1 }) {
  const renderer=museScorePath();
  if(!renderer)throw new Error("MuseScore Studio is required to render authored music");
  await mkdir(outputDirectory,{recursive:true});
  const midiPath=path.join(outputDirectory,`${filename}.mid`),raw=path.join(outputDirectory,`${filename}.raw.wav`),wav=path.join(outputDirectory,`${filename}.wav`),ogg=path.join(outputDirectory,`${filename}.ogg`);
  await writeFile(midiPath,makeMidi(bpm,bars,tracks,3));
  const rendered=spawnSync(renderer,["-o",raw,midiPath],{stdio:"inherit",windowsHide:true,timeout:180_000});
  if(rendered.status!==0)throw new Error(`MuseScore render failed for ${filename}`);
  const seconds=bars*4*60/bpm,start=seconds+.1,filters=`highpass=f=28,lowpass=f=16000,volume=${volume},atrim=start=${start}:end=${start+seconds},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.10,afade=t=out:st=${seconds-.1}:d=0.10`;
  const mastered=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-i",raw,"-af",filters,"-ar","48000","-ac","2","-c:a","pcm_s24le",wav],{stdio:"inherit",windowsHide:true});
  if(mastered.status!==0)throw new Error(`FFmpeg master failed for ${filename}`);
  const encoded=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-i",wav,"-c:a","libvorbis","-q:a","7",ogg],{stdio:"inherit",windowsHide:true});
  if(encoded.status!==0)throw new Error(`Vorbis encode failed for ${filename}`);
  await rm(raw,{force:true});
  const wavBytes=await readFile(wav),oggBytes=await readFile(ogg),boundaryStep=wavBoundary(wavBytes);
  if(boundaryStep>.02)throw new Error(`Loop boundary is discontinuous: ${boundaryStep}`);
  return {title,bpm,bars,durationSeconds:seconds,boundaryStep,midi:midiPath,wav,ogg,wavSha256:createHash("sha256").update(wavBytes).digest("hex"),oggSha256:createHash("sha256").update(oggBytes).digest("hex")};
}

export async function renderSampleBank({ bpm=120, bars, tracks, outputDirectory, filename }) {
  const renderer=museScorePath();
  if(!renderer)throw new Error("MuseScore Studio is required to render sampled SFX");
  await mkdir(outputDirectory,{recursive:true});
  const midiPath=path.join(outputDirectory,`${filename}.mid`),raw=path.join(outputDirectory,`${filename}.raw.wav`),wav=path.join(outputDirectory,`${filename}.wav`);
  await writeFile(midiPath,makeMidi(bpm,bars,tracks,1));
  const rendered=spawnSync(renderer,["-o",raw,midiPath],{stdio:"inherit",windowsHide:true,timeout:180_000});
  if(rendered.status!==0)throw new Error(`MuseScore render failed for ${filename}`);
  const seconds=bars*4*60/bpm,mastered=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-i",raw,"-af",`atrim=start=0.1:end=${seconds+0.1},asetpts=PTS-STARTPTS,highpass=f=28,lowpass=f=16000`,"-ar","48000","-ac","2","-c:a","pcm_s24le",wav],{stdio:"inherit",windowsHide:true});
  if(mastered.status!==0)throw new Error(`FFmpeg master failed for ${filename}`);
  await rm(raw,{force:true});
  return wav;
}
