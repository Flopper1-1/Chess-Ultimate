import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const DEFAULT_CLIENT_ID = "1505371720180039821";
const GITHUB_URL = "https://github.com/Flopper1-1/Chess-Ultimate";
const RELEASES_URL = `${GITHUB_URL}/releases`;

export interface DiscordPresencePayload {
  edition?: string;
  details?: string;
  state?: string;
  variant?: string;
  gameMode?: string;
  statusText?: string;
}

function cleanText(value: unknown, fallback = ""): string {
  return String(value ?? fallback).replace(/\s+/g, " ").trim().slice(0, 128);
}

function readClientId(appRoot: string): string {
  const fromEnv = process.env.CHESS_ULTIMATE_DISCORD_CLIENT_ID || process.env.DISCORD_CLIENT_ID;
  if (fromEnv) return String(fromEnv).trim();
  for (const file of [
    path.join(appRoot, "discord-client-id.txt"),
    path.join(process.cwd(), "discord-client-id.txt"),
  ]) {
    try {
      if (existsSync(file)) {
        const text = readFileSync(file, "utf8").trim();
        if (text) return text;
      }
    } catch {}
  }
  return DEFAULT_CLIENT_ID;
}

class DiscordPresenceService {
  private client: any = null;
  private ready = false;
  private enabled = false;
  private clientId = DEFAULT_CLIENT_ID;
  private lastError = "";
  private startedAt = Date.now();
  private queued: Record<string, unknown> | null = null;
  private lastKey = "";
  private shuttingDown = false;
  private rpcModule: any = null;

  init(appRoot: string, testMode: boolean): void {
    if (testMode || this.shuttingDown || this.client) return;
    this.clientId = readClientId(appRoot);
    try {
      // Optional runtime load so builds without discord-rpc installed never fail
      this.rpcModule = Function("return require")()("discord-rpc");
    } catch {
      this.rpcModule = null;
    }
    this.enabled = Boolean(this.rpcModule && this.clientId);
    if (!this.enabled) return;

    try {
      this.rpcModule.register(this.clientId);
      this.client = new this.rpcModule.Client({ transport: "ipc" });
      this.client.on("ready", () => {
        this.ready = true;
        this.lastError = "";
        this.flush();
      });
      this.client.on("disconnected", () => {
        this.ready = false;
        this.lastError = "Discord RPC disconnected";
      });
      this.client.on("error", (err: unknown) => {
        this.lastError = err instanceof Error ? err.message : String(err);
      });
      this.client.login({ clientId: this.clientId }).catch(() => {
        this.lastError = "Discord client unavailable";
        this.ready = false;
        this.client = null;
      });
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.client = null;
    }
  }

  update(payload: DiscordPresencePayload = {}): void {
    if (this.shuttingDown) return;
    const edition = cleanText(payload.edition, "Chess Ultimate v2");
    const variant = cleanText(payload.variant, "");
    const details = cleanText(payload.details, variant ? `${edition} — ${variant}` : edition);
    const state = cleanText(payload.state || payload.statusText, payload.gameMode ? `${payload.gameMode}` : "Playing");
    this.queued = {
      details,
      state,
      startTimestamp: this.startedAt,
      buttons: [
        { label: "Download", url: RELEASES_URL },
        { label: "GitHub", url: GITHUB_URL },
      ],
    };
    this.flush();
  }

  private flush(): void {
    if (this.shuttingDown || !this.enabled || !this.ready || !this.client || !this.queued) return;
    const key = JSON.stringify(this.queued);
    if (key === this.lastKey) return;
    this.client.setActivity(this.queued).then(() => {
      this.lastKey = key;
      this.lastError = "";
    }).catch(() => {
      const noButtons = { ...this.queued };
      delete noButtons.buttons;
      this.client?.setActivity(noButtons).catch(() => {});
    });
  }

  status(): { enabled: boolean; ready: boolean; clientId: string; lastError: string } {
    return {
      enabled: this.enabled,
      ready: this.ready,
      clientId: this.clientId,
      lastError: this.lastError,
    };
  }

  shutdown(): void {
    this.shuttingDown = true;
    this.enabled = false;
    try {
      if (this.ready) this.client?.clearActivity?.();
      this.client?.destroy?.();
    } catch {}
    this.client = null;
    this.ready = false;
  }
}

export const discordPresence = new DiscordPresenceService();
