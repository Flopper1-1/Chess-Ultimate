import Database from "better-sqlite3";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { WebSocket, WebSocketServer } from "ws";
import { activeActors, chooseBotCommand, openSession, type ActorId, type GameCommand, type SaveV2, type SessionSpec } from "../src/core/session";

const PROTOCOL = 2;
const MAX_PAYLOAD = 16 * 1024;
const ACTIVE_RETENTION = 30 * 24 * 60 * 60 * 1000;
const COMPLETE_RETENTION = 7 * 24 * 60 * 60 * 1000;
const BOT_GRACE = Math.max(100,Number(process.env.CHESS_BOT_GRACE_MS??60_000));
const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? "127.0.0.1";
const BATTLE_VARIANTS = new Set([
  "standard", "chess960", "three_check", "atomic", "king_of_the_hill", "fog_of_war",
  "antichess", "crazyhouse", "four_player_teams", "four_player_ffa", "bughouse",
  "chaturaji", "setup_chess", "petrified", "superchess", "checkers_vs_chess",
]);
const CLASSIC_VARIANTS = new Set(["standard", "chess960", "king_of_the_hill"]);
const dataDirectory = path.resolve(process.env.CHESS_DATA_DIR ?? "server-data");
mkdirSync(dataDirectory, { recursive: true });

interface Seat { actor: ActorId; token: string; claimed: boolean; connected: boolean; disconnectedAt: number | null; bot: boolean; }
interface RoomRecord { code: string; snapshot: SaveV2; seats: Seat[]; policy: "wait" | "bot"; createdAt: number; updatedAt: number; clockAt:number; }
interface ClientState { room: RoomRecord | null; seat: Seat | null; count: number; rateWindow: number; }

const database = new Database(path.join(dataDirectory, "rooms.sqlite"));
database.pragma("journal_mode = WAL");
database.exec(`
  CREATE TABLE IF NOT EXISTS rooms (
    code TEXT PRIMARY KEY,
    snapshot TEXT NOT NULL,
    seats TEXT NOT NULL,
    policy TEXT NOT NULL CHECK(policy IN ('wait','bot')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    complete INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS rooms_retention ON rooms(complete, updated_at);
`);

const saveRoomStatement = database.prepare(`
  INSERT INTO rooms(code, snapshot, seats, policy, created_at, updated_at, complete)
  VALUES(@code, @snapshot, @seats, @policy, @createdAt, @updatedAt, @complete)
  ON CONFLICT(code) DO UPDATE SET snapshot=excluded.snapshot, seats=excluded.seats,
    policy=excluded.policy, updated_at=excluded.updated_at, complete=excluded.complete
`);
const loadRoomStatement = database.prepare("SELECT * FROM rooms WHERE code = ?");
const deleteExpiredStatement = database.prepare("DELETE FROM rooms WHERE updated_at < ? AND complete = ?");
const liveRooms = new Map<string, RoomRecord>();
const clientState = new WeakMap<WebSocket, ClientState>();

function persist(room: RoomRecord): void {
  room.updatedAt = Date.now();
  saveRoomStatement.run({
    code: room.code,
    snapshot: JSON.stringify(room.snapshot),
    seats: JSON.stringify(room.seats.map((seat) => ({ ...seat, connected: false }))),
    policy: room.policy,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    complete: room.snapshot.state.status === "complete" ? 1 : 0,
  });
}

function loadRoom(code: string): RoomRecord | null {
  const cached = liveRooms.get(code); if (cached) return cached;
  const row = loadRoomStatement.get(code) as any; if (!row) return null;
  const seats=(JSON.parse(row.seats) as Seat[]).map((seat,index)=>{const claimed=seat.claimed??(index===0||Boolean(seat.bot||seat.disconnectedAt));return{...seat,claimed,connected:false,disconnectedAt:seat.disconnectedAt??(claimed?row.updated_at:null)};});
  const room: RoomRecord = { code, snapshot: JSON.parse(row.snapshot), seats, policy: row.policy, createdAt: row.created_at, updatedAt: row.updated_at,clockAt:row.updated_at };
  liveRooms.set(code, room); return room;
}

function roomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    const bytes = randomBytes(6); let code = "";
    for (const byte of bytes) code += alphabet[byte % alphabet.length];
    if (!loadRoomStatement.get(code)) return code;
  }
}

function actorsFor(spec: SessionSpec): ActorId[] {
  if (["four_player_teams", "four_player_ffa", "chaturaji"].includes(spec.variant ?? "")) return ["blue", "green", "red", "yellow"];
  if(spec.variant==="bughouse")return["white","black","red","blue"];
  return ["white", "black"];
}

function publicSeat(seat: Seat): object { return { actor: seat.actor, connected: seat.connected, bot: seat.bot }; }
function send(socket: WebSocket, value: unknown): void { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value)); }
function roomSockets(room: RoomRecord): WebSocket[] {
  return [...server.clients].filter((socket: WebSocket) => clientState.get(socket)?.room?.code === room.code);
}
function broadcast(room: RoomRecord, value: unknown): void { for (const socket of roomSockets(room)) send(socket, value); }

function sendViews(room: RoomRecord, events: unknown[] = []): void {
  const session = openSession(room.snapshot);
  for (const socket of roomSockets(room)) {
    const state = clientState.get(socket)!;
    const actor=state.seat?.actor,visibleEvents=events.filter((event:any)=>!['card','card-reward'].includes(event?.type)||event.actor===actor);
    send(socket, { type: "state", protocol: PROTOCOL, room: room.code, view: session.view(actor ?? "public"), seats: room.seats.map(publicSeat), events:visibleEvents });
  }
}

function tickRoom(room:RoomRecord,now=Date.now()):void{
  const timed=Object.values(room.snapshot.state.clocks??{}).some((value)=>typeof value==="number"),active=room.snapshot.state.status==="active";if(!timed||!active){room.clockAt=now;return;}
  let until=now;if(!room.seats.some((seat)=>seat.connected&&!seat.bot)){const awayAt=Math.max(0,...room.seats.map((seat)=>seat.disconnectedAt??0));if(awayAt)until=Math.min(until,awayAt+BOT_GRACE);}
  const elapsed=Math.min(86_400_000,Math.max(0,Math.floor(until-room.clockAt)));room.clockAt=now;if(!elapsed)return;
  const session=openSession(room.snapshot),result=session.submit("system",`clock-${now}-${room.snapshot.state.sequence}`,room.snapshot.state.sequence,{type:"clock-tick",elapsedMs:elapsed});if(!result.accepted)return;room.snapshot=session.snapshot();persist(room);sendViews(room,result.events);
}

function rateAllowed(state: ClientState): boolean {
  const now = Date.now();
  if (now - state.rateWindow > 10_000) { state.rateWindow = now; state.count = 0; }
  return ++state.count <= 30;
}

function handleCreate(socket: WebSocket, state: ClientState, message: any): void {
  const spec = message.spec as SessionSpec;
  if (!spec || !["battle", "joker-classic"].includes(spec.mode)) return send(socket, { type: "error", error: "unsupported-mode" });
  const variant = spec.variant ?? "standard";
  if (!BATTLE_VARIANTS.has(variant) || (spec.mode === "joker-classic" && !CLASSIC_VARIANTS.has(variant))) return send(socket, { type: "error", error: "unsupported-variant" });
  if (spec.modifiers !== undefined && (!Array.isArray(spec.modifiers) || spec.modifiers.some((item) => typeof item !== "string" || !BATTLE_VARIANTS.has(item)))) return send(socket, { type: "error", error: "unsupported-modifier" });
  if(spec.clock!==undefined&&(!spec.clock||!(spec.clock.initialMs===null||Number.isInteger(spec.clock.initialMs)&&spec.clock.initialMs>0&&spec.clock.initialMs<=86_400_000)||!Number.isInteger(spec.clock.incrementMs)||spec.clock.incrementMs<0||spec.clock.incrementMs>3_600_000))return send(socket,{type:"error",error:"invalid-clock"});
  const actors = actorsFor(spec), code = roomCode(), now = Date.now(),policy=message.policy === "wait" ? "wait" : "bot";
  const seats = actors.map((actor,index) => ({ actor, token: randomBytes(32).toString("hex"), claimed:false,connected: false, disconnectedAt: index===0||policy==="wait"?null:now, bot: false }));
  seats[0].claimed=true;seats[0].connected = true;
  const session = openSession({ ...spec, seats: actors });
  const room: RoomRecord = { code, snapshot: session.snapshot(), seats, policy, createdAt: now, updatedAt: now,clockAt:now };
  liveRooms.set(code, room); state.room = room; state.seat = seats[0]; persist(room);
  send(socket, { type: "created", protocol: PROTOCOL, room: code, actor: seats[0].actor, token: seats[0].token });
  sendViews(room);
}

function handleJoin(socket: WebSocket, state: ClientState, message: any): void {
  const room = loadRoom(String(message.room ?? "").toUpperCase());
  if (!room) return send(socket, { type: "error", error: "room-not-found" });
  tickRoom(room);
  const seat = room.seats.find((candidate) => !candidate.claimed && !candidate.bot);
  if (!seat) return send(socket, { type: "error", error: "room-full" });
  seat.claimed=true;seat.connected = true; seat.disconnectedAt = null; state.room = room; state.seat = seat; persist(room);
  send(socket, { type: "joined", protocol: PROTOCOL, room: room.code, actor: seat.actor, token: seat.token });
  sendViews(room);
}

function handleResume(socket: WebSocket, state: ClientState, message: any): void {
  const room = loadRoom(String(message.room ?? "").toUpperCase());
  const seat = room?.seats.find((candidate) => candidate.claimed&&candidate.token === message.token && !candidate.bot&&!candidate.connected);
  if (!room || !seat) return send(socket, { type: "error", error: "invalid-reconnect" });
  tickRoom(room);seat.connected = true; seat.disconnectedAt = null; state.room = room; state.seat = seat; persist(room);room.clockAt=Date.now();
  send(socket, { type: "resumed", protocol: PROTOCOL, room: room.code, actor: seat.actor, token: seat.token });
  sendViews(room);
}

function handleCommand(socket: WebSocket, state: ClientState, message: any): void {
  if (!state.room || !state.seat || state.seat.bot) return send(socket, { type: "error", error: "not-seated" });
  if (typeof message.commandId !== "string" || message.commandId.length > 80 || !Number.isInteger(message.expectedSequence)) return send(socket, { type: "error", error: "invalid-command" });
  const before=state.room.snapshot.state.sequence;if(message.expectedSequence===before)tickRoom(state.room);const session = openSession(state.room.snapshot),expected=message.expectedSequence===before?state.room.snapshot.state.sequence:message.expectedSequence;
  const result = session.submit(state.seat.actor, message.commandId, expected, message.command as GameCommand);
  if (!result.accepted) return send(socket, { type: "rejected", ...result });
  state.room.snapshot = session.snapshot(); persist(state.room);
  broadcast(state.room, { type: "accepted", commandId: message.commandId, sequence: result.sequence, stateHash: result.stateHash });
  sendViews(state.room, result.events);
}

function handleChat(socket: WebSocket, state: ClientState, message: any): void {
  if (!state.room || !state.seat || typeof message.text !== "string") return;
  const text = message.text.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 300);
  if (text) broadcast(state.room, { type: "chat", actor: state.seat.actor, text, at: Date.now() });
}

function handleMessage(socket: WebSocket, raw: Buffer): void {
  const state = clientState.get(socket)!;
  if (!rateAllowed(state) || raw.byteLength > MAX_PAYLOAD) return socket.close(1008, "Rate or size limit");
  let message: any; try { message = JSON.parse(raw.toString("utf8")); } catch { return send(socket, { type: "error", error: "invalid-json" }); }
  if (message.protocol !== PROTOCOL) return send(socket, { type: "error", error: "protocol-mismatch", protocol: PROTOCOL });
  try {
    if (message.type === "create") handleCreate(socket, state, message);
    else if (message.type === "join") handleJoin(socket, state, message);
    else if (message.type === "resume") handleResume(socket, state, message);
    else if (message.type === "command") handleCommand(socket, state, message);
    else if (message.type === "chat") handleChat(socket, state, message);
    else send(socket, { type: "error", error: "unknown-message" });
  } catch {
    send(socket, { type: "error", error: "invalid-request" });
  }
}

const http = createServer((request, response) => {
  if (request.url === "/health") { response.writeHead(200, { "content-type": "application/json" }); response.end(JSON.stringify({ ok: true, protocol: PROTOCOL })); }
  else { response.writeHead(404); response.end(); }
});
const server = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
http.on("upgrade", (request, socket, head) => {
  const allowed = (process.env.CHESS_ORIGINS ?? "app://bundle").split(",").map((origin) => origin.trim());
  if (request.url !== "/v2" || !allowed.includes(request.headers.origin ?? "")) return socket.destroy();
  server.handleUpgrade(request, socket, head, (websocket: WebSocket) => server.emit("connection", websocket));
});
server.on("connection", (socket: WebSocket) => {
  clientState.set(socket, { room: null, seat: null, count: 0, rateWindow: Date.now() });
  socket.on("message", (raw: Buffer) => handleMessage(socket, raw));
  socket.on("close", () => {
    const state = clientState.get(socket);
    if (!state?.room || !state.seat) return;
    state.seat.connected = false; state.seat.disconnectedAt = Date.now();persist(state.room);broadcast(state.room,{type:"seats",seats:state.room.seats.map(publicSeat)});
  });
  send(socket, { type: "hello", protocol: PROTOCOL });
});

setInterval(() => {
  const now = Date.now();
  for (const room of liveRooms.values()) {
    tickRoom(room,now);
    if (room.policy !== "bot") continue;
    for (const seat of room.seats) {
      if (seat.connected || seat.bot || !seat.disconnectedAt || now - seat.disconnectedAt < BOT_GRACE) continue;
      seat.bot = true; persist(room); broadcast(room, { type: "seat-bot", actor: seat.actor });
    }
    let session = openSession(room.snapshot);
    for(const turnActor of activeActors(session)){const botSeat = room.seats.find((seat) => seat.bot && seat.actor === turnActor);
    if (botSeat) {
      const command = chooseBotCommand(session,botSeat.actor);
      if (command) {
        const result = session.submit(botSeat.actor, `bot-${botSeat.actor}-${Date.now()}`, room.snapshot.state.sequence, command);
        if (result.accepted) { room.snapshot = session.snapshot(); persist(room); sendViews(room, result.events);session=openSession(room.snapshot); }
      }
    }}
  }
  deleteExpiredStatement.run(now - ACTIVE_RETENTION, 0);
  deleteExpiredStatement.run(now - COMPLETE_RETENTION, 1);
}, 1000).unref();

http.listen(PORT, HOST, () => console.log(`Chess Ultimate server listening on ${HOST}:${PORT}`));
