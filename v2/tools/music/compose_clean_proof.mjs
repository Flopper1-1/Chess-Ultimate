import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const PPQ = 480;
const BAR = PPQ * 4;
const BPM = 60;
const LOOP_BARS = 48;
const LOOP_SECONDS = LOOP_BARS * 4 * 60 / BPM;
const LOOP_ROTATION_SECONDS = .1;
const root = path.resolve(import.meta.dirname, "../..");
const out = path.join(root, "review/audio-clean/menu");
await mkdir(out, { recursive: true });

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

function track(name, channel, program, notes) {
  const label = Buffer.from(name);
  const events = [
    { tick: 0, order: 0, data: [0xff, 0x03, label.length, ...label] },
    { tick: 0, order: 1, data: [0xc0 | channel, program] },
    { tick: 0, order: 2, data: [0xb0 | channel, 7, 100] },
    { tick: 0, order: 3, data: [0xb0 | channel, 91, 68] },
  ];
  for (const [tick, duration, note, velocity] of notes) {
    events.push(
      { tick, order: 5, data: [0x90 | channel, note, velocity] },
      { tick: tick + duration, order: 4, data: [0x80 | channel, note, 0] },
    );
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  let previous = 0;
  const bytes = [];
  for (const event of events) {
    bytes.push(...vlq(event.tick - previous), ...event.data);
    previous = event.tick;
  }
  bytes.push(0, 0xff, 0x2f, 0);
  return chunk("MTrk", Buffer.from(bytes));
}

function addChord(notes, bar, pitches, velocity, duration = BAR) {
  for (const pitch of pitches) notes.push([bar * BAR, duration, pitch, velocity]);
}

function addPhrase(notes, bar, pitches, velocity = 67) {
  const shifts = [0, 7, -4, 5, -6, 3, -2, 6];
  pitches.forEach((pitch, index) => {
    if (pitch === null) return;
    const shift = shifts[index % shifts.length];
    notes.push([bar * BAR + index * PPQ + shift, Math.round(PPQ * .84), pitch, velocity + index % 3 * 2]);
  });
}

const harmony = [
  [38,45,50,53,57], [34,41,46,50,53], [31,38,43,46,50], [33,40,45,50,52],
  [38,45,50,53,57], [41,48,53,57,60], [36,43,48,52,55], [33,40,45,49,52],
  [38,45,50,53,57], [34,41,46,50,53], [31,38,43,46,50], [33,40,45,50,52],
  [38,45,50,53,57], [36,43,48,52,55], [34,41,46,50,53], [33,40,45,49,52],
  [31,38,43,46,50], [41,48,53,57,60], [39,46,51,55,58], [34,41,46,50,53],
  [36,43,48,51,55], [31,38,43,46,50], [33,40,45,50,52], [33,40,45,49,52],
  [38,45,50,53,57], [36,43,48,52,55], [34,41,46,50,53], [33,40,45,49,52],
  [31,38,43,46,50], [41,48,53,57,60], [40,47,52,55,59], [33,40,45,49,52],
  [38,45,50,53,57], [34,41,46,50,53], [41,48,53,57,60], [36,43,48,52,55],
  [31,38,43,46,50], [41,45,50,53,57], [34,41,46,50,53], [33,40,45,49,52],
  [38,45,50,53,57], [36,43,48,52,55], [34,41,46,50,53], [33,40,45,49,52],
  [31,38,43,46,50], [41,48,53,57,60], [40,47,52,55,58], [33,40,45,49,52],
];

const phrases = new Map([
  [2, [62,65,69,67,65,64,62,null]],
  [6, [60,64,67,65,64,61,57,null]],
  [12, [62,null,65,null,64,null,61,null]],
  [26, [65,64,62,null,58,62,65,null]],
  [34, [62,null,69,67,null,65,64,null]],
  [42, [62,65,69,70,69,67,65,null]],
  [46, [64,62,59,null,61,64,69,null]],
]);

const organ = [];
const strings = [];
const bass = [];
const choir = [];
const bells = [];
const timpani = [];

function composeCycle(offset) {
  const organDynamics = [43,45,37,42,47,49];
  const stringDynamics = [32,34,27,32,37,39];
  const bassDynamics = [54,56,48,53,57,59];
  harmony.forEach((pitches, localBar) => {
    const bar = offset + localBar;
    const section = Math.floor(localBar / 8);
    addChord(organ, bar, pitches, organDynamics[section]);
    addChord(strings, bar, pitches.slice(2).map((note) => note + 12), stringDynamics[section]);
    bass.push([bar * BAR, BAR, pitches[0], bassDynamics[section]]);
    if ([8,12,24,28,32,34,36,38,40,44].includes(localBar)) {
      addChord(choir, bar, [pitches[2] + 12, pitches[4] + 12], BAR * 2, 28 + section * 2);
    }
  });
  for (const [bar, notes] of phrases) addPhrase(strings, offset + bar, notes, 64 + Math.floor(bar / 8) * 2);
  for (const [bar, notes] of [[0,[74]],[6,[69]],[24,[74]],[30,[71]],[40,[74]],[46,[69,76]]]) {
    notes.forEach((note, index) => bells.push([(offset + bar) * BAR + index * PPQ, PPQ * 2, note, bar >= 40 ? 56 : 58]));
  }
  for (const bar of [0,24,40,47]) {
    const pitches = harmony[bar];
    timpani.push([(offset + bar) * BAR, PPQ, pitches[0], bar === 47 ? 58 : 68]);
  }
}

// Render three identical cycles, then keep one cycle between equivalent stable
// points after the downbeat. This warms up release, reverb, and mastering state.
composeCycle(0);
composeCycle(LOOP_BARS);
composeCycle(LOOP_BARS * 2);

const tempo = Math.round(60_000_000 / BPM);
const tempoTrack = chunk("MTrk", Buffer.from([
  0,0xff,0x51,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255,
  0,0xff,0x58,4,4,2,24,8,
  0,0xff,0x2f,0,
]));
const tracks = [
  tempoTrack,
  track("Cathedral Organ", 0, 19, organ),
  track("Bowed Strings", 1, 49, strings),
  track("Low Strings", 2, 42, bass),
  track("Wordless Choir", 3, 52, choir),
  track("Ceremonial Bells", 4, 14, bells),
  track("Timpani", 5, 47, timpani),
];
const header = Buffer.alloc(6);
header.writeUInt16BE(1, 0);
header.writeUInt16BE(tracks.length, 2);
header.writeUInt16BE(PPQ, 4);
const midi = Buffer.concat([chunk("MThd", header), ...tracks]);
const midiPath = path.join(out, "the-crown-awaits-long-loop.mid");
await writeFile(midiPath, midi);

const candidates = [
  process.env.MUSESCORE_PATH,
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "ChessUltimateDevTools/MuseScorePortable-4.7.4/App/MuseScore/bin/MuseScore4.exe"),
  "C:\\Program Files\\MuseScore 4\\bin\\MuseScore4.exe",
].filter(Boolean);
const musescore = candidates.find((candidate) => spawnSync(candidate, ["--version"], { windowsHide: true, timeout: 10_000 }).status === 0);
if (!musescore) {
  console.log(midiPath);
  console.log("MuseScore not found; MIDI written without rendering.");
  process.exit(0);
}

const raw = path.join(out, "the-crown-awaits-long-loop.raw.wav");
const master = path.join(out, "the-crown-awaits-long-loop.wav");
const rendered = spawnSync(musescore, ["-o", raw, midiPath], { stdio: "inherit", windowsHide: true, timeout: 120_000 });
if (rendered.status !== 0) process.exit(rendered.status ?? 1);
const loopStart = LOOP_SECONDS + LOOP_ROTATION_SECONDS;
const filters = `highpass=f=28,lowpass=f=16000,volume=1.15,atrim=start=${loopStart}:end=${loopStart + LOOP_SECONDS},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.10,afade=t=out:st=${LOOP_SECONDS - .10}:d=0.10`;
const mastered = spawnSync("ffmpeg", ["-hide_banner","-loglevel","error","-y","-i",raw,"-af",filters,"-ar","48000","-ac","2","-c:a","pcm_s24le",master], { stdio: "inherit", windowsHide: true });
if (mastered.status !== 0) process.exit(mastered.status ?? 1);
await rm(raw, { force: true });

const bytes = await readFile(master);
let dataOffset = 12;
while (dataOffset + 8 < bytes.length && bytes.toString("ascii", dataOffset, dataOffset + 4) !== "data") {
  dataOffset += 8 + bytes.readUInt32LE(dataOffset + 4);
}
if (dataOffset + 8 >= bytes.length) throw new Error("Rendered WAV has no PCM data chunk");
const dataSize = bytes.readUInt32LE(dataOffset + 4);
dataOffset += 8;
const readPcm24 = (offset) => {
  const value = bytes[offset] | bytes[offset + 1] << 8 | bytes[offset + 2] << 16;
  return value & 0x800000 ? value - 0x1000000 : value;
};
const lastFrame = dataOffset + dataSize - 6;
const boundaryStep = Math.max(
  Math.abs(readPcm24(dataOffset) - readPcm24(lastFrame)),
  Math.abs(readPcm24(dataOffset + 3) - readPcm24(lastFrame + 3)),
) / 0x800000;
if (boundaryStep > .02) throw new Error(`Loop boundary is discontinuous: ${boundaryStep}`);
const metadata = {
  schemaVersion: 1,
  title: "The Crown Awaits - long loop",
  composer: "Chess Ultimate v2",
  method: "Original hand-authored MIDI rendered with deterministic sampled instruments; no generative AI",
  structure: "Crown - procession - breath - shadow - court - restrained return",
  repetitionControl: "Six contrasting sections, sparse motifs, three bell-free sections, a choir-free breath, four timpani arrivals, and no terminal cadence",
  renderer: "MuseScore Studio 4.7.4.260706075",
  soundLibrary: "MS Basic.sf3",
  soundLibraryLicense: "MIT; preserve bundled attribution notices if promoted",
  bpm: BPM,
  key: "D minor",
  bars: LOOP_BARS,
  loopStartSeconds: 0,
  loopEndSeconds: LOOP_SECONDS,
  boundaryFadeSeconds: .1,
  boundaryStep,
  instruments: ["church organ","bowed strings","cello","wordless choir","tubular bells","timpani"],
  midi: path.basename(midiPath),
  master: path.basename(master),
  sha256: createHash("sha256").update(bytes).digest("hex"),
};
await writeFile(path.join(out, "long-loop-composition.json"), `${JSON.stringify(metadata, null, 2)}\n`);
console.log(master);
