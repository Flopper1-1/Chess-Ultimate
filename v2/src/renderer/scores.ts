import type { ModeId } from "../shared/modes";

export type ScoreId = "menu" | ModeId;

export interface ScoreDefinition {
  bpm: number;
  beatsPerBar: 4;
  loopStartSeconds: number;
  loopEndSeconds: number;
  calm: string;
  active?: string;
  crisis?: string;
}

const score = (folder: string, bpm: number, loopEndSeconds = 12, extension = "wav"): ScoreDefinition => ({
  bpm,
  beatsPerBar: 4,
  loopStartSeconds: 0,
  loopEndSeconds,
  calm: `assets/audio/music/${folder}/atmosphere.${extension}`,
  active: `assets/audio/music/${folder}/pulse.${extension}`,
  crisis: `assets/audio/music/${folder}/crisis.${extension}`,
});

export const SCORES: Readonly<Record<ScoreId, ScoreDefinition>> = {
  menu: {
    bpm: 60,
    beatsPerBar: 4,
    loopStartSeconds: 0,
    loopEndSeconds: 192,
    calm: "assets/audio/music/menu/the-crown-awaits.ogg",
  },
  battle: score("battle", 96, 120, "ogg"),
  "joker-classic": score("classic", 104, 48*4*60/104, "ogg"),
  "crown-run": score("crown", 80, 144, "ogg"),
  "regicide-eternal": score("idle", 60, 192, "ogg"),
};

export interface IntensityGains { calm: number; active: number; crisis: number; }

export function intensityGains(value: number): IntensityGains {
  const intensity = Math.max(0, Math.min(1, value));
  if (intensity <= .5) {
    const phase = intensity * Math.PI;
    return { calm: intensity === .5 ? 0 : Math.cos(phase), active: Math.sin(phase), crisis: 0 };
  }
  const phase = (intensity - .5) * Math.PI;
  return { calm: 0, active: intensity === 1 ? 0 : Math.cos(phase), crisis: Math.sin(phase) };
}
