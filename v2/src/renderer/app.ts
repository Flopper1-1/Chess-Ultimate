import Phaser from "phaser";
import { activeActors, actorForTurn, chooseBotCommand, evaluateMoveQuality, openSession, sessionFen, VARIANT_MODIFIERS, type ActorId, type ClockSpec, type GameCommand, type GameSession, type IdleUpgradeCommand, type MoveAnnotation, type PlayerActor, type SaveV2, type SemanticEvent, type SessionView, type StepResult, type VariantId } from "../core/session";
import { EDITIONS, FINISHED_EDITIONS, LEGACY_EDITIONS, LEGACY_WARNING, type EditionDefinition, type ModeId } from "../shared/modes";
import { BoardScene } from "./board-scene";
import { OnlineRoom } from "./online";
import { P2PRoom } from "./p2p";
import { CROWN_RELICS, CROWN_TACTICS, ROYAL_DECREES, crownShopCost } from "../core/crown-content";
import { JOKERS, LUCK_CARDS } from "../core/joker-content";
import { inspectLegacyExport, type MigrationConversion } from "../shared/migration";
import { AudioDirector, type AudioBus } from "./audio";
import { IDLE_DECREES, idleMatchKind } from "../core/idle-content";
import { exportPgn as serializePgn, importPgn, sanMove } from "../shared/pgn";
import { allAchievementProgress, ALL_ACHIEVEMENTS, achievementProgress, emptyLedger, updateAchievements, updateExtendedAchievements, type AchievementLedger } from "../shared/achievements";

interface VariantMeta {
  id: VariantId;
  label: string;
  category: "win" | "rules" | "multi";
  classic?: boolean;
  desc: string;
}

const VARIANT_LIST: readonly VariantMeta[] = [
  { id: "standard", label: "Standard Chess", category: "win", classic: true, desc: "Classic FIDE rules. Checkmate or draw." },
  { id: "chess960", label: "Chess960", category: "rules", classic: true, desc: "Randomized back rank with castling rules preserved." },
  { id: "three_check", label: "Three-Check", category: "win", classic: true, desc: "Win by checkmate or delivering 3 checks." },
  { id: "atomic", label: "Atomic", category: "rules", classic: true, desc: "Captures explode all adjacent non-pawn pieces." },
  { id: "king_of_the_hill", label: "King of the Hill", category: "win", classic: true, desc: "March your King to d4, e4, d5, or e5 to claim the hill." },
  { id: "fog_of_war", label: "Fog of War", category: "rules", classic: true, desc: "Only squares visible or legally reachable are shown." },
  { id: "antichess", label: "Antichess", category: "win", classic: true, desc: "Captures are mandatory; lose all your pieces to win." },
  { id: "crazyhouse", label: "Crazyhouse", category: "rules", classic: true, desc: "Captured enemy pieces join your reserve and can be dropped." },
  { id: "checkers_vs_chess", label: "Checkers vs Chess", category: "rules", desc: "White plays Chess pieces; Black commands 12 Checkers with mandatory jumps & kings." },
  { id: "superchess", label: "Superchess", category: "win", desc: "Kings are non-royal; capture every opponent piece to win." },
  { id: "petrified", label: "Petrified", category: "rules", desc: "Capturing turns pieces into immovable uncapturable stone blocks." },
  { id: "setup_chess", label: "Setup Chess", category: "rules", classic: true, desc: "Chess960 back rank with castling disabled." },
  { id: "four_player_teams", label: "Four-Player Teams", category: "multi", desc: "14x14 four-army Chess: Blue+Red vs Green+Yellow." },
  { id: "four_player_ffa", label: "Four-Player FFA", category: "multi", desc: "14x14 free-for-all chess across four royal courts." },
  { id: "bughouse", label: "Bughouse", category: "multi", desc: "Dual linked boards where captures feed your partner's Crazyhouse reserve." },
  { id: "chaturaji", label: "Chaturaji", category: "multi", desc: "Four-player elimination variant without team allies." },
];
const VARIANTS: Array<[VariantId, string]> = VARIANT_LIST.map((v) => [v.id, v.label]);
const CLASSIC_BASE_VARIANTS: readonly VariantId[] = ["standard", "chess960", "king_of_the_hill"];
const MODE_COPY: Record<ModeId, string> = {
  battle: "Every current ruleset, rebuilt around one deterministic engine.",
  "joker-classic": "Five cards decide which pieces may answer the call.",
  "crown-run": "Three Courts. Nine trials. One Crown.",
  "regicide-eternal": "Rule the Obsidian Court and watch a dynasty rise forever.",
};

interface Preferences {
  motion: string;
  serverUrl: string;
  volumes: Partial<Record<AudioBus, number>>;
  defaultElo: number;
  idleSpeed: number;
  autosaveInterval: number;
  autosaveAmount: number;
  musicMuted: boolean;
}

const DEFAULT_PREFS: Preferences = {
  motion: "full",
  serverUrl: "ws://localhost:8787/v2",
  volumes: { master: 0.8, music: 0.7, ambience: 0.65, sfx: 0.85, ui: 0.7 },
  defaultElo: 1200,
  idleSpeed: 2,
  autosaveInterval: 1,
  autosaveAmount: 10,
  musicMuted: false,
};

const elements = {
  launcher: document.querySelector<HTMLElement>("#launcher")!, game: document.querySelector<HTMLElement>("#game")!,
  editionGrid: document.querySelector<HTMLElement>("#editionGrid")!, legacyGrid: document.querySelector<HTMLElement>("#legacyGrid")!,
  setup: document.querySelector<HTMLDialogElement>("#setupDialog")!, setupForm: document.querySelector<HTMLFormElement>("#setupForm")!, setupTitle: document.querySelector<HTMLElement>("#setupTitle")!,
  variantTools: document.querySelector<HTMLElement>("#variantTools")!, variantSearch: document.querySelector<HTMLInputElement>("#variantSearch")!,
  variantTabs: document.querySelector<HTMLElement>("#variantTabs")!, variantNote: document.querySelector<HTMLElement>("#variantNote")!,
  variant: document.querySelector<HTMLSelectElement>("#variantSelect")!, variantLabel: document.querySelector<HTMLElement>("#variantLabel")!, opponentLabel: document.querySelector<HTMLElement>("#opponentLabel")!, houseLabel: document.querySelector<HTMLElement>("#houseLabel")!, doctrineLabel: document.querySelector<HTMLElement>("#doctrineLabel")!,
  opponent: document.querySelector<HTMLSelectElement>("#opponentSelect")!, house: document.querySelector<HTMLSelectElement>("#houseSelect")!, doctrine: document.querySelector<HTMLSelectElement>("#doctrineSelect")!,
  botEloWrap: document.querySelector<HTMLElement>("#botEloWrap")!, botEloSlider: document.querySelector<HTMLInputElement>("#botEloSlider")!, botEloValue: document.querySelector<HTMLElement>("#botEloValue")!,
  playerColor: document.querySelector<HTMLSelectElement>("#playerColorSelect")!, autoRotateLabel: document.querySelector<HTMLElement>("#autoRotateLabel")!, autoRotate: document.querySelector<HTMLInputElement>("#autoRotateToggle")!,
  onlineFields: document.querySelector<HTMLElement>("#onlineFields")!, serverUrl: document.querySelector<HTMLInputElement>("#serverUrl")!, roomCode: document.querySelector<HTMLInputElement>("#roomCode")!, roomPolicy: document.querySelector<HTMLSelectElement>("#roomPolicy")!,
  p2pFields: document.querySelector<HTMLElement>("#p2pFields")!, p2pSignalInput: document.querySelector<HTMLTextAreaElement>("#p2pSignalInput")!, p2pStatus: document.querySelector<HTMLElement>("#p2pStatus")!,
  p2pHostBtn: document.querySelector<HTMLButtonElement>("#p2pHostButton")!, p2pJoinBtn: document.querySelector<HTMLButtonElement>("#p2pJoinButton")!, p2pCompleteBtn: document.querySelector<HTMLButtonElement>("#p2pCompleteButton")!,
  modifierFields: document.querySelector<HTMLElement>("#modifierFields")!, modifierChoices: document.querySelector<HTMLElement>("#modifierChoices")!, clockLabel: document.querySelector<HTMLElement>("#clockLabel")!, clock: document.querySelector<HTMLSelectElement>("#clockSelect")!,
  title: document.querySelector<HTMLElement>("#modeTitle")!, subtitle: document.querySelector<HTMLElement>("#modeSubtitle")!, status: document.querySelector<HTMLElement>("#statusText")!, turn: document.querySelector<HTMLElement>("#turnBadge")!, liveNote: document.querySelector<HTMLElement>("#liveNote")!, clockStrip: document.querySelector<HTMLElement>("#clockStrip")!, modePanel: document.querySelector<HTMLElement>("#modePanel")!, moveLog: document.querySelector<HTMLOListElement>("#moveLog")!,
  accuracyRail: document.querySelector<HTMLElement>("#accuracyRail")!, accBlackPct: document.querySelector<HTMLElement>("#accBlackPct")!, accWhitePct: document.querySelector<HTMLElement>("#accWhitePct")!, accWhiteFill: document.querySelector<HTMLElement>("#accWhiteFill")!,
  pgn: document.querySelector<HTMLButtonElement>("#pgnButton")!, reviewBanner: document.querySelector<HTMLElement>("#reviewBanner")!,
  cinematic: document.querySelector<HTMLElement>("#cinematicText")!, motion: document.querySelector<HTMLSelectElement>("#motionSelect")!, promotion: document.querySelector<HTMLSelectElement>("#promotionSelect")!, toast: document.querySelector<HTMLElement>("#toast")!,
  surrender: document.querySelector<HTMLButtonElement>("#surrenderButton")!,
  legacyDialog: document.querySelector<HTMLDialogElement>("#legacyDialog")!, legacyWarning: document.querySelector<HTMLElement>("#legacyWarning")!, legacyLaunch: document.querySelector<HTMLButtonElement>("#legacyLaunch")!,
  migrationDialog: document.querySelector<HTMLDialogElement>("#migrationDialog")!, migrationReport: document.querySelector<HTMLElement>("#migrationReport")!,
  chatCard: document.querySelector<HTMLElement>("#chatCard")!, chatLog: document.querySelector<HTMLOListElement>("#chatLog")!, chatForm: document.querySelector<HTMLFormElement>("#chatForm")!, chatInput: document.querySelector<HTMLInputElement>("#chatInput")!,
  savesDialog: document.querySelector<HTMLDialogElement>("#savesDialog")!, savesContent: document.querySelector<HTMLElement>("#savesContent")!,
  pgnImportDialog: document.querySelector<HTMLDialogElement>("#pgnImportDialog")!, pgnImportText: document.querySelector<HTMLTextAreaElement>("#pgnImportText")!,
};

let prefs: Preferences = structuredClone(DEFAULT_PREFS);
let requestedMode: ModeId = "battle", pendingLegacy: string | null = null, session: GameSession | null = null;
let viewer: ActorId = "white", humanActor: ActorId = "white", opponent = "bot", botElo = 1200, log: string[] = [], snapshots: SaveV2[] = [];
let moveAnnotations: Array<MoveAnnotation | null> = [];
let accuracySamples: { w: number[]; b: number[] } = { w: [], b: [] };
let botTimer: number | null = null, idleTimer: number | null = null, clockTimer: number | null = null, clockLastAt = 0;
let onlineRoom: OnlineRoom | null = null, remoteView: SessionView | null = null;
let p2pRoom: P2PRoom | null = null;
let idleBusy = false, parallelBusy = false, idlePaused = false, idleSpeedTier = 5;
let pendingDrop: "p" | "n" | "b" | "r" | "q" | null = null;
let selectedCardPiece: string | null = null;
let armedRiteJoker: string | null = null;
let reviewingPly: number | null = null;
let activeVariantCategory: "all" | "win" | "rules" | "multi" = "all";
let activeProgressTab: "achievements" | "stats" | "jokers" = "achievements";
let localBughouseBoard: 0 | 1 = 0;
let migrationArchive: { hash: string; source: unknown; report: unknown } | null = null;
let achievementLedger: AchievementLedger = emptyLedger();
let autosaveCounter = 0;

interface WorkerReply { id: string; command?: GameCommand | null; result?: StepResult | null; snapshot?: SaveV2 | null; }
interface WorkerRequest { snapshot: SaveV2; actor?: ActorId; elo?: number; operation: "bot" | "idle-parallel"; }
const botWorker = new Worker("bot-worker.js"), botRequests = new Map<string, (reply: WorkerReply) => void>();
botWorker.addEventListener("message", (event: MessageEvent<WorkerReply>) => { botRequests.get(event.data.id)?.(event.data); botRequests.delete(event.data.id); });
function requestWorker(message: WorkerRequest): Promise<WorkerReply> { const id = crypto.randomUUID(); return new Promise(resolve => { botRequests.set(id, resolve); botWorker.postMessage({ ...message, id }); }); }

async function requestBot(snapshot: SaveV2, actor: ActorId, elo?: number): Promise<GameCommand | null> {
  const candidate = openSession(snapshot), view = candidate.view(actor), fen = sessionFen(candidate);
  const chess960 = view.variant === "chess960" || view.modifiers.includes("chess960"), stockfish = [view.variant, ...view.modifiers].every((rule) => rule === "standard" || rule === "chess960");
  if (fen && snapshot.state.mode === "battle" && stockfish) {
    const strength = elo ?? botElo;
    const skill = Math.max(0, Math.min(20, Math.round(((strength - 200) / 2800) * 20)));
    const moveTimeMs = Math.max(100, Math.min(800, Math.round(120 + ((strength - 200) / 2800) * 580)));
    const uci = await window.chessUltimate.bestMove(fen, chess960, moveTimeMs, skill), match = uci && /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
    if (match && view.legalMoves.some((move) => move.from === match[1] && move.to === match[2] && (!move.promotion || move.promotion === (match[3] ?? "q")))) return { type: "move", from: match[1]!, to: match[2]!, promotion: (match[3] as "q" | "r" | "b" | "n") ?? "q" };
  }
  return (await requestWorker({ snapshot, actor, elo, operation: "bot" })).command ?? null;
}

const boardScene = new BoardScene();
const audioDirector = new AudioDirector();
new Phaser.Game({ type: Phaser.AUTO, width: 800, height: 800, parent: "phaserRoot", transparent: true, antialias: true, scene: boardScene, input: { gamepad: true }, render: { pixelArt: false } });
boardScene.bind((from, to) => from ? submitMove(from, to) : submitDrop(to));
boardScene.setRiteHandler((square) => handleBoardRiteClick(square));

window.addEventListener("pointerdown", () => void audioDirector.unlock());
document.addEventListener("click", (event) => { if ((event.target as Element | null)?.closest("button:not(:disabled), summary, select, [role='button']")) audioDirector.ui(); });
for (const control of document.querySelectorAll<HTMLInputElement>("[data-bus]")) control.addEventListener("input", () => { audioDirector.setVolume(control.dataset.bus as AudioBus, Number(control.value)); void savePreferences(); });
elements.serverUrl.addEventListener("change", () => void savePreferences());
for (const trigger of document.querySelectorAll(".settings-button")) trigger.addEventListener("click", () => { syncSettingsDialog(); document.querySelector<HTMLDialogElement>("#settingsDialog")!.showModal(); });
for (const trigger of document.querySelectorAll(".help-button")) trigger.addEventListener("click", showHelp);
document.querySelector("#achievementsButton")!.addEventListener("click", () => openProgress("achievements"));
document.querySelector("#gameAchievementsButton")!.addEventListener("click", () => openProgress("achievements"));
for (const btn of document.querySelectorAll(".music-toggle-button")) btn.addEventListener("click", toggleMusicMute);
document.querySelector("#prefMusicMuteButton")!.addEventListener("click", toggleMusicMute);
document.querySelector("#prefFullscreenButton")!.addEventListener("click", () => void window.chessUltimate?.toggleFullscreen?.());
document.querySelector("#flipBoardButton")!.addEventListener("click", () => {
  const next = !(elements.game.dataset.flipped === "true");
  elements.game.dataset.flipped = String(next);
  boardScene.setFlipped(next);
});
for (const id of ["prefDefaultElo", "prefIdleSpeed", "prefAutosaveInterval", "prefAutosaveAmount"]) {
  document.querySelector<HTMLInputElement>(`#${id}`)!.addEventListener("change", () => {
    prefs.defaultElo = clampNum(Number(document.querySelector<HTMLInputElement>("#prefDefaultElo")!.value), 200, 3000, 1200);
    prefs.idleSpeed = clampNum(Number(document.querySelector<HTMLInputElement>("#prefIdleSpeed")!.value), 1, 5, 2);
    prefs.autosaveInterval = clampNum(Number(document.querySelector<HTMLInputElement>("#prefAutosaveInterval")!.value), 1, 99, 1);
    prefs.autosaveAmount = clampNum(Number(document.querySelector<HTMLInputElement>("#prefAutosaveAmount")!.value), 1, 20, 10);
    void savePreferences();
  });
}

function clampNum(v: number, min: number, max: number, fallback: number): number { return Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback; }
function button(label: string, onClick: () => void): HTMLButtonElement { const value = document.createElement("button"); value.type = "button"; value.textContent = label; value.addEventListener("click", onClick); return value; }
function editionCard(edition: EditionDefinition): HTMLElement {
  const card = document.createElement("article"); card.className = edition.status === "legacy" ? "legacy-card" : "edition-card"; card.dataset.id = edition.id;
  const title = document.createElement("h2"); title.textContent = edition.title; const subtitle = document.createElement("p"); subtitle.textContent = edition.status === "legacy" ? edition.subtitle : MODE_COPY[edition.id as ModeId];
  if (edition.status === "legacy") { card.append(title, subtitle, button("Inspect", () => warnLegacy(edition))); return card; }
  const modes = FINISHED_EDITIONS.map(({ id }) => id), index = modes.indexOf(edition.id), number = document.createElement("span"), sigil = document.createElement("span"), copy = document.createElement("div"), actions = document.createElement("div");
  number.className = "edition-number"; number.textContent = String(index + 1).padStart(2, "0"); sigil.className = "edition-sigil"; sigil.textContent = ({ battle: "\u265e", "joker-classic": "\u265b", "crown-run": "\u265a", "regicide-eternal": "\u265c" } as Record<string, string>)[edition.id] ?? "\u265f"; copy.className = "edition-copy"; copy.append(title, subtitle); actions.className = "edition-actions";
  const enter = button("Enter", () => openSetup(edition.id as ModeId)), resume = button("Continue", () => void continueMode(edition.id as ModeId)); resume.className = "text-button"; actions.append(enter, resume); card.append(number, sigil, copy, actions); return card;
}
for (const edition of FINISHED_EDITIONS) elements.editionGrid.append(editionCard(edition));
for (const edition of LEGACY_EDITIONS) elements.legacyGrid.append(editionCard(edition));
elements.legacyWarning.textContent = LEGACY_WARNING;

function populateVariantOptions(): void {
  const query = elements.variantSearch.value.trim().toLowerCase();
  const prev = elements.variant.value;
  const pool = VARIANT_LIST.filter((v) => {
    if (requestedMode === "joker-classic" && !CLASSIC_BASE_VARIANTS.includes(v.id)) return false;
    if (activeVariantCategory !== "all" && v.category !== activeVariantCategory) return false;
    if (query && !v.label.toLowerCase().includes(query) && !v.desc.toLowerCase().includes(query) && !v.id.includes(query)) return false;
    return true;
  });
  const list = pool.length ? pool : VARIANT_LIST.filter((v) => requestedMode !== "joker-classic" || CLASSIC_BASE_VARIANTS.includes(v.id));
  elements.variant.replaceChildren(...list.map((v) => {
    const option = document.createElement("option");
    option.value = v.id;
    option.textContent = v.classic ? `${v.label} (Classic)` : v.label;
    return option;
  }));
  if (list.some((v) => v.id === prev)) elements.variant.value = prev;
  updateVariantNote();
}
populateVariantOptions();

function updateVariantNote(): void {
  const meta = VARIANT_LIST.find((v) => v.id === elements.variant.value);
  elements.variantNote.textContent = meta ? meta.desc : "";
}

elements.variantSearch.addEventListener("input", populateVariantOptions);
for (const tab of elements.variantTabs.querySelectorAll<HTMLButtonElement>(".tab-chip")) {
  tab.addEventListener("click", () => {
    activeVariantCategory = (tab.dataset.cat as typeof activeVariantCategory) ?? "all";
    for (const node of elements.variantTabs.querySelectorAll(".tab-chip")) node.classList.toggle("active", node === tab);
    populateVariantOptions();
  });
}
document.querySelector("#variantHelpButton")!.addEventListener("click", () => {
  const meta = VARIANT_LIST.find((v) => v.id === elements.variant.value);
  if (meta) toast(`${meta.label}: ${meta.desc}`);
});

function openSetup(mode: ModeId): void {
  requestedMode = mode; const edition = EDITIONS.find(({ id }) => id === mode)!; elements.setupTitle.textContent = edition.title;
  const boardSetup = mode === "battle" || mode === "joker-classic";
  elements.variantTools.classList.toggle("hidden", !boardSetup);
  elements.opponentLabel.classList.toggle("hidden", !boardSetup);
  elements.botEloWrap.classList.toggle("hidden", !boardSetup);
  elements.clockLabel.classList.toggle("hidden", !boardSetup);
  elements.houseLabel.classList.toggle("hidden", mode !== "crown-run");
  elements.doctrineLabel.classList.toggle("hidden", mode !== "regicide-eternal");
  elements.botEloSlider.value = String(botElo);
  elements.botEloValue.textContent = `${botElo} ELO`;
  activeVariantCategory = "all";
  elements.variantSearch.value = "";
  for (const node of elements.variantTabs.querySelectorAll(".tab-chip")) node.classList.toggle("active", (node as HTMLElement).dataset.cat === "all");
  populateVariantOptions();
  elements.setup.showModal();
  updateOpponentFields(); renderModifierChoices();
}

function updateOpponentFields(): void {
  const boardSetup = requestedMode === "battle" || requestedMode === "joker-classic";
  const opp = elements.opponent.value;
  elements.onlineFields.classList.toggle("hidden", opp !== "online" || !boardSetup);
  elements.p2pFields.classList.toggle("hidden", opp !== "p2p" || !boardSetup);
  elements.botEloWrap.classList.toggle("hidden", opp !== "bot" || !boardSetup);
  elements.autoRotateLabel.classList.toggle("hidden", opp !== "local" || !boardSetup);
}
elements.opponent.addEventListener("change", updateOpponentFields);
elements.botEloSlider.addEventListener("input", () => {
  botElo = Number(elements.botEloSlider.value);
  elements.botEloValue.textContent = `${botElo} ELO`;
});
elements.variant.addEventListener("change", () => { updateVariantNote(); renderModifierChoices(); });

function renderModifierChoices(): void {
  const allowed = VARIANT_MODIFIERS[elements.variant.value as VariantId] ?? [];
  const boardSetup = requestedMode === "battle" || requestedMode === "joker-classic";
  elements.modifierFields.classList.toggle("hidden", !boardSetup || !allowed.length);
  elements.modifierChoices.replaceChildren(...allowed.map((id) => {
    const label = document.createElement("label"), input = document.createElement("input");
    input.type = "checkbox"; input.value = id;
    label.append(input, document.createTextNode(VARIANTS.find(([value]) => value === id)?.[1] ?? id));
    return label;
  }));
}

elements.p2pHostBtn.addEventListener("click", async () => {
  ensureP2PRoom();
  try {
    elements.p2pStatus.textContent = "Creating offer...";
    const offer = await p2pRoom!.createOffer();
    elements.p2pSignalInput.value = offer;
    elements.p2pCompleteBtn.classList.remove("hidden");
    elements.p2pStatus.textContent = "Offer ready! Copy and send it to Guest, then paste their Answer and click Connect Answer.";
    void navigator.clipboard?.writeText(offer).catch(() => {});
  } catch (err) { elements.p2pStatus.textContent = `Offer failed: ${String(err)}`; }
});
elements.p2pJoinBtn.addEventListener("click", async () => {
  ensureP2PRoom();
  try {
    const raw = elements.p2pSignalInput.value.trim();
    if (!raw) { elements.p2pStatus.textContent = "Paste Host's Offer code into Signal code first."; return; }
    elements.p2pStatus.textContent = "Generating Answer...";
    const answer = await p2pRoom!.acceptOfferAndCreateAnswer(raw);
    elements.p2pSignalInput.value = answer;
    elements.p2pStatus.textContent = "Answer generated! Copy and send it back to Host, then click Begin.";
    void navigator.clipboard?.writeText(answer).catch(() => {});
  } catch (err) { elements.p2pStatus.textContent = `Join failed: ${String(err)}`; }
});
elements.p2pCompleteBtn.addEventListener("click", async () => {
  try {
    const raw = elements.p2pSignalInput.value.trim();
    if (!raw || !p2pRoom) return;
    await p2pRoom.applyAnswer(raw);
    elements.p2pStatus.textContent = "Answer applied! Waiting for P2P channel...";
  } catch (err) { elements.p2pStatus.textContent = `Connect failed: ${String(err)}`; }
});

function ensureP2PRoom(): void {
  if (p2pRoom) return;
  p2pRoom = new P2PRoom({
    onStatus: (message) => {
      elements.p2pStatus.textContent = message;
      toast(message);
    },
    onSync: (snapshot, syncedLog, lastMove) => {
      if (!session && requestedMode === snapshot.state.mode) session = openSession(snapshot);
      else session = openSession(snapshot);
      log = syncedLog;
      snapshots = [snapshot];
      if (lastMove?.annotation) boardScene.setMoveAnnotation(lastMove.to, lastMove.annotation);
      refresh([]);
    },
    onCommandFromGuest: (actor, commandId, expectedSequence, command) => {
      if (!session) return null;
      const before = session.view(actor), beforeSess = openSession(session.snapshot());
      const res = session.submit(actor, commandId, expectedSequence, command);
      if (res.accepted) {
        const san = sanMove(before, command, res.events);
        log.push(san);
        snapshots.push(session.snapshot());
        const ann = evaluateMoveQuality(beforeSess, actor, command);
        moveAnnotations.push(ann);
        if (command.type === "move" || command.type === "drop") {
          boardScene.setMoveAnnotation(command.to, ann.symbol);
        }
        p2pRoom?.sendSync(session.snapshot(), log, command.type === "move" || command.type === "drop" ? { to: command.to, annotation: ann.symbol } : undefined);
        refresh(res.events);
      }
      return res;
    },
  });
}

elements.setup.addEventListener("close", () => { if (elements.setup.returnValue !== "start") return; startMode(requestedMode); });
elements.setupForm.addEventListener("submit", () => { elements.setup.returnValue = "start"; });
document.querySelector("#backButton")!.addEventListener("click", showLauncher);
document.querySelector("#newGameButton")!.addEventListener("click", () => openSetup(requestedMode));
elements.surrender.addEventListener("click", () => { if (!window.confirm("Surrender this match? This result cannot be undone.")) return; if (!onlineRoom) settleClock(); const visible = remoteView ?? session?.view("public"); if (!visible) return; if (onlineRoom && remoteView) onlineRoom.command(remoteView.sequence, { type: "surrender" }); else if (session) { const result = session.submit(viewer, crypto.randomUUID(), visible.sequence, { type: "surrender" }); if (result.accepted) { refresh(result.events); void save(false); } else toast("This seat cannot surrender."); } });
document.querySelector("#saveButton")!.addEventListener("click", () => void save());
document.querySelector("#saveAsButton")!.addEventListener("click", () => void saveNamed());
document.querySelector("#loadGameButton")!.addEventListener("click", () => void openSavesBrowser());
document.querySelector("#loadBrowserButton")!.addEventListener("click", () => void openSavesBrowser());
elements.pgn.addEventListener("click", () => void exportPgn());
document.querySelector("#pgnImportButton")!.addEventListener("click", () => { elements.pgnImportText.value = ""; elements.pgnImportDialog.showModal(); });
document.querySelector("#pgnImportConfirmButton")!.addEventListener("click", confirmPgnImport);
document.querySelector("#returnLiveButton")!.addEventListener("click", exitReviewMode);
document.querySelector("#importButton")!.addEventListener("click", () => void importLegacy());
document.querySelector("#exportButton")!.addEventListener("click", () => void exportLegacy());
elements.motion.addEventListener("change", () => { prefs.motion = elements.motion.value; boardScene.setMotion(elements.motion.value as any); void savePreferences(); });
elements.chatForm.addEventListener("submit", (event) => { event.preventDefault(); const text = elements.chatInput.value.trim(); if (text && onlineRoom) { onlineRoom.chat(text); elements.chatInput.value = ""; } });
void window.chessUltimate?.appVersion().then((version) => { document.querySelector("#versionLabel")!.textContent = `v${version}`; });
document.querySelector<HTMLButtonElement>("#dismissGuide")!.addEventListener("click", () => document.querySelector("#firstRunGuide")!.classList.add("hidden"));

for (const tab of document.querySelectorAll<HTMLButtonElement>("#progressTabs .tab-chip")) {
  tab.addEventListener("click", () => {
    activeProgressTab = (tab.dataset.ptab as typeof activeProgressTab) ?? "achievements";
    for (const node of document.querySelectorAll("#progressTabs .tab-chip")) node.classList.toggle("active", node === tab);
    renderAchievementsModal();
  });
}

void loadPreferences().then(() => loadAchievements());

function resolveChosenActor(): ActorId {
  const choice = elements.playerColor.value;
  if (choice === "black") return "black";
  if (choice === "random") return Math.random() < 0.5 ? "white" : "black";
  return "white";
}

function startMode(mode: ModeId): void {
  clearLoops(); requestedMode = mode; opponent = elements.opponent.value;
  const chosenActor = mode === "battle" || mode === "joker-classic" ? resolveChosenActor() : "white";
  viewer = opponent === "p2p" && p2pRoom?.role === "guest" ? "black" : chosenActor;
  humanActor = viewer;
  log = []; moveAnnotations = []; accuracySamples = { w: [], b: [] }; reviewingPly = null;
  pendingDrop = null; selectedCardPiece = null; armedRiteJoker = null; localBughouseBoard = 0; autosaveCounter = 0;
  boardScene.setPieceFilter(null); boardScene.setHint(null, null); boardScene.setMoveAnnotation(null, "");
  elements.surrender.classList.toggle("hidden", mode !== "battle" && mode !== "joker-classic");
  const edition = EDITIONS.find(({ id }) => id === mode)!; elements.title.textContent = edition.title; elements.subtitle.textContent = edition.subtitle;
  const variant = (mode === "battle" || mode === "joker-classic" ? elements.variant.value : "standard") as VariantId;
  const modifiers = [...elements.modifierChoices.querySelectorAll<HTMLInputElement>("input:checked")].map(({ value }) => value as VariantId);
  const clock = selectedClock();
  if (opponent === "online" && (mode === "battle" || mode === "joker-classic")) { void startOnline(mode, variant, modifiers, clock); return; }
  if (mode === "crown-run" || mode === "regicide-eternal") opponent = "bot";
  session = openSession({ mode, variant, modifiers, seed: crypto.getRandomValues(new Uint32Array(1))[0], clock: mode === "battle" || mode === "joker-classic" ? clock : undefined, modeOptions: { house: elements.house.value, doctrine: elements.doctrine.value } });
  snapshots = [session.snapshot()];
  recordAchievements([], true);
  if (session.view("public").boardSize === 14) { viewer = "blue"; humanActor = "blue"; }
  const flipInitial = (opponent === "bot" || opponent === "p2p") && humanActor === "black";
  elements.game.dataset.flipped = String(flipInitial);
  boardScene.setFlipped(flipInitial);
  void audioDirector.setMode(mode);
  elements.launcher.classList.add("hidden"); elements.game.classList.remove("hidden"); elements.game.dataset.mode = mode;
  elements.liveNote.textContent = "";
  refresh([]); void save(false); startClockLoop();
  if (opponent === "p2p" && p2pRoom?.role === "host") p2pRoom.sendSync(session.snapshot(), log);
  if (mode === "regicide-eternal") startIdleLoop();
  else if (opponent === "bot" && viewer === "black") scheduleBot();
}

function showLauncher(): void {
  clearLoops(); elements.game.classList.add("hidden"); elements.launcher.classList.remove("hidden");
  void audioDirector.setMode("menu");
  void window.chessUltimate?.updateDiscordPresence?.({ edition: "Launcher", details: "Selecting Court", state: "Chess Ultimate v2" });
}
function clearLoops(): void {
  if (botTimer) clearTimeout(botTimer); if (idleTimer) clearInterval(idleTimer); if (clockTimer) clearInterval(clockTimer);
  botTimer = idleTimer = clockTimer = null; clockLastAt = 0; idleBusy = false;
  onlineRoom?.close(); onlineRoom = null; remoteView = null;
  elements.chatCard.classList.add("hidden"); elements.chatLog.replaceChildren();
}

function idleIntervalMs(): number {
  const tiers: Record<number, number> = { 1: 3000, 2: 900, 3: 200, 4: 30 };
  if (tiers[idleSpeedTier]) return tiers[idleSpeedTier]!;
  const state = session?.view("public").modeState as { upgrades?: { hourglass?: number } } | undefined;
  const level = Number(state?.upgrades?.hourglass ?? 0);
  return Math.max(180, 700 - level * 24);
}
function startIdleLoop(): void {
  if (idleTimer) clearInterval(idleTimer);
  idleTimer = null;
  if (idlePaused) return;
  idleTimer = window.setInterval(idleStep, idleIntervalMs());
}

function selectedClock(): ClockSpec { const [initial, increment] = elements.clock.value.split(":").map(Number); return { initialMs: initial || null, incrementMs: increment || 0 }; }
function startClockLoop(): void { if (clockTimer) clearInterval(clockTimer); clockTimer = null; if (!session || onlineRoom || !Object.values(session.view("public").clocks).some((value) => value !== null)) return; clockLastAt = Date.now(); clockTimer = window.setInterval(settleClock, 1000); }
function settleClock(): void { if (!session || onlineRoom || !clockLastAt) return; const now = Date.now(), elapsed = Math.min(86_400_000, Math.max(0, now - clockLastAt)); clockLastAt = now; const view = session.view("public"); if (elapsed < 1 || view.status === "complete" || !Object.values(view.clocks).some((value) => value !== null)) return; const result = session.submit("system", crypto.randomUUID(), view.sequence, { type: "clock-tick", elapsedMs: elapsed }); if (result.accepted) { refresh(result.events); void save(false); } }

function submitMove(from: string, to: string): void {
  if (reviewingPly !== null) exitReviewMode();
  if (!onlineRoom) settleClock();
  const visible = remoteView ?? session?.view(viewer), special = visible?.legalMoves.some((move) => move.from === from && move.to === to && move.special === "push") ? "push" as const : undefined;
  const promotion = elements.promotion.value as "q" | "r" | "b" | "n";
  if (onlineRoom && remoteView) { onlineRoom.command(remoteView.sequence, { type: "move", from, to, promotion, special }); return; }
  const command = { type: "move" as const, from, to, promotion, special };
  if (opponent === "p2p" && p2pRoom?.role === "guest" && remoteView === null && session) {
    p2pRoom.sendGuestCommand(viewer, crypto.randomUUID(), session.view(viewer).sequence, command);
    return;
  }
  if (!session) return; const actor: ActorId = viewer, view = session.view(actor), before = view, beforeSess = openSession(session.snapshot());
  const result = session.submit(actor, crypto.randomUUID(), view.sequence, command);
  if (!result.accepted) { toast(result.error ?? "Move rejected"); return; }
  selectedCardPiece = null; boardScene.setPieceFilter(null); boardScene.setHint(null, null);
  const san = sanMove(before, command, result.events);
  log.push(san); snapshots.push(session.snapshot());
  let ann: MoveAnnotation | null = null;
  if (view.mode === "battle" && view.boardSize === 8) {
    ann = evaluateMoveQuality(beforeSess, actor, command);
    moveAnnotations.push(ann);
    const c = actor === "black" ? "b" : "w";
    accuracySamples[c].push(ann.accuracy);
    boardScene.setMoveAnnotation(to, ann.symbol);
    elements.liveNote.textContent = `${san} ${ann.symbol} — ${ann.label}`;
  } else {
    moveAnnotations.push(null);
  }
  advanceLocalViewer(actor); refresh(result.events, ann?.symbol);
  if (opponent === "p2p" && p2pRoom?.role === "host") p2pRoom.sendSync(session.snapshot(), log, { to, annotation: ann?.symbol ?? "" });
  if (!resolveMaxwellPossession()) { maybeAutosave(); scheduleBot(); }
}

function submitDrop(to: string): void {
  if (!pendingDrop) return; const command = { type: "drop" as const, piece: pendingDrop, to };
  if (onlineRoom && remoteView) { onlineRoom.command(remoteView.sequence, command); pendingDrop = null; return; }
  if (!session) return; settleClock(); const actor = viewer, result = session.submit(actor, crypto.randomUUID(), session.view(actor).sequence, command);
  if (!result.accepted) { toast(result.error ?? "Drop rejected"); return; }
  log.push(`${pendingDrop.toUpperCase()}@${to}`); snapshots.push(session.snapshot()); moveAnnotations.push(null);
  pendingDrop = null; advanceLocalViewer(actor); refresh(result.events);
  if (opponent === "p2p" && p2pRoom?.role === "host") p2pRoom.sendSync(session.snapshot(), log);
  maybeAutosave(); scheduleBot();
}

function advanceLocalViewer(actor: ActorId): void {
  if (!session || opponent !== "local") return;
  const seats = ["white", "black", "red", "blue", "green", "yellow"] as ActorId[], active = activeActors(session), start = seats.indexOf(actor);
  if (session.view("public").variant === "bughouse") {
    viewer = active[localBughouseBoard] ?? active[0] ?? actor;
    return;
  }
  viewer = seats.find((seat, index) => index > start && active.includes(seat)) ?? seats.find((seat) => active.includes(seat)) ?? actor;
  if (elements.autoRotate.checked && session.view("public").boardSize === 8) {
    const flip = viewer === "black";
    elements.game.dataset.flipped = String(flip);
    boardScene.setFlipped(flip);
  }
}

function classicCommand(command: GameCommand): void {
  if (onlineRoom && remoteView) { onlineRoom.command(remoteView.sequence, command); return; }
  if (!session) return; settleClock(); const actor = viewer, result = session.submit(actor, crypto.randomUUID(), session.view(actor).sequence, command);
  if (!result.accepted) { toast("The court rejected that choice."); return; }
  armedRiteJoker = null;
  advanceLocalViewer(actor); refresh(result.events); if (!resolveMaxwellPossession()) { maybeAutosave(); scheduleBot(); }
}

function resolveMaxwellPossession(): boolean {
  if (!session || opponent !== "bot" || requestedMode !== "joker-classic" || onlineRoom) return false;
  const color = humanActor === "black" ? "b" : "w", result = session.submit("system", crypto.randomUUID(), session.view("public").sequence, { type: "classic-possession", color });
  if (!result.accepted) return false; const move = result.events.find((event): event is Extract<SemanticEvent, { type: "move" }> => event.type === "move");
  if (move) { log.push(`☾ ${move.from}–${move.to}`); snapshots.push(session.snapshot()); moveAnnotations.push(null); }
  refresh(result.events); maybeAutosave(); return true;
}

function scheduleBot(): void {
  if (!session || opponent !== "bot" || session.view("public").status === "complete") return;
  const actor = activeActors(session).find((candidate) => candidate !== humanActor); if (!actor) return;
  botTimer = window.setTimeout(async () => {
    if (!session) return; const source = session, command = await requestBot(source.snapshot(), actor, botElo);
    if (!session || session !== source || !command) return; settleClock();
    const view = session.view(actor), beforeSess = openSession(session.snapshot());
    if (view.status === "complete") return;
    const result = session.submit(actor, crypto.randomUUID(), view.sequence, command);
    if (result.accepted) {
      if (command.type === "move" || command.type === "drop") {
        const san = sanMove(view, command, result.events);
        log.push(san); snapshots.push(session.snapshot());
        if (view.mode === "battle" && view.boardSize === 8) {
          const ann = evaluateMoveQuality(beforeSess, actor, command);
          moveAnnotations.push(ann);
          accuracySamples[actor === "black" ? "b" : "w"].push(ann.accuracy);
          boardScene.setMoveAnnotation(command.to, ann.symbol);
          elements.liveNote.textContent = `${san} ${ann.symbol} — ${ann.label}`;
        } else moveAnnotations.push(null);
      }
      refresh(result.events); maybeAutosave(); scheduleBot();
    }
  }, 350);
}

async function idleStep(): Promise<void> {
  if (idleBusy || idlePaused || !session || requestedMode !== "regicide-eternal") return; idleBusy = true; const publicView = session.view("public");
  let view = publicView;
  if (view.status === "complete") {
    const state = view.modeState as any; if (state.seasonMatch > 10) { idleBusy = false; return; }
    const next = session.submit("system", crypto.randomUUID(), view.sequence, { type: "idle-next-match" }); if (next.accepted) { log = []; snapshots = [session.snapshot()]; moveAnnotations = []; refresh(next.events); void save(false); } idleBusy = false; return;
  }
  const actor = actorForTurn(view.turn); view = session.view(actor);
  const command = await requestBot(session.snapshot(), actor);
  if (!session || session.view("public").sequence !== view.sequence || !command) { idleBusy = false; return; }
  const result = session.submit(actor, crypto.randomUUID(), view.sequence, command);
  if (result.accepted) {
    log.push(sanMove(view, command, result.events)); snapshots.push(session.snapshot()); moveAnnotations.push(null);
    refresh(result.events); void save(false);
  }
  idleBusy = false;
}

function maybeAutosave(): void {
  autosaveCounter++;
  if (autosaveCounter >= prefs.autosaveInterval) {
    autosaveCounter = 0;
    void save(false);
  }
}

function reviewMove(plyIndex: number): void {
  const snap = snapshots[plyIndex + 1];
  if (!snap) return;
  reviewingPly = plyIndex;
  const preview = openSession(snap);
  boardScene.setView(preview.view(viewer));
  const ann = moveAnnotations[plyIndex];
  boardScene.setMoveAnnotation(null, ann?.symbol ?? "");
  elements.reviewBanner.classList.remove("hidden");
  renderMoveLog();
}

function exitReviewMode(): void {
  reviewingPly = null;
  elements.reviewBanner.classList.add("hidden");
  const view = session?.view(viewer) ?? remoteView;
  if (view) boardScene.setView(view);
  renderMoveLog();
}

function renderMoveLog(): void {
  elements.moveLog.replaceChildren(...log.map((move, index) => {
    const item = document.createElement("li");
    item.textContent = move;
    const ann = moveAnnotations[index];
    if (ann?.symbol) item.dataset.annotation = ann.symbol;
    if (reviewingPly === index) item.classList.add("review-active");
    item.title = ann?.label ? `${move} (${ann.symbol}: ${ann.label}) — Click to preview` : "Click to preview board";
    item.addEventListener("click", () => reviewMove(index));
    return item;
  }));
}

function updateAccuracyDisplay(view: SessionView): void {
  const showAcc = view.mode === "battle" && view.boardSize === 8;
  elements.accuracyRail.classList.toggle("hidden", !showAcc);
  if (!showAcc) return;
  const avg = (arr: number[]) => arr.length ? Math.round(arr.reduce((s, x) => s + x, 0) / arr.length) : 100;
  const wAcc = avg(accuracySamples.w), bAcc = avg(accuracySamples.b);
  elements.accWhitePct.textContent = accuracySamples.w.length ? `${wAcc}%` : "--%";
  elements.accBlackPct.textContent = accuracySamples.b.length ? `${bAcc}%` : "--%";
  const total = wAcc + bAcc || 1;
  elements.accWhiteFill.style.width = `${Math.round((wAcc / total) * 100)}%`;
}

function refresh(events: SemanticEvent[], annotationSymbol?: string): void {
  const view = session?.view(viewer) ?? remoteView; if (!view) return;
  if (view.mode === "crown-run") { elements.game.dataset.house = String((view.modeState as any).house ?? "iron"); elements.game.dataset.crownPhase = String((view.modeState as any).decree ? "boss" : (view.modeState as any).phase ?? "battle"); } else { delete elements.game.dataset.house; delete elements.game.dataset.crownPhase; }
  if (view.mode === "regicide-eternal") elements.game.dataset.idlePhase = idleMatchKind(Number((view.modeState as any).seasonMatch)).toLowerCase().replaceAll(" ", "-"); else delete elements.game.dataset.idlePhase;
  if (view.mode === "joker-classic") {
    const sanity = (view.modeState as any).effects?.maxwell?.sanity;
    const mySanity = sanity ? Number(sanity[viewer === "black" ? "b" : "w"] ?? 100) : 100;
    if (mySanity <= 30) elements.game.dataset.sanity = "critical";
    else if (mySanity <= 60) elements.game.dataset.sanity = "low";
    else delete elements.game.dataset.sanity;
  } else delete elements.game.dataset.sanity;

  if (reviewingPly === null) void boardScene.play(events, view);
  const sideName = turnName(view);
  elements.status.textContent = view.result ?? `${sideName} court to move.`;
  elements.turn.textContent = view.status === "complete" ? "The chronicle is sealed" : `${sideName} to move`;
  const pendingClassic = view.mode === "joker-classic" && Object.values((view.modeState as any).pendingRewards ?? {}).some(Boolean);
  const crownBoss = view.mode === "crown-run" && Boolean((view.modeState as any).decree), idleMatch = view.mode === "regicide-eternal" ? Number((view.modeState as any).seasonMatch) : 0;
  const intensity = view.status === "complete" ? 0 : events.some(({ type }) => type === "check" || type === "game-over") || crownBoss || idleMatch === 10 ? 1 : events.some(({ type }) => type === "joker") ? 0.9 : idleMatch >= 8 ? 0.68 : pendingClassic ? 0.62 : events.some(({ type }) => type === "capture") ? 0.45 : 0.2;
  const pgnCompatible = view.mode === "battle" && view.boardSize === 8;
  elements.pgn.classList.toggle("hidden", !pgnCompatible);
  renderMoveLog(); updateAccuracyDisplay(view); renderClocks(view); renderModePanel(view);
  playCinematics(events);
  audioDirector.playEvents(events, elements.motion.value as "full" | "fast" | "low-vfx" | "reduced");
  audioDirector.setIntensity(intensity);
  recordAchievements(events, false, view, annotationSymbol);
  void window.chessUltimate?.updateDiscordPresence?.({
    edition: EDITIONS.find(e => e.id === view.mode)?.title ?? view.mode,
    variant: view.variant,
    gameMode: opponent,
    statusText: elements.status.textContent ?? "",
  });
}

async function exportPgn(): Promise<void> { const view = session?.view("public") ?? remoteView; if (!view || view.mode !== "battle") return; const path = await window.chessUltimate.exportFile(`chess-ultimate-${Date.now()}.pgn`, serializePgn(view, log), "pgn"); if (path) toast("PGN exported."); }
function confirmPgnImport(): void {
  const text = elements.pgnImportText.value.trim();
  if (!text) return;
  try {
    const imported = importPgn(text);
    clearLoops(); requestedMode = "battle"; opponent = "local"; viewer = actorForTurn(imported.session.view("public").turn);
    session = imported.session; log = imported.moves; snapshots = imported.snapshots; moveAnnotations = log.map(() => null);
    elements.launcher.classList.add("hidden"); elements.game.classList.remove("hidden"); elements.game.dataset.mode = "battle";
    const edition = EDITIONS.find(e => e.id === "battle")!; elements.title.textContent = edition.title; elements.subtitle.textContent = edition.subtitle;
    elements.pgnImportDialog.close();
    refresh([]); void save(false); toast(`Imported ${log.length} plies.`);
  } catch (err) { toast(err instanceof Error ? err.message : "Invalid PGN."); }
}

function renderClocks(view: SessionView): void { const order: PlayerActor[] = ["white", "black", "blue", "green", "red", "yellow"], timed = order.filter((actor) => view.clocks[actor] !== null && view.clocks[actor] !== undefined); elements.clockStrip.classList.toggle("hidden", !timed.length); elements.clockStrip.replaceChildren(...timed.map((actor) => { const remaining = view.clocks[actor]!, seconds = Math.ceil(remaining / 1000), box = document.createElement("span"), time = document.createElement("strong"); box.classList.toggle("active", view.boardSize === 14 ? actor === actorForTurn(view.turn, true) : (actor === "white" && view.turn === "w") || (actor === "black" && view.turn === "b")); box.classList.toggle("danger", remaining <= 10_000); time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`; box.append(time, document.createTextNode(actor)); return box; })); }

function handleBoardRiteClick(square: string): boolean {
  if (!armedRiteJoker) return false;
  const select = elements.modePanel.querySelector<HTMLSelectElement>('select[aria-label="Rite target"]');
  if (select && [...select.options].some((opt) => opt.value === square)) {
    select.value = square;
    toast(`Target selected: ${square}. Click Invoke rite!`);
    return true;
  }
  return false;
}

function classicRewardOdds(state: any, color: "w" | "b"): Record<string, number> {
  const weights: Record<string, number> = { common: 50, uncommon: 27, rare: 15, ultra: 6, legendary: 2 };
  for (const id of state.luck?.[color] ?? []) {
    if (id === "clover_3") weights.uncommon += 10;
    if (id === "clover_4") weights.rare += 9;
    if (id === "clover_5") weights.ultra += 7;
    if (id === "clover_6") weights.legendary += 5;
  }
  weights.ultra += state.oddsBonus?.[color] ?? 0;
  weights.legendary += state.oddsBonus?.[color] ?? 0;
  const total = Object.values(weights).reduce((s, v) => s + v, 0) || 1;
  return Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Math.round((v / total) * 100)]));
}

function renderDualReserves(view: SessionView): HTMLElement | null {
  const hasAny = (["w", "b"] as const).some((c) => Object.values(view.reserves[c]).some((n) => n > 0));
  if (!hasAny) return null;
  const wrap = document.createElement("div"); wrap.className = "reserve-dual";
  const myColor = viewer === "white" || viewer === "red" ? "w" : "b";
  for (const color of ["w", "b"] as const) {
    const row = document.createElement("div"); row.className = "reserve-row";
    const lbl = document.createElement("small"); lbl.textContent = color === "w" ? "Ivory:" : "Obsid:"; row.append(lbl);
    for (const piece of ["q", "r", "b", "n", "p"] as const) {
      const count = view.reserves[color][piece];
      if (!count) continue;
      if (color === myColor) {
        row.append(button(`Deploy ${piece.toUpperCase()} · ${count}`, () => { pendingDrop = piece; toast(`Choose an empty square for ${piece.toUpperCase()}.`); }));
      } else {
        const badge = document.createElement("span"); badge.className = "intel-pill"; badge.textContent = `${piece.toUpperCase()} ×${count}`;
        row.append(badge);
      }
    }
    if (row.children.length > 1) wrap.append(row);
  }
  return wrap;
}

function renderModePanel(view: SessionView): void {
  elements.modePanel.replaceChildren();
  const heading = document.createElement("p"); heading.className = "eyebrow"; heading.textContent = view.mode === "joker-classic" ? "Your hand" : view.mode === "crown-run" ? "The run" : view.mode === "regicide-eternal" ? "Dynasty" : "Rules of war"; elements.modePanel.append(heading);
  if (view.mode === "joker-classic") {
    const state = view.modeState as any, color = viewer === "black" ? "b" : "w", enemy = color === "w" ? "b" : "w";
    const handList: string[] = Array.isArray(state.hands[color]) ? state.hands[color] : [];
    const headerRow = document.createElement("div"); headerRow.className = "joker-header-row";
    headerRow.innerHTML = `<small>Hand: <b>${handList.length} / 20</b></small>`;
    const deckBtn = button("🃏 Deck", () => openProgress("jokers")); deckBtn.className = "text-button";
    headerRow.append(deckBtn); elements.modePanel.append(headerRow);

    const hand = document.createElement("div"); hand.className = "card-hand";
    for (const piece of handList) hand.append(pieceCard(String(piece)));
    elements.modePanel.append(hand);

    if (state.jokers[color].length) {
      const title = document.createElement("p"), row = document.createElement("div"), blocked = Boolean(state.pendingRewards?.w || state.pendingRewards?.b) || view.turn !== color;
      title.className = "classic-subhead"; title.textContent = `Jokers · ${state.jokers[color].length}/5`; row.className = "joker-row";
      state.jokers[color].forEach((id: string, index: number) => {
        const definition = JOKERS.find((item) => item.id === id), card = occultCard(definition?.name ?? "Hidden Courtier", definition?.description ?? "Its oath is concealed.", definition?.rarity ?? "common", "J");
        if (id === "cloning") state.hands[color].forEach((piece: string, cardIndex: number) => { const invoke = button(`Copy ${piece.toUpperCase()} card`, () => classicCommand({ type: "classic-joker", jokerId: id, cardIndex })); invoke.disabled = blocked || state.hands[color].length < 3; card.append(invoke); });
        else if (["black_market", "terror_joker", "wes", "wickerbottom", "woodie", "wortox", "wx78", "maxwell", "wanda"].includes(id)) { const invoke = button("Invoke", () => classicCommand({ type: "classic-joker", jokerId: id })); invoke.disabled = blocked || (id === "black_market" && state.hands[color].length < 4); card.append(invoke); }
        else if (["warly", "wigfrid", "winona", "wendy"].includes(id)) card.append(classicRiteControls(id, view, color, blocked));
        const order = document.createElement("div"), left = button("←", () => classicCommand({ type: "classic-reorder", fromIndex: index, toIndex: index - 1 })), right = button("→", () => classicCommand({ type: "classic-reorder", fromIndex: index, toIndex: index + 1 })), dropBtn = button("✕", () => classicCommand({ type: "classic-discard-joker", index }));
        order.className = "joker-order-actions"; left.setAttribute("aria-label", `Move ${definition?.name ?? "Joker"} left`); right.setAttribute("aria-label", `Move ${definition?.name ?? "Joker"} right`); dropBtn.setAttribute("aria-label", `Remove ${definition?.name ?? "Joker"}`);
        left.disabled = blocked || index === 0; right.disabled = blocked || index === state.jokers[color].length - 1; dropBtn.disabled = blocked;
        order.append(left, right, dropBtn); card.append(order); row.append(card);
      });
      elements.modePanel.append(title, row);
    }

    if (state.luck[color].length) { const title = document.createElement("p"), row = document.createElement("div"); title.className = "classic-subhead"; title.textContent = "Luck omens"; row.className = "joker-row"; for (const id of state.luck[color]) { const definition = LUCK_CARDS.find((item) => item.id === id); row.append(occultCard(definition?.name ?? id, definition?.description ?? "", definition?.rarity ?? "common", "♣")); } elements.modePanel.append(title, row); }
    const effects = state.effects ?? {}, hazards = [["web", effects.webs?.length ?? 0], ["flower", effects.flowers?.length ?? 0], ["tentacle", effects.tentacles?.length ?? 0], ["shield", effects.protected?.length ?? 0], ["ghost", effects.ghosted?.length ?? 0], ["catapult", effects.catapults?.length ?? 0]] as const, total = hazards.reduce((sum, [, count]) => sum + count, 0);
    if (effects.activeMode?.color === color) { const active = document.createElement("p"); active.className = "classic-hazards"; active.textContent = effects.activeMode.id === "woodie" ? "Woodie armed · choose a Pawn and rook-line destination." : "Wortox armed · choose a piece and safe empty destination."; elements.modePanel.append(active); }
    const timed = []; if (effects.wx78?.color === color) timed.push(effects.wx78.active ? "WX-78 extra turn" : "WX-78 armed"); if (effects.maxwell) timed.push(`Sanity W${effects.maxwell.sanity.w}/B${effects.maxwell.sanity.b}`); if (Number(effects.wanda?.[color] ?? 0) > Number(state.ply ?? 0)) timed.push(`Wanda ${effects.wanda[color] - state.ply} plies`);
    if (timed.length) { const summary = document.createElement("p"); summary.className = "classic-hazards"; summary.textContent = timed.join(" · "); elements.modePanel.append(summary); }
    if (total) { const summary = document.createElement("p"); summary.className = "classic-hazards"; summary.textContent = `Active hazards · ${hazards.filter(([, count]) => count).map(([name, count]) => `${count} ${name}${count === 1 ? "" : "s"}`).join(" · ")}`; elements.modePanel.append(summary); }

    const intel = document.createElement("div"); intel.className = "intel-box";
    const enemyHandCount = state.hands?.[enemy]?.count ?? (Array.isArray(state.hands?.[enemy]) ? state.hands[enemy].length : 0);
    const enemyJokers: string[] = Array.isArray(state.jokers?.[enemy]) ? state.jokers[enemy] : [];
    const odds = classicRewardOdds(state, color);
    intel.innerHTML = `<div><b>Enemy Intel</b> · Hand: ${enemyHandCount}/20</div>`;
    const ejRow = document.createElement("div"); ejRow.className = "intel-jokers";
    if (!enemyJokers.length) ejRow.innerHTML = `<span class="intel-pill">No Jokers</span>`;
    else for (const ej of enemyJokers) { const pill = document.createElement("span"); pill.className = "intel-pill"; pill.textContent = ej === "hidden" ? "? Hidden" : (JOKERS.find((j) => j.id === ej)?.name ?? ej); ejRow.append(pill); }
    const oddsLine = document.createElement("div"); oddsLine.textContent = `Odds: C ${odds.common}% · U ${odds.uncommon}% · R ${odds.rare}% · UR ${odds.ultra}% · L ${odds.legendary}%`;
    intel.append(ejRow, oddsLine); elements.modePanel.append(intel);

    const reward = state.pendingRewards?.[color];
    if (reward) {
      const jokerDefinition = reward.kind === "joker" ? JOKERS.find((item) => item.id === reward.id) : undefined, definition = jokerDefinition ?? LUCK_CARDS.find((item) => item.id === reward.id), panel = document.createElement("section"), title = document.createElement("p"), actions = document.createElement("div");
      panel.className = "classic-reward"; title.className = "classic-subhead"; title.textContent = "Capture reward"; actions.className = "reward-actions"; panel.append(title, occultCard(definition?.name ?? "Unknown Omen", definition?.description ?? "Its purpose is hidden.", definition?.rarity ?? reward.rarity, reward.kind === "joker" ? "J" : "♣"));
      const duplicate = reward.kind === "joker" && state.jokers[color].includes(reward.id) && !jokerDefinition?.stackable;
      if (reward.kind === "luck" || (state.jokers[color].length < 5 && !duplicate)) actions.append(button("Keep", () => classicCommand({ type: "classic-reward", action: "keep" })));
      if (reward.kind === "joker" && !duplicate && state.jokers[color].length >= 5) state.jokers[color].forEach((id: string, index: number) => actions.append(button(`Replace ${JOKERS.find((item) => item.id === id)?.name ?? `slot ${index + 1}`}`, () => classicCommand({ type: "classic-reward", action: "keep", replaceIndex: index }))));
      actions.append(button("Discard", () => classicCommand({ type: "classic-reward", action: "discard" }))); panel.append(actions); elements.modePanel.append(panel);
    }
  } else if (view.mode === "crown-run") {
    const state = view.modeState as any; elements.modePanel.append(stats([["House", state.house], ["Court", state.court], ["Encounter", `${state.encounter}/9`], ["Phase", state.phase], ["Favor", state.favor], ["Crowns", state.crowns]]));
    const decree = ROYAL_DECREES.find(({ id }) => id === state.decree); if (decree) { const text = document.createElement("p"); text.className = "decree"; text.textContent = `${decree.name}: ${decree.description}`; elements.modePanel.append(text); }
    if (state.phase === "reward") { const title = document.createElement("p"), offers = document.createElement("div"); title.textContent = "Choose one deterministic reward:"; offers.className = "crown-offers"; state.rewardOffers.forEach((id: string, index: number) => offers.append(crownCard(id, "Claim", () => crownCommand({ type: "crown-reward", choice: index })))); elements.modePanel.append(title, offers); }
    if (state.phase === "shop") { const title = document.createElement("p"), offers = document.createElement("div"); title.textContent = "The King's shop:"; offers.className = "crown-offers"; for (const id of state.shopOffers) { const cost = crownShopCost(state.relics, id), card = crownCard(id, `${cost} Favor`, () => crownCommand({ type: "crown-purchase", itemId: id })); card.querySelector("button")!.toggleAttribute("disabled", state.favor < cost); offers.append(card); } elements.modePanel.append(title, offers, button("Face the King", () => crownCommand({ type: "crown-continue" }))); }
    if (state.phase === "court-cleared") elements.modePanel.append(button("Enter the next Court", () => crownCommand({ type: "crown-continue" })));
    if (state.tactics.length) { const title = document.createElement("p"); title.textContent = "Tactics (limited use):"; elements.modePanel.append(title); for (const id of state.tactics) elements.modePanel.append(button(contentName(id), () => crownCommand({ type: "crown-tactic", tacticId: id }))); }
  } else if (view.mode === "regicide-eternal") {
    const state = view.modeState as any, summary = state.parallelSummary ?? {};
    elements.modePanel.append(stats([["Doctrine", state.doctrine], [idleMatchKind(state.seasonMatch), `${Math.min(state.seasonMatch, 10)}/10`], ["Souls", state.souls], ["Crowns", state.crowns], ["Ascensions", state.ascensions], ["Offline Souls", state.offlineAward ?? 0]]));
    const ctrlRow = document.createElement("div"); ctrlRow.className = "idle-controls";
    const speedWrap = document.createElement("label");
    const speedLabels: Record<number, string> = { 1: "1 · Death March", 2: "2 · Ritual Pace", 3: "3 · Wraith Surge", 4: "4 · Soul Frenzy", 5: "Auto (Hourglass)" };
    speedWrap.textContent = `Speed: ${speedLabels[idleSpeedTier] ?? "Auto"}`;
    const slider = document.createElement("input"); slider.type = "range"; slider.min = "1"; slider.max = "5"; slider.value = String(idleSpeedTier);
    slider.addEventListener("input", () => { idleSpeedTier = Number(slider.value); speedWrap.textContent = `Speed: ${speedLabels[idleSpeedTier] ?? "Auto"}`; startIdleLoop(); });
    speedWrap.append(slider);
    const holdBtn = button(idlePaused ? "▶ Resume" : "⏸ Hold", () => { idlePaused = !idlePaused; startIdleLoop(); renderModePanel(view); }); holdBtn.className = "text-button";
    const hintBtn = button(`🃏 Hint (${state.balatroHints ?? 0})`, () => useIdleHint()); hintBtn.className = "text-button"; hintBtn.disabled = Number(state.balatroHints ?? 0) < 1;
    const resetBtn = button("☠ Reset", () => { if (window.confirm("Reset Regicide Eternal dynasty?")) startMode("regicide-eternal"); }); resetBtn.className = "text-button";
    ctrlRow.append(speedWrap, holdBtn, hintBtn, resetBtn); elements.modePanel.append(ctrlRow);

    const trees = document.createElement("div"); trees.className = "idle-upgrades";
    for (const tree of ["library", "treasury", "hourglass", "parallel"] as const) {
      const level = state.upgrades[tree], cost = 50 * (level + 1) * (level + 1), card = document.createElement("article"), title = document.createElement("b"), copy = document.createElement("small"), buy = button(`${cost} Souls`, () => upgradeIdle(tree));
      title.textContent = `${idleTreeName(tree)} · ${level}`; copy.textContent = idleTreeDescription(tree); buy.disabled = state.souls < cost || (tree === "parallel" ? level >= 3 : level >= 20);
      card.append(title, copy, buy); trees.append(card);
    }
    elements.modePanel.append(trees);

    const relHead = document.createElement("p"); relHead.className = "classic-subhead"; relHead.textContent = "Dark Reliquary";
    const relTrees = document.createElement("div"); relTrees.className = "reliquary-upgrades idle-upgrades";
    const relSpecs = { armory: { max: 20, base: 15, g: 1.55 }, tactics: { max: 20, base: 35, g: 1.65 }, pawnBonus: { max: 15, base: 25, g: 1.6 }, queenBonus: { max: 10, base: 80, g: 1.85 }, prestige: { max: 10, base: 500, g: 2.5 } } as const;
    for (const tree of ["armory", "tactics", "pawnBonus", "queenBonus", "prestige"] as const) {
      const level = Number(state.reliquary?.[tree] ?? 0), s = relSpecs[tree], cost = Math.round(s.base * Math.pow(s.g, level));
      const card = document.createElement("article"), title = document.createElement("b"), copy = document.createElement("small"), buy = button(`${cost} Souls`, () => upgradeIdle(tree));
      title.textContent = `${idleTreeName(tree)} · ${level}`; copy.textContent = idleTreeDescription(tree); buy.disabled = state.souls < cost || level >= s.max;
      card.append(title, copy, buy); relTrees.append(card);
    }
    elements.modePanel.append(relHead, relTrees);

    if (state.upgrades.parallel > 0) {
      elements.modePanel.append(stats([["Parallel courts", summary.completed ?? 0], ["Last result", summary.lastResult ?? "Awaiting decree"], ["Legal plies", summary.lastMoves ?? 0]]), button("Resolve a Parallel Court", parallelIdle));
      const pGrid = document.createElement("div"); pGrid.id = "extraBoardsWrap"; pGrid.className = "parallel-grid";
      for (let i = 0; i < Math.min(3, state.upgrades.parallel); i++) {
        const box = document.createElement("div"); box.className = "parallel-card";
        box.append(miniBoardElement(view.board, `Parallel #${i + 1}`));
        pGrid.append(box);
      }
      elements.modePanel.append(pGrid);
    }

    const ledger = state.bloodLedger ?? { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }, ms = state.milestones ?? {}, elo = state.courtElo ?? { w: 1200, b: 1200 };
    const bHead = document.createElement("p"); bHead.className = "classic-subhead"; bHead.textContent = "Blood Ledger & Chronicle";
    const bGrid = document.createElement("div"); bGrid.className = "blood-ledger";
    for (const [k, name] of [["p", "Pawn"], ["n", "Knight"], ["b", "Bishop"], ["r", "Rook"], ["q", "Queen"], ["k", "King"]] as const) {
      const cell = document.createElement("div"); cell.className = "blood-cell"; cell.innerHTML = `<span>${name}</span><b>${ledger[k] ?? 0}</b>`; bGrid.append(cell);
    }
    const cInfo = document.createElement("div"); cInfo.className = "intel-box";
    cInfo.innerHTML = `<div>Court ELO: <b>W ${elo.w}</b> / <b>B ${elo.b}</b></div><div>Record: W ${state.careerRecord?.wins ?? 0} · D ${state.careerRecord?.draws ?? 0} · L ${state.careerRecord?.losses ?? 0}</div><div>Longest siege: ${ms.longestSiege ?? 0} plies · Quickest: ${ms.quickestSlaughter ?? "-"}</div>`;
    elements.modePanel.append(bHead, bGrid, cInfo);

    if (state.phase === "decree") { const title = document.createElement("p"), offers = document.createElement("div"); title.textContent = "Choose the next season's Decree:"; offers.className = "crown-offers"; for (const id of state.decreeOffers) { const decree = IDLE_DECREES.find(item => item.id === id); if (decree) offers.append(occultCard(decree.name, decree.description, "rare", "D"), button(`Choose ${decree.name}`, () => chooseIdleDecree(id))); } elements.modePanel.append(title, offers); }
    if (state.phase === "ascension" && view.status === "complete") { const decree = IDLE_DECREES.find(({ id }) => id === state.selectedDecree); if (decree) { const text = document.createElement("p"); text.className = "decree"; text.textContent = `Chosen: ${decree.name} — ${decree.description}`; elements.modePanel.append(text); } elements.modePanel.append(button("Ascend the throne", ascendIdle)); }
  } else {
    elements.modePanel.append(stats([["Variant", view.variant.replaceAll("_", " ")], ["Sequence", view.sequence], ["Checks", `${view.checksGiven.w} / ${view.checksGiven.b}`]]));
    if (view.variant === "bughouse") {
      elements.modePanel.append(bughouseCompanion(view));
      if (opponent === "local") {
        elements.modePanel.append(button(`Switch to Board ${localBughouseBoard === 0 ? "B" : "A"}`, () => {
          localBughouseBoard = localBughouseBoard === 0 ? 1 : 0;
          viewer = localBughouseBoard === 0 ? (view.turn === "w" ? "white" : "black") : (view.turn === "w" ? "red" : "blue");
          refresh([]);
        }));
      }
    }
  }
  const reserveBox = renderDualReserves(view); if (reserveBox) elements.modePanel.append(reserveBox);
  const identity = onlineRoom?.details(); if (identity) elements.modePanel.append(stats([["Room", identity.room], ["Seat", identity.actor]]));
}

function stats(rows: Array<[string, unknown]>): HTMLElement { const grid = document.createElement("div"); grid.className = "stat-grid"; for (const [label, value] of rows) { const box = document.createElement("div"); box.className = "stat"; const strong = document.createElement("strong"); strong.textContent = String(value); box.append(strong, document.createTextNode(label)); grid.append(box); } return grid; }
function pieceCard(piece: string): HTMLElement {
  const names: Record<string, string> = { p: "Pawn", n: "Knight", b: "Bishop", r: "Rook", q: "Queen", k: "King" }, glyphs: Record<string, string> = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" }, kind = piece.toLowerCase(), card = document.createElement("span"), corner = document.createElement("small"), sigil = document.createElement("strong"), name = document.createElement("span");
  card.className = "playing-card"; if (selectedCardPiece === kind) card.classList.add("selected");
  card.dataset.piece = kind; card.setAttribute("aria-label", `${names[kind] ?? kind} movement card`); card.title = `Click to highlight movable ${names[kind] ?? kind}s`;
  card.addEventListener("click", () => {
    selectedCardPiece = selectedCardPiece === kind ? null : kind;
    boardScene.setPieceFilter(selectedCardPiece);
    const v = session?.view(viewer) ?? remoteView; if (v) renderModePanel(v);
  });
  corner.textContent = piece.toUpperCase(); sigil.textContent = glyphs[kind] ?? piece.toUpperCase(); name.textContent = names[kind] ?? kind; card.append(corner, sigil, name); return card;
}
function occultCard(name: string, description: string, rarity: string, sigil: string): HTMLElement { const card = document.createElement("article"), mark = document.createElement("strong"), body = document.createElement("div"), title = document.createElement("b"), copy = document.createElement("small"); card.className = "occult-card"; card.dataset.rarity = rarity; mark.textContent = sigil; title.textContent = name; copy.textContent = description; body.append(title, copy); card.append(mark, body); return card; }
function classicRiteControls(id: string, view: SessionView, color: "w" | "b", blocked: boolean): HTMLElement {
  const wrap = document.createElement("div"), target = document.createElement("select"), promotion = document.createElement("select"), invoke = button("Invoke rite", () => classicCommand({ type: "classic-joker", jokerId: id, target: target.value, piece: id === "wigfrid" ? promotion.value as "n" | "b" | "r" : undefined }));
  wrap.className = "rite-controls"; target.setAttribute("aria-label", "Rite target");
  for (const [index, piece] of view.board.entries()) { const own = piece && piece.length === 1 && (piece === piece.toUpperCase()) === (color === "w"), type = piece?.toLowerCase(), eligible = id === "winona" ? !piece : id === "wigfrid" ? own && type === "p" : id === "warly" ? own && type !== "k" : own; if (!eligible) continue; const square = `${"abcdefgh"[index % 8]}${8 - Math.floor(index / 8)}`, option = document.createElement("option"); option.value = square; option.textContent = `${square}${piece ? ` · ${type?.toUpperCase()}` : " · empty"}`; target.append(option); }
  promotion.setAttribute("aria-label", "Promotion piece"); for (const [value, label] of [["n", "Knight"], ["b", "Bishop"], ["r", "Rook"]]) { const option = document.createElement("option"); option.value = value; option.textContent = label; promotion.append(option); }
  target.addEventListener("focus", () => { armedRiteJoker = id; });
  invoke.disabled = blocked || !target.options.length; wrap.append(target); if (id === "wigfrid") wrap.append(promotion); wrap.append(invoke); return wrap;
}
function miniBoardElement(board: Array<string | null>, label: string): HTMLElement {
  const grid = document.createElement("div"), pieces: Record<string, string> = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙", k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
  grid.className = "mini-board"; grid.setAttribute("role", "img"); grid.setAttribute("aria-label", label);
  for (const [index, piece] of board.entries()) { const square = document.createElement("span"); square.className = (Math.floor(index / 8) + index % 8) % 2 ? "dark" : "light"; square.textContent = piece ? pieces[piece] ?? "" : ""; grid.append(square); }
  return grid;
}
function bughouseCompanion(view: SessionView): HTMLElement { const wrap = document.createElement("section"), title = document.createElement("p"); title.textContent = `You are at Board ${String(view.modeState.board)} · Partner board`; wrap.append(title, miniBoardElement((view.modeState.otherBoard as Array<string | null>) ?? [], "Current position on the other Bughouse board")); return wrap; }
function turnName(view: SessionView): string { return view.boardSize === 14 ? ({ b: "Blue", g: "Green", r: "Red", y: "Yellow" } as Record<string, string>)[view.turn] : view.turn === "w" ? "Ivory" : "Obsidian"; }

function upgradeIdle(tree: IdleUpgradeCommand["tree"]): void { if (!session) return; const result = session.submit("white", crypto.randomUUID(), session.view("public").sequence, { type: "idle-upgrade", tree }); if (!result.accepted) toast("The treasury cannot afford that yet."); else { refresh(result.events); if (tree === "hourglass") startIdleLoop(); void save(false); } }
function useIdleHint(): void {
  if (!session) return;
  const view = session.view("public"), actor = actorForTurn(view.turn);
  const res = session.submit("white", crypto.randomUUID(), view.sequence, { type: "idle-use-hint" });
  if (!res.accepted) { toast("No Hint cards available."); return; }
  const best = chooseBotCommand(session, actor);
  if (best && best.type === "move") { boardScene.setHint(best.from, best.to); toast(`Arcane Hint: ${best.from} → ${best.to}`); }
  refresh(res.events); void save(false);
}
async function parallelIdle(): Promise<void> {
  if (!session || parallelBusy) return; parallelBusy = true; if (idleTimer) clearInterval(idleTimer); idleTimer = null;
  while (idleBusy) await new Promise(resolve => window.setTimeout(resolve, 40));
  const source = session, sequence = source.view("public").sequence, reply = await requestWorker({ snapshot: source.snapshot(), operation: "idle-parallel" });
  if (session === source && session.view("public").sequence === sequence && reply.result?.accepted && reply.snapshot) { session = openSession(reply.snapshot); refresh(reply.result.events); void save(false); } else toast(reply.result ? "Unlock a Parallel Court first." : "The Parallel Court could not be resolved.");
  parallelBusy = false; if (session && requestedMode === "regicide-eternal") startIdleLoop();
}
function ascendIdle(): void { if (!session) return; const result = session.submit("white", crypto.randomUUID(), session.view("public").sequence, { type: "idle-ascend" }); if (!result.accepted) toast("Complete the Throne match before Ascension."); else { log = []; snapshots = [session.snapshot()]; moveAnnotations = []; refresh(result.events); void save(false); } }
function chooseIdleDecree(decreeId: string): void { if (!session) return; const result = session.submit("white", crypto.randomUUID(), session.view("public").sequence, { type: "idle-decree", decreeId }); if (!result.accepted) toast("That Decree is no longer available."); else { refresh(result.events); void save(false); } }
function idleTreeName(tree: IdleUpgradeCommand["tree"]): string { return ({ library: "The Black Library", treasury: "Soul Treasury", hourglass: "Graven Hourglass", parallel: "Parallel Courts", armory: "Dark Armory", tactics: "Tactics Training", pawnBonus: "Veteran Guard", queenBonus: "Iron Throne", prestige: "Blood Prestige" })[tree]; }
function idleTreeDescription(tree: IdleUpgradeCommand["tree"]): string { return ({ library: "Deeper watched-court preparation.", treasury: "More Souls from victories and captures.", hourglass: "Faster courts and a stronger offline yield.", parallel: "Unlock up to three headless legal courts.", armory: "Passive Souls every 3 watched moves.", tactics: "Higher search depth across matches.", pawnBonus: "Extra Souls on every Pawn capture.", queenBonus: "Large Soul bounty on Queen captures.", prestige: "Multiply all Souls earned across matches." })[tree]; }
function contentName(id: string): string { return CROWN_TACTICS.find((item) => item.id === id)?.name ?? CROWN_RELICS.find((item) => item.id === id)?.name ?? id; }
function crownCard(id: string, action: string, onClick: () => void): HTMLElement { const tactic = CROWN_TACTICS.find((item) => item.id === id), relic = CROWN_RELICS.find((item) => item.id === id), card = document.createElement("article"), mark = document.createElement("strong"), body = document.createElement("div"), title = document.createElement("b"), copy = document.createElement("small"); card.className = "crown-card"; mark.textContent = tactic ? "T" : "R"; title.textContent = tactic?.name ?? relic?.name ?? id; copy.textContent = tactic?.description ?? relic?.description ?? "Unknown royal effect."; body.append(title, copy); card.append(mark, body, button(action, onClick)); return card; }
function crownCommand(command: GameCommand): void { if (!session) return; const result = session.submit("white", crypto.randomUUID(), session.view("public").sequence, command); if (!result.accepted) toast(result.error === "insufficient-currency" ? "Not enough Favor." : "That choice is no longer available."); else { refresh(result.events); void save(false); } }

function playCinematics(events: SemanticEvent[]): void {
  const supported = ["card-reward", "joker", "card-choice", "run-choice", "upgrade", "parallel", "season", "check", "promotion", "explosion", "game-over", "boss-decree", "idle-decree", "tactic", "prestige"], queue = events.filter((event) => supported.includes(event.type)); if (!queue.length) return; const hold = elements.motion.value === "fast" ? 420 : elements.motion.value === "low-vfx" ? 600 : 900;
  queue.forEach((important, index) => window.setTimeout(() => { elements.cinematic.dataset.event = important.type; elements.cinematic.textContent = important.type === "game-over" ? (important.result.toLowerCase().includes("checkmate") ? "CHECKMATE" : "COURT SEALED") : important.type === "boss-decree" || important.type === "idle-decree" || important.type === "tactic" ? important.name : important.type === "run-choice" ? contentName(important.id) : important.type === "upgrade" ? idleTreeName(important.tree) : important.type === "parallel" ? "PARALLEL COURT SEALED" : important.type === "season" ? idleMatchKind(important.match) : important.type === "joker" && important.id === "maxwell-possession" ? "POSSESSED" : important.type === "card-reward" || important.type === "card-choice" || important.type === "joker" ? (JOKERS.find(({ id }) => id === important.id)?.name ?? LUCK_CARDS.find(({ id }) => id === important.id)?.name ?? "Reward") : important.type.toUpperCase(); elements.cinematic.classList.add("show"); window.setTimeout(() => elements.cinematic.classList.remove("show"), hold * .72); }, index * hold));
}
function toast(message: string): void { elements.toast.textContent = message; elements.toast.classList.add("show"); window.setTimeout(() => elements.toast.classList.remove("show"), 1800); }

async function save(notify = true): Promise<void> { if (!session) return; await window.chessUltimate.saveJson(`autosave-${requestedMode}`, { snapshot: session.snapshot(), log, opponent, botElo, humanActor }); if (notify) toast("Chronicle saved"); }
async function saveNamed(): Promise<void> {
  if (!session) return;
  const raw = window.prompt("Name this save slot:", `${requestedMode}-${new Date().toISOString().slice(0, 10)}`);
  if (!raw) return;
  const clean = raw.replace(/[^a-z0-9._-]+/gi, "-").slice(0, 64) || "custom";
  await window.chessUltimate.saveJson(`save-${clean}`, { snapshot: session.snapshot(), log, opponent, botElo, humanActor, label: raw });
  toast(`Saved "${raw}"`);
}
async function openSavesBrowser(): Promise<void> {
  const names = (await window.chessUltimate.listSaves()).filter((n) => n.startsWith("save-") || n.startsWith("autosave-")).slice(0, 20);
  elements.savesContent.replaceChildren();
  if (!names.length) {
    elements.savesContent.textContent = "No saved chronicles found yet.";
    elements.savesDialog.showModal();
    return;
  }
  for (const name of names) {
    const data = await window.chessUltimate.readJson<any>(name);
    if (!data?.snapshot?.state) continue;
    const row = document.createElement("article"); row.className = "save-row";
    const info = document.createElement("div");
    const isManual = name.startsWith("save-");
    const title = data.label ?? name.replace(/^(save|autosave)-/, "");
    const savedAt = data.snapshot.savedAt ? new Date(data.snapshot.savedAt).toLocaleString() : "";
    info.innerHTML = `<span class="save-badge">${isManual ? "Manual" : "Auto"}</span><b>${title}</b><small>${data.snapshot.state.mode} · ${data.snapshot.state.variant} · ${savedAt}</small>`;
    const actions = document.createElement("div"); actions.className = "p2p-actions";
    actions.append(button("Load", () => { loadSavedEntry(data); elements.savesDialog.close(); }), button("Delete", async () => { await window.chessUltimate.deleteJson(name); void openSavesBrowser(); }));
    row.append(info, actions); elements.savesContent.append(row);
  }
  elements.savesDialog.showModal();
}
function loadSavedEntry(saved: any): void {
  try {
    clearLoops();
    const mode = saved.snapshot.state.mode as ModeId;
    requestedMode = mode; session = openSession(saved.snapshot); log = Array.isArray(saved.log) ? saved.log : [];
    snapshots = [session.snapshot()]; moveAnnotations = log.map(() => null);
    opponent = saved.opponent ?? "bot"; botElo = Number(saved.botElo ?? 1200);
    elements.surrender.classList.toggle("hidden", mode !== "battle" && mode !== "joker-classic");
    const publicView = session.view("public");
    viewer = publicView.boardSize === 14 ? (opponent === "local" ? actorForTurn(publicView.turn, true) : "blue") : opponent === "local" && publicView.turn === "b" ? "black" : (saved.humanActor ?? "white");
    humanActor = viewer;
    const edition = EDITIONS.find(({ id }) => id === mode)!; elements.title.textContent = edition.title; elements.subtitle.textContent = edition.subtitle;
    elements.launcher.classList.add("hidden"); elements.game.classList.remove("hidden"); elements.game.dataset.mode = mode;
    void audioDirector.setMode(mode); refresh([]); startClockLoop();
    if (mode === "regicide-eternal") startIdleLoop(); else scheduleBot();
  } catch { toast("Failed to load saved chronicle."); }
}

async function startOnline(mode: ModeId, variant: VariantId, modifiers: VariantId[], clock: ClockSpec): Promise<void> {
  session = null; remoteView = null; elements.surrender.classList.remove("hidden"); elements.launcher.classList.add("hidden"); elements.game.classList.remove("hidden"); elements.game.dataset.mode = mode; elements.status.textContent = "Contacting the court server…"; elements.chatCard.classList.remove("hidden"); void audioDirector.setMode(mode);
  const roomCode = elements.roomCode.value.trim().toUpperCase();
  try {
    const savedSeat = roomCode ? await window.chessUltimate.readJson<{ room: string; token: string }>(`online-seat-${roomCode}`) : null;
    const request = savedSeat?.token ? { type: "resume" as const, room: roomCode, token: savedSeat.token } : roomCode ? { type: "join" as const, room: roomCode } : { type: "create" as const, spec: { mode, variant, modifiers, clock, seed: crypto.getRandomValues(new Uint32Array(1))[0] }, policy: elements.roomPolicy.value === "wait" ? "wait" as const : "bot" as const };
    onlineRoom = new OnlineRoom(elements.serverUrl.value.trim(), request, {
      state: (view, events, identity) => { viewer = identity.actor; remoteView = view; for (const event of events) if (event.type === "move") log.push(`${event.from}–${event.to}`); refresh(events); },
      status: (message) => { elements.status.textContent = message; toast(message); },
      chat: (actor, text) => { const item = document.createElement("li"); item.textContent = `${actor}: ${text}`; elements.chatLog.append(item); },
    });
    await onlineRoom.connected(); await savePreferences(); const identity = onlineRoom.details(); if (identity) await window.chessUltimate.saveJson(`online-seat-${identity.room}`, identity);
  } catch (error) { onlineRoom?.close(); onlineRoom = null; toast(error instanceof Error ? error.message : "Online connection failed"); showLauncher(); }
}

async function continueMode(mode: ModeId): Promise<void> {
  const saved = await window.chessUltimate.readJson<{ snapshot: Parameters<typeof openSession>[0]; log?: string[]; opponent?: string; botElo?: number; humanActor?: ActorId }>(`autosave-${mode}`);
  if (!saved) { toast("No chronicle exists for this mode yet."); return; }
  loadSavedEntry(saved);
}

async function importLegacy(): Promise<void> {
  const data = await window.chessUltimate.importLegacy(); if (!data) return;
  try {
    const inspected = inspectLegacyExport(data), ledger = await window.chessUltimate.readJson<{ hashes: string[] }>("migration-ledger") ?? { hashes: [] };
    if (ledger.hashes.includes(inspected.report.hash)) { toast("That exact v1 export was already imported."); return; }
    await window.chessUltimate.saveJson(`migration-v1-${inspected.report.hash}`, inspected.export);
    await window.chessUltimate.saveJson(`migration-report-${inspected.report.hash}`, inspected.report);
    await applyMigration(inspected.conversion, inspected.report.hash);
    ledger.hashes.push(inspected.report.hash); await window.chessUltimate.saveJson("migration-ledger", ledger);
    migrationArchive = { hash: inspected.report.hash, source: inspected.export, report: inspected.report }; renderMigrationReport(); elements.migrationDialog.showModal();
  } catch (error) { toast(error instanceof Error ? error.message : "Migration import failed"); }
}
async function applyMigration(conversion: MigrationConversion, hash: string): Promise<void> {
  if (conversion.settings !== null) await window.chessUltimate.saveJson("legacy-settings-v1", conversion.settings); if (conversion.progress !== null) await window.chessUltimate.saveJson("legacy-progress-v1", conversion.progress); if (conversion.classicAchievements !== null) await window.chessUltimate.saveJson("legacy-classic-achievements-v1", conversion.classicAchievements); if (conversion.classicUnlocks !== null) await window.chessUltimate.saveJson("legacy-classic-unlocks-v1", conversion.classicUnlocks); if (conversion.idle) await window.chessUltimate.saveJson("imported-idle-v1", { snapshot: conversion.idle.snapshot, log: [], opponent: "bot", legacyLedger: conversion.idle.ledger, legacyBalatro: conversion.idle.balatro });
  for (let index = 0; index < conversion.saves.length; index++) { const converted = conversion.saves[index]!; await window.chessUltimate.saveJson(`imported-${hash}-${index + 1}`, converted); const current = await window.chessUltimate.readJson<{ snapshot: SaveV2; log?: string[]; opponent?: string }>(`autosave-${converted.mode}`); if (!current || Date.parse(converted.savedAt) > Date.parse(current.snapshot.savedAt)) await window.chessUltimate.saveJson(`autosave-${converted.mode}`, { snapshot: converted.snapshot, log: converted.log, opponent: converted.opponent }); }
  if (conversion.idle) { const current = await window.chessUltimate.readJson<{ snapshot: SaveV2 }>("autosave-regicide-eternal"); if (!current) await window.chessUltimate.saveJson("autosave-regicide-eternal", { snapshot: conversion.idle.snapshot, log: [], opponent: "bot" }); }
}
async function exportLegacy(): Promise<void> { const path = await window.chessUltimate?.exportLegacy(); if (path) toast("Legacy data exported."); }
function renderMigrationReport(): void { if (!migrationArchive) return; const report = migrationArchive.report as any, summary = document.createElement("p"), lists = document.createElement("div"), actions = document.createElement("div"); summary.textContent = `${report.convertedSaves?.length ?? 0} saves converted · ${report.imported.length} data groups archived · ${report.legacyOnly.length} legacy-only · ${report.unsupported.length} unsupported · ${report.malformed.length} malformed · ${report.achievementCount} achievements preserved`; for (const [title, entries] of [["Converted saves", (report.convertedSaves ?? []).map((entry: any) => `${entry.name} (${entry.mode})`)], ["Malformed or not convertible", report.malformed.map((entry: any) => `${entry.key}: ${entry.reason}`)], ["Unsupported", report.unsupported], ["Legacy only", report.legacyOnly]] as const) { if (!entries.length) continue; const heading = document.createElement("h3"), list = document.createElement("ul"); heading.textContent = title; for (const text of entries) { const item = document.createElement("li"); item.textContent = text; list.append(item); } lists.append(heading, list); } actions.className = "migration-actions"; actions.append(button("Export archived source", () => void exportMigration("source")), button("Export report", () => void exportMigration("report")), button("Delete imported archive", () => void deleteMigrationArchive())); elements.migrationReport.replaceChildren(summary, lists, actions); }
async function exportMigration(kind: "source" | "report"): Promise<void> { if (!migrationArchive) return; const value = kind === "source" ? migrationArchive.source : migrationArchive.report, path = await window.chessUltimate.exportFile(`migration-${kind}-${migrationArchive.hash}.json`, JSON.stringify(value, null, 2), "json"); if (path) toast(`${kind === "source" ? "Archive" : "Report"} exported.`); }
async function deleteMigrationArchive(): Promise<void> { if (!migrationArchive || !window.confirm("Delete the imported v2 archive and report? Your original v1 export is not changed.")) return; await Promise.all([window.chessUltimate.deleteJson(`migration-v1-${migrationArchive.hash}`), window.chessUltimate.deleteJson(`migration-report-${migrationArchive.hash}`)]); toast("Imported archive deleted. Original v1 data was not changed."); elements.migrationDialog.close(); migrationArchive = null; }
function showHelp(): void {
  const mode = requestedMode, copy: Record<ModeId, string> = {
    battle: "Choose a variant and play legal chess against The Court AI, local opponent, private room, or direct WebRTC P2P. Compatible 8x8 games can be exported or imported as PGN.",
    "joker-classic": "Your five movement cards gate which piece classes can move. Captures reveal Joker or Luck rewards.",
    "crown-run": "Win two Trials, choose deterministic rewards, shop with Favor, then defeat each Court's King.",
    "regicide-eternal": "Watched games play legal chess automatically. Invest Souls, run Parallel Courts, choose a season Decree, and Ascend.",
  }, content = document.querySelector<HTMLElement>("#helpContent")!; content.replaceChildren();
  const rules = document.createElement("p"), controls = document.createElement("p"); rules.textContent = copy[mode];
  controls.textContent = "Controls: drag pieces or click/Enter to move; Right-click to highlight squares or drag planning arrows (Shift=Blue, Ctrl=Red, Alt=Yellow). Tab reaches every menu; F11 toggles fullscreen.";
  content.append(rules, controls); document.querySelector<HTMLDialogElement>("#helpDialog")!.showModal();
}

function toggleMusicMute(): void {
  prefs.musicMuted = !prefs.musicMuted;
  audioDirector.setVolume("music", prefs.musicMuted ? 0 : (prefs.volumes.music ?? 0.7));
  for (const btn of document.querySelectorAll<HTMLButtonElement>(".music-toggle-button")) {
    btn.textContent = prefs.musicMuted ? "♪ Muted" : btn.id === "musicToggleLauncher" ? "♪ Music" : "♪";
  }
  void savePreferences();
}

function syncSettingsDialog(): void {
  document.querySelector<HTMLInputElement>("#prefDefaultElo")!.value = String(prefs.defaultElo);
  document.querySelector<HTMLInputElement>("#prefIdleSpeed")!.value = String(prefs.idleSpeed);
  document.querySelector<HTMLInputElement>("#prefAutosaveInterval")!.value = String(prefs.autosaveInterval);
  document.querySelector<HTMLInputElement>("#prefAutosaveAmount")!.value = String(prefs.autosaveAmount);
}

async function loadPreferences(): Promise<void> {
  const saved = await window.chessUltimate.readJson<Partial<Preferences>>("preferences");
  if (!saved) { document.querySelector("#firstRunGuide")!.classList.remove("hidden"); await savePreferences(); return; }
  prefs = { ...DEFAULT_PREFS, ...saved, volumes: { ...DEFAULT_PREFS.volumes, ...saved.volumes } };
  if (["full", "fast", "low-vfx", "reduced"].includes(saved.motion ?? "")) { elements.motion.value = saved.motion!; boardScene.setMotion(saved.motion as any); }
  if (typeof saved.serverUrl === "string" && /^(?:wss:\/\/[^\s]+|ws:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/[^\s]*)$/i.test(saved.serverUrl)) elements.serverUrl.value = saved.serverUrl;
  botElo = prefs.defaultElo; idleSpeedTier = prefs.idleSpeed;
  for (const control of document.querySelectorAll<HTMLInputElement>("[data-bus]")) {
    const bus = control.dataset.bus as AudioBus, value = prefs.volumes[bus];
    if (typeof value === "number") { control.value = String(value); audioDirector.setVolume(bus, bus === "music" && prefs.musicMuted ? 0 : value); }
  }
}
async function savePreferences(): Promise<void> {
  await window.chessUltimate.saveJson("preferences", { ...prefs, motion: elements.motion.value, serverUrl: elements.serverUrl.value.trim(), volumes: audioDirector.getVolumes() });
}

async function loadAchievements(): Promise<void> { achievementLedger = await window.chessUltimate.readJson<AchievementLedger>("achievements-v2") ?? emptyLedger(); }
function recordAchievements(events: readonly SemanticEvent[], started = false, view?: SessionView, annotationSymbol?: string): void {
  const u1 = updateAchievements(achievementLedger, requestedMode, events, started);
  const myColor = humanActor === "black" ? "b" : "w";
  const u2 = view ? updateExtendedAchievements(achievementLedger, {
    mode: requestedMode,
    variant: view.variant,
    modifiers: view.modifiers,
    events,
    plyCount: log.length,
    annotationSymbol,
    won: view.status === "complete" && view.winner === myColor,
    lost: view.status === "complete" && view.winner !== null && view.winner !== myColor,
    drew: view.status === "complete" && view.winner === null,
    checksAgainstPlayer: view.checksGiven[myColor === "w" ? "b" : "w"] ?? 0,
  }) : [];
  if (started || events.length) void window.chessUltimate.saveJson("achievements-v2", achievementLedger);
  const unlocked = [...u1, ...u2];
  if (unlocked.length) toast(`Achievement unlocked: ${ALL_ACHIEVEMENTS.find(item => item.id === unlocked[0])?.name ?? achievementProgress(achievementLedger).find(item => item.id === unlocked[0])?.name ?? unlocked[0]}`);
}

function openProgress(tab: "achievements" | "stats" | "jokers"): void {
  activeProgressTab = tab;
  for (const node of document.querySelectorAll("#progressTabs .tab-chip")) node.classList.toggle("active", (node as HTMLElement).dataset.ptab === tab);
  renderAchievementsModal();
  document.querySelector<HTMLDialogElement>("#achievementsDialog")!.showModal();
}

function renderAchievementsModal(): void {
  const content = document.querySelector<HTMLElement>("#achievementsContent")!;
  if (activeProgressTab === "stats") {
    const s = achievementLedger.stats;
    content.replaceChildren(stats([
      ["Games Started", s.gamesStarted], ["Moves Played", s.moves], ["Captures", s.captures], ["Checks", s.checks],
      ["Checkmates", s.mates], ["Wins", s.wins ?? 0], ["Losses", s.losses ?? 0], ["Draws", s.draws ?? 0],
      ["Brilliants (!!)", s.brilliants ?? 0], ["Blunders (??)", s.blunders ?? 0], ["Longest Match", `${s.longestGame ?? 0} plies`],
      ["Achievements", `${Object.keys(achievementLedger.unlocked).length}/${ALL_ACHIEVEMENTS.length}`],
    ]));
    return;
  }
  if (activeProgressTab === "jokers") {
    const filter = document.createElement("input"); filter.placeholder = "Search Jokers & Luck Omens...";
    const list = document.createElement("div"); list.className = "achievement-list";
    const draw = () => {
      const q = filter.value.trim().toLowerCase();
      list.replaceChildren();
      for (const j of JOKERS) {
        if (q && !j.name.toLowerCase().includes(q) && !j.description.toLowerCase().includes(q)) continue;
        list.append(occultCard(`${j.name} (${j.rarity})`, j.description, j.rarity, "J"));
      }
      for (const l of LUCK_CARDS) {
        if (q && !l.name.toLowerCase().includes(q) && !l.description.toLowerCase().includes(q)) continue;
        list.append(occultCard(`${l.name} (${l.rarity})`, l.description, l.rarity, "♣"));
      }
    };
    filter.addEventListener("input", draw); draw();
    content.replaceChildren(filter, list);
    return;
  }

  const allItems = allAchievementProgress(achievementLedger);
  const summary = document.createElement("p");
  summary.textContent = `${Object.keys(achievementLedger.unlocked).length}/${allItems.length} unlocked · ${achievementLedger.stats.moves} moves · ${achievementLedger.stats.captures} captures`;
  const bar = document.createElement("div"); bar.className = "filter-bar";
  const search = document.createElement("input"); search.placeholder = "Search achievements...";
  const diffSel = document.createElement("select"); diffSel.innerHTML = `<option value="all">All tiers</option><option value="Trivial">Trivial</option><option value="Easy">Easy</option><option value="Mild">Mild</option><option value="Hard">Hard</option><option value="Insane">Insane</option><option value="Accidental">Accidental</option>`;
  const statSel = document.createElement("select"); statSel.innerHTML = `<option value="all">All status</option><option value="unlocked">Unlocked</option><option value="locked">Locked</option>`;
  const srcSel = document.createElement("select"); srcSel.innerHTML = `<option value="all">All modes</option><option value="v2">v2 Core</option><option value="battle">Battle</option><option value="balatro">Joker</option><option value="meta">Meta</option>`;
  bar.append(search, diffSel, statSel, srcSel);
  const list = document.createElement("div"); list.className = "achievement-list";
  const renderList = () => {
    const q = search.value.trim().toLowerCase(), diff = diffSel.value, st = statSel.value, src = srcSel.value;
    list.replaceChildren();
    for (const item of allItems) {
      if (q && !item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) continue;
      if (diff !== "all" && item.difficulty !== diff) continue;
      if (st === "unlocked" && !item.unlockedAt) continue;
      if (st === "locked" && item.unlockedAt) continue;
      if (src !== "all" && item.source !== src) continue;
      const card = document.createElement("article"), title = document.createElement("b"), copy = document.createElement("small");
      title.textContent = `${item.unlockedAt ? "◆" : "◇"} ${item.icon ?? ""} ${item.name} [${item.difficulty ?? "Standard"}]`;
      copy.textContent = item.unlockedAt ? `${item.description} · Unlocked ${item.unlockedAt}` : item.description;
      card.append(title, copy); list.append(card);
    }
  };
  search.addEventListener("input", renderList); diffSel.addEventListener("change", renderList); statSel.addEventListener("change", renderList); srcSel.addEventListener("change", renderList);
  renderList();
  content.replaceChildren(summary, bar, list);
}

function warnLegacy(edition: EditionDefinition): void { pendingLegacy = edition.id; elements.legacyDialog.showModal(); }
elements.legacyDialog.addEventListener("close", () => { if (elements.legacyDialog.returnValue === "launch" && pendingLegacy) void window.chessUltimate?.openLegacy(pendingLegacy); pendingLegacy = null; });
