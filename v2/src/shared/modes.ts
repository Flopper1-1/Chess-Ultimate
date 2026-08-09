export type ModeId = "battle" | "joker-classic" | "crown-run" | "regicide-eternal";
export type LegacyModeId = "wilderness" | "terraria" | "kerbal";

export interface EditionDefinition {
  id: ModeId | LegacyModeId;
  title: string;
  subtitle: string;
  status: "finished" | "legacy";
  players: readonly number[];
  online: boolean;
  saveVersion: number;
  legacyFile?: string;
}

export const LEGACY_WARNING = "UNFINISHED / BROKEN — This unsupported experiment may never be completed. Saves and online play are not guaranteed. Launch anyway?";

export const EDITIONS: readonly EditionDefinition[] = [
  { id: "battle", title: "Chess Ultimate", subtitle: "Battle Edition", status: "finished", players: [1, 2, 4], online: true, saveVersion: 2 },
  { id: "joker-classic", title: "Joker's Gambit", subtitle: "Classic", status: "finished", players: [1, 2], online: true, saveVersion: 2 },
  { id: "crown-run", title: "Crown Run", subtitle: "A royal roguelike", status: "finished", players: [1], online: false, saveVersion: 2 },
  { id: "regicide-eternal", title: "Regicide Eternal", subtitle: "The Obsidian Court", status: "finished", players: [1], online: false, saveVersion: 2 },
  { id: "wilderness", title: "Wilderness Chess", subtitle: "Legacy experiment", status: "legacy", players: [1, 2], online: false, saveVersion: 1, legacyFile: "index3.html" },
  { id: "terraria", title: "Terraria Chess", subtitle: "Legacy experiment", status: "legacy", players: [1, 2], online: false, saveVersion: 1, legacyFile: "index4.html" },
  { id: "kerbal", title: "Kerbal Space Chess", subtitle: "Legacy experiment", status: "legacy", players: [1, 2], online: false, saveVersion: 1, legacyFile: "index5.html" },
] as const;

export const FINISHED_EDITIONS = EDITIONS.filter((edition) => edition.status === "finished");
export const LEGACY_EDITIONS = EDITIONS.filter((edition) => edition.status === "legacy");
