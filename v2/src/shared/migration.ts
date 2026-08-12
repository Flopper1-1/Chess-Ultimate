import { openSession, sessionChecksum, VARIANT_MODIFIERS, type SaveV2, type VariantId } from "../core/session";
import { JOKERS, LUCK_CARDS } from "../core/joker-content";
import type { ModeId } from "./modes";

export interface LegacyExport { schemaVersion: 1; exportedAt: string; sourceVersion: string; checksum?: string; values: Record<string, unknown>; }
export interface ConvertedLegacySave { sourceKey:string; sourceId:string; name:string; savedAt:string; mode:ModeId; opponent:"bot"|"local"; log:string[]; snapshot:SaveV2; }
export interface MigrationConversion {
  saves:ConvertedLegacySave[];
  settings:unknown|null;
  progress:unknown|null;
  classicAchievements:unknown|null;
  classicUnlocks:unknown|null;
  idle:{snapshot:SaveV2;ledger:unknown;balatro:unknown}|null;
}
export interface MigrationReport {
  hash: string;
  imported: string[];
  convertedSaves:Array<{sourceKey:string;sourceId:string;name:string;mode:ModeId}>;
  legacyOnly: string[];
  unsupported: string[];
  malformed: Array<{ key: string; reason: string }>;
  achievementCount: number;
}

const DIRECT_KEYS = new Set([
  "chessUltimate_settings_v1","chessUltimate_global_progress_v1","chessUltimate_balatro_achievements",
  "chessUltimate_dontstarve_achievements","chessUltimate_dontstarve_jokers_unlocked",
  "idle_chess_ledger","idle_chess_state","idle_chess_balatro"
]);
const PIECES=/^[prnbqkPRNBQKXx]$/;

function record(value:unknown):Record<string,any>{return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,any>:{};}
function finite(value:unknown,fallback=0):number{const number=Number(value);return Number.isFinite(number)?number:fallback;}
function integer(value:unknown,fallback=0):number{return Math.max(0,Math.floor(finite(value,fallback)));}
function hashText(text: string): string {let first=0x811c9dc5,second=0x9e3779b9;for(let index=0;index<text.length;index++){const value=text.charCodeAt(index);first=Math.imul(first^value,0x01000193);second=Math.imul(second+value+index,0x85ebca6b);}return `${(first>>>0).toString(16).padStart(8,"0")}${(second>>>0).toString(16).padStart(8,"0")}`;}
function square(index:number):string{return `${"abcdefgh"[index%8]}${8-Math.floor(index/8)}`;}
function currentBoardKey(board:any):string{const castling=`${board.castling.wk?"K":""}${board.castling.wq?"Q":""}${board.castling.bk?"k":""}${board.castling.bq?"q":""}`||"-";return `${board.board.map((piece:string|null)=>piece??".").join("")}:${board.turn}:${castling}:${board.enPassant??"-"}`;}
function reserve(value:unknown):Record<"p"|"n"|"b"|"r"|"q",number>{const source=record(value);return{p:integer(source.p),n:integer(source.n),b:integer(source.b),r:integer(source.r),q:integer(source.q)};}
function splitVariant(value:unknown):{variant:VariantId;modifiers:VariantId[]}{
  const parts=String(value??"standard").split("+").filter(Boolean),variant=parts.shift() as VariantId,allowed=VARIANT_MODIFIERS[variant];
  if(!allowed)throw new Error(`unsupported variant ${variant||"unknown"}`);
  const modifiers=[...new Set(parts)] as VariantId[];if(modifiers.some(item=>!allowed.includes(item)))throw new Error("unsupported modifier combination");
  return{variant,modifiers};
}
function classicState(extra:unknown,historyLength:number):Record<string,unknown>{
  const card=record(record(extra).cardGame),players=record(card.players),side=(color:"w"|"b")=>record(players[color]),ids=(value:unknown,key:string)=>Array.isArray(value)?value.map(item=>String(record(item)[key]??"")).filter(Boolean):[],hands=(color:"w"|"b")=>ids(side(color).hand,"type"),jokers=(color:"w"|"b")=>ids(side(color).jokers,"defId"),luck=(color:"w"|"b")=>ids(side(color).luck,"defId"),effects=record(card.dsEffects);
  for(const color of ["w","b"] as const){if(hands(color).some(id=>!/[pnbrqk]/.test(id)))throw new Error("invalid Classic piece card");if(jokers(color).some(id=>!JOKERS.some(item=>item.id===id)))throw new Error("unknown Classic Joker");if(luck(color).some(id=>!LUCK_CARDS.some(item=>item.id===id)))throw new Error("unknown Classic Luck card");}
  const pendingRewards:{w:any;b:any}={w:null,b:null},pending=record(card.pendingReward),reward=record(pending.reward),color:"w"|"b"|null=pending.color==="w"?"w":pending.color==="b"?"b":null;if(color&&reward.defId){const kind=reward.kind==="luck"?"luck":"joker",definition=kind==="luck"?LUCK_CARDS.find(item=>item.id===reward.defId):JOKERS.find(item=>item.id===reward.defId);if(!definition)throw new Error("unknown pending Classic reward");pendingRewards[color]={kind,id:reward.defId,rarity:definition.rarity};}
  if(Array.isArray(card.rewardQueue)&&card.rewardQueue.length)throw new Error("queued Classic rewards require the archived v1 build");
  return{hands:{w:hands("w"),b:hands("b")},jokers:{w:jokers("w"),b:jokers("b")},luck:{w:luck("w"),b:luck("b")},pendingRewards,openingFree:{w:integer(side("w").openingFree),b:integer(side("b").openingFree)},checklistStacks:{w:integer(side("w").checklistStacks),b:integer(side("b").checklistStacks)},checkStreak:{w:integer(record(card.checkStreak).w),b:integer(record(card.checkStreak).b)},oddsBonus:{w:integer(side("w").dsOddsBonus),b:integer(side("b").dsOddsBonus)},lastPlayed:{w:side("w").lastPiecePlayed??null,b:side("b").lastPiecePlayed??null},ply:historyLength,effects:{protected:Array.isArray(effects.protected)?effects.protected:[],webs:Array.isArray(effects.webs)?effects.webs:[],flowers:Array.isArray(effects.flowers)?effects.flowers:[],tentacles:Array.isArray(effects.tentacles)?effects.tentacles:[],catapults:Array.isArray(effects.catapults)?effects.catapults:[],ghosted:Array.isArray(effects.ghosted)?effects.ghosted:[],activeMode:effects.activeMode??null,wx78:effects.wx78??null,maxwell:effects.maxwell??null,wanda:{w:integer(record(effects.wanda).w),b:integer(record(effects.wanda).b)}}};
}
function convertSave(sourceKey:string,value:unknown,index:number,hash:string):ConvertedLegacySave{
  const save=record(value),edition=String(save.edition??sourceKey.split(":")[1]??""),mode:ModeId=edition==="battle"?"battle":edition==="balatro"?"joker-classic":null as never;if(!mode)throw new Error(`unsupported edition ${edition||"unknown"}`);
  const core=record(save.gameCore);if(core.kind!=="chess")throw new Error(`${core.kind||"unknown"} saves remain legacy-only`);const game=record(core.game),position=record(game.position),board=position.board;if(!Array.isArray(board)||board.length!==64||board.some(piece=>piece!==null&&(typeof piece!=="string"||!PIECES.test(piece))))throw new Error("invalid 8×8 board");if(!board.includes("K")||!board.includes("k"))throw new Error("position is missing a king");
  const {variant,modifiers}=splitVariant(game.variant??save.variant),castling={wk:Boolean(record(position.castling).wk),wq:Boolean(record(position.castling).wq),bk:Boolean(record(position.castling).bk),bq:Boolean(record(position.castling).bq)},source=record(position.castlingSource),history=Array.isArray(game.history)?game.history:[],boardState:any={board:[...board],turn:position.turn==="b"?"b":"w",castling,castleSource:{wKing:integer(source.wKing,board.indexOf("K")),bKing:integer(source.bKing,board.indexOf("k")),wQueenRook:integer(source.wRookQueen,56),wKingRook:integer(source.wRookKing,63),bQueenRook:integer(source.bRookQueen,0),bKingRook:integer(source.bRookKing,7)},enPassant:Number.isInteger(position.enPassant)&&position.enPassant>=0?position.enPassant:null,halfmove:integer(position.halfmoveClock),fullmove:Math.max(1,integer(position.fullmoveNumber,1)),checksGiven:{w:integer(record(position.checksGiven).w),b:integer(record(position.checksGiven).b)},reserves:{w:reserve(record(position.reserves).w),b:reserve(record(position.reserves).b)},repetition:{}};
  if(Array.isArray(game.positionCount))for(const [key,count] of game.positionCount)if(typeof key==="string"&&finite(count)>0)boardState.repetition[`legacy:${key}`]=integer(count);boardState.repetition[currentBoardKey(boardState)]=Math.max(1,boardState.repetition[currentBoardKey(boardState)]??0);
  const status=record(save.status),result=status.over?String(status.result??"Imported completed game."):null,winner=/^white wins/i.test(result??"")?"w":/^black wins/i.test(result??"")?"b":null,seed=parseInt(hash.slice(0,8),16)>>>0,state:any={mode,variant,modifiers,rulesetVersion:2,seed,rngState:seed||0x9e3779b9,sequence:history.length,commandIds:[],board:boardState,status:status.over?"complete":"active",result,winner,seats:["white","black"],clocks:{white:null,black:null},incrementMs:0,modeState:mode==="joker-classic"?classicState(save.extra,history.length):{}};
  const savedAt=typeof save.savedAt==="string"&&save.savedAt?save.savedAt:new Date(0).toISOString(),snapshot:SaveV2={schemaVersion:2,contentVersion:"2.0.0",savedAt,checksum:sessionChecksum(state),state},log=history.map(item=>{const move=record(record(item).move);return Number.isInteger(move.from)&&Number.isInteger(move.to)?`${square(move.from)}–${square(move.to)}`:move.dropPiece&&Number.isInteger(move.to)?`${String(move.dropPiece).toUpperCase()}@${square(move.to)}`:"Imported move";});openSession(snapshot);
  return{sourceKey,sourceId:String(save.id??`${index+1}`),name:String(save.name??`Imported ${mode} save ${index+1}`),savedAt,mode,opponent:save.gameMode==="local_multiplayer"?"local":"bot",log,snapshot};
}
function convertIdle(values:Record<string,unknown>,exportedAt:string):MigrationConversion["idle"]{
  const source=record(values.idle_chess_state);if(!Object.keys(source).length)return null;const ledger=record(values.idle_chess_ledger),session=openSession({mode:"regicide-eternal",seed:0x1d1ec0de},{clock:{now:()=>Date.parse(exportedAt)||Date.now()}}),snapshot=session.snapshot(),mode=record(snapshot.state.modeState),upgrades=record(source.upgrades);mode.souls=integer(source.gold);mode.crowns=integer(source.prestigeCount??upgrades.prestige);mode.upgrades={library:Math.min(20,integer(upgrades.depth)),treasury:Math.min(20,integer(upgrades.goldMult)),hourglass:0,parallel:Math.min(3,integer(upgrades.extraBoards))};mode.careerRecord={wins:integer(ledger.whiteWins),draws:integer(ledger.draws),losses:integer(ledger.blackWins)};mode.lastOfflineClaim=Date.parse(exportedAt)||Date.now();snapshot.checksum=sessionChecksum(snapshot.state);openSession(snapshot,{clock:{now:()=>mode.lastOfflineClaim}});return{snapshot,ledger:values.idle_chess_ledger??null,balatro:values.idle_chess_balatro??null};
}

export function inspectLegacyExport(value: unknown): { export: LegacyExport; report: MigrationReport; conversion:MigrationConversion } {
  if(!value||typeof value!=="object")throw new Error("Migration export must be an object");const candidate=value as Partial<LegacyExport>;if(candidate.schemaVersion!==1||!candidate.values||typeof candidate.values!=="object"||Array.isArray(candidate.values))throw new Error("Unsupported migration schema");
  const imported:string[]=[],legacyOnly:string[]=[],unsupported:string[]=[],malformed:MigrationReport["malformed"]=[],saves:ConvertedLegacySave[]=[],canonical=JSON.stringify(candidate.values),hash=hashText(canonical);
  for(const [key,value] of Object.entries(candidate.values)){
    if(key.startsWith("chessUltimate_saves_v1:")){if(!Array.isArray(value))malformed.push({key,reason:"save collection is not an array"});else{imported.push(key);value.forEach((entry,index)=>{try{saves.push(convertSave(key,entry,index,hash));}catch(error){malformed.push({key:`${key}[${index}]`,reason:error instanceof Error?error.message:"save conversion failed"});}});}}
    else if(DIRECT_KEYS.has(key)){if(value===undefined)malformed.push({key,reason:"value is missing"});else imported.push(key);}
    else if(/^chessUltimate_(terraria|dontstarve|kerbal)_/.test(key))legacyOnly.push(key);else unsupported.push(key);
  }
  const progress=record(candidate.values.chessUltimate_global_progress_v1),achievementCount=Object.keys(record(progress.achievements)).length,conversion:MigrationConversion={saves,settings:candidate.values.chessUltimate_settings_v1??null,progress:candidate.values.chessUltimate_global_progress_v1??null,classicAchievements:candidate.values.chessUltimate_balatro_achievements??null,classicUnlocks:candidate.values.chessUltimate_dontstarve_jokers_unlocked??null,idle:convertIdle(candidate.values,String(candidate.exportedAt??""))},report:MigrationReport={hash,imported,convertedSaves:saves.map(({sourceKey,sourceId,name,mode})=>({sourceKey,sourceId,name,mode})),legacyOnly,unsupported,malformed,achievementCount};
  return{export:{schemaVersion:1,exportedAt:String(candidate.exportedAt??""),sourceVersion:String(candidate.sourceVersion??"unknown"),checksum:candidate.checksum,values:candidate.values},report,conversion};
}
