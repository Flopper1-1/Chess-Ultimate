export {};

declare global {
  interface Window {
    chessUltimate: {
      appVersion(): Promise<string>;
      openLegacy(id: string): Promise<boolean>;
      backToV2(): Promise<boolean>;
      saveJson(name: string, value: unknown): Promise<void>;
      readJson<T>(name: string): Promise<T | null>;
      listSaves(): Promise<string[]>;
      deleteJson(name:string):Promise<boolean>;
      exportFile(suggestedName:string,contents:string,kind:"json"|"pgn"|"txt"):Promise<string|null>;
      exportLegacy(): Promise<string | null>;
      importLegacy(): Promise<unknown | null>;
      bestMove(fen: string, chess960: boolean, moveTimeMs: number, skill: number): Promise<string | null>;
      toggleFullscreen(force?: boolean): Promise<boolean>;
      updateDiscordPresence(payload: { edition?: string; details?: string; state?: string; variant?: string; gameMode?: string; statusText?: string }): Promise<void>;
      discordStatus(): Promise<{ enabled: boolean; ready: boolean; clientId: string; lastError: string }>;
    };
  }
}
