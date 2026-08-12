import type { ActorId, GameCommand, SemanticEvent, SessionSpec, SessionView } from "../core/session";

const PROTOCOL = 2;

export interface OnlineIdentity { room: string; actor: ActorId; token: string; }

export class OnlineRoom {
  private socket: WebSocket;
  private identity: OnlineIdentity | null = null;
  private ready: Promise<void>;

  constructor(
    url: string,
    request: { type: "create"; spec: SessionSpec; policy: "wait" | "bot" } | { type: "join"; room: string } | { type: "resume"; room: string; token: string },
    private readonly handlers: {
      state(view: SessionView, events: SemanticEvent[], identity: OnlineIdentity): void;
      status(message: string): void;
      chat?(actor: ActorId, text: string): void;
    },
  ) {
    if (!/^(?:wss:\/\/[^\s]+|ws:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/[^\s]*)$/i.test(url)) throw new Error("Public room servers must use wss://");
    this.socket = new WebSocket(url);
    this.ready = new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Room server timed out")), 10_000);
      this.socket.addEventListener("open", () => this.send(request));
      this.socket.addEventListener("message", (event) => {
        let message: any; try { message = JSON.parse(String(event.data)); } catch { return; }
        if (["created", "joined", "resumed"].includes(message.type)) {
          this.identity = { room: message.room, actor: message.actor, token: message.token };
          clearTimeout(timer); resolve(); this.handlers.status(`Room ${message.room} · ${message.actor} seat`);
        } else if (message.type === "state" && this.identity) this.handlers.state(message.view, message.events ?? [], this.identity);
        else if (message.type === "chat") this.handlers.chat?.(message.actor, message.text);
        else if (message.type === "seats") { const missing=message.seats?.filter((seat:any)=>!seat.connected&&!seat.bot).map((seat:any)=>seat.actor)??[];if(missing.length)this.handlers.status(`${missing.join(", ")} disconnected; the room remains active.`); }
        else if (message.type === "seat-bot") this.handlers.status(`${message.actor} is now controlled by the Court AI.`);
        else if (message.type === "error" || message.type === "rejected") this.handlers.status(`Server: ${message.error ?? "command rejected"}`);
      });
      this.socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Could not reach the room server")); });
      this.socket.addEventListener("close", () => this.handlers.status("Disconnected. Your seat token remains valid."));
    });
  }

  connected(): Promise<void> { return this.ready; }
  details(): OnlineIdentity | null { return this.identity; }
  command(expectedSequence: number, command: GameCommand): void { this.send({ type: "command", commandId: crypto.randomUUID(), expectedSequence, command }); }
  chat(text: string): void { this.send({ type: "chat", text }); }
  close(): void { this.socket.close(1000, "client-left"); }
  private send(value: object): void { this.socket.send(JSON.stringify({ protocol: PROTOCOL, ...value })); }
}
