declare module "better-sqlite3" {
  const Database: any;
  export default Database;
}

declare module "ws" {
  export class WebSocket {
    static readonly OPEN: number;
    readonly readyState: number;
    on(event: string, listener: (...args: any[]) => void): this;
    send(data: string): void;
    close(code?: number, reason?: string): void;
  }

  export class WebSocketServer {
    readonly clients: Set<WebSocket>;
    constructor(options: Record<string, unknown>);
    on(event: string, listener: (...args: any[]) => void): this;
    emit(event: string, ...args: any[]): boolean;
    handleUpgrade(request: any, socket: any, head: Buffer, callback: (socket: WebSocket) => void): void;
  }
}
