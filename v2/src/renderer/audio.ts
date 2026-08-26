import type { SemanticEvent } from "../core/session";
import { intensityGains, SCORES, type ScoreId } from "./scores";

export type AudioBus = "master" | "music" | "ambience" | "sfx" | "ui";
type LayerName = "calm" | "active" | "crisis";
export type PresentationPreset = "full" | "fast" | "low-vfx" | "reduced";
interface PlayingLayer { source: AudioBufferSourceNode; gain: GainNode; }

const DEFAULT_VOLUMES: Record<AudioBus, number> = { master:.8, music:.7, ambience:.65, sfx:.85, ui:.7 };
export function eventContactDelay(preset:PresentationPreset,capture:boolean):number{return preset==="reduced"?0:preset==="fast"?150:preset==="low-vfx"?220:capture?450:360;}

export class AudioDirector {
  private context: AudioContext | null = null;
  private buses: Partial<Record<AudioBus, GainNode>> = {};
  private buffers = new Map<string, AudioBuffer>();
  private layers: Partial<Record<LayerName, PlayingLayer>> = {};
  private volumes = { ...DEFAULT_VOLUMES };
  private intensity = .2;
  private current: ScoreId | null = null;
  private loadGeneration = 0;
  private duckTimer = 0;
  private variation = new Map<string,number>();
  private voices: AudioBufferSourceNode[] = [];

  async unlock(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext();
      const limiter = this.context.createDynamicsCompressor();
      limiter.threshold.value = -1; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = .003; limiter.release.value = .2;
      limiter.connect(this.context.destination);
      const master = this.context.createGain(); master.gain.value = this.volumes.master; master.connect(limiter); this.buses.master = master;
      for (const name of ["music","ambience","sfx","ui"] as const) {
        const bus = this.context.createGain(); bus.gain.value = this.volumes[name]; bus.connect(master); this.buses[name] = bus;
      }
      navigator.mediaDevices?.addEventListener?.("devicechange", () => void this.context?.resume());
    }
    if (this.context.state !== "running") await this.context.resume();
    if (!Object.keys(this.layers).length) await this.setMode(this.current ?? "menu");
  }

  async setMode(mode: ScoreId): Promise<void> {
    if (this.current === mode && Object.keys(this.layers).length) return;
    this.current = mode;
    if (!this.context) return;
    const generation = ++this.loadGeneration, definition = SCORES[mode];
    const names: readonly LayerName[] = definition.active && definition.crisis ? ["calm","active","crisis"] : ["calm"];
    try {
      const buffers = await Promise.all(names.map((name) => this.load(definition[name]!)));
      if (generation !== this.loadGeneration || !this.context) return;
      const previous = this.layers, start = this.context.currentTime + .04;
      const next: Partial<Record<LayerName, PlayingLayer>> = {};
      names.forEach((name,index) => {
        const source = this.context!.createBufferSource(), gain = this.context!.createGain();
        source.buffer = buffers[index]; source.loop = true; source.loopStart = definition.loopStartSeconds; source.loopEnd = Math.min(definition.loopEndSeconds, buffers[index]!.duration);
        gain.gain.value = 0; source.connect(gain); gain.connect(this.buses.music!); source.start(start); next[name] = { source, gain };
      });
      this.layers = next; this.applyIntensity(start, .7);
      for (const layer of Object.values(previous)) {
        layer.gain.gain.cancelScheduledValues(start); layer.gain.gain.setValueAtTime(layer.gain.gain.value,start); layer.gain.gain.linearRampToValueAtTime(0,start+.7);
        try { layer.source.stop(start+.75); } catch {}
      }
    } catch {}
  }

  setIntensity(value: number): void {
    this.intensity = Math.max(0,Math.min(1,value));
    if (this.context) this.applyIntensity(this.context.currentTime,.4);
  }

  setVolume(bus: AudioBus, value: number): void {
    const volume = Math.max(0,Math.min(1,value)); this.volumes[bus] = volume;
    const node = this.buses[bus]; if (node && this.context) node.gain.setTargetAtTime(volume,this.context.currentTime,.03);
  }
  getVolumes():Readonly<Record<AudioBus,number>>{return{...this.volumes};}

  playEvents(events: readonly SemanticEvent[],preset:PresentationPreset="full"): void {
    let movedPiece = "p";const contact=eventContactDelay(preset,events.some(({type})=>type==="capture"||type==="explosion"||type==="push")),specialMove=events.some(({type})=>type==="castle"||type==="promotion");
    for (const event of events) {
      if (event.type === "move") { movedPiece = event.piece.toLowerCase();if(!specialMove&&!events.some(({type})=>type==="capture"||type==="explosion"||type==="push"))void this.playVariation(`move-${movedPiece}`,2,Math.max(0,contact-120)); }
      else if (event.type === "capture") { this.duckMusic(.42,420,Math.max(0,contact-40)); void this.playVariation(`capture-${movedPiece}`,4,contact); }
      else if(event.type==="push"){this.duckMusic(.48,360,Math.max(0,contact-40));void this.playVariation(`capture-${movedPiece}`,4,contact);}
      else if(event.type==="castle"){this.duckMusic(.58,360,contact);void this.play("castle","sfx",contact);}
      else if(event.type==="drop"){this.duckMusic(.62,280,contact);void this.play("drop","sfx",contact);}
      else if (event.type === "check") { this.duckMusic(.55,420,contact); void this.play("check","sfx",contact+70); }
      else if (event.type === "game-over") { this.duckMusic(.28,1200,contact); void this.play(/checkmate/i.test(event.result)?"checkmate":"elimination","sfx",contact+180); }
      else if (event.type === "card" || event.type === "card-choice" || event.type === "joker" || event.type === "tactic") void this.play("card");
      else if(event.type==="card-reward"||event.type==="run-choice")void this.play("reward");
      else if (event.type === "promotion") { this.duckMusic(.5,420,contact); void this.play("promotion","sfx",contact); }
      else if (event.type === "explosion") { this.duckMusic(.3,800,Math.max(0,contact-40)); void this.play("explosion","sfx",contact); }
      else if (event.type === "boss-decree"||event.type==="idle-decree") { this.duckMusic(.4,900); void this.play("decree"); }
      else if(event.type==="prestige"){this.duckMusic(.35,1100);void this.play("ascension");}
      else if(event.type==="upgrade")void this.play("upgrade");
      else if(event.type==="parallel")void this.play("parallel");
      else if(event.type==="reward"&&event.crowns)void this.play("reward");
    }
  }

  ui(): void { void this.play("ui","ui"); }

  private playVariation(name:string,count:number,delayMs=0):Promise<void>{const next=(this.variation.get(name)??0)%count+1;this.variation.set(name,next);return this.play(`${name}-${next}`,"sfx",delayMs);}

  private applyIntensity(at: number, duration: number): void {
    const gains = this.layers.active || this.layers.crisis ? intensityGains(this.intensity) : { calm:1, active:0, crisis:0 };
    for (const name of ["calm","active","crisis"] as const) {
      const node = this.layers[name]?.gain.gain; if (!node) continue;
      node.cancelScheduledValues(at); node.setValueAtTime(node.value,at); node.linearRampToValueAtTime(gains[name],at+duration);
    }
  }

  private duckMusic(level = .42, duration = 420, delayMs=0): void {
    if (!this.context || !this.buses.music) return;
    const node = this.buses.music.gain, now = this.context.currentTime+delayMs/1000, restore = this.volumes.music;
    node.cancelScheduledValues(now);node.setValueAtTime(node.value,now);node.setTargetAtTime(restore*level,now,.018);
    window.clearTimeout(this.duckTimer); this.duckTimer = window.setTimeout(() => node.setTargetAtTime(restore,this.context!.currentTime,.12),delayMs+duration);
  }

  private async play(name: string, bus: AudioBus = "sfx",delayMs=0): Promise<void> {
    if (!this.context || this.context.state !== "running") return;
    const startAt=this.context.currentTime+delayMs/1000;try { const source = this.context.createBufferSource(); source.buffer = await this.load(`assets/audio/sfx/${name}.wav`); source.connect(this.buses[bus]!);while(this.voices.length>=24)this.voices.shift()?.stop();this.voices.push(source);source.onended=()=>{const index=this.voices.indexOf(source);if(index>=0)this.voices.splice(index,1);};source.start(Math.max(this.context.currentTime,startAt)); } catch {}
  }

  private async load(url: string): Promise<AudioBuffer> {
    const cached = this.buffers.get(url); if (cached) return cached;
    const response = await fetch(url); if (!response.ok) throw new Error(`Audio unavailable: ${url}`);
    const buffer = await this.context!.decodeAudioData(await response.arrayBuffer()); this.buffers.set(url,buffer); return buffer;
  }
}
