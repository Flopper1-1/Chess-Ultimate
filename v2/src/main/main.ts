import { app, BrowserWindow, dialog, ipcMain, Menu, net, powerSaveBlocker, protocol, shell } from "electron";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { discordPresence, type DiscordPresencePayload } from "./discord";

const TEST_MODE=Boolean(process.env.NODE_TEST_CONTEXT);
if(TEST_MODE){
  app.disableHardwareAcceleration();
  const testProfile=path.join(app.getPath("temp"),"chess-ultimate-tests",String(process.pid));mkdirSync(testProfile,{recursive:true});app.setPath("userData",testProfile);
}else{
  app.setAppUserModelId("com.flopper.chessultimate");
  if(!app.requestSingleInstanceLock())app.quit();
}

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const LEGACY_FILES = new Map([
  ["wilderness", "legacy/index3.html"],
  ["terraria", "legacy/index4.html"],
  ["kerbal", "legacy/index5.html"],
]);
const SAVE_NAME = /^[a-z0-9][a-z0-9._-]{0,79}$/i;
const MAX_SAVE_BYTES = 5 * 1024 * 1024;
let window: BrowserWindow | null = null;
let powerSaveId: number | null = null;
const pendingWrites = new Map<string,Promise<void>>();

function appRoot(): string {
  return path.resolve(__dirname, "..");
}

function rendererRoot(): string {
  return path.join(__dirname, "renderer");
}

function allowedNavigation(url:string):boolean{
  try{
    const parsed=new URL(url);
    if(parsed.protocol==="app:"&&parsed.hostname==="bundle")return true;
    if(parsed.protocol!=="file:")return false;
    const destination=path.resolve(fileURLToPath(parsed)).toLowerCase();
    return [...LEGACY_FILES.values()].some(file=>destination===path.resolve(appRoot(),file).toLowerCase());
  }catch{return false;}
}

function saveRoot(): string {
  return path.join(app.getPath("userData"), "v2");
}

function savePath(name: string): string {
  if (!SAVE_NAME.test(name)) throw new Error("Invalid save name");
  return path.join(saveRoot(), `${name}.json`);
}

function stableHash(value:unknown):string{const text=JSON.stringify(value);let hash=2166136261;for(let index=0;index<text.length;index++){hash^=text.charCodeAt(index);hash=Math.imul(hash,16777619);}return(hash>>>0).toString(16).padStart(8,"0");}
function validStoredValue(name:string,value:any):boolean{
  if(!name.startsWith("autosave-"))return true;
  const snapshot=value?.snapshot;return snapshot?.schemaVersion===2&&typeof snapshot.checksum==="string"&&snapshot.checksum===stableHash(snapshot.state);
}

function stockfishPath():string{return app.isPackaged
  ? path.join(process.resourcesPath,"app.asar.unpacked","vendor","stockfish-18","stockfish-windows-x86-64-avx2.exe")
  : path.join(appRoot(),"vendor","stockfish-18","stockfish-windows-x86-64-avx2.exe");}

function stockfishBestMove(payload:{fen?:unknown;chess960?:unknown;moveTimeMs?:unknown;skill?:unknown}):Promise<string|null>{
  if(!payload||typeof payload.fen!=="string"||payload.fen.length>200||!/^[prnbqkPRNBQK1-8a-hA-H/ w-]+\s+[wb]\s+[KQkqA-Ha-h-]+\s+(?:[a-h][36]|-)\s+\d+\s+\d+$/.test(payload.fen))throw new Error("Invalid analysis position");
  const moveTime=Math.max(50,Math.min(3000,Number(payload.moveTimeMs)||350)),skill=Math.max(0,Math.min(20,Number(payload.skill)||12));
  return new Promise((resolve)=>{
    const engine=spawn(stockfishPath(),[],{windowsHide:true,stdio:["pipe","pipe","ignore"]});let output="",done=false;
    const finish=(move:string|null)=>{if(done)return;done=true;clearTimeout(timer);engine.stdin.end();engine.kill();resolve(move);},timer=setTimeout(()=>finish(null),moveTime+4000);
    engine.on("error",()=>finish(null));engine.on("exit",()=>finish(null));engine.stdout.setEncoding("utf8");engine.stdout.on("data",(chunk:string)=>{output=(output+chunk).slice(-16384);for(const line of output.split(/\r?\n/)){const match=/^bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)/.exec(line.trim());if(match){finish(match[1]!);return;}}});
    engine.stdin.write(`uci\nsetoption name Threads value 1\nsetoption name Hash value 64\nsetoption name Skill Level value ${skill}\nsetoption name UCI_Chess960 value ${payload.chess960===true}\nucinewgame\nposition fen ${payload.fen}\ngo movetime ${moveTime}\n`);
  });
}

async function atomicJsonWrite(file: string, value: unknown): Promise<void> {
  const previous=pendingWrites.get(file)??Promise.resolve(),next=previous.catch(()=>{}).then(()=>writeJsonNow(file,value));pendingWrites.set(file,next);try{await next;}finally{if(pendingWrites.get(file)===next)pendingWrites.delete(file);}
}

async function writeJsonNow(file: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value, null, 2);
  if (Buffer.byteLength(text) > MAX_SAVE_BYTES) throw new Error("Save exceeds 5 MB");
  await mkdir(path.dirname(file), { recursive: true });
  for (let index = 3; index > 1; index--) {
    await rm(`${file}.bak${index}`, { force: true });
    await rename(`${file}.bak${index - 1}`, `${file}.bak${index}`).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
  }
  await copyFile(file, `${file}.bak1`).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, text, "utf8");
  await rename(temporary, file);
}

async function loadV2(): Promise<void> {
  if (!window || window.isDestroyed()) return;
  await window.loadURL("app://bundle/index.html");
}

function createWindow(): void {
  window = new BrowserWindow({
    width: 1440,
    height: 900,
    x: TEST_MODE?-32_000:undefined,
    y: TEST_MODE?-32_000:undefined,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#07050f",
    icon: path.join(appRoot(), "icon.png"),
    title: "Chess Ultimate v2",
    show: false,
    skipTaskbar: TEST_MODE,
    focusable: !TEST_MODE,
    opacity: TEST_MODE?0:1,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      backgroundThrottling: false,
    },
  });
  if(TEST_MODE)window.webContents.setAudioMuted(true);
  window.once("ready-to-show", () => {if(TEST_MODE)window?.showInactive();else window?.show();});
  window.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && (input.key === "F11" || (input.key === "Enter" && input.alt))) {
      event.preventDefault();
      if (window && !window.isDestroyed()) window.setFullScreen(!window.isFullScreen());
    }
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/(phaser\.io|github\.com)\//.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!allowedNavigation(url)) event.preventDefault();
  });
  void loadV2();
}

async function collectLegacyStorage(sourceFile: string): Promise<Record<string, unknown>> {
  const collector = new BrowserWindow({
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  try {
    collector.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    await collector.loadFile(sourceFile);
    return await collector.webContents.executeJavaScript(`(() => {
      const values = {};
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (!key) continue;
        const raw = localStorage.getItem(key);
        try { values[key] = JSON.parse(raw); } catch { values[key] = raw; }
      }
      return values;
    })()`);
  } finally {
    collector.destroy();
  }
}

async function exportLegacy(): Promise<string | null> {
  const source = await dialog.showOpenDialog(window!, {
    title: "Select launcher.html from your Chess Ultimate v1 installation",
    defaultPath: path.resolve(appRoot(), "..", "launcher.html"),
    properties: ["openFile"],
    filters: [{ name: "Chess Ultimate v1 launcher", extensions: ["html"] }],
  });
  if (source.canceled || !source.filePaths[0]) return null;
  const values = await collectLegacyStorage(source.filePaths[0]);
  const exportedAt = new Date().toISOString();
  const payload = {
    schemaVersion: 1,
    exportedAt,
    sourceVersion: "1.8.5-bridge",
    checksum: createHash("sha256").update(JSON.stringify(values)).digest("hex"),
    values,
  };
  const suggested = `migration-v1-${exportedAt.replace(/[:.]/g, "-")}.json`;
  const selection = await dialog.showSaveDialog(window!, {
    title: "Export Chess Ultimate v1 data",
    defaultPath: path.join(app.getPath("documents"), suggested),
    filters: [{ name: "Chess Ultimate migration", extensions: ["json"] }],
  });
  if (selection.canceled || !selection.filePath) return null;
  await atomicJsonWrite(selection.filePath, payload);
  return selection.filePath;
}

function registerIpc(): void {
  ipcMain.handle("app:version", () => app.getVersion());
  ipcMain.handle("app:close", () => app.quit());
  ipcMain.handle("app:fullscreen", (_event, force?: boolean) => {
    if (!window || window.isDestroyed()) return false;
    const next = typeof force === "boolean" ? force : !window.isFullScreen();
    window.setFullScreen(next);
    return next;
  });
  ipcMain.handle("discord:update", (_event, payload: DiscordPresencePayload) => {
    discordPresence.update(payload);
  });
  ipcMain.handle("discord:status", () => discordPresence.status());
  ipcMain.handle("legacy:open", async (_event, id: string) => {
    const file = LEGACY_FILES.get(id);
    if (!file || !window) return false;
    discordPresence.update({ edition: `Legacy (${id})`, details: `Legacy Experiment — ${id}` });
    await window.loadFile(path.join(appRoot(), file));
    return true;
  });
  ipcMain.handle("legacy:back", async () => {
    if (window && !window.isDestroyed()) {
      try {
        const snapshot = await window.webContents.executeJavaScript(`(() => {
          const out = {};
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            const raw = localStorage.getItem(k);
            try { out[k] = JSON.parse(raw); } catch { out[k] = raw; }
          }
          return out;
        })()`);
        if (snapshot && typeof snapshot === "object") {
          await atomicJsonWrite(savePath("legacy-sync"), { syncedAt: new Date().toISOString(), values: snapshot });
        }
      } catch {}
    }
    await loadV2();
    return true;
  });
  ipcMain.handle("save:write", async (_event, payload: { name?: unknown; value?: unknown }) => {
    if (!payload || typeof payload.name !== "string") throw new Error("Invalid save request");
    await atomicJsonWrite(savePath(payload.name), payload.value);
  });
  ipcMain.handle("save:read", async (_event, name: string) => {
    const file = savePath(name);
    let found = false, latestError: unknown = null;
    for (const candidate of [file, `${file}.bak1`, `${file}.bak2`, `${file}.bak3`]) {
      try { found = true;const value=JSON.parse(await readFile(candidate, "utf8"));if(!validStoredValue(name,value)){latestError=new Error("Invalid save checksum");continue;}return value; }
      catch (error: any) { if (error?.code !== "ENOENT") { found = true; latestError = error; } }
    }
    if (found && latestError) throw latestError;
    return null;
  });
  ipcMain.handle("save:list", async () => {
    try { return (await readdir(saveRoot())).filter((file) => file.endsWith(".json")).map((file) => file.slice(0, -5)); }
    catch (error: any) { if (error?.code === "ENOENT") return []; throw error; }
  });
  ipcMain.handle("save:delete",async(_event,name:string)=>{const file=savePath(name);for(const candidate of [file,`${file}.bak1`,`${file}.bak2`,`${file}.bak3`])await rm(candidate,{force:true});return true;});
  ipcMain.handle("file:export",async(_event,payload:{suggestedName?:unknown;contents?:unknown;kind?:unknown})=>{
    if(!payload||typeof payload.suggestedName!=="string"||!SAVE_NAME.test(payload.suggestedName.replace(/\.(json|pgn|txt)$/i,""))||typeof payload.contents!=="string"||Buffer.byteLength(payload.contents)>MAX_SAVE_BYTES)throw new Error("Invalid export request");
    const kind=payload.kind==="pgn"?"pgn":payload.kind==="txt"?"txt":"json",selection=await dialog.showSaveDialog(window!,{defaultPath:path.join(app.getPath("documents"),payload.suggestedName),filters:[{name:kind==="pgn"?"Portable Game Notation":kind==="txt"?"Text":"JSON",extensions:[kind]}]});
    if(selection.canceled||!selection.filePath)return null;await writeFile(selection.filePath,payload.contents,"utf8");return selection.filePath;
  });
  ipcMain.handle("migration:export", exportLegacy);
  ipcMain.handle("analysis:bestmove",(_event,payload)=>stockfishBestMove(payload));
  ipcMain.handle("migration:import", async () => {
    const selection = await dialog.showOpenDialog(window!, { properties: ["openFile"], filters: [{ name: "Chess Ultimate migration", extensions: ["json"] }] });
    if (selection.canceled || !selection.filePaths[0]) return null;
    const text = await readFile(selection.filePaths[0], "utf8");
    if (Buffer.byteLength(text) > MAX_SAVE_BYTES) throw new Error("Migration file exceeds 5 MB");
    return JSON.parse(text);
  });
}

if (!TEST_MODE) {
  app.on("second-instance", () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
}

app.whenReady().then(async () => {
  protocol.handle("app", (request) => {
    const url = new URL(request.url);
    const relative = decodeURIComponent(url.pathname.replace(/^\/+/, "")) || "index.html";
    const resolved = path.resolve(rendererRoot(), relative);
    if (!resolved.startsWith(`${rendererRoot()}${path.sep}`) && resolved !== path.join(rendererRoot(), "index.html")) {
      return new Response("Not found", { status: 404 });
    }
    return net.fetch(pathToFileURL(resolved).toString());
  });
  Menu.setApplicationMenu(null);
  registerIpc();
  discordPresence.init(appRoot(), TEST_MODE);
  if (!TEST_MODE) powerSaveId = powerSaveBlocker.start("prevent-display-sleep");
  createWindow();
});

app.on("before-quit", () => {
  discordPresence.shutdown();
  if (powerSaveId !== null && powerSaveBlocker.isStarted(powerSaveId)) {
    powerSaveBlocker.stop(powerSaveId);
  }
});

app.on("window-all-closed", () => app.quit());
