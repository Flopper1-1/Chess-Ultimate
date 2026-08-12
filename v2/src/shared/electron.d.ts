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
    };
  }
}
