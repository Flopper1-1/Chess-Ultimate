import type { SemanticEvent } from "../core/session";
import { intensityGains, SCORES, type ScoreId } from "./scores";

export type AudioBus = "master" | "music" | "ambience" | "sfx" | "ui";
type LayerName = "calm" | "active" | "crisis";
interface PlayingLayer { source: AudioBufferSourceNode; gain: GainNode; }

const DEFAULT_VOLUMES: Record<AudioBus, number> = { master:.8, music:.7, ambience:.65, sfx:.85, ui:.7 };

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
    if (!this.current) await this.setMode("menu");
  }

  async setMode(mode: ScoreId): Promise<void> {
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
    } catch { this.layers = {}; }
  }

  setIntensity(value: number): void {
    this.intensity = Math.max(0,Math.min(1,value));
    if (this.context) this.applyIntensity(this.context.currentTime,.4);
  }

  setVolume(bus: AudioBus, value: number): void {
    const volume = Math.max(0,Math.min(1,value)); this.volumes[bus] = volume;
    const node = this.buses[bus]; if (node && this.context) node.gain.setTargetAtTime(volume,this.context.currentTime,.03);
  }

  playEvents(events: readonly SemanticEvent[]): void {
    let movedPiece = "p";
    for (const event of events) {
      if (event.type === "move") { movedPiece = event.piece.toLowerCase(); void this.playVariation(`move-${movedPiece}`,2); }
      else if (event.type === "capture") { this.duckMusic(); void this.playVariation(`capture-${movedPiece}`,4);void this.playVariation(`victim-${event.piece.toLowerCase()}`,2); }
      else if (event.type === "check") { this.duckMusic(.55); void this.play("check"); }
      else if (event.type === "game-over") { this.duckMusic(.28,1200); void this.play("checkmate"); }
      else if (event.type === "card" || event.type === "card-reward" || event.type === "card-choice" || event.type === "joker" || event.type === "run-choice" || event.type === "tactic") void this.play("card");
      else if (event.type === "promotion") { this.duckMusic(.5); void this.play("promotion"); }
      else if (event.type === "explosion") { this.duckMusic(.3,800); void this.play("explosion"); }
      else if (event.type === "prestige" || event.type === "boss-decree") { this.duckMusic(.4,900); void this.play("royal"); }
      else if(event.type==="upgrade"||event.type==="parallel")void this.play("card");
    }
  }

  ui(): void { void this.play("ui","ui"); }

  private playVariation(name:string,count:number):Promise<void>{const next=(this.variation.get(name)??0)%count+1;this.variation.set(name,next);return this.play(`${name}-${next}`);}

  private applyIntensity(at: number, duration: number): void {
    const gains = this.layers.active || this.layers.crisis ? intensityGains(this.intensity) : { calm:1, active:0, crisis:0 };
    for (const name of ["calm","active","crisis"] as const) {
      const node = this.layers[name]?.gain.gain; if (!node) continue;
      node.cancelScheduledValues(at); node.setValueAtTime(node.value,at); node.linearRampToValueAtTime(gains[name],at+duration);
    }
  }

  private duckMusic(level = .42, duration = 420): void {
    if (!this.context || !this.buses.music) return;
    const node = this.buses.music.gain, now = this.context.currentTime, restore = this.volumes.music;
    node.cancelScheduledValues(now); node.setTargetAtTime(restore*level,now,.018);
    window.clearTimeout(this.duckTimer); this.duckTimer = window.setTimeout(() => node.setTargetAtTime(restore,this.context!.currentTime,.12),duration);
  }

  private async play(name: string, bus: AudioBus = "sfx"): Promise<void> {
    if (!this.context || this.context.state !== "running") return;
    try { const source = this.context.createBufferSource(); source.buffer = await this.load(`assets/audio/sfx/${name}.wav`); source.connect(this.buses[bus]!);while(this.voices.length>=24)this.voices.shift()?.stop();this.voices.push(source);source.onended=()=>{const index=this.voices.indexOf(source);if(index>=0)this.voices.splice(index,1);};source.start(); } catch {}
  }

  private async load(url: string): Promise<AudioBuffer> {
    const cached = this.buffers.get(url); if (cached) return cached;
    const response = await fetch(url); if (!response.ok) throw new Error(`Audio unavailable: ${url}`);
    const buffer = await this.context!.decodeAudioData(await response.arrayBuffer()); this.buffers.set(url,buffer); return buffer;
  }
}
