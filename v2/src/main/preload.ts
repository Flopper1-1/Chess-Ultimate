import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("chessUltimate", {
  appVersion: () => ipcRenderer.invoke("app:version"),
  openLegacy: (id: string) => ipcRenderer.invoke("legacy:open", id),
  backToV2: () => ipcRenderer.invoke("legacy:back"),
  saveJson: (name: string, value: unknown) => ipcRenderer.invoke("save:write", { name, value }),
  readJson: (name: string) => ipcRenderer.invoke("save:read", name),
  listSaves: () => ipcRenderer.invoke("save:list"),
  exportLegacy: () => ipcRenderer.invoke("migration:export"),
  importLegacy: () => ipcRenderer.invoke("migration:import"),
  bestMove: (fen: string, chess960: boolean, moveTimeMs: number, skill: number) => ipcRenderer.invoke("analysis:bestmove", { fen, chess960, moveTimeMs, skill }),
});

// Compatibility bridge for the three read-only legacy experiments.
contextBridge.exposeInMainWorld("electronAPI", {
  backToMenu: () => ipcRenderer.invoke("legacy:back"),
  closeApp: () => ipcRenderer.invoke("app:close"),
  getAppVersion: () => ipcRenderer.invoke("app:version"),
  updateDiscordPresence: () => undefined,
});
