import type { ActorId, GameCommand, SaveV2, StepResult } from "../core/session";

export interface P2PHandlers {
  onStatus: (message: string) => void;
  onSync: (snapshot: SaveV2, log: string[], lastMove?: { to: string; annotation: string }) => void;
  onCommandFromGuest: (actor: ActorId, commandId: string, expectedSequence: number, command: GameCommand) => StepResult | null;
}

export class P2PRoom {
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  public role: "host" | "guest" = "host";
  public connected = false;

  constructor(private handlers: P2PHandlers) {}

  async createOffer(): Promise<string> {
    this.close();
    this.role = "host";
    const pc = (this.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }));
    const channel = pc.createDataChannel("chess-ultimate-p2p");
    this.wireChannel(channel);
    pc.onconnectionstatechange = () => {
      this.connected = pc.connectionState === "connected";
      this.handlers.onStatus(`P2P ${pc.connectionState}`);
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitIceComplete(pc);
    return btoa(unescape(encodeURIComponent(JSON.stringify(pc.localDescription))));
  }

  async acceptOfferAndCreateAnswer(encodedOffer: string): Promise<string> {
    this.close();
    this.role = "guest";
    const offer = JSON.parse(decodeURIComponent(escape(atob(encodedOffer.trim())))) as RTCSessionDescriptionInit;
    const pc = (this.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }));
    pc.ondatachannel = (event) => this.wireChannel(event.channel);
    pc.onconnectionstatechange = () => {
      this.connected = pc.connectionState === "connected";
      this.handlers.onStatus(`P2P ${pc.connectionState}`);
    };
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitIceComplete(pc);
    return btoa(unescape(encodeURIComponent(JSON.stringify(pc.localDescription))));
  }

  async applyAnswer(encodedAnswer: string): Promise<void> {
    if (!this.pc) throw new Error("Create an offer first.");
    const answer = JSON.parse(decodeURIComponent(escape(atob(encodedAnswer.trim())))) as RTCSessionDescriptionInit;
    await this.pc.setRemoteDescription(answer);
  }

  sendSync(snapshot: SaveV2, log: string[], lastMove?: { to: string; annotation: string }): void {
    if (this.channel?.readyState !== "open") return;
    this.channel.send(JSON.stringify({ type: "sync", snapshot, log, lastMove }));
  }

  sendGuestCommand(actor: ActorId, commandId: string, expectedSequence: number, command: GameCommand): void {
    if (this.channel?.readyState !== "open") return;
    this.channel.send(JSON.stringify({ type: "cmd", actor, commandId, expectedSequence, command }));
  }

  close(): void {
    this.connected = false;
    try { this.channel?.close(); } catch {}
    try { this.pc?.close(); } catch {}
    this.channel = null;
    this.pc = null;
  }

  private wireChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onopen = () => {
      this.connected = true;
      this.handlers.onStatus("P2P connected!");
    };
    channel.onclose = () => {
      this.connected = false;
      this.handlers.onStatus("P2P disconnected.");
    };
    channel.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === "sync" && msg.snapshot) {
          this.handlers.onSync(msg.snapshot, Array.isArray(msg.log) ? msg.log : [], msg.lastMove);
        } else if (msg.type === "cmd" && this.role === "host") {
          this.handlers.onCommandFromGuest(msg.actor, msg.commandId, msg.expectedSequence, msg.command);
        }
      } catch {}
    };
  }

  private waitIceComplete(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        if (pc.iceGatheringState === "complete") {
          pc.removeEventListener("icegatheringstatechange", done);
          clearTimeout(timer);
          resolve();
        }
      };
      const timer = setTimeout(() => {
        pc.removeEventListener("icegatheringstatechange", done);
        resolve();
      }, 1200);
      pc.addEventListener("icegatheringstatechange", done);
    });
  }
}
