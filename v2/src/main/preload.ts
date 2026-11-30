import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("chessUltimate", {
  appVersion: () => ipcRenderer.invoke("app:version"),
  openLegacy: (id: string) => ipcRenderer.invoke("legacy:open", id),
  backToV2: () => ipcRenderer.invoke("legacy:back"),
  saveJson: (name: string, value: unknown) => ipcRenderer.invoke("save:write", { name, value }),
  readJson: (name: string) => ipcRenderer.invoke("save:read", name),
  listSaves: () => ipcRenderer.invoke("save:list"),
  deleteJson:(name:string)=>ipcRenderer.invoke("save:delete",name),
  exportFile: (suggestedName:string,contents:string,kind:"json"|"pgn"|"txt")=>ipcRenderer.invoke("file:export",{suggestedName,contents,kind}),
  exportLegacy: () => ipcRenderer.invoke("migration:export"),
  importLegacy: () => ipcRenderer.invoke("migration:import"),
  bestMove: (fen: string, chess960: boolean, moveTimeMs: number, skill: number) => ipcRenderer.invoke("analysis:bestmove", { fen, chess960, moveTimeMs, skill }),
  toggleFullscreen: (force?: boolean) => ipcRenderer.invoke("app:fullscreen", force),
  updateDiscordPresence: (payload: Record<string, unknown>) => ipcRenderer.invoke("discord:update", payload),
  discordStatus: () => ipcRenderer.invoke("discord:status"),
});

// Compatibility bridge for the three read-only legacy experiments.
contextBridge.exposeInMainWorld("electronAPI", {
  backToMenu: () => ipcRenderer.invoke("legacy:back"),
  closeApp: () => ipcRenderer.invoke("app:close"),
  getAppVersion: () => ipcRenderer.invoke("app:version"),
  updateDiscordPresence: (payload: Record<string, unknown>) => ipcRenderer.invoke("discord:update", payload),
});
