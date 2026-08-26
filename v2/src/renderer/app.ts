import Phaser from "phaser";
import { activeActors, actorForTurn, openSession, sessionFen, VARIANT_MODIFIERS, type ActorId, type ClockSpec, type GameCommand, type GameSession, type PlayerActor, type SaveV2, type SemanticEvent, type SessionView, type StepResult, type VariantId } from "../core/session";
import { EDITIONS, FINISHED_EDITIONS, LEGACY_EDITIONS, LEGACY_WARNING, type EditionDefinition, type ModeId } from "../shared/modes";
import { BoardScene } from "./board-scene";
import { OnlineRoom } from "./online";
import { CROWN_RELICS, CROWN_TACTICS, ROYAL_DECREES, crownShopCost } from "../core/crown-content";
import { JOKERS, LUCK_CARDS } from "../core/joker-content";
import { inspectLegacyExport, type MigrationConversion } from "../shared/migration";
import { AudioDirector, type AudioBus } from "./audio";
import { IDLE_DECREES, idleMatchKind } from "../core/idle-content";
import { exportPgn as serializePgn, sanMove } from "../shared/pgn";
import { achievementProgress, emptyLedger, updateAchievements, type AchievementLedger } from "../shared/achievements";

const VARIANTS: Array<[VariantId,string]> = [
  ["standard","Standard Chess"],["chess960","Chess960"],["three_check","Three-Check"],["atomic","Atomic"],["king_of_the_hill","King of the Hill"],["fog_of_war","Fog of War"],["antichess","Antichess"],["crazyhouse","Crazyhouse"],["four_player_teams","Four-Player Teams"],["four_player_ffa","Four-Player FFA"],["bughouse","Bughouse"],["chaturaji","Chaturaji"],["setup_chess","Setup Chess"],["petrified","Petrified"],["superchess","Superchess"],
];
const MODE_COPY: Record<ModeId,string> = {
  battle:"Every current ruleset, rebuilt around one deterministic engine.",
  "joker-classic":"Five cards decide which pieces may answer the call.",
  "crown-run":"Three Courts. Nine trials. One Crown.",
  "regicide-eternal":"Rule the Obsidian Court and watch a dynasty rise forever.",
};

const elements = {
  launcher: document.querySelector<HTMLElement>("#launcher")!, game: document.querySelector<HTMLElement>("#game")!,
  editionGrid: document.querySelector<HTMLElement>("#editionGrid")!, legacyGrid: document.querySelector<HTMLElement>("#legacyGrid")!,
  setup: document.querySelector<HTMLDialogElement>("#setupDialog")!, setupForm: document.querySelector<HTMLFormElement>("#setupForm")!, setupTitle: document.querySelector<HTMLElement>("#setupTitle")!,
  variant: document.querySelector<HTMLSelectElement>("#variantSelect")!, variantLabel: document.querySelector<HTMLElement>("#variantLabel")!, opponentLabel: document.querySelector<HTMLElement>("#opponentLabel")!, houseLabel: document.querySelector<HTMLElement>("#houseLabel")!, doctrineLabel: document.querySelector<HTMLElement>("#doctrineLabel")!,
  opponent: document.querySelector<HTMLSelectElement>("#opponentSelect")!, house: document.querySelector<HTMLSelectElement>("#houseSelect")!, doctrine: document.querySelector<HTMLSelectElement>("#doctrineSelect")!,
  onlineFields: document.querySelector<HTMLElement>("#onlineFields")!, serverUrl: document.querySelector<HTMLInputElement>("#serverUrl")!, roomCode: document.querySelector<HTMLInputElement>("#roomCode")!, roomPolicy: document.querySelector<HTMLSelectElement>("#roomPolicy")!,
  modifierFields:document.querySelector<HTMLElement>("#modifierFields")!,modifierChoices:document.querySelector<HTMLElement>("#modifierChoices")!,clockLabel:document.querySelector<HTMLElement>("#clockLabel")!,clock:document.querySelector<HTMLSelectElement>("#clockSelect")!,
  title: document.querySelector<HTMLElement>("#modeTitle")!, subtitle: document.querySelector<HTMLElement>("#modeSubtitle")!, status: document.querySelector<HTMLElement>("#statusText")!, turn: document.querySelector<HTMLElement>("#turnBadge")!,clockStrip:document.querySelector<HTMLElement>("#clockStrip")!, modePanel: document.querySelector<HTMLElement>("#modePanel")!, moveLog: document.querySelector<HTMLOListElement>("#moveLog")!,
  analyze:document.querySelector<HTMLButtonElement>("#analyzeButton")!,pgn:document.querySelector<HTMLButtonElement>("#pgnButton")!,analysis:document.querySelector<HTMLElement>("#analysisText")!,
  cinematic: document.querySelector<HTMLElement>("#cinematicText")!, motion: document.querySelector<HTMLSelectElement>("#motionSelect")!,promotion:document.querySelector<HTMLSelectElement>("#promotionSelect")!, toast: document.querySelector<HTMLElement>("#toast")!,
  surrender:document.querySelector<HTMLButtonElement>("#surrenderButton")!,
  legacyDialog: document.querySelector<HTMLDialogElement>("#legacyDialog")!, legacyWarning: document.querySelector<HTMLElement>("#legacyWarning")!, legacyLaunch: document.querySelector<HTMLButtonElement>("#legacyLaunch")!,
  migrationDialog: document.querySelector<HTMLDialogElement>("#migrationDialog")!, migrationReport: document.querySelector<HTMLElement>("#migrationReport")!,
  chatCard:document.querySelector<HTMLElement>("#chatCard")!,chatLog:document.querySelector<HTMLOListElement>("#chatLog")!,chatForm:document.querySelector<HTMLFormElement>("#chatForm")!,chatInput:document.querySelector<HTMLInputElement>("#chatInput")!,
};

let requestedMode: ModeId = "battle", pendingLegacy: string | null = null, session: GameSession | null = null;
let viewer: ActorId = "white", opponent = "bot", log: string[] = [], botTimer: number | null = null, idleTimer: number | null = null,clockTimer:number|null=null,clockLastAt=0;
let onlineRoom: OnlineRoom | null = null, remoteView: SessionView | null = null;
let idleBusy=false;
let parallelBusy=false;
let pendingDrop:"p"|"n"|"b"|"r"|"q"|null=null;
let migrationArchive:{hash:string;source:unknown;report:unknown}|null=null;
let achievementLedger:AchievementLedger=emptyLedger();
interface WorkerReply{id:string;command?:GameCommand|null;result?:StepResult|null;snapshot?:SaveV2|null;}
interface WorkerRequest{snapshot:SaveV2;actor?:ActorId;operation:"bot"|"idle-parallel";}
const botWorker=new Worker("bot-worker.js"),botRequests=new Map<string,(reply:WorkerReply)=>void>();
botWorker.addEventListener("message",(event:MessageEvent<WorkerReply>)=>{botRequests.get(event.data.id)?.(event.data);botRequests.delete(event.data.id);});
function requestWorker(message:WorkerRequest):Promise<WorkerReply>{const id=crypto.randomUUID();return new Promise(resolve=>{botRequests.set(id,resolve);botWorker.postMessage({...message,id});});}
async function requestBot(snapshot:SaveV2,actor:ActorId):Promise<GameCommand|null>{
  const candidate=openSession(snapshot),view=candidate.view(actor),fen=sessionFen(candidate);
  const chess960=view.variant==="chess960"||view.modifiers.includes("chess960"),stockfish=[view.variant,...view.modifiers].every((rule)=>rule==="standard"||rule==="chess960");
  if(fen&&snapshot.state.mode==="battle"&&stockfish){
    const uci=await window.chessUltimate.bestMove(fen,chess960,350,12),match=uci&&/^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
    if(match&&view.legalMoves.some((move)=>move.from===match[1]&&move.to===match[2]&&(!move.promotion||move.promotion===(match[3]??"q"))))return{type:"move",from:match[1]!,to:match[2]!,promotion:(match[3] as "q"|"r"|"b"|"n")??"q"};
  }
  return (await requestWorker({snapshot,actor,operation:"bot"})).command??null;
}
const boardScene = new BoardScene();
const audioDirector = new AudioDirector();
new Phaser.Game({ type: Phaser.AUTO, width: 800, height: 800, parent: "phaserRoot", transparent: true, antialias: true, scene: boardScene, input:{gamepad:true}, render: { pixelArt: false } });
boardScene.bind((from,to) => from?submitMove(from,to):submitDrop(to));
window.addEventListener("pointerdown",()=>void audioDirector.unlock());
document.addEventListener("click",()=>audioDirector.ui());
for(const control of document.querySelectorAll<HTMLInputElement>("[data-bus]"))control.addEventListener("input",()=>{audioDirector.setVolume(control.dataset.bus as AudioBus,Number(control.value));void savePreferences();});
elements.serverUrl.addEventListener("change",()=>void savePreferences());
for(const trigger of document.querySelectorAll(".settings-button"))trigger.addEventListener("click",()=>document.querySelector<HTMLDialogElement>("#settingsDialog")!.showModal());
for(const trigger of document.querySelectorAll(".help-button"))trigger.addEventListener("click",showHelp);
document.querySelector("#achievementsButton")!.addEventListener("click",showAchievements);

function button(label: string, onClick: () => void): HTMLButtonElement { const value=document.createElement("button");value.type="button";value.textContent=label;value.addEventListener("click",onClick);return value; }
function editionCard(edition: EditionDefinition): HTMLElement {
  const card=document.createElement("article");card.className=edition.status==="legacy"?"legacy-card":"edition-card";card.dataset.id=edition.id;
  const title=document.createElement("h2");title.textContent=edition.title;const subtitle=document.createElement("p");subtitle.textContent=edition.status==="legacy"?edition.subtitle:MODE_COPY[edition.id as ModeId];
  if(edition.status==="legacy"){card.append(title,subtitle,button("Inspect",()=>warnLegacy(edition)));return card;}
  const modes=FINISHED_EDITIONS.map(({id})=>id),index=modes.indexOf(edition.id),number=document.createElement("span"),sigil=document.createElement("span"),copy=document.createElement("div"),actions=document.createElement("div");
  number.className="edition-number";number.textContent=String(index+1).padStart(2,"0");sigil.className="edition-sigil";sigil.textContent=({battle:"\u265e","joker-classic":"\u265b","crown-run":"\u265a","regicide-eternal":"\u265c"} as Record<string,string>)[edition.id]??"\u265f";copy.className="edition-copy";copy.append(title,subtitle);actions.className="edition-actions";
  const enter=button("Enter",()=>openSetup(edition.id as ModeId)),resume=button("Continue",()=>void continueMode(edition.id as ModeId));resume.className="text-button";actions.append(enter,resume);card.append(number,sigil,copy,actions);return card;
}
for(const edition of FINISHED_EDITIONS) elements.editionGrid.append(editionCard(edition));
for(const edition of LEGACY_EDITIONS) elements.legacyGrid.append(editionCard(edition));
elements.legacyWarning.textContent=LEGACY_WARNING;
elements.variant.append(...VARIANTS.map(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;return option;}));

function openSetup(mode: ModeId): void {
  requestedMode=mode;const edition=EDITIONS.find(({id})=>id===mode)!;elements.setupTitle.textContent=edition.title;
  elements.variantLabel.classList.toggle("hidden",mode!=="battle");elements.opponentLabel.classList.toggle("hidden",mode==="crown-run"||mode==="regicide-eternal");
  elements.clockLabel.classList.toggle("hidden",mode!=="battle"&&mode!=="joker-classic");
  elements.houseLabel.classList.toggle("hidden",mode!=="crown-run");elements.doctrineLabel.classList.toggle("hidden",mode!=="regicide-eternal");elements.setup.showModal();
  updateOnlineFields();renderModifierChoices();
}

function updateOnlineFields():void{elements.onlineFields.classList.toggle("hidden",elements.opponent.value!=="online"||!(requestedMode==="battle"||requestedMode==="joker-classic"));}
elements.opponent.addEventListener("change",updateOnlineFields);
elements.variant.addEventListener("change",renderModifierChoices);
function renderModifierChoices():void{const allowed=VARIANT_MODIFIERS[elements.variant.value as VariantId];elements.modifierFields.classList.toggle("hidden",requestedMode!=="battle"||!allowed.length);elements.modifierChoices.replaceChildren(...allowed.map((id)=>{const label=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.value=id;label.append(input,document.createTextNode(VARIANTS.find(([value])=>value===id)?.[1]??id));return label;}));}

elements.setup.addEventListener("close",()=>{if(elements.setup.returnValue!=="start")return;startMode(requestedMode);});
elements.setupForm.addEventListener("submit",()=>{ elements.setup.returnValue="start"; });
document.querySelector("#backButton")!.addEventListener("click",showLauncher);
document.querySelector("#newGameButton")!.addEventListener("click",()=>openSetup(requestedMode));
elements.surrender.addEventListener("click",()=>{if(!window.confirm("Surrender this match? This result cannot be undone."))return;if(!onlineRoom)settleClock();const visible=remoteView??session?.view("public");if(!visible)return;if(onlineRoom&&remoteView)onlineRoom.command(remoteView.sequence,{type:"surrender"});else if(session){const result=session.submit(viewer,crypto.randomUUID(),visible.sequence,{type:"surrender"});if(result.accepted){refresh(result.events);void save(false);}else toast("This seat cannot surrender.");}});
document.querySelector("#saveButton")!.addEventListener("click",()=>void save());
elements.analyze.addEventListener("click",()=>void analyzePosition());elements.pgn.addEventListener("click",()=>void exportPgn());
document.querySelector("#importButton")!.addEventListener("click",()=>void importLegacy());
document.querySelector("#exportButton")!.addEventListener("click",()=>void exportLegacy());
elements.motion.addEventListener("change",()=>boardScene.setMotion(elements.motion.value as any));
elements.motion.addEventListener("change",()=>void savePreferences());
elements.chatForm.addEventListener("submit",(event)=>{event.preventDefault();const text=elements.chatInput.value.trim();if(text&&onlineRoom){onlineRoom.chat(text);elements.chatInput.value="";}});
void window.chessUltimate?.appVersion().then((version)=>{document.querySelector("#versionLabel")!.textContent=`v${version}`;});
document.querySelector<HTMLButtonElement>("#dismissGuide")!.addEventListener("click",()=>document.querySelector("#firstRunGuide")!.classList.add("hidden"));
void loadPreferences();void loadAchievements();

function startMode(mode: ModeId): void {
  clearLoops();requestedMode=mode;opponent=elements.opponent.value;viewer="white";log=[];elements.surrender.classList.toggle("hidden",mode!=="battle"&&mode!=="joker-classic");
  const edition=EDITIONS.find(({id})=>id===mode)!;elements.title.textContent=edition.title;elements.subtitle.textContent=edition.subtitle;
  const variant=(mode==="battle"?elements.variant.value:"standard") as VariantId;
  const modifiers=[...elements.modifierChoices.querySelectorAll<HTMLInputElement>('input:checked')].map(({value})=>value as VariantId);
  const clock=selectedClock();if(opponent==="online"&&(mode==="battle"||mode==="joker-classic")){void startOnline(mode,variant,modifiers,clock);return;}
  if(mode==="crown-run"||mode==="regicide-eternal")opponent="bot";
  session=openSession({mode,variant,modifiers,seed:crypto.getRandomValues(new Uint32Array(1))[0],clock:mode==="battle"||mode==="joker-classic"?clock:undefined,modeOptions:{house:elements.house.value,doctrine:elements.doctrine.value}});
  recordAchievements([],true);
  if(session.view("public").boardSize===14)viewer="blue";
  void audioDirector.setMode(mode);
  elements.launcher.classList.add("hidden");elements.game.classList.remove("hidden");elements.game.dataset.mode=mode;refresh([]);void save(false);startClockLoop();
  if(mode==="regicide-eternal") startIdleLoop();
}

function showLauncher(): void { clearLoops();elements.game.classList.add("hidden");elements.launcher.classList.remove("hidden");void audioDirector.setMode("menu"); }
function clearLoops(): void { if(botTimer)clearTimeout(botTimer);if(idleTimer)clearInterval(idleTimer);if(clockTimer)clearInterval(clockTimer);botTimer=idleTimer=clockTimer=null;clockLastAt=0;idleBusy=false;onlineRoom?.close();onlineRoom=null;remoteView=null;elements.chatCard.classList.add("hidden");elements.chatLog.replaceChildren(); }
function startIdleLoop():void{if(idleTimer)clearInterval(idleTimer);const state=session?.view("public").modeState as {upgrades?:{hourglass?:number}}|undefined,level=Number(state?.upgrades?.hourglass??0);idleTimer=window.setInterval(idleStep,Math.max(180,700-level*24));}

function selectedClock():ClockSpec{const [initial,increment]=elements.clock.value.split(":").map(Number);return{initialMs:initial||null,incrementMs:increment||0};}
function startClockLoop():void{if(clockTimer)clearInterval(clockTimer);clockTimer=null;if(!session||onlineRoom||!Object.values(session.view("public").clocks).some((value)=>value!==null))return;clockLastAt=Date.now();clockTimer=window.setInterval(settleClock,1000);}
function settleClock():void{if(!session||onlineRoom||!clockLastAt)return;const now=Date.now(),elapsed=Math.min(86_400_000,Math.max(0,now-clockLastAt));clockLastAt=now;const view=session.view("public");if(elapsed<1||view.status==="complete"||!Object.values(view.clocks).some((value)=>value!==null))return;const result=session.submit("system",crypto.randomUUID(),view.sequence,{type:"clock-tick",elapsedMs:elapsed});if(result.accepted){refresh(result.events);void save(false);}}

function submitMove(from:string,to:string): void {
  if(!onlineRoom)settleClock();
  const visible=remoteView??session?.view(viewer),special=visible?.legalMoves.some((move)=>move.from===from&&move.to===to&&move.special==="push")?"push" as const:undefined;
  const promotion=elements.promotion.value as "q"|"r"|"b"|"n";if(onlineRoom&&remoteView){onlineRoom.command(remoteView.sequence,{type:"move",from,to,promotion,special});return;}
  if(!session)return;const actor:ActorId=viewer,view=session.view(actor),before=view;const command={type:"move" as const,from,to,promotion,special};
  const result=session.submit(actor,crypto.randomUUID(),view.sequence,command);
  if(!result.accepted){toast(result.error??"Move rejected");return;}log.push(sanMove(before,command,result.events));advanceLocalViewer(actor);refresh(result.events);if(!resolveMaxwellPossession()){void save(false);scheduleBot();}
}
function submitDrop(to:string):void{
  if(!pendingDrop)return;const command={type:"drop" as const,piece:pendingDrop,to};
  if(onlineRoom&&remoteView){onlineRoom.command(remoteView.sequence,command);pendingDrop=null;return;}
  if(!session)return;settleClock();const actor=viewer,result=session.submit(actor,crypto.randomUUID(),session.view(actor).sequence,command);if(!result.accepted){toast(result.error??"Drop rejected");return;}log.push(`${pendingDrop.toUpperCase()}@${to}`);pendingDrop=null;advanceLocalViewer(actor);refresh(result.events);void save(false);scheduleBot();
}

function advanceLocalViewer(actor:ActorId):void{
  if(!session||opponent!=="local")return;const seats=["white","black","red","blue","green","yellow"] as ActorId[],active=activeActors(session),start=seats.indexOf(actor);viewer=seats.find((seat,index)=>index>start&&active.includes(seat))??seats.find((seat)=>active.includes(seat))??actor;
}

function classicCommand(command:GameCommand):void{
  if(onlineRoom&&remoteView){onlineRoom.command(remoteView.sequence,command);return;}
  if(!session)return;settleClock();const actor=viewer,result=session.submit(actor,crypto.randomUUID(),session.view(actor).sequence,command);if(!result.accepted){toast("The court rejected that choice.");return;}advanceLocalViewer(actor);refresh(result.events);if(!resolveMaxwellPossession()){void save(false);scheduleBot();}
}

function resolveMaxwellPossession():boolean{
  if(!session||opponent!=="bot"||requestedMode!=="joker-classic"||onlineRoom)return false;const color=viewer==="black"?"b":"w",result=session.submit("system",crypto.randomUUID(),session.view("public").sequence,{type:"classic-possession",color});if(!result.accepted)return false;const move=result.events.find((event):event is Extract<SemanticEvent,{type:"move"}>=>event.type==="move");if(move)log.push(`☾ ${move.from}–${move.to}`);refresh(result.events);void save(false);return true;
}

function scheduleBot(): void {
  if(!session||opponent!=="bot"||session.view("public").status==="complete")return;
  const actor=activeActors(session).find((candidate)=>candidate!==viewer);if(!actor)return;
  botTimer=window.setTimeout(async()=>{if(!session)return;const source=session,command=await requestBot(source.snapshot(),actor);if(!session||session!==source||!command)return;settleClock();const view=session.view(actor);if(view.status==="complete")return;const result=session.submit(actor,crypto.randomUUID(),view.sequence,command);if(result.accepted){log.push(sanMove(view,command,result.events));refresh(result.events);void save(false);scheduleBot();}},350);
}

async function idleStep(): Promise<void> {
  if(idleBusy||!session||requestedMode!=="regicide-eternal")return;idleBusy=true;const publicView=session.view("public");
  let view=publicView;
  if(view.status==="complete"){
    const state=view.modeState as any;if(state.seasonMatch>10){idleBusy=false;return;}
    const next=session.submit("system",crypto.randomUUID(),view.sequence,{type:"idle-next-match"});if(next.accepted){log=[];refresh(next.events);void save(false);}idleBusy=false;return;
  }
  const actor=actorForTurn(view.turn);view=session.view(actor);const command=await requestBot(session.snapshot(),actor);if(!session||session.view("public").sequence!==view.sequence||!command){idleBusy=false;return;}
  const result=session.submit(actor,crypto.randomUUID(),view.sequence,command);if(result.accepted){log.push(sanMove(view,command,result.events));refresh(result.events);void save(false);}idleBusy=false;
}

function refresh(events: SemanticEvent[]): void {
  const view=session?.view(viewer)??remoteView;if(!view)return;if(view.mode==="crown-run"){elements.game.dataset.house=String((view.modeState as any).house??"iron");elements.game.dataset.crownPhase=String((view.modeState as any).decree?"boss":(view.modeState as any).phase??"battle");}else{delete elements.game.dataset.house;delete elements.game.dataset.crownPhase;}if(view.mode==="regicide-eternal")elements.game.dataset.idlePhase=idleMatchKind(Number((view.modeState as any).seasonMatch)).toLowerCase().replaceAll(" ","-");else delete elements.game.dataset.idlePhase;void boardScene.play(events,view);const sideName=turnName(view);elements.status.textContent=view.result??`${sideName} court to move.`;elements.turn.textContent=view.status==="complete"?"The chronicle is sealed":`${sideName} to move`;
  const pendingClassic=view.mode==="joker-classic"&&Object.values((view.modeState as any).pendingRewards??{}).some(Boolean);
  const crownBoss=view.mode==="crown-run"&&Boolean((view.modeState as any).decree),idleMatch=view.mode==="regicide-eternal"?Number((view.modeState as any).seasonMatch):0,intensity=view.status==="complete"?0:events.some(({type})=>type==="check"||type==="game-over")||crownBoss||idleMatch===10?1:events.some(({type})=>type==="joker")?0.9:idleMatch>=8?0.68:pendingClassic?0.62:events.some(({type})=>type==="capture")?0.45:0.2;
  const analysisCompatible=view.mode==="battle"&&view.boardSize===8&&[view.variant,...view.modifiers].every(rule=>rule==="standard"||rule==="chess960");elements.analyze.classList.toggle("hidden",!analysisCompatible);elements.pgn.classList.toggle("hidden",!analysisCompatible);elements.moveLog.replaceChildren(...log.map((move)=>{const item=document.createElement("li");item.textContent=move;return item;}));renderClocks(view);renderModePanel(view);playCinematics(events);audioDirector.playEvents(events,elements.motion.value as "full"|"fast"|"low-vfx"|"reduced");audioDirector.setIntensity(intensity);
  recordAchievements(events);
}

async function analyzePosition():Promise<void>{const active=session,view=active?.view("public");if(!active||!view)return;const fen=sessionFen(active);if(!fen){elements.analysis.textContent="Analysis is unavailable for this ruleset.";return;}elements.analysis.textContent="The engine is considering the court…";const move=await window.chessUltimate.bestMove(fen,view.variant==="chess960"||view.modifiers.includes("chess960"),900,18);elements.analysis.textContent=move?`Stockfish recommends ${move.slice(0,2)} → ${move.slice(2,4)}${move[4]?` = ${move[4].toUpperCase()}`:""}.`:"Analysis could not be completed.";}
async function exportPgn():Promise<void>{const view=session?.view("public")??remoteView;if(!view||view.mode!=="battle")return;const path=await window.chessUltimate.exportFile(`chess-ultimate-${Date.now()}.pgn`,serializePgn(view,log),"pgn");if(path)toast("PGN exported.");}

function renderClocks(view:SessionView):void{const order:PlayerActor[]=["white","black","blue","green","red","yellow"],timed=order.filter((actor)=>view.clocks[actor]!==null&&view.clocks[actor]!==undefined);elements.clockStrip.classList.toggle("hidden",!timed.length);elements.clockStrip.replaceChildren(...timed.map((actor)=>{const remaining=view.clocks[actor]!,seconds=Math.ceil(remaining/1000),box=document.createElement("span"),time=document.createElement("strong");box.classList.toggle("active",view.boardSize===14?actor===actorForTurn(view.turn,true):(actor==="white"&&view.turn==="w")||(actor==="black"&&view.turn==="b"));box.classList.toggle("danger",remaining<=10_000);time.textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;box.append(time,document.createTextNode(actor));return box;}));}

function renderModePanel(view:SessionView):void {
  elements.modePanel.replaceChildren();
  const heading=document.createElement("p");heading.className="eyebrow";heading.textContent=view.mode==="joker-classic"?"Your hand":view.mode==="crown-run"?"The run":view.mode==="regicide-eternal"?"Dynasty":"Rules of war";elements.modePanel.append(heading);
  if(view.mode==="joker-classic"){
    const state=view.modeState as any,color=viewer==="black"?"b":"w",hand=document.createElement("div");hand.className="card-hand";for(const piece of (Array.isArray(state.hands[color])?state.hands[color]:[]))hand.append(pieceCard(String(piece)));elements.modePanel.append(hand);
    if(state.jokers[color].length){
      const title=document.createElement("p"),row=document.createElement("div"),blocked=Boolean(state.pendingRewards?.w||state.pendingRewards?.b)||view.turn!==color;
      title.className="classic-subhead";title.textContent=`Jokers · ${state.jokers[color].length}/5`;row.className="joker-row";
      state.jokers[color].forEach((id:string,index:number)=>{
        const definition=JOKERS.find((item)=>item.id===id),card=occultCard(definition?.name??"Hidden Courtier",definition?.description??"Its oath is concealed.",definition?.rarity??"common","J");
        if(id==="cloning")state.hands[color].forEach((piece:string,cardIndex:number)=>{const invoke=button(`Copy ${piece.toUpperCase()} card`,()=>classicCommand({type:"classic-joker",jokerId:id,cardIndex}));invoke.disabled=blocked||state.hands[color].length<3;card.append(invoke);});
        else if(["black_market","terror_joker","wes","wickerbottom","woodie","wortox","wx78","maxwell","wanda"].includes(id)){const invoke=button("Invoke",()=>classicCommand({type:"classic-joker",jokerId:id}));invoke.disabled=blocked||(id==="black_market"&&state.hands[color].length<4);card.append(invoke);}
        else if(["warly","wigfrid","winona","wendy"].includes(id))card.append(classicRiteControls(id,view,color,blocked));
        const order=document.createElement("div"),left=button("←",()=>classicCommand({type:"classic-reorder",fromIndex:index,toIndex:index-1})),right=button("→",()=>classicCommand({type:"classic-reorder",fromIndex:index,toIndex:index+1}));
        order.className="joker-order-actions";left.setAttribute("aria-label",`Move ${definition?.name??"Joker"} left`);right.setAttribute("aria-label",`Move ${definition?.name??"Joker"} right`);left.disabled=blocked||index===0;right.disabled=blocked||index===state.jokers[color].length-1;order.append(left,right);card.append(order);row.append(card);
      });
      elements.modePanel.append(title,row);
    }
    if(state.luck[color].length){const title=document.createElement("p"),row=document.createElement("div");title.className="classic-subhead";title.textContent="Luck omens";row.className="joker-row";for(const id of state.luck[color]){const definition=LUCK_CARDS.find((item)=>item.id===id);row.append(occultCard(definition?.name??id,definition?.description??"",definition?.rarity??"common","♣"));}elements.modePanel.append(title,row);}
    const effects=state.effects??{},hazards=[["web",effects.webs?.length??0],["flower",effects.flowers?.length??0],["tentacle",effects.tentacles?.length??0]] as const,total=hazards.reduce((sum,[,count])=>sum+count,0);if(effects.activeMode?.color===color){const active=document.createElement("p");active.className="classic-hazards";active.textContent=effects.activeMode.id==="woodie"?"Woodie armed · choose a Pawn and rook-line destination.":"Wortox armed · choose a piece and safe empty destination.";elements.modePanel.append(active);}const timed=[];if(effects.wx78?.color===color)timed.push(effects.wx78.active?"WX-78 extra turn":"WX-78 armed");if(effects.maxwell)timed.push(`Sanity W${effects.maxwell.sanity.w}/B${effects.maxwell.sanity.b}`);if(Number(effects.wanda?.[color]??0)>Number(state.ply??0))timed.push(`Wanda ${effects.wanda[color]-state.ply} plies`);if(timed.length){const summary=document.createElement("p");summary.className="classic-hazards";summary.textContent=timed.join(" · ");elements.modePanel.append(summary);}if(total){const summary=document.createElement("p");summary.className="classic-hazards";summary.textContent=`Active hazards · ${hazards.filter(([,count])=>count).map(([name,count])=>`${count} ${name}${count===1?"":"s"}`).join(" · ")}`;elements.modePanel.append(summary);}
    const reward=state.pendingRewards?.[color];
    if(reward){
      const jokerDefinition=reward.kind==="joker"?JOKERS.find((item)=>item.id===reward.id):undefined,definition=jokerDefinition??LUCK_CARDS.find((item)=>item.id===reward.id),panel=document.createElement("section"),title=document.createElement("p"),actions=document.createElement("div");
      panel.className="classic-reward";title.className="classic-subhead";title.textContent="Capture reward";actions.className="reward-actions";panel.append(title,occultCard(definition?.name??"Unknown Omen",definition?.description??"Its purpose is hidden.",definition?.rarity??reward.rarity,reward.kind==="joker"?"J":"♣"));
      const duplicate=reward.kind==="joker"&&state.jokers[color].includes(reward.id)&&!jokerDefinition?.stackable;
      if(reward.kind==="luck"||(state.jokers[color].length<5&&!duplicate))actions.append(button("Keep",()=>classicCommand({type:"classic-reward",action:"keep"})));
      if(reward.kind==="joker"&&!duplicate&&state.jokers[color].length>=5)state.jokers[color].forEach((id:string,index:number)=>actions.append(button(`Replace ${JOKERS.find((item)=>item.id===id)?.name??`slot ${index+1}`}`,()=>classicCommand({type:"classic-reward",action:"keep",replaceIndex:index}))));
      actions.append(button("Discard",()=>classicCommand({type:"classic-reward",action:"discard"})));panel.append(actions);elements.modePanel.append(panel);
    }
  }else if(view.mode==="crown-run"){
    const state=view.modeState as any;elements.modePanel.append(stats([["House",state.house],["Court",state.court],["Encounter",`${state.encounter}/9`],["Phase",state.phase],["Favor",state.favor],["Crowns",state.crowns]]));
    const decree=ROYAL_DECREES.find(({id})=>id===state.decree);if(decree){const text=document.createElement("p");text.className="decree";text.textContent=`${decree.name}: ${decree.description}`;elements.modePanel.append(text);}
    if(state.phase==="reward"){const title=document.createElement("p"),offers=document.createElement("div");title.textContent="Choose one deterministic reward:";offers.className="crown-offers";state.rewardOffers.forEach((id:string,index:number)=>offers.append(crownCard(id,"Claim",()=>crownCommand({type:"crown-reward",choice:index}))));elements.modePanel.append(title,offers);}
    if(state.phase==="shop"){const title=document.createElement("p"),offers=document.createElement("div");title.textContent="The King's shop:";offers.className="crown-offers";for(const id of state.shopOffers){const cost=crownShopCost(state.relics,id),card=crownCard(id,`${cost} Favor`,()=>crownCommand({type:"crown-purchase",itemId:id}));card.querySelector("button")!.toggleAttribute("disabled",state.favor<cost);offers.append(card);}elements.modePanel.append(title,offers,button("Face the King",()=>crownCommand({type:"crown-continue"})));}
    if(state.phase==="court-cleared")elements.modePanel.append(button("Enter the next Court",()=>crownCommand({type:"crown-continue"})));
    if(state.tactics.length){const title=document.createElement("p");title.textContent="Tactics (limited use):";elements.modePanel.append(title);for(const id of state.tactics)elements.modePanel.append(button(contentName(id),()=>crownCommand({type:"crown-tactic",tacticId:id})));}
  }else if(view.mode==="regicide-eternal"){
    const state=view.modeState as any,summary=state.parallelSummary??{};elements.modePanel.append(stats([["Doctrine",state.doctrine],[idleMatchKind(state.seasonMatch),`${Math.min(state.seasonMatch,10)}/10`],["Souls",state.souls],["Crowns",state.crowns],["Ascensions",state.ascensions],["Offline Souls",state.offlineAward??0]]));
    const trees=document.createElement("div");trees.className="idle-upgrades";for(const tree of ["library","treasury","hourglass","parallel"] as const){const level=state.upgrades[tree],cost=50*(level+1)*(level+1),card=document.createElement("article"),title=document.createElement("b"),copy=document.createElement("small"),buy=button(`${cost} Souls`,()=>upgradeIdle(tree));title.textContent=`${idleTreeName(tree)} · ${level}`;copy.textContent=idleTreeDescription(tree);buy.disabled=state.souls<cost||(tree==="parallel"?level>=3:level>=20);card.append(title,copy,buy);trees.append(card);}elements.modePanel.append(trees);
    if(state.upgrades.parallel>0){elements.modePanel.append(stats([["Parallel courts",summary.completed??0],["Last result",summary.lastResult??"Awaiting decree"],["Legal plies",summary.lastMoves??0]]),button("Resolve a Parallel Court",parallelIdle));}
    if(state.phase==="decree"){const title=document.createElement("p"),offers=document.createElement("div");title.textContent="Choose the next season's Decree:";offers.className="crown-offers";for(const id of state.decreeOffers){const decree=IDLE_DECREES.find(item=>item.id===id);if(decree)offers.append(occultCard(decree.name,decree.description,"rare","D"),button(`Choose ${decree.name}`,()=>chooseIdleDecree(id)));}elements.modePanel.append(title,offers);}
    if(state.phase==="ascension"&&view.status==="complete"){const decree=IDLE_DECREES.find(({id})=>id===state.selectedDecree);if(decree){const text=document.createElement("p");text.className="decree";text.textContent=`Chosen: ${decree.name} — ${decree.description}`;elements.modePanel.append(text);}elements.modePanel.append(button("Ascend the throne",ascendIdle));}
  }else{elements.modePanel.append(stats([["Variant",view.variant.replaceAll("_"," ")],["Sequence",view.sequence],["Checks",`${view.checksGiven.w} / ${view.checksGiven.b}`]]));if(view.variant==="bughouse")elements.modePanel.append(bughouseCompanion(view));}
  const reserveColor=viewer==="white"||viewer==="red"?"w":"b",reserve=view.reserves[reserveColor];for(const piece of ["p","n","b","r","q"] as const)if(reserve[piece]>0)elements.modePanel.append(button(`Deploy ${piece.toUpperCase()} · ${reserve[piece]}`,()=>{pendingDrop=piece;toast(`Choose an empty square for ${piece.toUpperCase()}.`);}));
  const identity=onlineRoom?.details();if(identity)elements.modePanel.append(stats([["Room",identity.room],["Seat",identity.actor]]));
}

function stats(rows:Array<[string,unknown]>):HTMLElement{const grid=document.createElement("div");grid.className="stat-grid";for(const [label,value] of rows){const box=document.createElement("div");box.className="stat";const strong=document.createElement("strong");strong.textContent=String(value);box.append(strong,document.createTextNode(label));grid.append(box);}return grid;}
function pieceCard(piece:string):HTMLElement{const names:Record<string,string>={p:"Pawn",n:"Knight",b:"Bishop",r:"Rook",q:"Queen",k:"King"},glyphs:Record<string,string>={p:"♟",n:"♞",b:"♝",r:"♜",q:"♛",k:"♚"},kind=piece.toLowerCase(),card=document.createElement("span"),corner=document.createElement("small"),sigil=document.createElement("strong"),name=document.createElement("span");card.className="playing-card";card.dataset.piece=kind;card.setAttribute("aria-label",`${names[kind]??kind} movement card`);corner.textContent=piece.toUpperCase();sigil.textContent=glyphs[kind]??piece.toUpperCase();name.textContent=names[kind]??kind;card.append(corner,sigil,name);return card;}
function occultCard(name:string,description:string,rarity:string,sigil:string):HTMLElement{const card=document.createElement("article"),mark=document.createElement("strong"),body=document.createElement("div"),title=document.createElement("b"),copy=document.createElement("small");card.className="occult-card";card.dataset.rarity=rarity;mark.textContent=sigil;title.textContent=name;copy.textContent=description;body.append(title,copy);card.append(mark,body);return card;}
function classicRiteControls(id:string,view:SessionView,color:"w"|"b",blocked:boolean):HTMLElement{const wrap=document.createElement("div"),target=document.createElement("select"),promotion=document.createElement("select"),invoke=button("Invoke rite",()=>classicCommand({type:"classic-joker",jokerId:id,target:target.value,piece:id==="wigfrid"?promotion.value as "n"|"b"|"r":undefined}));wrap.className="rite-controls";target.setAttribute("aria-label","Rite target");for(const [index,piece] of view.board.entries()){const own=piece&&piece.length===1&&(piece===piece.toUpperCase())===(color==="w"),type=piece?.toLowerCase(),eligible=id==="winona"?!piece:id==="wigfrid"?own&&type==="p":id==="warly"?own&&type!=="k":own;if(!eligible)continue;const square=`${"abcdefgh"[index%8]}${8-Math.floor(index/8)}`,option=document.createElement("option");option.value=square;option.textContent=`${square}${piece?` · ${type?.toUpperCase()}`:" · empty"}`;target.append(option);}promotion.setAttribute("aria-label","Promotion piece");for(const [value,label] of [["n","Knight"],["b","Bishop"],["r","Rook"]]){const option=document.createElement("option");option.value=value;option.textContent=label;promotion.append(option);}invoke.disabled=blocked||!target.options.length;wrap.append(target);if(id==="wigfrid")wrap.append(promotion);wrap.append(invoke);return wrap;}
function bughouseCompanion(view:SessionView):HTMLElement{const wrap=document.createElement("section"),title=document.createElement("p"),grid=document.createElement("div"),pieces:Record<string,string>={K:"♔",Q:"♕",R:"♖",B:"♗",N:"♘",P:"♙",k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟"};title.textContent=`You are at Board ${String(view.modeState.board)} · Partner board`;grid.className="mini-board";grid.setAttribute("role","img");grid.setAttribute("aria-label","Current position on the other Bughouse board");for(const [index,piece] of ((view.modeState.otherBoard as Array<string|null>)??[]).entries()){const square=document.createElement("span");square.className=(Math.floor(index/8)+index%8)%2?"dark":"light";square.textContent=piece?pieces[piece]??"":"";grid.append(square);}wrap.append(title,grid);return wrap;}
function turnName(view:SessionView):string{return view.boardSize===14?({b:"Blue",g:"Green",r:"Red",y:"Yellow"} as Record<string,string>)[view.turn]:view.turn==="w"?"Ivory":"Obsidian";}
function upgradeIdle(tree:"library"|"treasury"|"hourglass"|"parallel"):void{if(!session)return;const result=session.submit("white",crypto.randomUUID(),session.view("public").sequence,{type:"idle-upgrade",tree});if(!result.accepted)toast("The treasury cannot afford that yet.");else{refresh(result.events);if(tree==="hourglass")startIdleLoop();void save(false);}}
async function parallelIdle():Promise<void>{
  if(!session||parallelBusy)return;parallelBusy=true;if(idleTimer)clearInterval(idleTimer);idleTimer=null;
  while(idleBusy)await new Promise(resolve=>window.setTimeout(resolve,40));
  const source=session,sequence=source.view("public").sequence,reply=await requestWorker({snapshot:source.snapshot(),operation:"idle-parallel"});
  if(session===source&&session.view("public").sequence===sequence&&reply.result?.accepted&&reply.snapshot){session=openSession(reply.snapshot);refresh(reply.result.events);void save(false);}else toast(reply.result?"Unlock a Parallel Court first.":"The Parallel Court could not be resolved.");
  parallelBusy=false;if(session&&requestedMode==="regicide-eternal")startIdleLoop();
}
function ascendIdle():void{if(!session)return;const result=session.submit("white",crypto.randomUUID(),session.view("public").sequence,{type:"idle-ascend"});if(!result.accepted)toast("Complete the Throne match before Ascension.");else{log=[];refresh(result.events);void save(false);}}
function chooseIdleDecree(decreeId:string):void{if(!session)return;const result=session.submit("white",crypto.randomUUID(),session.view("public").sequence,{type:"idle-decree",decreeId});if(!result.accepted)toast("That Decree is no longer available.");else{refresh(result.events);void save(false);}}
function idleTreeName(tree:"library"|"treasury"|"hourglass"|"parallel"):string{return({library:"The Black Library",treasury:"Soul Treasury",hourglass:"Graven Hourglass",parallel:"Parallel Courts"})[tree];}
function idleTreeDescription(tree:"library"|"treasury"|"hourglass"|"parallel"):string{return({library:"Deeper watched-court preparation.",treasury:"More Souls from victories and captures.",hourglass:"Faster courts and a stronger offline yield.",parallel:"Unlock up to three headless legal courts."})[tree];}
function contentName(id:string):string{return CROWN_TACTICS.find((item)=>item.id===id)?.name??CROWN_RELICS.find((item)=>item.id===id)?.name??id;}
function crownCard(id:string,action:string,onClick:()=>void):HTMLElement{const tactic=CROWN_TACTICS.find((item)=>item.id===id),relic=CROWN_RELICS.find((item)=>item.id===id),card=document.createElement("article"),mark=document.createElement("strong"),body=document.createElement("div"),title=document.createElement("b"),copy=document.createElement("small");card.className="crown-card";mark.textContent=tactic?"T":"R";title.textContent=tactic?.name??relic?.name??id;copy.textContent=tactic?.description??relic?.description??"Unknown royal effect.";body.append(title,copy);card.append(mark,body,button(action,onClick));return card;}
function crownCommand(command:GameCommand):void{if(!session)return;const result=session.submit("white",crypto.randomUUID(),session.view("public").sequence,command);if(!result.accepted)toast(result.error==="insufficient-currency"?"Not enough Favor.":"That choice is no longer available.");else{refresh(result.events);void save(false);}}

function playCinematics(events:SemanticEvent[]):void{
  const supported=["card-reward","joker","card-choice","run-choice","upgrade","parallel","season","check","promotion","explosion","game-over","boss-decree","idle-decree","tactic","prestige"],queue=events.filter((event)=>supported.includes(event.type));if(!queue.length)return;const hold=elements.motion.value==="fast"?420:elements.motion.value==="low-vfx"?600:900;
  queue.forEach((important,index)=>window.setTimeout(()=>{elements.cinematic.dataset.event=important.type;elements.cinematic.textContent=important.type==="game-over"?(important.result.toLowerCase().includes("checkmate")?"CHECKMATE":"COURT SEALED"):important.type==="boss-decree"||important.type==="idle-decree"||important.type==="tactic"?important.name:important.type==="run-choice"?contentName(important.id):important.type==="upgrade"?idleTreeName(important.tree):important.type==="parallel"?"PARALLEL COURT SEALED":important.type==="season"?idleMatchKind(important.match):important.type==="joker"&&important.id==="maxwell-possession"?"POSSESSED":important.type==="card-reward"||important.type==="card-choice"||important.type==="joker"?(JOKERS.find(({id})=>id===important.id)?.name??LUCK_CARDS.find(({id})=>id===important.id)?.name??"Reward"):important.type.toUpperCase();elements.cinematic.classList.add("show");window.setTimeout(()=>elements.cinematic.classList.remove("show"),hold*.72);},index*hold));
}
function toast(message:string):void{elements.toast.textContent=message;elements.toast.classList.add("show");window.setTimeout(()=>elements.toast.classList.remove("show"),1800);}

async function save(notify=true):Promise<void>{if(!session)return;await window.chessUltimate.saveJson(`autosave-${requestedMode}`,{snapshot:session.snapshot(),log,opponent});if(notify)toast("Chronicle saved");}
async function startOnline(mode:ModeId,variant:VariantId,modifiers:VariantId[],clock:ClockSpec):Promise<void>{
  session=null;remoteView=null;elements.surrender.classList.remove("hidden");elements.launcher.classList.add("hidden");elements.game.classList.remove("hidden");elements.game.dataset.mode=mode;elements.status.textContent="Contacting the court server…";elements.chatCard.classList.remove("hidden");void audioDirector.setMode(mode);
  const roomCode=elements.roomCode.value.trim().toUpperCase();
  try{
    const savedSeat=roomCode?await window.chessUltimate.readJson<{room:string;token:string}>(`online-seat-${roomCode}`):null;
    const request=savedSeat?.token?{type:"resume" as const,room:roomCode,token:savedSeat.token}:roomCode?{type:"join" as const,room:roomCode}:{type:"create" as const,spec:{mode,variant,modifiers,clock,seed:crypto.getRandomValues(new Uint32Array(1))[0]},policy:elements.roomPolicy.value==="wait"?"wait" as const:"bot" as const};
    onlineRoom=new OnlineRoom(elements.serverUrl.value.trim(),request,{
      state:(view,events,identity)=>{viewer=identity.actor;remoteView=view;for(const event of events)if(event.type==="move")log.push(`${event.from}–${event.to}`);refresh(events);},
      status:(message)=>{elements.status.textContent=message;toast(message);},
      chat:(actor,text)=>{const item=document.createElement("li");item.textContent=`${actor}: ${text}`;elements.chatLog.append(item);},
    });
    await onlineRoom.connected();await savePreferences();const identity=onlineRoom.details();if(identity)await window.chessUltimate.saveJson(`online-seat-${identity.room}`,identity);
  }catch(error){onlineRoom?.close();onlineRoom=null;toast(error instanceof Error?error.message:"Online connection failed");showLauncher();}
}
async function continueMode(mode:ModeId):Promise<void>{
  const saved=await window.chessUltimate.readJson<{snapshot:Parameters<typeof openSession>[0];log?:string[];opponent?:string}>(`autosave-${mode}`);
  if(!saved){toast("No chronicle exists for this mode yet.");return;}
  try{clearLoops();requestedMode=mode;session=openSession(saved.snapshot);log=Array.isArray(saved.log)?saved.log:[];opponent=saved.opponent??"bot";elements.surrender.classList.toggle("hidden",mode!=="battle"&&mode!=="joker-classic");const publicView=session.view("public");viewer=publicView.boardSize===14?(opponent==="local"?actorForTurn(publicView.turn,true):"blue"):opponent==="local"&&publicView.turn==="b"?"black":"white";const edition=EDITIONS.find(({id})=>id===mode)!;elements.title.textContent=edition.title;elements.subtitle.textContent=edition.subtitle;elements.launcher.classList.add("hidden");elements.game.classList.remove("hidden");elements.game.dataset.mode=mode;void audioDirector.setMode(mode);refresh([]);startClockLoop();if(mode==="regicide-eternal")startIdleLoop();else scheduleBot();}
  catch{toast("That chronicle is corrupt. Its backups remain available.");}
}
async function importLegacy():Promise<void>{
  const data=await window.chessUltimate.importLegacy();if(!data)return;
  try{
    const inspected=inspectLegacyExport(data),ledger=await window.chessUltimate.readJson<{hashes:string[]}>("migration-ledger")??{hashes:[]};
    if(ledger.hashes.includes(inspected.report.hash)){toast("That exact v1 export was already imported.");return;}
    await window.chessUltimate.saveJson(`migration-v1-${inspected.report.hash}`,inspected.export);
    await window.chessUltimate.saveJson(`migration-report-${inspected.report.hash}`,inspected.report);
    await applyMigration(inspected.conversion,inspected.report.hash);
    ledger.hashes.push(inspected.report.hash);await window.chessUltimate.saveJson("migration-ledger",ledger);
    migrationArchive={hash:inspected.report.hash,source:inspected.export,report:inspected.report};renderMigrationReport();elements.migrationDialog.showModal();
  }catch(error){toast(error instanceof Error?error.message:"Migration import failed");}
}
async function applyMigration(conversion:MigrationConversion,hash:string):Promise<void>{
  if(conversion.settings!==null)await window.chessUltimate.saveJson("legacy-settings-v1",conversion.settings);if(conversion.progress!==null)await window.chessUltimate.saveJson("legacy-progress-v1",conversion.progress);if(conversion.classicAchievements!==null)await window.chessUltimate.saveJson("legacy-classic-achievements-v1",conversion.classicAchievements);if(conversion.classicUnlocks!==null)await window.chessUltimate.saveJson("legacy-classic-unlocks-v1",conversion.classicUnlocks);if(conversion.idle)await window.chessUltimate.saveJson("imported-idle-v1",{snapshot:conversion.idle.snapshot,log:[],opponent:"bot",legacyLedger:conversion.idle.ledger,legacyBalatro:conversion.idle.balatro});
  for(let index=0;index<conversion.saves.length;index++){const converted=conversion.saves[index]!;await window.chessUltimate.saveJson(`imported-${hash}-${index+1}`,converted);const current=await window.chessUltimate.readJson<{snapshot:SaveV2;log?:string[];opponent?:string}>(`autosave-${converted.mode}`);if(!current||Date.parse(converted.savedAt)>Date.parse(current.snapshot.savedAt))await window.chessUltimate.saveJson(`autosave-${converted.mode}`,{snapshot:converted.snapshot,log:converted.log,opponent:converted.opponent});}
  if(conversion.idle){const current=await window.chessUltimate.readJson<{snapshot:SaveV2}>("autosave-regicide-eternal");if(!current)await window.chessUltimate.saveJson("autosave-regicide-eternal",{snapshot:conversion.idle.snapshot,log:[],opponent:"bot"});}
}
async function exportLegacy():Promise<void>{const path=await window.chessUltimate?.exportLegacy();if(path)toast("Legacy data exported.");}
function renderMigrationReport():void{if(!migrationArchive)return;const report=migrationArchive.report as any,summary=document.createElement("p"),lists=document.createElement("div"),actions=document.createElement("div");summary.textContent=`${report.convertedSaves?.length??0} saves converted · ${report.imported.length} data groups archived · ${report.legacyOnly.length} legacy-only · ${report.unsupported.length} unsupported · ${report.malformed.length} malformed · ${report.achievementCount} achievements preserved`;for(const [title,entries] of [["Converted saves",(report.convertedSaves??[]).map((entry:any)=>`${entry.name} (${entry.mode})`)],["Malformed or not convertible",report.malformed.map((entry:any)=>`${entry.key}: ${entry.reason}`)],["Unsupported",report.unsupported],["Legacy only",report.legacyOnly]] as const){if(!entries.length)continue;const heading=document.createElement("h3"),list=document.createElement("ul");heading.textContent=title;for(const text of entries){const item=document.createElement("li");item.textContent=text;list.append(item);}lists.append(heading,list);}actions.className="migration-actions";actions.append(button("Export archived source",()=>void exportMigration("source")),button("Export report",()=>void exportMigration("report")),button("Delete imported archive",()=>void deleteMigrationArchive()));elements.migrationReport.replaceChildren(summary,lists,actions);}
async function exportMigration(kind:"source"|"report"):Promise<void>{if(!migrationArchive)return;const value=kind==="source"?migrationArchive.source:migrationArchive.report,path=await window.chessUltimate.exportFile(`migration-${kind}-${migrationArchive.hash}.json`,JSON.stringify(value,null,2),"json");if(path)toast(`${kind==="source"?"Archive":"Report"} exported.`);}
async function deleteMigrationArchive():Promise<void>{if(!migrationArchive||!window.confirm("Delete the imported v2 archive and report? Your original v1 export is not changed."))return;await Promise.all([window.chessUltimate.deleteJson(`migration-v1-${migrationArchive.hash}`),window.chessUltimate.deleteJson(`migration-report-${migrationArchive.hash}`)]);toast("Imported archive deleted. Original v1 data was not changed.");elements.migrationDialog.close();migrationArchive=null;}
function showHelp():void{const mode=requestedMode,copy:Record<ModeId,string>={battle:"Choose a variant, then play legal chess. Standard and Chess960 can be analyzed and exported as PGN.","joker-classic":"Your five movement cards gate which piece classes can move. Captures reveal Joker or Luck rewards.","crown-run":"Win two Trials, choose deterministic rewards, shop with Favor, then defeat each Court's King.","regicide-eternal":"Watched games play legal chess automatically. Invest Souls, run Parallel Courts, choose a season Decree, and Ascend."},content=document.querySelector<HTMLElement>("#helpContent")!;content.replaceChildren();const rules=document.createElement("p"),controls=document.createElement("p");rules.textContent=copy[mode];controls.textContent="Board controls: focus the board, use Arrow keys to move the cursor, Enter or Space to select and move. Tab reaches every menu and action. Reduced Motion removes shake, hit-stop, parallax, rapid zooms, and large flashes.";content.append(rules,controls);document.querySelector<HTMLDialogElement>("#helpDialog")!.showModal();}
async function loadPreferences():Promise<void>{const saved=await window.chessUltimate.readJson<{motion?:string;serverUrl?:string;volumes?:Partial<Record<AudioBus,number>>}>("preferences");if(!saved){document.querySelector("#firstRunGuide")!.classList.remove("hidden");await savePreferences();return;}if(["full","fast","low-vfx","reduced"].includes(saved.motion??"")){elements.motion.value=saved.motion!;boardScene.setMotion(saved.motion as any);}if(typeof saved.serverUrl==="string"&&/^(?:wss:\/\/[^\s]+|ws:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/[^\s]*)$/i.test(saved.serverUrl))elements.serverUrl.value=saved.serverUrl;for(const control of document.querySelectorAll<HTMLInputElement>("[data-bus]")){const value=saved.volumes?.[control.dataset.bus as AudioBus];if(typeof value==="number"){control.value=String(value);audioDirector.setVolume(control.dataset.bus as AudioBus,value);}}}
async function savePreferences():Promise<void>{await window.chessUltimate.saveJson("preferences",{motion:elements.motion.value,serverUrl:elements.serverUrl.value.trim(),volumes:audioDirector.getVolumes()});}
async function loadAchievements():Promise<void>{achievementLedger=await window.chessUltimate.readJson<AchievementLedger>("achievements-v2")??emptyLedger();}
function recordAchievements(events:readonly SemanticEvent[],started=false):void{const unlocked=updateAchievements(achievementLedger,requestedMode,events,started);if(started||events.length)void window.chessUltimate.saveJson("achievements-v2",achievementLedger);if(unlocked.length)toast(`Achievement unlocked: ${achievementProgress(achievementLedger).find(item=>item.id===unlocked[0])?.name??unlocked[0]}`);}
function showAchievements():void{const content=document.querySelector<HTMLElement>("#achievementsContent")!,summary=document.createElement("p"),list=document.createElement("div");summary.textContent=`${Object.keys(achievementLedger.unlocked).length}/${achievementProgress(achievementLedger).length} unlocked · ${achievementLedger.stats.moves} moves · ${achievementLedger.stats.captures} captures`;list.className="achievement-list";for(const item of achievementProgress(achievementLedger)){const card=document.createElement("article"),title=document.createElement("b"),copy=document.createElement("small");title.textContent=`${item.unlockedAt?"◆":"◇"} ${item.name}`;copy.textContent=item.unlockedAt?`${item.description} · ${item.unlockedAt}`:item.description;card.append(title,copy);list.append(card);}content.replaceChildren(summary,list);document.querySelector<HTMLDialogElement>("#achievementsDialog")!.showModal();}
function warnLegacy(edition:EditionDefinition):void{pendingLegacy=edition.id;elements.legacyDialog.showModal();}
elements.legacyDialog.addEventListener("close",()=>{if(elements.legacyDialog.returnValue==="launch"&&pendingLegacy)void window.chessUltimate?.openLegacy(pendingLegacy);pendingLegacy=null;});
