import type { ModeId } from "../shared/modes";
import { CROWN_FENS, CROWN_RELICS, CROWN_TACTICS, ROYAL_DECREES, crownShopCost } from "./crown-content";
import { JOKERS, LUCK_CARDS, type CardRarity } from "./joker-content";
import { applyFourMove, createFourPlayer, FOUR_COLORS, FOUR_SIZE, fourIndex, fourLegalMoves, fourSquare, fourVoid, resignFour, type FourColor, type FourPlayerState, type FourVariant } from "./four-player";
import { IDLE_DECREES, idleMatchKind, idleOpening, idleStartingSouls, idleUnlocks, type IdleDoctrine } from "./idle-content";

export type Color = "w" | "b";
export type TurnColor = Color | FourColor;
export type ActorId = "white" | "black" | "red" | "blue" | "yellow" | "green" | "system";
export type PlayerActor = Exclude<ActorId,"system">;
export type ViewerId = ActorId | "public";
export type VariantId =
  | "standard" | "chess960" | "three_check" | "atomic" | "king_of_the_hill"
  | "fog_of_war" | "antichess" | "crazyhouse" | "four_player_teams"
  | "four_player_ffa" | "bughouse" | "chaturaji" | "setup_chess"
  | "petrified" | "superchess" | "checkers_vs_chess";
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type BoardPieceType = PieceType | "m" | "c" | "x";

export interface MoveCommand { type: "move"; from: string; to: string; promotion?: Exclude<PieceType, "p" | "k">; special?:"push"; }
export interface DropCommand { type: "drop"; piece: Exclude<PieceType, "k">; to: string; }
export interface IdleUpgradeCommand { type: "idle-upgrade"; tree: "library" | "treasury" | "hourglass" | "parallel" | "armory" | "tactics" | "pawnBonus" | "queenBonus" | "prestige"; }
export interface IdleAscendCommand { type: "idle-ascend"; }
export interface IdleNextMatchCommand { type: "idle-next-match"; }
export interface IdleParallelCommand { type:"idle-parallel"; }
export interface IdleDecreeCommand { type:"idle-decree"; decreeId:string; }
export interface IdleUseHintCommand { type:"idle-use-hint"; }
export interface CrownRewardCommand { type: "crown-reward"; choice: number; }
export interface CrownPurchaseCommand { type: "crown-purchase"; itemId: string; }
export interface CrownContinueCommand { type: "crown-continue"; }
export interface CrownTacticCommand { type: "crown-tactic"; tacticId: string; }
export interface ClassicRewardCommand { type:"classic-reward"; action:"keep"|"discard"; replaceIndex?:number; }
export interface ClassicJokerCommand { type:"classic-joker"; jokerId:string; cardIndex?:number; target?:string; from?:string; to?:string; piece?:PieceType; }
export interface ClassicReorderCommand { type:"classic-reorder"; fromIndex:number; toIndex:number; }
export interface ClassicDiscardJokerCommand { type:"classic-discard-joker"; index:number; }
export interface ClassicPossessionCommand { type:"classic-possession"; color:Color; }
export interface SurrenderCommand { type:"surrender"; }
export interface ClockTickCommand { type:"clock-tick"; elapsedMs:number; }
export type GameCommand = MoveCommand | DropCommand | IdleUpgradeCommand | IdleAscendCommand | IdleNextMatchCommand | IdleParallelCommand | IdleDecreeCommand | IdleUseHintCommand | CrownRewardCommand | CrownPurchaseCommand | CrownContinueCommand | CrownTacticCommand | ClassicRewardCommand | ClassicJokerCommand | ClassicReorderCommand | ClassicDiscardJokerCommand | ClassicPossessionCommand | SurrenderCommand | ClockTickCommand;
export interface Clock { now(): number; }

export interface ClockSpec { initialMs: number | null; incrementMs: number; }
export interface SessionSpec {
  mode: ModeId;
  variant?: VariantId;
  modifiers?: VariantId[];
  seats?: ActorId[];
  seed?: number;
  clock?: ClockSpec;
  initialFen?: string;
  modeOptions?: Record<string, unknown>;
}

export type SemanticEvent =
  | { type: "move"; from: string; to: string; piece: string }
  | { type: "capture"; at: string; piece: string }
  | { type: "check"; color: Color; count: number }
  | { type: "castle"; color: Color; side: "king" | "queen" }
  | { type: "promotion"; at: string; piece: string }
  | { type: "drop"; at: string; piece: string }
  | { type: "explosion"; squares: string[] }
  | { type: "card"; actor: ActorId; piece: PieceType }
  | { type: "card-reward"; actor: ActorId; kind: "joker" | "luck"; id: string; rarity: CardRarity }
  | { type:"card-choice"; actor:ActorId; action:"keep"|"replace"|"discard"; id:string }
  | { type:"joker"; actor:ActorId; id:string }
  | { type:"push"; from:string; to:string; piece:string }
  | { type:"surrender"; actor:ActorId }
  | { type:"clock"; actor:PlayerActor; remainingMs:number }
  | { type: "reward"; favor?: number; souls?: number; crowns?: number }
  | { type:"run-choice"; id:string; kind:"reward"|"purchase" }
  | { type: "season"; match: number }
  | { type:"upgrade"; tree:IdleUpgradeCommand["tree"]; level:number }
  | { type:"parallel"; result:string; moves:number; souls:number }
  | { type:"idle-decree"; id:string; name:string }
  | { type: "tactic"; id: string; name: string }
  | { type: "boss-decree"; id: string; name: string }
  | { type: "prestige"; crowns: number }
  | { type: "game-over"; result: string; winner: Color | null };

export interface SessionView {
  mode: ModeId;
  variant: VariantId;
  modifiers: VariantId[];
  sequence: number;
  board: Array<string | null>;
  boardSize: number;
  blockedSquares: number[];
  turn: TurnColor;
  status: "active" | "complete";
  result: string | null;
  winner: Color | null;
  legalMoves: Array<{ from?: string; to: string; promotion?: string; drop?: string; special?:"push" }>;
  checksGiven: Record<Color, number>;
  reserves: Record<Color, Record<Exclude<PieceType, "k">, number>>;
  clocks: Partial<Record<PlayerActor, number | null>>;
  modeState: Record<string, unknown>;
}

export interface StepResult {
  accepted: boolean;
  sequence: number;
  stateHash: string;
  error?: "stale-sequence" | "duplicate-command" | "wrong-seat" | "game-over" | "illegal-command" | "insufficient-currency";
  events: SemanticEvent[];
}

export interface SaveV2 {
  schemaVersion: 2;
  contentVersion: string;
  savedAt: string;
  checksum: string;
  state: SessionState;
}

interface Move {
  from: number;
  to: number;
  piece: string;
  captured?: string;
  capturedSquare?: number;
  promotion?: string;
  enPassant?: boolean;
  castle?: "king" | "queen";
  rookFrom?: number;
  rookTo?: number;
  dropPiece?: Exclude<PieceType, "k">;
  bunnyBishop?: boolean;
  ghostQueen?: boolean;
  wolfgang?: boolean;
  heavyPush?:boolean;
  pushTo?:number;
  woodie?:boolean;
  teleport?:boolean;
  wanda?:boolean;
  capturedToken?:"web"|"tentacle"|"catapult";
}

interface CastleSource { wKing: number; bKing: number; wQueenRook: number; wKingRook: number; bQueenRook: number; bKingRook: number; }
interface BoardState {
  board: Array<string | null>;
  turn: Color;
  castling: { wk: boolean; wq: boolean; bk: boolean; bq: boolean };
  castleSource: CastleSource;
  enPassant: number | null;
  halfmove: number;
  fullmove: number;
  checksGiven: Record<Color, number>;
  reserves: Record<Color, Record<Exclude<PieceType, "k">, number>>;
  repetition: Record<string, number>;
}

interface SessionState {
  mode: ModeId;
  variant: VariantId;
  modifiers: VariantId[];
  rulesetVersion: number;
  seed: number;
  rngState: number;
  sequence: number;
  commandIds: string[];
  board: BoardState;
  status: "active" | "complete";
  result: string | null;
  winner: Color | null;
  seats: ActorId[];
  clocks: Partial<Record<PlayerActor, number | null>>;
  incrementMs: number;
  modeState: Record<string, any>;
  multi?: FourPlayerState;
  bughouse?: { boards: [BoardState, BoardState] };
}

export interface GameSession {
  view(viewer: ViewerId): SessionView;
  submit(actor: ActorId, commandId: string, expectedSequence: number, command: GameCommand): StepResult;
  snapshot(): SaveV2;
}

export class SeededRng {
  constructor(public state: number) { this.state = (state >>> 0) || 0x9e3779b9; }
  next(): number {
    let value = this.state;
    value ^= value << 13; value ^= value >>> 17; value ^= value << 5;
    this.state = value >>> 0;
    return this.state / 0x100000000;
  }
  pick<T>(values: readonly T[]): T { return values[Math.floor(this.next() * values.length)]!; }
}

export const VARIANT_MODIFIERS: Readonly<Record<VariantId, readonly VariantId[]>> = {
  standard: ["chess960", "fog_of_war", "atomic", "crazyhouse", "three_check", "king_of_the_hill"],
  chess960: ["fog_of_war", "atomic", "crazyhouse", "three_check"],
  fog_of_war: ["chess960", "three_check", "crazyhouse"],
  atomic: ["chess960", "crazyhouse", "fog_of_war"],
  crazyhouse: ["chess960", "atomic", "fog_of_war", "three_check"],
  three_check: ["chess960", "fog_of_war", "crazyhouse", "king_of_the_hill"],
  king_of_the_hill: ["three_check", "fog_of_war"],
  petrified: ["chess960", "fog_of_war", "three_check"],
  setup_chess: ["fog_of_war", "three_check"],
  antichess: [], four_player_teams: [], four_player_ffa: [], bughouse: [], chaturaji: [], superchess: [], checkers_vs_chess: [],
};

const FILES = "abcdefgh";
const PIECES: readonly Exclude<PieceType, "k">[] = ["p", "n", "b", "r", "q"];
const CARD_PIECES: readonly PieceType[] = [...PIECES, "k"];
const CLASSIC_CARD_WEIGHTS: readonly [PieceType, number][] = [["p",8],["n",3],["b",3],["r",2],["q",1],["k",1]];
const KNIGHT = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]] as const;
const KING = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]] as const;
const BISHOP = [[-1,-1],[-1,1],[1,-1],[1,1]] as const;
const ROOK = [[-1,0],[1,0],[0,-1],[0,1]] as const;

function indexOf(square: string): number {
  if (!/^[a-h][1-8]$/.test(square)) return -1;
  return (8 - Number(square[1])) * 8 + FILES.indexOf(square[0]);
}
export function squareOf(index: number): string { return `${FILES[index % 8]}${8 - Math.floor(index / 8)}`; }
function row(index: number): number { return Math.floor(index / 8); }
function col(index: number): number { return index % 8; }
function inside(r: number, c: number): boolean { return r >= 0 && r < 8 && c >= 0 && c < 8; }
function colorOf(piece: string): Color | null { return piece === "X" || piece === "x" ? null : piece === piece.toUpperCase() ? "w" : "b"; }
function typeOf(piece: string): BoardPieceType { return piece.toLowerCase() as BoardPieceType; }
function opposite(color: Color): Color { return color === "w" ? "b" : "w"; }
function actorColor(actor: ActorId): Color | null { return actor === "white" ? "w" : actor === "black" ? "b" : null; }
function fourActor(color:FourColor):ActorId{return color==="b"?"blue":color==="g"?"green":color==="r"?"red":"yellow";}
function actorFourColor(actor:ActorId):FourColor|null{return actor==="blue"?"b":actor==="green"?"g":actor==="red"?"r":actor==="yellow"?"y":null;}
function bughouseSeat(actor:ActorId):{board:0|1;color:Color}|null{return actor==="white"?{board:0,color:"w"}:actor==="black"?{board:0,color:"b"}:actor==="red"?{board:1,color:"w"}:actor==="blue"?{board:1,color:"b"}:null;}
function bughouseActor(board:0|1,color:Color):ActorId{return board===0?(color==="w"?"white":"black"):(color==="w"?"red":"blue");}
function playerActor(actor:ActorId):actor is PlayerActor{return actor!=="system";}
function clockActors(state:SessionState):PlayerActor[]{
  if(state.status==="complete")return[];
  if(state.mode==="joker-classic"){if(state.modeState.pendingRewards?.w)return["white"];if(state.modeState.pendingRewards?.b)return["black"];}
  if(state.multi)return[fourActor(FOUR_COLORS[state.multi.turnIndex]) as PlayerActor];
  if(state.bughouse)return state.bughouse.boards.map((board,index)=>bughouseActor(index as 0|1,board.turn) as PlayerActor);
  return[state.board.turn==="w"?"white":"black"];
}
function clone<T>(value: T): T { return structuredClone(value); }
function hasClassicJoker(state: SessionState, color: Color, id: string): boolean { return state.mode === "joker-classic" && state.modeState.jokers[color].includes(id); }
function classicJokerCount(state: SessionState, color: Color, id: string): number { return state.mode === "joker-classic" ? state.modeState.jokers[color].filter((value: string) => value === id).length : 0; }

function drawClassicPiece(rng:SeededRng,pawnShop=false):PieceType{
  const entries=CLASSIC_CARD_WEIGHTS.map(([piece,weight])=>[piece,piece==="p"&&pawnShop?16:weight] as const),total=entries.reduce((sum,[,weight])=>sum+weight,0);let roll=rng.next()*total;
  for(const [piece,weight] of entries){roll-=weight;if(roll<=0)return piece;}return "p";
}

function stableHash(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
export function sessionChecksum(value:unknown):string{return stableHash(value);}

function shuffledBackRank(rng: SeededRng): string[] {
  const rank = new Array<string>(8);
  const dark = rng.pick([0, 2, 4, 6]);
  const light = rng.pick([1, 3, 5, 7]);
  rank[dark] = "b"; rank[light] = "b";
  const empty = () => Array.from({length:8},(_,index)=>rank[index] ? -1 : index).filter((index) => index >= 0);
  rank[rng.pick(empty())] = "q";
  rank[rng.pick(empty())] = "n";
  rank[rng.pick(empty())] = "n";
  const remaining = empty().sort((a, b) => a - b);
  rank[remaining[0]] = "r"; rank[remaining[1]] = "k"; rank[remaining[2]] = "r";
  return rank;
}

function initialBoard(variant: VariantId, rng: SeededRng): BoardState {
  const board = new Array<string | null>(64).fill(null);
  const random = variant === "chess960" || variant === "setup_chess";
  const black = random ? shuffledBackRank(rng) : ["r","n","b","q","k","b","n","r"];
  const white = black.map((piece) => piece.toUpperCase());
  if (variant === "checkers_vs_chess") {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) board[r * 8 + c] = "m";
    for (let file = 0; file < 8; file++) { board[48 + file] = "P"; board[56 + file] = white[file]; }
  } else {
    for (let file = 0; file < 8; file++) {
      board[file] = black[file]; board[8 + file] = "p";
      board[48 + file] = "P"; board[56 + file] = white[file];
    }
  }
  const wKing = board.indexOf("K"), bKing = board.indexOf("k");
  const wRooks = board.map((piece, index) => piece === "R" ? index : -1).filter((index) => index >= 0);
  const bRooks = board.map((piece, index) => piece === "r" ? index : -1).filter((index) => index >= 0);
  const castleSource: CastleSource = {
    wKing, bKing,
    wQueenRook: wRooks.find((square) => square < wKing) ?? wRooks[0] ?? 56,
    wKingRook: wRooks.find((square) => square > wKing) ?? wRooks.at(-1) ?? 63,
    bQueenRook: bRooks.find((square) => square < bKing) ?? bRooks[0] ?? 0,
    bKingRook: bRooks.find((square) => square > bKing) ?? bRooks.at(-1) ?? 7,
  };
  const castling = variant === "setup_chess" || variant === "checkers_vs_chess"
    ? { wk: false, wq: false, bk: false, bq: false }
    : { wk: true, wq: true, bk: true, bq: true };
  return {
    board, turn: "w", castling, castleSource, enPassant: null, halfmove: 0, fullmove: 1,
    checksGiven: { w: 0, b: 0 },
    reserves: { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } },
    repetition: {},
  };
}

function boardFromFen(fen: string): BoardState {
  const [placement, turn = "w", castling = "-", enPassant = "-", halfmove = "0", fullmove = "1"] = fen.trim().split(/\s+/);
  const board = new Array<string | null>(64).fill(null), ranks = placement.split("/");
  if (ranks.length !== 8) throw new Error("Invalid FEN");
  for (let rank = 0; rank < 8; rank++) {
    let file = 0;
    for (const token of ranks[rank]) {
      if (/\d/.test(token)) file += Number(token);
      else { if (!/[prnbqkmcPRNBQKMC]/.test(token) || file >= 8) throw new Error("Invalid FEN"); board[rank * 8 + file++] = token; }
    }
    if (file !== 8) throw new Error("Invalid FEN");
  }
  const hasCheckers = board.some((piece) => piece && ["m","c","M","C"].includes(piece));
  if (!board.includes("K") || (!board.includes("k") && !hasCheckers)) throw new Error("Invalid FEN kings");
  const state: BoardState = {
    board, turn: turn === "b" ? "b" : "w",
    castling: { wk: castling.includes("K"), wq: castling.includes("Q"), bk: castling.includes("k"), bq: castling.includes("q") },
    castleSource: { wKing: board.indexOf("K"), bKing: board.indexOf("k"), wQueenRook: 56, wKingRook: 63, bQueenRook: 0, bKingRook: 7 },
    enPassant: enPassant === "-" ? null : indexOf(enPassant), halfmove: Number(halfmove) || 0, fullmove: Number(fullmove) || 1,
    checksGiven: { w: 0, b: 0 }, reserves: { w: { p:0,n:0,b:0,r:0,q:0 }, b: { p:0,n:0,b:0,r:0,q:0 } }, repetition: {},
  };
  state.repetition[boardKey(state)] = 1;
  return state;
}

function boardKey(board: BoardState): string {
  const castling=`${board.castling.wk?"K":""}${board.castling.wq?"Q":""}${board.castling.bk?"k":""}${board.castling.bq?"q":""}`||"-";
  return `${board.board.map((piece) => piece ?? ".").join("")}:${board.turn}:${castling}:${board.enPassant ?? "-"}`;
}

function rules(state: SessionState): Set<VariantId> {
  const active = new Set([state.variant, ...state.modifiers]);
  const decree = state.mode === "crown-run" ? ROYAL_DECREES.find(({ id }) => id === state.modeState.decree) : null;
  if (decree?.rule) active.add(decree.rule);
  return active;
}

function attacked(board: BoardState, square: number, by: Color): boolean {
  for (let from = 0; from < 64; from++) {
    const piece = board.board[from];
    if (!piece || colorOf(piece) !== by) continue;
    const r = row(from), c = col(from), targetR = row(square), targetC = col(square);
    switch (typeOf(piece)) {
      case "p": {
        const direction = by === "w" ? -1 : 1;
        if (targetR === r + direction && Math.abs(targetC - c) === 1) return true;
        break;
      }
      case "n": if (KNIGHT.some(([dr, dc]) => r + dr === targetR && c + dc === targetC)) return true; break;
      case "k": if (Math.max(Math.abs(targetR - r), Math.abs(targetC - c)) === 1) return true; break;
      case "b": if (rayAttacks(board.board, r, c, targetR, targetC, BISHOP)) return true; break;
      case "r": if (rayAttacks(board.board, r, c, targetR, targetC, ROOK)) return true; break;
      case "q": if (rayAttacks(board.board, r, c, targetR, targetC, [...BISHOP, ...ROOK])) return true; break;
    }
  }
  return false;
}

function rayAttacks(board: Array<string | null>, r: number, c: number, tr: number, tc: number, directions: readonly (readonly [number, number])[]): boolean {
  for (const [dr, dc] of directions) {
    let nr = r + dr, nc = c + dc;
    while (inside(nr, nc)) {
      const square = nr * 8 + nc;
      if (nr === tr && nc === tc) return true;
      if (board[square]) break;
      nr += dr; nc += dc;
    }
  }
  return false;
}

function kingSquare(board: BoardState, color: Color): number { return board.board.indexOf(color === "w" ? "K" : "k"); }
function inCheck(board: BoardState, color: Color): boolean { const square = kingSquare(board, color); return square >= 0 && attacked(board, square, opposite(color)); }

function pushStep(board: BoardState, moves: Move[], from: number, r: number, c: number, nonRoyal=false): void {
  if (!inside(r, c)) return;
  const piece = board.board[from]!, target = board.board[r * 8 + c];
  if (!target || (colorOf(target) !== colorOf(piece) && typeOf(target) !== "x" && (nonRoyal || typeOf(target) !== "k"))) moves.push({ from, to: r * 8 + c, piece, captured: target ?? undefined });
}

function pushRays(board: BoardState, moves: Move[], from: number, directions: readonly (readonly [number, number])[], nonRoyal=false): void {
  const piece = board.board[from]!, color = colorOf(piece), r = row(from), c = col(from);
  for (const [dr, dc] of directions) {
    let nr = r + dr, nc = c + dc;
    while (inside(nr, nc)) {
      const to = nr * 8 + nc, target = board.board[to];
      if (!target) moves.push({ from, to, piece });
      else { if (colorOf(target) !== color && typeOf(target) !== "x" && (nonRoyal || typeOf(target) !== "k")) moves.push({ from, to, piece, captured: target }); break; }
      nr += dr; nc += dc;
    }
  }
}

function pushJumpRays(state:SessionState,moves:Move[],from:number,directions:readonly (readonly [number,number])[],power:"bunnyBishop"|"ghostQueen"):void{
  const board=state.board,piece=board.board[from]!,color=colorOf(piece),r=row(from),c=col(from);
  for(const [dr,dc] of directions){let jumped=false,nr=r+dr,nc=c+dc;while(inside(nr,nc)){const to=nr*8+nc,target=board.board[to];if(!jumped){if(target)jumped=true;}else if(!target)moves.push({from,to,piece,[power]:true});else{if(colorOf(target)!==color&&typeOf(target)!=="k")moves.push({from,to,piece,captured:target,[power]:true});break;}nr+=dr;nc+=dc;}}
}

function pushWolfgang(state:SessionState,moves:Move[],from:number):void{
  const board=state.board,piece=board.board[from]!,color=colorOf(piece),r=row(from),c=col(from);for(const [dr,dc] of KING){const nr=r+dr,nc=c+dc;if(!inside(nr,nc))continue;const to=nr*8+nc,target=board.board[to];if(target&&colorOf(target)!==color&&typeOf(target)!=="k")moves.push({from,to,piece,captured:target,wolfgang:true});}
}

function pushHeavyRook(state:SessionState,moves:Move[],from:number):void{
  if(!hasClassicJoker(state,state.board.turn,"heavy_rook"))return;const board=state.board,piece=board.board[from]!,color=board.turn;for(const [dr,dc] of ROOK){let nr=row(from)+dr,nc=col(from)+dc;while(inside(nr,nc)){const to=nr*8+nc,target=board.board[to];if(!target){nr+=dr;nc+=dc;continue;}const pushR=nr+dr,pushC=nc+dc;if(colorOf(target)!==color&&typeOf(target)!=="k"&&inside(pushR,pushC)&&!board.board[pushR*8+pushC])moves.push({from,to,piece,heavyPush:true,pushTo:pushR*8+pushC});break;}}
}

function pushWanda(state:SessionState,moves:Move[],from:number):void{
  const board=state.board,piece=board.board[from]!,color=board.turn;if(typeOf(piece)!=="k"||Number(state.modeState.effects?.wanda?.[color]??0)<=Number(state.modeState.ply??0))return;for(const [dr,dc] of [...BISHOP,...ROOK]){let nr=row(from)+dr,nc=col(from)+dc;while(inside(nr,nc)){const to=nr*8+nc;if(board.board[to]||classicTokenAt(state,to))break;moves.push({from,to,piece,wanda:true});nr+=dr;nc+=dc;}}
}

function pushCheckers(board: BoardState, moves: Move[], from: number): void {
  const piece = board.board[from]!, color = colorOf(piece)!, r = row(from), c = col(from), kind = typeOf(piece);
  const dirs = kind === "c" ? BISHOP : color === "w" ? ([[-1,-1],[-1,1]] as const) : ([[1,-1],[1,1]] as const);
  const crownRank = color === "w" ? 0 : 7, crowned = color === "w" ? "C" : "c";
  for (const [dr, dc] of dirs) {
    const r1 = r + dr, c1 = c + dc;
    if (!inside(r1, c1)) continue;
    const sq1 = r1 * 8 + c1, mid = board.board[sq1];
    if (!mid) {
      moves.push({ from, to: sq1, piece, promotion: kind === "m" && r1 === crownRank ? crowned : undefined });
      continue;
    }
    if (colorOf(mid) === color || typeOf(mid) === "x") continue;
    const r2 = r + dr * 2, c2 = c + dc * 2;
    if (!inside(r2, c2)) continue;
    const landing = r2 * 8 + c2;
    if (board.board[landing]) continue;
    moves.push({ from, to: landing, piece, captured: mid, capturedSquare: sq1, promotion: kind === "m" && r2 === crownRank ? crowned : undefined });
  }
}

function castleMoves(board: BoardState, moves: Move[], from: number, color: Color): void {
  if (inCheck(board, color)) return;
  const rank = color === "w" ? 7 : 0;
  const kingTarget = rank * 8 + 6, queenTarget = rank * 8 + 2;
  const source = board.castleSource;
  const choices = color === "w"
    ? [{ enabled: board.castling.wk, side: "king" as const, rook: source.wKingRook, rookTo: rank * 8 + 5, kingTo: kingTarget }, { enabled: board.castling.wq, side: "queen" as const, rook: source.wQueenRook, rookTo: rank * 8 + 3, kingTo: queenTarget }]
    : [{ enabled: board.castling.bk, side: "king" as const, rook: source.bKingRook, rookTo: rank * 8 + 5, kingTo: kingTarget }, { enabled: board.castling.bq, side: "queen" as const, rook: source.bQueenRook, rookTo: rank * 8 + 3, kingTo: queenTarget }];
  for (const choice of choices) {
    if (!choice.enabled || typeOf(board.board[choice.rook] ?? "x") !== "r") continue;
    const required = new Set<number>();
    const stepK = choice.kingTo === from ? 0 : choice.kingTo > from ? 1 : -1;
    if(stepK)for (let square = from + stepK; square !== choice.kingTo + stepK; square += stepK) required.add(square);
    const stepR = choice.rookTo === choice.rook ? 0 : choice.rookTo > choice.rook ? 1 : -1;
    if(stepR)for (let square = choice.rook + stepR; square !== choice.rookTo + stepR; square += stepR) required.add(square);
    required.delete(from); required.delete(choice.rook);
    if ([...required].some((square) => board.board[square])) continue;
    const kingPath: number[] = [];
    for (let square = from; ; square += stepK) { kingPath.push(square); if (square === choice.kingTo) break; }
    if (kingPath.some((square) => attacked(board, square, opposite(color)))) continue;
    moves.push({ from, to: choice.kingTo, piece: board.board[from]!, castle: choice.side, rookFrom: choice.rook, rookTo: choice.rookTo });
  }
}

function pseudoMoves(state: SessionState): Move[] {
  const board = state.board, result: Move[] = [], activeRules = rules(state), nonRoyal = activeRules.has("antichess") || activeRules.has("superchess") || activeRules.has("checkers_vs_chess");
  if (activeRules.has("crazyhouse") || hasClassicJoker(state,board.turn,"crazyhouse")) {
    for (const piece of PIECES) {
      if (!board.reserves[board.turn][piece]) continue;
      for (let to = 0; to < 64; to++) {
        if (board.board[to] || (piece === "p" && (row(to) === 0 || row(to) === 7))) continue;
        result.push({ from: -1, to, piece: board.turn === "w" ? piece.toUpperCase() : piece, dropPiece: piece });
      }
    }
  }
  for (let from = 0; from < 64; from++) {
    const piece = board.board[from];
    if (!piece || colorOf(piece) !== board.turn) continue;
    const r = row(from), c = col(from), color = board.turn;
    switch (typeOf(piece)) {
      case "m":
      case "c":
        pushCheckers(board, result, from);
        break;
      case "p": {
        const direction = color === "w" ? -1 : 1, start = color === "w" ? 6 : 1, promotion = color === "w" ? 0 : 7;
        const oneR = r + direction;
        if (inside(oneR, c) && !board.board[oneR * 8 + c]) {
          const to = oneR * 8 + c;
          if (oneR === promotion) for (const promote of ["q","r","b","n"]) result.push({ from, to, piece, promotion: color === "w" ? promote.toUpperCase() : promote });
          else result.push({ from, to, piece });
          const twoR = r + direction * 2;
          if (r === start && !board.board[twoR * 8 + c]) result.push({ from, to: twoR * 8 + c, piece });
        }
        for (const dc of [-1, 1]) {
          const nr = r + direction, nc = c + dc;
          if (!inside(nr, nc)) continue;
          const to = nr * 8 + nc, target = board.board[to];
          if (target && colorOf(target) === opposite(color) && typeOf(target) !== "x" && (nonRoyal || typeOf(target) !== "k")) {
            if (nr === promotion) for (const promote of ["q","r","b","n"]) result.push({ from, to, piece, captured: target, promotion: color === "w" ? promote.toUpperCase() : promote });
            else result.push({ from, to, piece, captured: target });
          } else if (board.enPassant === to) {
            const capturedSquare = to - direction * 8;
            result.push({ from, to, piece, captured: board.board[capturedSquare] ?? undefined, capturedSquare, enPassant: true });
          }
        }
        break;
      }
      case "n": for (const [dr, dc] of KNIGHT) pushStep(board, result, from, r + dr, c + dc,nonRoyal); break;
      case "b": pushRays(board, result, from, BISHOP,nonRoyal);if(hasClassicJoker(state,color,"bunny_bishop"))pushJumpRays(state,result,from,BISHOP,"bunnyBishop");break;
      case "r": pushRays(board, result, from, ROOK,nonRoyal);pushHeavyRook(state,result,from);break;
      case "q": pushRays(board, result, from, [...BISHOP, ...ROOK],nonRoyal);if(hasClassicJoker(state,color,"ghost_queen"))pushJumpRays(state,result,from,[...BISHOP,...ROOK],"ghostQueen");break;
      case "k": {
        for (const [dr, dc] of KING) pushStep(board, result, from, r + dr, c + dc,nonRoyal);
        if(state.mode==="joker-classic")pushWanda(state,result,from);
        if (!activeRules.has("antichess") && !activeRules.has("superchess") && !activeRules.has("checkers_vs_chess")) castleMoves(board, result, from, color);
        break;
      }
    }
    if(hasClassicJoker(state,color,"wolfgang"))pushWolfgang(state,result,from);
  }
  if(state.mode==="joker-classic")addClassicTokenMoves(state,result);
  return result;
}

function classicTokenAt(state:SessionState,square:number):Move["capturedToken"]{
  const effects=state.modeState.effects;return effects.webs.some((entry:any)=>entry.square===square)?"web":effects.tentacles.some((entry:any)=>entry.square===square)?"tentacle":effects.catapults.some((entry:any)=>entry.square===square)?"catapult":undefined;
}

function addClassicTokenMoves(state:SessionState,moves:Move[]):void{
  for(const move of moves)if(move.from>=0&&!move.captured&&typeOf(move.piece)!=="p"&&!state.board.board[move.to])move.capturedToken=classicTokenAt(state,move.to);
  const color=state.board.turn,direction=color==="w"?-1:1;for(let from=0;from<64;from++){const piece=state.board.board[from];if(!piece||colorOf(piece)!==color||typeOf(piece)!=="p")continue;for(const dc of [-1,1]){const nr=row(from)+direction,nc=col(from)+dc;if(!inside(nr,nc))continue;const to=nr*8+nc,token=classicTokenAt(state,to);if(token&&!state.board.board[to])moves.push({from,to,piece,capturedToken:token});}}
}

function adjacent(center: number): number[] {
  const squares: number[] = [], r = row(center), c = col(center);
  for (const [dr, dc] of KING) if (inside(r + dr, c + dc)) squares.push((r + dr) * 8 + c + dc);
  return squares;
}

function executeMove(state: SessionState, move: Move, events: SemanticEvent[] = []): void {
  const board = state.board, mover = board.turn, activeRules = rules(state);
  const capturedSquare = move.capturedSquare ?? move.to;
  const pushed=move.heavyPush?board.board[move.to]:null,captured = move.heavyPush?null:board.board[capturedSquare];
  if (move.dropPiece) {
    board.reserves[mover][move.dropPiece]--;
    board.board[move.to] = move.piece;
    events.push({ type: "drop", at: squareOf(move.to), piece: move.piece });
  } else {
    const castleRook=move.castle&&move.rookFrom!==undefined?board.board[move.rookFrom]:null;
    board.board[move.from] = null;
    if(move.castle&&move.rookFrom!==undefined)board.board[move.rookFrom]=null;
    if (move.enPassant || (move.capturedSquare !== undefined && move.capturedSquare !== move.to)) board.board[capturedSquare] = null;
    if(move.heavyPush&&move.pushTo!==undefined)board.board[move.pushTo]=pushed;
    board.board[move.to] = move.promotion ?? move.piece;
    events.push({ type: "move", from: squareOf(move.from), to: squareOf(move.to), piece: move.piece });
    if(move.heavyPush&&move.pushTo!==undefined&&pushed)events.push({type:"push",from:squareOf(move.to),to:squareOf(move.pushTo),piece:pushed});
    if (captured) events.push({ type: "capture", at: squareOf(capturedSquare), piece: captured });
    if (move.promotion) events.push({ type: "promotion", at: squareOf(move.to), piece: move.promotion });
    if (move.castle && move.rookFrom !== undefined && move.rookTo !== undefined) {
      board.board[move.rookTo] = castleRook;
      events.push({ type: "castle", color: mover, side: move.castle });
    }
    if(move.capturedToken&&state.mode==="joker-classic"){const list=state.modeState.effects[move.capturedToken==="web"?"webs":move.capturedToken==="tentacle"?"tentacles":"catapults"],index=list.findIndex((entry:any)=>entry.square===move.to);if(index>=0)list.splice(index,1);}
  }
  if ((activeRules.has("crazyhouse") || hasClassicJoker(state,mover,"crazyhouse")) && captured) {
    const rawType = typeOf(captured);
    if (rawType !== "x") {
      const reserveType: Exclude<PieceType, "k"> = rawType === "k" || rawType === "c" ? "q" : rawType === "m" ? "p" : rawType;
      board.reserves[mover][reserveType]++;
    }
  }
  if ((activeRules.has("atomic") || hasClassicJoker(state,mover,"atomic")) && captured) {
    const blast = [capturedSquare, ...adjacent(capturedSquare)];
    for (const square of blast) {
      const piece = board.board[square];
      if (piece && (square === capturedSquare || typeOf(piece) !== "p")) board.board[square] = null;
    }
    events.push({ type: "explosion", squares: blast.map(squareOf) });
  }
  if (activeRules.has("petrified") && captured) {
    const stoneSquare = move.enPassant && move.capturedSquare !== undefined ? move.capturedSquare : move.to;
    if (stoneSquare !== move.to) board.board[move.to] = move.promotion ?? move.piece;
    board.board[stoneSquare] = mover === "w" ? "X" : "x";
  }
  if(move.ghostQueen){const index=state.modeState.jokers[mover].indexOf("ghost_queen");if(index>=0)state.modeState.jokers[mover].splice(index,1);}

  const source = board.castleSource;
  if (move.from === source.wKing) board.castling.wk = board.castling.wq = false;
  if (move.from === source.bKing) board.castling.bk = board.castling.bq = false;
  if (move.from === source.wKingRook || move.to === source.wKingRook) board.castling.wk = false;
  if (move.from === source.wQueenRook || move.to === source.wQueenRook) board.castling.wq = false;
  if (move.from === source.bKingRook || move.to === source.bKingRook) board.castling.bk = false;
  if (move.from === source.bQueenRook || move.to === source.bQueenRook) board.castling.bq = false;
  board.enPassant = !move.dropPiece && typeOf(move.piece) === "p" && Math.abs(move.to - move.from) === 16 ? (move.from + move.to) / 2 : null;
  board.halfmove = ["p","m","c"].includes(typeOf(move.piece)) || captured || move.capturedToken ? 0 : board.halfmove + 1;
  if (mover === "b") board.fullmove++;
  board.turn = opposite(mover);
  if (!activeRules.has("checkers_vs_chess") && inCheck(board, board.turn)) {
    board.checksGiven[mover]++;
    events.push({ type: "check", color: board.turn, count: board.checksGiven[mover] });
  }
  const key = boardKey(board); board.repetition[key] = (board.repetition[key] ?? 0) + 1;
}

function classicActiveMoves(state:SessionState):Move[]|null{
  const active=state.mode==="joker-classic"?state.modeState.effects?.activeMode:null,color=state.board.turn;if(!active||active.color!==color||!["woodie","wortox"].includes(active.id))return null;
  const candidates:Move[]=[],promotion=color==="w"?0:7,allowed=(move:Move,wortox=false)=>{const copy=clone(state),mover=copy.board.turn;executeMove(copy,move);if(inCheck(copy.board,mover))return false;if(!wortox)return true;if(inCheck(copy.board,copy.board.turn))return false;const events:SemanticEvent[]=[];finishState(copy,events);if(events.some((event)=>event.type==="game-over"&&/checkmate/i.test(event.result)))return false;let valuable=0;for(let square=0;square<64;square++){const piece=copy.board.board[square];if(piece&&colorOf(piece)!==color&&["q","r","k"].includes(typeOf(piece))&&attacked(copy.board,square,color))valuable++;}return valuable<2;};
  for(let from=0;from<64;from++){const piece=state.board.board[from];if(!piece||colorOf(piece)!==color)continue;if(active.id==="woodie"){if(typeOf(piece)!=="p")continue;for(const [dr,dc] of ROOK){let nr=row(from)+dr,nc=col(from)+dc;while(inside(nr,nc)){if(nr===promotion)break;const to=nr*8+nc,target=state.board.board[to];if(!target){const move={from,to,piece,woodie:true};if(allowed(move))candidates.push(move);}else{if(colorOf(target)!==color&&typeOf(target)!=="k"&&typeOf(target)!=="x"){const move={from,to,piece,captured:target,woodie:true};if(allowed(move))candidates.push(move);}break;}nr+=dr;nc+=dc;}}}else for(let to=0;to<64;to++){if(to===from||state.board.board[to]||classicTokenAt(state,to)||(typeOf(piece)==="p"&&(row(to)===0||row(to)===7)))continue;const move={from,to,piece,teleport:true};if(allowed(move,true))candidates.push(move);}}
  return candidates;
}

function legalMoves(state: SessionState): Move[] {
  const activeRules = rules(state), protectedSquares=new Set<number>(state.mode==="joker-classic"?[...(state.modeState.effects?.protected??[]).filter((entry:any)=>entry.color!==state.board.turn).map((entry:any)=>entry.square),...(state.modeState.effects?.flowers??[]).filter((entry:any)=>state.board.board[entry.square]).map((entry:any)=>entry.square)]:[]);let pseudo = (classicActiveMoves(state)??pseudoMoves(state)).filter((move)=>!move.captured||!protectedSquares.has(move.capturedSquare??move.to));
  const wx=state.mode==="joker-classic"?state.modeState.effects?.wx78:null;if(wx?.active&&wx.color===state.board.turn)pseudo=pseudo.filter((move)=>{const copy=clone(state);executeMove(copy,move);if(inCheck(copy.board,copy.board.turn))return false;const events:SemanticEvent[]=[];finishState(copy,events);return!events.some((event)=>event.type==="game-over"&&/checkmate/i.test(event.result));});
  if (activeRules.has("antichess")) {
    const captures = pseudo.filter((move) => move.captured);
    return captures.length ? captures : pseudo;
  }
  if (activeRules.has("checkers_vs_chess")) {
    if (state.board.turn === "b") {
      const captures = pseudo.filter((move) => move.captured && ["m","c"].includes(typeOf(move.piece)));
      if (captures.length) return captures;
    }
    return pseudo;
  }
  if (activeRules.has("superchess")) return pseudo;
  return pseudo.filter((move) => {
    const copy = clone(state); const mover = copy.board.turn;
    executeMove(copy, move);
    return kingSquare(copy.board,mover)>=0&&!inCheck(copy.board, mover);
  });
}

function finishState(state: SessionState, events: SemanticEvent[]): void {
  const activeRules = rules(state), board = state.board, mover = opposite(board.turn);
  const finish = (result: string, winner: Color | null) => {
    state.status = "complete"; state.result = result; state.winner = winner;
    events.push({ type: "game-over", result, winner });
  };
  if (activeRules.has("atomic") || state.mode === "joker-classic") {
    if (kingSquare(board, "w") < 0) return finish("Black wins by atomic king explosion.", "b");
    if (kingSquare(board, "b") < 0) return finish("White wins by atomic king explosion.", "w");
  }
  if (activeRules.has("king_of_the_hill") && [27,28,35,36].includes(kingSquare(board, mover))) return finish(`${mover === "w" ? "White" : "Black"} claims the hill.`, mover);
  if ((activeRules.has("three_check") && board.checksGiven[mover] >= 3) || (hasClassicJoker(state,mover,"three_check")&&Number(state.modeState.checkStreak?.[mover]??0)>=3)) return finish(`${mover === "w" ? "White" : "Black"} wins by three checks.`, mover);
  if (activeRules.has("checkers_vs_chess")) {
    const whitePieces = board.board.filter((piece) => piece && colorOf(piece) === "w");
    const blackPieces = board.board.filter((piece) => piece && colorOf(piece) === "b");
    if (kingSquare(board, "w") < 0 || !whitePieces.length) return finish("Black wins Checkers vs Chess.", "b");
    if (!blackPieces.length) return finish("White wins Checkers vs Chess.", "w");
    if (!legalMoves(state).length) return finish(`${mover === "w" ? "White" : "Black"} wins Checkers vs Chess.`, mover);
    if (board.halfmove >= 100) return finish("Draw by the fifty-move rule.", null);
    if (Object.values(board.repetition).some((count) => count >= 3)) return finish("Draw by repetition.", null);
    return;
  }
  if (activeRules.has("superchess")) {
    const enemies = board.board.filter((piece) => piece && colorOf(piece) === board.turn);
    if (!enemies.length) return finish(`${mover === "w" ? "White" : "Black"} captured every enemy piece.`, mover);
    if (!legalMoves(state).length) return finish("Draw — no legal moves.", null);
    return;
  }
  const available = legalMoves(state);
  if (activeRules.has("antichess")) {
    const own = board.board.filter((piece) => piece && colorOf(piece) === board.turn);
    if (!own.length || !available.length) return finish(`${board.turn === "w" ? "White" : "Black"} wins Antichess.`, board.turn);
    return;
  }
  if (!available.length) return inCheck(board, board.turn)
    ? finish(`${mover === "w" ? "White" : "Black"} wins by checkmate.`, mover)
    : finish("Draw by stalemate.", null);
  if (board.halfmove >= 100) return finish("Draw by the fifty-move rule.", null);
  if (Object.values(board.repetition).some((count) => count >= 3)) return finish("Draw by repetition.", null);
}

function defaultModeState(mode: ModeId, rng: SeededRng, options: Record<string, unknown> = {}, now = Date.now()): Record<string, any> {
  if (mode === "joker-classic") {
    const draw = () => drawClassicPiece(rng);
    return { hands: { w: Array.from({ length: 5 }, draw), b: Array.from({ length: 5 }, draw) }, jokers: { w: [], b: [] }, luck: { w: [], b: [] }, pendingRewards:{w:null,b:null},openingFree:{w:0,b:0},checklistStacks:{w:0,b:0},checkStreak:{w:0,b:0},oddsBonus:{w:0,b:0},lastPlayed:{w:null,b:null},ply:0,effects:{protected:[],webs:[],flowers:[],tentacles:[],catapults:[],ghosted:[],activeMode:null,wx78:null,maxwell:null,wanda:{w:0,b:0}} };
  }
  if (mode === "crown-run") return { house: options.house ?? "iron", court: 1, encounter: 1, phase: "battle", favor: 0, crowns: 0, tactics: [], relics: [], rewardOffers: [], shopOffers: [], decree: null, seed: rng.state };
  if (mode === "regicide-eternal") {const doctrine=["aggressive","positional","chaotic"].includes(String(options.doctrine))?options.doctrine:"positional";return { doctrine,season:1,seasonMatch:1,phase:"match",souls:0,crowns:0,upgrades:{library:0,treasury:0,hourglass:0,parallel:0},reliquary:{armory:0,tactics:0,pawnBonus:0,queenBonus:0,prestige:0},bloodLedger:{p:0,n:0,b:0,r:0,q:0,k:0},milestones:{longestSiege:0,quickestSlaughter:null,firstToFall:{},currentMoves:0,matchFirstCapture:false},courtElo:{w:1200,b:1200},balatroHints:0,seasonRecord:{wins:0,draws:0,losses:0,league:0,rival:0,throne:0},careerRecord:{wins:0,draws:0,losses:0},parallelSummary:{completed:0,wins:0,draws:0,losses:0,lastResult:null,lastMoves:0},decreeOffers:[],selectedDecree:null,lastDecree:null,unlocks:[],ascensions:0,lastOfflineClaim:now,offlineAward:0 };}
  return {};
}

function createState(spec: SessionSpec, now = Date.now()): SessionState {
  const seed = (spec.seed ?? Date.now()) >>> 0, rng = new SeededRng(seed), variant = spec.variant ?? "standard";
  if(spec.clock&&(!(spec.clock.initialMs===null||Number.isInteger(spec.clock.initialMs)&&spec.clock.initialMs>0&&spec.clock.initialMs<=86_400_000)||!Number.isInteger(spec.clock.incrementMs)||spec.clock.incrementMs<0||spec.clock.incrementMs>3_600_000))throw new Error("Invalid clock");
  const allowed = VARIANT_MODIFIERS[variant] ?? [];
  const modifiers = [...new Set(spec.modifiers ?? [])];
  if (!(variant in VARIANT_MODIFIERS)||modifiers.some((modifier) => !allowed.includes(modifier))) throw new Error(`Invalid modifier for ${variant}`);
  const setupVariant=modifiers.includes("chess960")?"chess960":variant;
  const board = spec.initialFen ? boardFromFen(spec.initialFen) : spec.mode === "crown-run" ? boardFromFen(CROWN_FENS[0]) : initialBoard(setupVariant, rng); board.repetition[boardKey(board)] = 1;
  const multi=["four_player_teams","four_player_ffa","chaturaji"].includes(variant)?createFourPlayer(variant as FourVariant):undefined;
  const bughouse=variant==="bughouse"?{boards:[board,initialBoard("standard",rng)] as [BoardState,BoardState]}:undefined;
  if(bughouse)bughouse.boards[1].repetition[boardKey(bughouse.boards[1])]=1;
  const modeState=defaultModeState(spec.mode,rng,spec.modeOptions,now);
  if(spec.mode==="regicide-eternal"&&!spec.initialFen){const idle=modeState as any;Object.assign(board,boardFromFen(idleOpening(idle.doctrine as IdleDoctrine,seed,idle.season,idle.upgrades.library)));}
  const seats=spec.seats??(multi?["blue","green","red","yellow"]:bughouse?["white","black","red","blue"]:["white","black"]),initial=spec.clock?.initialMs??null,clocks:Partial<Record<PlayerActor,number|null>>={};
  for(const actor of seats)if(playerActor(actor))clocks[actor]=initial;
  return {
    mode: spec.mode, variant, modifiers, rulesetVersion: 2, seed, rngState: rng.state, sequence: 0, commandIds: [], board,
    status: "active", result: null, winner: null, seats,
    clocks, incrementMs: spec.clock?.incrementMs ?? 0,
    modeState,multi,bughouse,
  };
}

function sanitizeModeState(state: SessionState, viewer: ViewerId): Record<string, unknown> {
  const modeState = clone(state.modeState);
  if (state.mode === "joker-classic") {
    const color = actorColor(viewer as ActorId);
    if (color) {
      const enemy=opposite(color);modeState.hands[enemy] = { count: modeState.hands[enemy].length };
      if(modeState.jokers[enemy].includes("occult_joker"))modeState.jokers[enemy]=[...modeState.jokers[enemy].slice(0,-2),...modeState.jokers[enemy].slice(-2).map(()=>"hidden")];
      modeState.pendingRewards[enemy]=null;
    } else {modeState.hands = { w: { count: modeState.hands.w.length }, b: { count: modeState.hands.b.length } };modeState.pendingRewards={w:null,b:null};}
  }
  return modeState;
}

function visibleBoard(state: SessionState, viewer: ViewerId): Array<string | null> {
  if (!rules(state).has("fog_of_war")) return [...state.board.board];
  const color = actorColor(viewer as ActorId);
  if (!color) return new Array(64).fill(null);
  const visible = new Set<number>();
  for (let square = 0; square < 64; square++) {
    const piece = state.board.board[square];
    if (piece && colorOf(piece) === color) {
      visible.add(square);
      for (const [dr, dc] of KING) if (inside(row(square) + dr, col(square) + dc)) visible.add((row(square) + dr) * 8 + col(square) + dc);
    }
  }
  for (const move of pseudoMoves({ ...state, board: { ...state.board, turn: color } })) visible.add(move.to);
  return state.board.board.map((piece, square) => visible.has(square) ? piece : null);
}

class Session implements GameSession {
  constructor(private state: SessionState) {}

  view(viewer: ViewerId): SessionView {
    if(this.state.multi){
      const multi=this.state.multi,turn=FOUR_COLORS[multi.turnIndex],side=actorFourColor(viewer as ActorId),moves=this.state.status==="active"&&side===turn?fourLegalMoves(multi):[];
      return{mode:this.state.mode,variant:this.state.variant,modifiers:[],sequence:this.state.sequence,board:[...multi.board],boardSize:FOUR_SIZE,blockedSquares:Array.from({length:FOUR_SIZE*FOUR_SIZE},(_,index)=>index).filter((index)=>fourVoid(Math.floor(index/FOUR_SIZE),index%FOUR_SIZE)),turn,status:this.state.status,result:this.state.result,winner:null,legalMoves:moves.map((move)=>({from:fourSquare(move.from),to:fourSquare(move.to),promotion:move.promotion?.[1].toLowerCase()})),checksGiven:{...this.state.board.checksGiven},reserves:clone(this.state.board.reserves),clocks:{...this.state.clocks},modeState:{...clone(this.state.modeState),eliminated:[...multi.eliminated]}};
    }
    if(this.state.bughouse){
      const seat=bughouseSeat(viewer as ActorId)??{board:0 as const,color:this.state.bughouse.boards[0].turn},board=this.state.bughouse.boards[seat.board],temp={...this.state,board,variant:"crazyhouse" as const,modifiers:[],bughouse:undefined};
      const moves=this.state.status==="active"&&seat.color===board.turn?legalMoves(temp):[];
      return{mode:this.state.mode,variant:this.state.variant,modifiers:[],sequence:this.state.sequence,board:[...board.board],boardSize:8,blockedSquares:[],turn:board.turn,status:this.state.status,result:this.state.result,winner:this.state.winner,legalMoves:moves.map((move)=>move.dropPiece?{to:squareOf(move.to),drop:move.dropPiece}:{from:squareOf(move.from),to:squareOf(move.to),promotion:move.promotion?.toLowerCase()}),checksGiven:{...board.checksGiven},reserves:clone(board.reserves),clocks:{...this.state.clocks},modeState:{board:seat.board===0?"A":"B",otherBoard:[...this.state.bughouse.boards[seat.board===0?1:0].board]}};
    }
    const color = actorColor(viewer as ActorId);
    const moves = stateLegalForViewer(this.state, color);
    return {
      mode: this.state.mode, variant: this.state.variant, modifiers: [...this.state.modifiers], sequence: this.state.sequence,
      board: visibleBoard(this.state, viewer), boardSize:8,blockedSquares:[],turn: this.state.board.turn, status: this.state.status, result: this.state.result, winner: this.state.winner,
      legalMoves: moves.map((move) => move.dropPiece ? { to: squareOf(move.to), drop: move.dropPiece } : { from: squareOf(move.from), to: squareOf(move.to), promotion: move.promotion && move.promotion.toLowerCase() !== "c" ? move.promotion.toLowerCase() : undefined, special:move.heavyPush?"push" as const:undefined }),
      checksGiven: { ...this.state.board.checksGiven }, reserves: clone(this.state.board.reserves), clocks: { ...this.state.clocks },
      modeState: sanitizeModeState(this.state, viewer),
    };
  }

  submit(actor: ActorId, commandId: string, expectedSequence: number, command: GameCommand): StepResult {
    const reject = (error: StepResult["error"]): StepResult => ({ accepted: false, sequence: this.state.sequence, stateHash: stableHash(this.state), error, events: [] });
    if (expectedSequence !== this.state.sequence) return reject("stale-sequence");
    if (this.state.commandIds.includes(commandId)) return reject("duplicate-command");
    if(command.type==="clock-tick")return this.submitClock(actor,commandId,command);
    if(command.type==="surrender")return this.submitSurrender(actor,commandId);
    if(this.state.multi)return this.submitFour(actor,commandId,command);
    if(this.state.bughouse)return this.submitBughouse(actor,commandId,command);
    const color = actorColor(actor);
    if(command.type==="classic-reward"||command.type==="classic-joker"||command.type==="classic-reorder"||command.type==="classic-discard-joker")return this.submitClassic(actor,commandId,command);
    if(command.type==="classic-possession")return this.submitClassicPossession(actor,commandId,command);
    if (command.type === "idle-upgrade" || command.type === "idle-ascend" || command.type === "idle-next-match" || command.type==="idle-parallel"||command.type==="idle-decree"||command.type==="idle-use-hint") return this.submitIdle(actor, commandId, command);
    if (command.type === "crown-reward" || command.type === "crown-purchase" || command.type === "crown-continue" || command.type === "crown-tactic") return this.submitCrown(actor, commandId, command);
    if(this.state.mode==="joker-classic"&&(this.state.modeState.pendingRewards.w||this.state.modeState.pendingRewards.b))return reject("illegal-command");
    if (this.state.status === "complete") return reject("game-over");
    if (!color || color !== this.state.board.turn) return reject("wrong-seat");
    const candidates = legalMoves(this.state);
    const move = command.type === "move"
      ? candidates.find((candidate) => !candidate.dropPiece && candidate.from === indexOf(command.from) && candidate.to === indexOf(command.to) && (!candidate.promotion || candidate.promotion.toLowerCase() === "c" || candidate.promotion.toLowerCase() === (command.promotion ?? "q"))&&Boolean(candidate.heavyPush)===(command.special==="push"))
      : candidates.find((candidate) => candidate.dropPiece === command.piece && candidate.to === indexOf(command.to));
    if (!move) return reject("illegal-command");
    if (!this.consumeClassicCard(color, move)) return reject("illegal-command");
    const events: SemanticEvent[] = [];
    executeMove(this.state, move, events);
    this.incrementClock(actor);
    this.afterModeMove(color, move, events);
    finishState(this.state, events);
    this.afterGameFinished(events);
    this.accept(commandId);
    return { accepted: true, sequence: this.state.sequence, stateHash: stableHash(this.state), events };
  }

  private submitFour(actor:ActorId,commandId:string,command:GameCommand):StepResult{
    const reject=(error:StepResult["error"]):StepResult=>({accepted:false,sequence:this.state.sequence,stateHash:stableHash(this.state),error,events:[]}),multi=this.state.multi!;
    if(this.state.status==="complete")return reject("game-over");const side=actorFourColor(actor),turn=FOUR_COLORS[multi.turnIndex];if(!side||side!==turn)return reject("wrong-seat");if(command.type!=="move")return reject("illegal-command");
    const move=fourLegalMoves(multi).find((candidate)=>candidate.from===fourIndex(command.from)&&candidate.to===fourIndex(command.to)&&(!candidate.promotion||candidate.promotion[1].toLowerCase()===(command.promotion??"q")));if(!move)return reject("illegal-command");
    const events:SemanticEvent[]=[{type:"move",from:command.from,to:command.to,piece:move.piece}];if(move.captured)events.push({type:"capture",at:command.to,piece:move.captured});if(move.promotion)events.push({type:"promotion",at:command.to,piece:move.promotion});applyFourMove(multi,move);this.incrementClock(actor);
    if(multi.result){this.state.status="complete";this.state.result=multi.result;events.push({type:"game-over",result:multi.result,winner:null});}this.accept(commandId);return{accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events};
  }

  private submitClock(actor:ActorId,commandId:string,command:ClockTickCommand):StepResult{
    const reject=(error:StepResult["error"]):StepResult=>({accepted:false,sequence:this.state.sequence,stateHash:stableHash(this.state),error,events:[]});
    if(actor!=="system")return reject("wrong-seat");if(this.state.status==="complete")return reject("game-over");if(!Number.isInteger(command.elapsedMs)||command.elapsedMs<1||command.elapsedMs>86_400_000)return reject("illegal-command");
    const ticking=clockActors(this.state).filter((seat)=>this.state.clocks[seat]!==null&&this.state.clocks[seat]!==undefined);if(!ticking.length)return reject("illegal-command");
    const events:SemanticEvent[]=[],expired:PlayerActor[]=[];for(const seat of ticking){const remaining=Math.max(0,this.state.clocks[seat]!-command.elapsedMs);this.state.clocks[seat]=remaining;events.push({type:"clock",actor:seat,remainingMs:remaining});if(remaining===0)expired.push(seat);}
    if(expired.length)this.finishTimeout(expired,events);this.accept(commandId);return{accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events};
  }

  private incrementClock(actor:ActorId):void{if(!playerActor(actor))return;const remaining=this.state.clocks[actor];if(remaining!==null&&remaining!==undefined)this.state.clocks[actor]=remaining+this.state.incrementMs;}

  private finishTimeout(expired:PlayerActor[],events:SemanticEvent[]):void{
    if(this.state.multi){const side=actorFourColor(expired[0]);if(!side)return;resignFour(this.state.multi,side);events.push({type:"surrender",actor:expired[0]});if(!this.state.multi.result)return;this.state.status="complete";this.state.result=this.state.multi.result.replace(/\.$/," on time.");this.state.winner=null;events.push({type:"game-over",result:this.state.result,winner:null});return;}
    if(this.state.bughouse){const teams=new Set(expired.map((seat)=>seat==="white"||seat==="blue"?"white-blue":"black-red"));this.state.status="complete";this.state.winner=teams.size>1?null:teams.has("white-blue")?"b":"w";this.state.result=teams.size>1?"Bughouse drawn by simultaneous timeout.":`${teams.has("white-blue")?"Black and Red":"White and Blue"} win Bughouse on time.`;events.push({type:"game-over",result:this.state.result,winner:this.state.winner});return;}
    const color=actorColor(expired[0]);if(!color)return;this.state.status="complete";this.state.winner=opposite(color);this.state.result=`${color==="w"?"White":"Black"} loses on time. ${this.state.winner==="w"?"White":"Black"} wins.`;events.push({type:"game-over",result:this.state.result,winner:this.state.winner});
  }

  private submitSurrender(actor:ActorId,commandId:string):StepResult{
    const reject=(error:StepResult["error"]):StepResult=>({accepted:false,sequence:this.state.sequence,stateHash:stableHash(this.state),error,events:[]});if(this.state.status==="complete")return reject("game-over");if(!["battle","joker-classic"].includes(this.state.mode))return reject("illegal-command");
    let result:string,winner:Color|null=null;
    if(this.state.multi){const side=actorFourColor(actor);if(!side||this.state.multi.eliminated.includes(side))return reject("wrong-seat");resignFour(this.state.multi,side);result=this.state.multi.result??`${actor} surrendered.`;if(!this.state.multi.result){const events:SemanticEvent[]=[{type:"surrender",actor}];this.accept(commandId);return{accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events};}}
    else if(this.state.bughouse){const seat=bughouseSeat(actor);if(!seat)return reject("wrong-seat");const losing=actor==="white"||actor==="blue"?"White and Blue":"Black and Red",winning=losing==="White and Blue"?"Black and Red":"White and Blue";winner=losing==="White and Blue"?"b":"w";result=`${winning} win Bughouse by surrender.`;}
    else{const color=actorColor(actor);if(!color||!this.state.seats.includes(actor))return reject("wrong-seat");winner=opposite(color);result=`${color==="w"?"White":"Black"} surrendered. ${winner==="w"?"White":"Black"} wins.`;}
    this.state.status="complete";this.state.result=result;this.state.winner=winner;const events:SemanticEvent[]=[{type:"surrender",actor},{type:"game-over",result,winner}];this.accept(commandId);return{accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events};
  }

  private submitBughouse(actor:ActorId,commandId:string,command:GameCommand):StepResult{
    const reject=(error:StepResult["error"]):StepResult=>({accepted:false,sequence:this.state.sequence,stateHash:stableHash(this.state),error,events:[]}),seat=bughouseSeat(actor);
    if(this.state.status==="complete")return reject("game-over");if(!seat)return reject("wrong-seat");const board=this.state.bughouse!.boards[seat.board];if(board.turn!==seat.color)return reject("wrong-seat");
    const temp={...this.state,board,variant:"crazyhouse" as const,modifiers:[],bughouse:undefined},candidates=legalMoves(temp);
    const move=command.type==="move"?candidates.find((candidate)=>!candidate.dropPiece&&candidate.from===indexOf(command.from)&&candidate.to===indexOf(command.to)&&(!candidate.promotion||candidate.promotion.toLowerCase()===(command.promotion??"q"))):command.type==="drop"?candidates.find((candidate)=>candidate.dropPiece===command.piece&&candidate.to===indexOf(command.to)):undefined;
    if(!move)return reject("illegal-command");const events:SemanticEvent[]=[];executeMove(temp,move,events);this.incrementClock(actor);
    if(move.captured&&typeOf(move.captured)!=="k"&&typeOf(move.captured)!=="x"){
      const piece=typeOf(move.captured) as Exclude<PieceType,"k">;board.reserves[seat.color][piece]--;
      const partnerBoard=this.state.bughouse!.boards[seat.board===0?1:0],partnerColor=opposite(seat.color);partnerBoard.reserves[partnerColor][piece]++;
    }
    const finish:SessionState={...temp,status:"active",result:null,winner:null};finishState(finish,events);
    if(finish.status==="complete"){
      const winningActor=finish.winner?bughouseActor(seat.board,finish.winner):null,team=winningActor==="white"||winningActor==="blue"?"White and Blue":"Black and Red";
      this.state.status="complete";this.state.winner=finish.winner?(team==="White and Blue"?"w":"b"):null;this.state.result=finish.winner?`${team} win Bughouse.`:"Bughouse drawn.";events[events.length-1]={type:"game-over",result:this.state.result,winner:this.state.winner};
    }
    this.accept(commandId);return{accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events};
  }

  private consumeClassicCard(color: Color, move: Move): boolean {
    if (this.state.mode !== "joker-classic" || move.dropPiece) return true;
    if(move.woodie||move.teleport){this.state.modeState.effects.activeMode=null;return true;}if(move.wanda)return true;
    const hand: PieceType[] = this.state.modeState.hands[color];
    const type = typeOf(move.piece) as PieceType;
    if (this.state.modeState.openingFree[color] > 0) { this.state.modeState.openingFree[color]--;if(this.state.modeState.openingFree[color]===0){const index=this.state.modeState.jokers[color].indexOf("opening_theory");if(index>=0)this.state.modeState.jokers[color].splice(index,1);} return true; }
    if (inCheck(this.state.board, color) || ((move.captured||move.capturedToken) && hasClassicJoker(this.state,color,"bloodthirst")) || (attacked(this.state.board,move.from,opposite(color)) && hasClassicJoker(this.state,color,"fear_response")) || !legalMoves(this.state).some((candidate) => hand.includes(typeOf(candidate.piece) as PieceType))) return true;
    if (this.state.modeState.lastPlayed[color] === type && hasClassicJoker(this.state,color,"refunds")) return true;
    const index = hand.indexOf(type);
    if (index < 0) return false;
    hand.splice(index, 1);
    return true;
  }

  private afterModeMove(color: Color, move: Move, events: SemanticEvent[]): void {
    const rng = new SeededRng(this.state.rngState);
    if (this.state.mode === "joker-classic") {
      const effects=this.state.modeState.effects,ply=++this.state.modeState.ply,capturedSquare=move.capturedSquare??move.to,checkNow=inCheck(this.state.board,this.state.board.turn);
      if(move.captured){const remember=(list:any[],entry:any)=>{const index=list.findIndex((item:any)=>item.square===entry.square);if(index>=0)list.splice(index,1,entry);else list.push(entry);};if(hasClassicJoker(this.state,color,"webber"))remember(effects.webs,{square:capturedSquare,color,bornAt:ply});if(hasClassicJoker(this.state,color,"wormwood"))remember(effects.flowers,{square:capturedSquare,color,bornAt:ply});if(hasClassicJoker(this.state,color,"wurt"))remember(effects.tentacles,{square:capturedSquare,color,bornAt:ply});const ghostIndex=effects.ghosted.findIndex((entry:any)=>entry.square===capturedSquare);if(ghostIndex>=0){this.state.board.board[move.to]=null;effects.ghosted.splice(ghostIndex,1);events.push({type:"explosion",squares:[squareOf(move.to)]});}}
      const wx=effects.wx78;if(wx?.color===color){if(wx.pending){wx.pending=false;wx.active=true;this.state.board.turn=color;}else if(wx.active)effects.wx78=null;}
      for(let index=effects.catapults.length-1;index>=0;index--){const catapult=effects.catapults[index];if(catapult.readyAt>ply)continue;let target=-1,value=-1;for(let square=0;square<64;square++){const piece=this.state.board.board[square];if(!piece||colorOf(piece)===catapult.color||typeOf(piece)==="k"||typeOf(piece)==="x")continue;const score=({p:1,n:3,b:3,r:5,q:9} as Record<string,number>)[typeOf(piece)]??0;if(score>value){target=square;value=score;}}if(target>=0){const piece=this.state.board.board[target]!;this.state.board.board[target]=null;events.push({type:"capture",at:squareOf(target),piece});}effects.catapults.splice(index,1);}
      for(let index=effects.tentacles.length-1;index>=0;index--){const tentacle=effects.tentacles[index];if(ply-Number(tentacle.bornAt??0)<=1)continue;const target=adjacent(tentacle.square).find((square)=>this.state.board.board[square]);if(target===undefined)continue;const piece=this.state.board.board[target]!;this.state.board.board[target]=null;effects.tentacles.splice(index,1);events.push({type:"capture",at:squareOf(target),piece});}
      if(effects.maxwell){for(const side of ["w","b"] as const){let drain=3;if(side===this.state.board.turn)drain+=2;if(checkNow&&side===this.state.board.turn)drain+=8;effects.maxwell.sanity[side]=Math.max(0,Number(effects.maxwell.sanity[side]??100)-drain);if(effects.maxwell.sanity[side]===0){const victims=this.state.board.board.map((piece,square)=>piece&&colorOf(piece)===side&&typeOf(piece)!=="k"&&typeOf(piece)!=="x"?square:-1).filter((square)=>square>=0);if(victims.length){const target=rng.pick(victims),piece=this.state.board.board[target]!;this.state.board.board[target]=null;effects.maxwell.sanity[side]=25;events.push({type:"capture",at:squareOf(target),piece});}}}}
      effects.protected=effects.protected.filter((entry:any)=>entry.expiresAt>ply);effects.ghosted=effects.ghosted.filter((entry:any)=>entry.expiresAt>ply);effects.flowers=effects.flowers.filter((entry:any)=>this.state.board.board[entry.square]);if(effects.maxwell?.expiresAt<=ply)effects.maxwell=null;for(const side of ["w","b"] as const)if(Number(effects.wanda?.[side]??0)<=ply)effects.wanda[side]=0;
      const draw=(side:Color,count:number)=>{const hand:PieceType[]=this.state.modeState.hands[side];for(let index=0;index<count&&hand.length<20;index++){const piece=drawClassicPiece(rng,hasClassicJoker(this.state,side,"pawn_shop"));hand.push(piece);events.push({type:"card",actor:side==="w"?"white":"black",piece});}};
      if(typeOf(move.piece)==="n"&&hasClassicJoker(this.state,color,"horsepower"))draw(color,1);
      if(move.captured){draw(color,classicJokerCount(this.state,color,"wilson"));this.rewardClassic(color,rng,events);const victim=opposite(color),capturedType=typeOf(move.captured);if(capturedType!=="x"&&hasClassicJoker(this.state,victim,"piece_insurance")&&this.state.modeState.hands[victim].length<20)this.state.modeState.hands[victim].push(capturedType);if(capturedType==="q"&&hasClassicJoker(this.state,victim,"royal_insurance"))draw(victim,3);}
      if(inCheck(this.state.board,this.state.board.turn)&&hasClassicJoker(this.state,color,"checklist"))this.state.modeState.checklistStacks[color]=Math.min(3,this.state.modeState.checklistStacks[color]+1);
      if(hasClassicJoker(this.state,color,"three_check")){if(checkNow){this.state.modeState.checkStreak[color]++;this.state.modeState.checkStreak[opposite(color)]=0;}else this.state.modeState.checkStreak[color]=0;}
      const victim=opposite(color);if(hasClassicJoker(this.state,victim,"walter")&&this.state.board.board.some((piece,square)=>piece&&colorOf(piece)===victim&&attacked(this.state.board,square,color)))draw(victim,1);
      if(this.state.board.turn==="w")for(const side of ["w","b"] as const){let count=Math.max(0,1+classicJokerCount(this.state,side,"joker")+(this.state.modeState.checklistStacks[side]??0)-classicJokerCount(this.state,opposite(side),"anti_joker"));if(hasClassicJoker(this.state,side,"emergency_funds")&&this.state.board.board.filter((piece)=>piece&&colorOf(piece)===side).length<8)count++;draw(side,count);if(this.state.modeState.hands[side].length===0)draw(side,1);}
      if(!move.woodie&&!move.teleport&&!move.wanda)this.state.modeState.lastPlayed[color]=typeOf(move.piece);
    } else if (this.state.mode === "crown-run" && move.captured) {
      const relics=CROWN_RELICS.filter(({id})=>this.state.modeState.relics.includes(id)),captured=typeOf(move.captured);
      const relicMultiplier=relics.filter(({effect})=>effect==="favor-multiplier").reduce((value,relic)=>value*relic.value,1);
      const relicBonus=relics.reduce((value,relic)=>value+(relic.effect==="capture-bonus"||relic.effect==="pawn-bonus"&&captured==="p"||relic.effect==="queen-bonus"&&captured==="q"?relic.value:0),0);
      const decree = ROYAL_DECREES.find(({ id }) => id === this.state.modeState.decree);
      const decreeMultiplier = decree?.id === "decree-debt" ? 2 : decree?.id === "decree-poor" && captured === "p" ? 3 : 1;
      const reward = Math.max(1, Math.round((2 + (captured === "q" ? 5 : 0) + relicBonus) * relicMultiplier * decreeMultiplier)); this.state.modeState.favor += reward; events.push({ type: "reward", favor: reward });
    } else if (this.state.mode === "regicide-eternal") {
      const dynasty = this.state.modeState;
      const milestones = dynasty.milestones ?? (dynasty.milestones = { longestSiege: 0, quickestSlaughter: null, firstToFall: {}, currentMoves: 0, matchFirstCapture: false });
      milestones.currentMoves = Number(milestones.currentMoves ?? 0) + 1;
      const armory = Number(dynasty.reliquary?.armory ?? 0);
      if (armory > 0 && milestones.currentMoves % 3 === 0) {
        dynasty.souls += armory;
        events.push({ type: "reward", souls: armory });
      }
      if (move.captured) {
        const capturedType = typeOf(move.captured);
        const ledger = dynasty.bloodLedger ?? (dynasty.bloodLedger = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 });
        if (capturedType in ledger) ledger[capturedType]++;
        if (!milestones.matchFirstCapture) {
          milestones.matchFirstCapture = true;
          milestones.firstToFall[capturedType] = Number(milestones.firstToFall[capturedType] ?? 0) + 1;
        }
        const reliquary = dynasty.reliquary ?? { armory: 0, tactics: 0, pawnBonus: 0, queenBonus: 0, prestige: 0 };
        const multiplier = (1 + dynasty.upgrades.treasury * 0.25) * (1 + Number(reliquary.prestige ?? 0) * 0.5);
        const bonus = (capturedType === "p" ? Number(reliquary.pawnBonus ?? 0) * 2 : 0) + (capturedType === "q" ? Number(reliquary.queenBonus ?? 0) * 15 : 0);
        const reward = Math.max(1, Math.round((({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 0, x: 0 } as any)[capturedType] + bonus) * multiplier));
        this.state.modeState.souls += reward; events.push({ type: "reward", souls: reward });
      }
    }
    this.state.rngState = rng.state;
  }

  private rewardClassic(color:Color,rng:SeededRng,events:SemanticEvent[],forceJoker=false):void{
    const weights:Record<CardRarity,number>={common:50,uncommon:27,rare:15,ultra:6,legendary:2};for(const id of this.state.modeState.luck[color]){if(id==="clover_3")weights.uncommon+=10;if(id==="clover_4")weights.rare+=9;if(id==="clover_5")weights.ultra+=7;if(id==="clover_6")weights.legendary+=5;}weights.ultra+=this.state.modeState.oddsBonus[color]??0;weights.legendary+=this.state.modeState.oddsBonus[color]??0;
    const total=Object.values(weights).reduce((sum,value)=>sum+value,0);let roll=rng.next()*total,rarity:CardRarity="common";for(const candidate of ["common","uncommon","rare","ultra","legendary"] as const){roll-=weights[candidate];if(roll<=0){rarity=candidate;break;}}
    const luckPool=LUCK_CARDS.filter((card)=>card.rarity===rarity),makeLuck=!forceJoker&&luckPool.length>0&&rng.next()<.2;
    if(makeLuck){const reward=rng.pick(luckPool);this.state.modeState.pendingRewards[color]={kind:"luck",id:reward.id,rarity:reward.rarity};events.push({type:"card-reward",actor:color==="w"?"white":"black",kind:"luck",id:reward.id,rarity:reward.rarity});return;}
    const pool=JOKERS.filter((joker)=>joker.rarity===rarity),reward=rng.pick(pool.length?pool:JOKERS.filter((joker)=>joker.rarity==="common"));this.state.modeState.pendingRewards[color]={kind:"joker",id:reward.id,rarity:reward.rarity};
    events.push({type:"card-reward",actor:color==="w"?"white":"black",kind:"joker",id:reward.id,rarity:reward.rarity});
  }

  private submitClassic(actor:ActorId,commandId:string,command:ClassicRewardCommand|ClassicJokerCommand|ClassicReorderCommand|ClassicDiscardJokerCommand):StepResult{
    const reject=(error:StepResult["error"]):StepResult=>({accepted:false,sequence:this.state.sequence,stateHash:stableHash(this.state),error,events:[]}),color=actorColor(actor);
    if(this.state.mode!=="joker-classic"||!color)return reject("wrong-seat");const events:SemanticEvent[]=[];
    if(command.type==="classic-reorder"){
      const owned:string[]=this.state.modeState.jokers[color],blocked=this.state.modeState.pendingRewards.w||this.state.modeState.pendingRewards.b;
      if(this.state.status==="complete")return reject("game-over");
      if(this.state.board.turn!==color||blocked||!Number.isInteger(command.fromIndex)||!Number.isInteger(command.toIndex)||command.fromIndex<0||command.fromIndex>=owned.length||command.toIndex<0||command.toIndex>=owned.length||command.fromIndex===command.toIndex)return reject("illegal-command");
      const [moved]=owned.splice(command.fromIndex,1);owned.splice(command.toIndex,0,moved!);
    }else if(command.type==="classic-discard-joker"){
      const owned:string[]=this.state.modeState.jokers[color],blocked=this.state.modeState.pendingRewards.w||this.state.modeState.pendingRewards.b;
      if(this.state.status==="complete")return reject("game-over");
      if(this.state.board.turn!==color||blocked||!Number.isInteger(command.index)||command.index<0||command.index>=owned.length)return reject("illegal-command");
      const [removed]=owned.splice(command.index,1);events.push({type:"card-choice",actor,id:removed!,action:"discard"});
    }else if(command.type==="classic-reward"){
      const reward=this.state.modeState.pendingRewards[color];if(!reward)return reject("illegal-command");
      if(command.action==="keep"){
        if(reward.kind==="luck")this.state.modeState.luck[color].push(reward.id);
        else{const definition=JOKERS.find(({id})=>id===reward.id),owned:string[]=this.state.modeState.jokers[color];if(!definition||(!definition.stackable&&owned.includes(reward.id)))return reject("illegal-command");
          if(command.replaceIndex===undefined){if(owned.length>=5)return reject("illegal-command");owned.push(reward.id);}else{if(!Number.isInteger(command.replaceIndex)||command.replaceIndex<0||command.replaceIndex>=owned.length)return reject("illegal-command");owned.splice(command.replaceIndex,1,reward.id);}
          if(reward.id==="opening_theory")this.state.modeState.openingFree[color]+=5;
        }
      }
      const action=command.action==="discard"?"discard":command.replaceIndex===undefined?"keep":"replace";this.state.modeState.pendingRewards[color]=null;events.push({type:"card-choice",actor,id:reward.id,action});
    }else{
      const hand:PieceType[]=this.state.modeState.hands[color],owned:string[]=this.state.modeState.jokers[color],jokerIndex=owned.indexOf(command.jokerId);if(this.state.board.turn!==color||this.state.modeState.pendingRewards.w||this.state.modeState.pendingRewards.b||jokerIndex<0)return reject("illegal-command");
      const discard=()=>owned.splice(jokerIndex,1),rng=new SeededRng(this.state.rngState);
      if(command.jokerId==="black_market"){if(hand.length<4)return reject("illegal-command");hand.splice(0,4);this.rewardClassic(color,rng,events,true);}
      else if(command.jokerId==="cloning"){
        if(!Number.isInteger(command.cardIndex)||command.cardIndex!<0||command.cardIndex!>=hand.length||hand.length<3)return reject("illegal-command");const source=hand[command.cardIndex!]!;for(let index=hand.length-1,removed=0;index>=0&&removed<2;index--)if(index!==command.cardIndex){hand.splice(index,1);removed++;}hand.push(source);discard();
      }else if(command.jokerId==="terror_joker"){
        const enemy=opposite(color),enemyJokers:string[]=this.state.modeState.jokers[enemy];this.state.modeState.checklistStacks[enemy]=0;for(let count=0;count<2&&enemyJokers.length;count++)enemyJokers.splice(Math.floor(rng.next()*enemyJokers.length),1);discard();
      }else if(command.jokerId==="wes"){
        const rarity=rng.pick(["common","uncommon","rare","ultra","legendary"] as CardRarity[]),pool=JOKERS.filter((joker)=>joker.rarity===rarity),reward=rng.pick(pool);this.state.modeState.pendingRewards[color]={kind:"joker",id:reward.id,rarity};events.push({type:"card-reward",actor,kind:"joker",id:reward.id,rarity});discard();
      }else if(command.jokerId==="wickerbottom"){
        this.state.modeState.oddsBonus[color]=Number(this.state.modeState.oddsBonus[color]??0)+2+owned.length*2;discard();
      }else if(command.jokerId==="woodie"||command.jokerId==="wortox"){
        this.state.modeState.effects.activeMode={color,id:command.jokerId};discard();
      }else if(command.jokerId==="wx78"){
        this.state.modeState.effects.wx78={color,pending:true,active:false};discard();
      }else if(command.jokerId==="maxwell"){
        this.state.modeState.effects.maxwell={expiresAt:Number(this.state.modeState.ply??0)+40,sanity:{w:100,b:100},lastControlAt:null};discard();
      }else if(command.jokerId==="wanda"){
        this.state.modeState.effects.wanda[color]=Number(this.state.modeState.ply??0)+6;discard();
      }else if(["warly","wigfrid","winona","wendy"].includes(command.jokerId)){
        if(typeof command.target!=="string"||!/^[a-h][1-8]$/.test(command.target))return reject("illegal-command");const square=indexOf(command.target),piece=this.state.board.board[square],effects=this.state.modeState.effects,ply=Number(this.state.modeState.ply??0);
        if(command.jokerId==="warly"){if(!piece||colorOf(piece)!==color||typeOf(piece)==="k")return reject("illegal-command");effects.protected.push({square,color,expiresAt:ply+2});}
        else if(command.jokerId==="wigfrid"){if(!piece||colorOf(piece)!==color||typeOf(piece)!=="p"||!(["n","b","r"] as unknown[]).includes(command.piece))return reject("illegal-command");const promoted=color==="w"?command.piece!.toUpperCase():command.piece!;this.state.board.board[square]=promoted;events.push({type:"promotion",at:command.target,piece:promoted});}
        else if(command.jokerId==="winona"){if(piece)return reject("illegal-command");effects.catapults.push({square,color,readyAt:ply+12});}
        else{if(!piece||colorOf(piece)!==color)return reject("illegal-command");effects.ghosted.push({square,color,expiresAt:ply+14});}
        discard();
      }else return reject("illegal-command");
      this.state.rngState=rng.state;events.push({type:"joker",actor,id:command.jokerId});
    }
    this.accept(commandId);return{accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events};
  }

  private submitClassicPossession(actor:ActorId,commandId:string,command:ClassicPossessionCommand):StepResult{
    const reject=(error:StepResult["error"]):StepResult=>({accepted:false,sequence:this.state.sequence,stateHash:stableHash(this.state),error,events:[]}),effects=this.state.modeState.effects,maxwell=effects?.maxwell,color=command.color;
    if(actor!=="system"||this.state.mode!=="joker-classic")return reject("wrong-seat");
    if(this.state.status==="complete")return reject("game-over");
    if(this.state.board.turn!==opposite(color)||this.state.modeState.pendingRewards.w||this.state.modeState.pendingRewards.b||!maxwell||Number(maxwell.sanity?.[color]??100)>=85||Number(this.state.modeState.ply??0)-Number(maxwell.lastControlAt??-999)<5)return reject("illegal-command");
    const temp=clone(this.state);temp.mode="battle";temp.variant="standard";temp.modifiers=[];temp.board.turn=color;
    const candidates=legalMoves(temp).filter((move)=>!move.dropPiece&&(()=>{const next=clone(temp);executeMove(next,move);return!inCheck(next.board,next.board.turn);})());if(!candidates.length)return reject("illegal-command");
    const rng=new SeededRng(this.state.rngState),move=rng.pick(candidates),savedTurn=this.state.board.turn,events:SemanticEvent[]=[{type:"joker",actor:"system",id:"maxwell-possession"}];maxwell.lastControlAt=Number(this.state.modeState.ply??0);this.state.rngState=rng.state;this.state.board.turn=color;executeMove(this.state,move,events);
    const wrongKey=boardKey(this.state.board);if(this.state.board.repetition[wrongKey]>1)this.state.board.repetition[wrongKey]--;else delete this.state.board.repetition[wrongKey];if(color==="b")this.state.board.fullmove--;if(savedTurn==="b")this.state.board.fullmove++;this.state.board.turn=color;const key=boardKey(this.state.board);this.state.board.repetition[key]=(this.state.board.repetition[key]??0)+1;
    this.afterModeMove(color,move,events);finishState(this.state,events);this.afterGameFinished(events);this.accept(commandId);return{accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events};
  }

  private afterGameFinished(events: SemanticEvent[]): void {
    if (this.state.status !== "complete") return;
    if (this.state.mode === "crown-run") {
      const run = this.state.modeState;
      if (this.state.winner !== "w") { run.phase = "failed"; return; }
      if (run.encounter % 3 !== 0) { run.phase = "reward"; run.rewardOffers = this.crownOffers(3); return; }
      const crowns = run.encounter === 9 && run.decree === "decree-last" ? 2 : 1;
      run.crowns += crowns; events.push({ type: "reward", crowns });
      run.phase = run.encounter === 9 ? "complete" : "court-cleared";
      if (run.phase === "complete") this.state.result = `Crown Run complete with ${run.crowns} Crowns.`;
      return;
    }
    if (this.state.mode !== "regicide-eternal") return;
    const dynasty = this.state.modeState, reliquary = dynasty.reliquary ?? { prestige: 0 };
    const multiplier = (1 + dynasty.upgrades.treasury * .25) * (1 + Number(reliquary.prestige ?? 0) * 0.5);
    const reward = Math.round((this.state.winner === "w" ? 80 : this.state.winner === "b" ? 35 : 50) * multiplier);
    dynasty.souls += reward;const outcome=this.state.winner==="w"?"wins":this.state.winner==="b"?"losses":"draws",kind=idleMatchKind(dynasty.seasonMatch);dynasty.seasonRecord[outcome]++;dynasty.careerRecord[outcome]++;if(kind==="League Match")dynasty.seasonRecord.league++;else if(kind==="Rival House")dynasty.seasonRecord.rival++;else dynasty.seasonRecord.throne++;dynasty.seasonMatch++;
    const milestones = dynasty.milestones ?? (dynasty.milestones = { longestSiege: 0, quickestSlaughter: null, firstToFall: {}, currentMoves: 0, matchFirstCapture: false });
    const matchMoves = Number(milestones.currentMoves ?? 0);
    if (matchMoves > Number(milestones.longestSiege ?? 0)) milestones.longestSiege = matchMoves;
    if (this.state.winner && matchMoves > 0 && (milestones.quickestSlaughter === null || matchMoves < milestones.quickestSlaughter)) milestones.quickestSlaughter = matchMoves;
    const courtElo = dynasty.courtElo ?? (dynasty.courtElo = { w: 1200, b: 1200 });
    const expectedW = 1 / (1 + Math.pow(10, (courtElo.b - courtElo.w) / 400));
    const scoreW = this.state.winner === "w" ? 1 : this.state.winner === "b" ? 0 : 0.5;
    courtElo.w = Math.round(courtElo.w + 24 * (scoreW - expectedW));
    courtElo.b = Math.round(courtElo.b + 24 * ((1 - scoreW) - (1 - expectedW)));
    const totalMatches = Number(dynasty.careerRecord.wins ?? 0) + Number(dynasty.careerRecord.draws ?? 0) + Number(dynasty.careerRecord.losses ?? 0);
    if (totalMatches > 0 && totalMatches % 5 === 0) dynasty.balatroHints = Number(dynasty.balatroHints ?? 0) + 1;
    if(dynasty.seasonMatch>10){dynasty.phase="decree";dynasty.decreeOffers=IDLE_DECREES.map(({id})=>id);}
    events.push({ type: "reward", souls: reward }, { type: "season", match: dynasty.seasonMatch });
  }

  private crownOffers(count: number): string[] {
    const run = this.state.modeState, rng = new SeededRng(this.state.rngState), values: string[] = [];
    const tacticWeight = run.house === "ash" ? 2 : run.house === "iron" ? 1 : 1.5;
    while (values.length < count) {
      const tactic = rng.next() < tacticWeight / (tacticWeight + 1);
      const relicPool=CROWN_RELICS.filter(({id})=>!run.relics.includes(id)),id=tactic||!relicPool.length?rng.pick(CROWN_TACTICS).id:rng.pick(relicPool).id;
      if (!values.includes(id)) values.push(id);
    }
    this.state.rngState = rng.state; return values;
  }

  private advanceCrown(events: SemanticEvent[]): void {
    const run = this.state.modeState; run.encounter++; run.court = Math.ceil(run.encounter / 3); run.phase = "battle"; run.rewardOffers = []; run.shopOffers = [];
    run.decree = run.encounter % 3 === 0 ? ROYAL_DECREES[(this.state.seed + run.court - 1) % ROYAL_DECREES.length].id : null;
    this.state.board = boardFromFen(CROWN_FENS[run.encounter - 1]); this.state.status = "active"; this.state.result = null; this.state.winner = null;
    if (run.decree === "decree-closed") this.state.board.castling = { wk:false,wq:false,bk:false,bq:false };
    const decree = ROYAL_DECREES.find(({ id }) => id === run.decree); if (decree) events.push({ type:"boss-decree",id:decree.id,name:decree.name });
  }

  private submitCrown(actor: ActorId, commandId: string, command: CrownRewardCommand | CrownPurchaseCommand | CrownContinueCommand | CrownTacticCommand): StepResult {
    const reject = (error: StepResult["error"]): StepResult => ({ accepted:false,sequence:this.state.sequence,stateHash:stableHash(this.state),error,events:[] });
    if (actor !== "white" || this.state.mode !== "crown-run") return reject("wrong-seat");
    const run = this.state.modeState, events: SemanticEvent[] = [];
    if (command.type === "crown-reward") {
      if (run.phase !== "reward" || !Number.isInteger(command.choice) || !run.rewardOffers[command.choice]) return reject("illegal-command");
      const id = run.rewardOffers[command.choice];
      if (id.startsWith("tactic-")) run.tactics.push(id); else run.relics.push(id);
      events.push({type:"run-choice",id,kind:"reward"});
      if (run.encounter % 3 === 2) { run.phase = "shop"; run.shopOffers = this.crownOffers(3); }
      else this.advanceCrown(events);
    } else if (command.type === "crown-purchase") {
      if (run.phase !== "shop" || !run.shopOffers.includes(command.itemId)) return reject("illegal-command");
      const cost = crownShopCost(run.relics,command.itemId);
      if (run.favor < cost) return reject("insufficient-currency");
      run.favor -= cost; (command.itemId.startsWith("tactic-") ? run.tactics : run.relics).push(command.itemId); run.shopOffers = run.shopOffers.filter((id: string) => id !== command.itemId);
      events.push({type:"run-choice",id:command.itemId,kind:"purchase"});
    } else if (command.type === "crown-continue") {
      if (run.phase !== "shop" && run.phase !== "court-cleared") return reject("illegal-command");
      this.advanceCrown(events);
    } else {
      const index = run.tactics.indexOf(command.tacticId), tactic = CROWN_TACTICS.find(({ id }) => id === command.tacticId);
      if (index < 0 || !tactic) return reject("illegal-command");
      if(tactic.effect==="reroll"?!["reward","shop"].includes(run.phase):run.phase!=="battle")return reject("illegal-command");
      const pawn=tactic.effect==="transmute"?this.state.board.board.findIndex(piece=>piece==="P"):-1;
      let target=-1;if(tactic.effect==="banish"){target=this.state.board.board.findIndex(piece=>typeof piece==="string"&&piece.toLowerCase()===tactic.piece&&piece===piece.toLowerCase());if(target<0)target=this.state.board.board.findIndex(piece=>piece==="p");}
      if(tactic.effect==="transmute"&&pawn<0||tactic.effect==="banish"&&target<0)return reject("illegal-command");
      run.tactics.splice(index, 1);
      if (tactic.effect === "favor") { const bonus=CROWN_RELICS.filter(({id,effect})=>run.relics.includes(id)&&effect==="tactic-bonus").reduce((sum,relic)=>sum+relic.value,0),favor=tactic.power+bonus;run.favor += favor; events.push({ type:"reward",favor }); }
      else if(tactic.effect==="reroll"){
        if(run.phase!=="reward"&&run.phase!=="shop")return reject("illegal-command");
        for(let reroll=0;reroll<tactic.power;reroll++){const offers=this.crownOffers(3);if(run.phase==="reward")run.rewardOffers=offers;else run.shopOffers=offers;}
      }
      else if (tactic.effect === "transmute") { this.state.board.board[pawn]=(tactic.piece??"n").toUpperCase();events.push({type:"promotion",at:squareOf(pawn),piece:this.state.board.board[pawn]!}); }
      else { const piece=this.state.board.board[target]!;this.state.board.board[target]=null;events.push({type:"capture",at:squareOf(target),piece}); }
      events.push({ type:"tactic",id:tactic.id,name:tactic.name });
    }
    this.accept(commandId); return { accepted:true,sequence:this.state.sequence,stateHash:stableHash(this.state),events };
  }

  private submitIdle(actor: ActorId, commandId: string, command: IdleUpgradeCommand | IdleAscendCommand | IdleNextMatchCommand | IdleParallelCommand | IdleDecreeCommand | IdleUseHintCommand): StepResult {
    const reject = (error: StepResult["error"]): StepResult => ({ accepted: false, sequence: this.state.sequence, stateHash: stableHash(this.state), error, events: [] });
    if (actor !== "system" && actor !== "white") return reject("wrong-seat");
    if (this.state.mode !== "regicide-eternal") return reject("illegal-command");
    const events: SemanticEvent[] = [];
    if (command.type === "idle-next-match") {
      if (this.state.status !== "complete" || this.state.modeState.seasonMatch > 10||this.state.modeState.phase!=="match") return reject("illegal-command");
      const dynasty=this.state.modeState;this.state.board=boardFromFen(idleOpening(dynasty.doctrine,this.state.seed+dynasty.seasonMatch,dynasty.season,dynasty.upgrades.library));
      if(dynasty.milestones){dynasty.milestones.currentMoves=0;dynasty.milestones.matchFirstCapture=false;}
      this.state.status = "active"; this.state.result = null; this.state.winner = null;
      events.push({ type: "season", match: this.state.modeState.seasonMatch });
    } else if (command.type === "idle-use-hint") {
      const dynasty = this.state.modeState;
      if (Number(dynasty.balatroHints ?? 0) < 1) return reject("insufficient-currency");
      dynasty.balatroHints = Number(dynasty.balatroHints ?? 0) - 1;
    } else if(command.type==="idle-parallel"){
      const count=Math.min(3,this.state.modeState.upgrades.parallel);if(count<1)return reject("illegal-command");const rng=new SeededRng(this.state.rngState),summary=this.state.modeState.parallelSummary;let souls=0,moves=0,last="";for(let court=0;court<count;court++){const result=simulateParallelCourt(Math.floor(rng.next()*0xffffffff),this.state.modeState.doctrine);souls+=Math.round((result.winner==="w"?32:result.winner==="b"?14:22)*(1+this.state.modeState.upgrades.treasury*.25));moves+=result.moves;summary.completed++;summary[result.winner==="w"?"wins":result.winner==="b"?"losses":"draws"]++;last=result.result;}this.state.rngState=rng.state;this.state.modeState.souls+=souls;summary.lastResult=last;summary.lastMoves=moves;events.push({type:"parallel",result:last,moves,souls});
    } else if (command.type === "idle-upgrade") {
      if (["library","treasury","hourglass","parallel"].includes(command.tree)) {
        const levels = this.state.modeState.upgrades, level = levels[command.tree], max = command.tree === "parallel" ? 3 : 20;
        const cost = 50 * (level + 1) * (level + 1);
        if (level >= max || this.state.modeState.souls < cost) return reject("insufficient-currency");
        this.state.modeState.souls -= cost; levels[command.tree]++;events.push({type:"upgrade",tree:command.tree,level:levels[command.tree]});
      } else {
        const reliquary = this.state.modeState.reliquary ?? (this.state.modeState.reliquary = { armory: 0, tactics: 0, pawnBonus: 0, queenBonus: 0, prestige: 0 });
        const specs: Record<string, { max: number; base: number; growth: number }> = {
          armory: { max: 20, base: 15, growth: 1.55 },
          tactics: { max: 20, base: 35, growth: 1.65 },
          pawnBonus: { max: 15, base: 25, growth: 1.6 },
          queenBonus: { max: 10, base: 80, growth: 1.85 },
          prestige: { max: 10, base: 500, growth: 2.5 },
        };
        const spec = specs[command.tree];
        if (!spec) return reject("illegal-command");
        const level = Number(reliquary[command.tree] ?? 0);
        const cost = Math.round(spec.base * Math.pow(spec.growth, level));
        if (level >= spec.max || this.state.modeState.souls < cost) return reject("insufficient-currency");
        this.state.modeState.souls -= cost; reliquary[command.tree] = level + 1;
        events.push({ type: "upgrade", tree: command.tree, level: reliquary[command.tree] });
      }
    } else if(command.type==="idle-decree"){
      const dynasty=this.state.modeState,decree=IDLE_DECREES.find(({id})=>id===command.decreeId);if(dynasty.phase!=="decree"||!dynasty.decreeOffers.includes(command.decreeId)||!decree)return reject("illegal-command");dynasty.selectedDecree=decree.id;dynasty.phase="ascension";events.push({type:"idle-decree",id:decree.id,name:decree.name});
    } else {
      if (this.state.modeState.seasonMatch <= 10 || this.state.status !== "complete"||this.state.modeState.phase!=="ascension") return reject("illegal-command");
      const crowns = Math.max(1, Math.floor(this.state.modeState.souls / 1000));
      const dynasty=this.state.modeState,decree=IDLE_DECREES.find(({id})=>id===dynasty.selectedDecree)!;dynasty.crowns += crowns;const totalCrowns=dynasty.crowns,library=decree.effect==="retain-library"?Math.min(decree.value,dynasty.upgrades.library):0,hourglass=decree.effect==="retain-hourglass"?Math.min(decree.value,dynasty.upgrades.hourglass):0;
      dynasty.souls = idleStartingSouls(totalCrowns)+(decree.effect==="starting-souls"?decree.value:0);dynasty.upgrades={library,treasury:0,hourglass,parallel:0};
      if(dynasty.milestones){dynasty.milestones.currentMoves=0;dynasty.milestones.matchFirstCapture=false;}
      dynasty.ascensions++;dynasty.season++;dynasty.seasonMatch=1;dynasty.phase="match";dynasty.seasonRecord={wins:0,draws:0,losses:0,league:0,rival:0,throne:0};dynasty.lastDecree=decree.id;dynasty.selectedDecree=null;dynasty.decreeOffers=[];dynasty.unlocks=idleUnlocks(totalCrowns);
      this.state.board=boardFromFen(idleOpening(dynasty.doctrine,this.state.seed,dynasty.season,library));
      this.state.status = "active"; this.state.result = null; this.state.winner = null;
      events.push({ type: "prestige", crowns });
    }
    this.accept(commandId);
    return { accepted: true, sequence: this.state.sequence, stateHash: stableHash(this.state), events };
  }

  private accept(commandId: string): void {
    this.state.sequence++;
    this.state.commandIds.push(commandId);
    if (this.state.commandIds.length > 256) this.state.commandIds.shift();
  }

  snapshot(): SaveV2 {
    const state = clone(this.state);
    return { schemaVersion: 2, contentVersion: "2.0.0", savedAt: new Date().toISOString(), checksum: stableHash(state), state };
  }
}

function stateLegalForViewer(state: SessionState, color: Color | null): Move[] {
  if (state.status === "complete" || color !== state.board.turn) return [];
  if(state.mode==="joker-classic"&&(state.modeState.pendingRewards.w||state.modeState.pendingRewards.b))return[];
  const moves = legalMoves(state);
  if (state.mode !== "joker-classic") return moves;
  if(state.modeState.effects?.activeMode?.color===color)return moves;
  const hand: PieceType[] = state.modeState.hands[color];
  if (inCheck(state.board, color) || state.modeState.openingFree[color]>0 || !moves.some((move) => hand.includes(typeOf(move.piece) as PieceType))) return moves;
  return moves.filter((move) => move.dropPiece || hand.includes(typeOf(move.piece) as PieceType) || ((move.captured||move.capturedToken)&&hasClassicJoker(state,color,"bloodthirst")) || (attacked(state.board,move.from,opposite(color))&&hasClassicJoker(state,color,"fear_response")) || (state.modeState.lastPlayed[color]===typeOf(move.piece)&&hasClassicJoker(state,color,"refunds")));
}

function applyOfflineProgress(state: SessionState, now: number): void {
  if (state.mode !== "regicide-eternal") return;
  const last = Number(state.modeState.lastOfflineClaim ?? now);
  if (now <= last) { state.modeState.offlineAward = 0; return; }
  const elapsed = Math.min(now - last, 8 * 60 * 60 * 1000), hourglass = Number(state.modeState.upgrades?.hourglass ?? 0);
  const award = Math.floor(elapsed / 60_000) * (1 + hourglass);
  if(award<=0){state.modeState.offlineAward=0;return;}
  state.modeState.souls += award; state.modeState.offlineAward = award; state.modeState.lastOfflineClaim = now;
}

function normalizeLoadedState(state:SessionState):void{
  const allowed=VARIANT_MODIFIERS[state.variant];if(!allowed||!Array.isArray(state.modifiers)||state.modifiers.some((modifier)=>!allowed.includes(modifier)))throw new Error("Invalid saved rules");
  const stored=state.clocks as Record<string,number|null|undefined>,clocks:Partial<Record<PlayerActor,number|null>>={};for(const actor of state.seats)if(playerActor(actor)){const value=stored?.[actor]??(actor==="white"?stored?.w:actor==="black"?stored?.b:undefined);clocks[actor]=typeof value==="number"&&Number.isFinite(value)?Math.max(0,value):null;}state.clocks=clocks;state.incrementMs=Math.max(0,Number(state.incrementMs??0));
  const mode=state.modeState;if(state.mode==="regicide-eternal"){mode.doctrine=["aggressive","positional","chaotic"].includes(mode.doctrine)?mode.doctrine:"positional";mode.season=Math.max(1,Number(mode.season??1));mode.selectedDecree=mode.selectedDecree??null;mode.phase=mode.seasonMatch>10&&(!mode.phase||mode.phase==="match")?(mode.selectedDecree?"ascension":"decree"):mode.phase??"match";mode.reliquary={armory:Number(mode.reliquary?.armory??0),tactics:Number(mode.reliquary?.tactics??0),pawnBonus:Number(mode.reliquary?.pawnBonus??0),queenBonus:Number(mode.reliquary?.queenBonus??0),prestige:Number(mode.reliquary?.prestige??0)};mode.bloodLedger={p:Number(mode.bloodLedger?.p??0),n:Number(mode.bloodLedger?.n??0),b:Number(mode.bloodLedger?.b??0),r:Number(mode.bloodLedger?.r??0),q:Number(mode.bloodLedger?.q??0),k:Number(mode.bloodLedger?.k??0)};mode.milestones={longestSiege:Number(mode.milestones?.longestSiege??0),quickestSlaughter:mode.milestones?.quickestSlaughter??null,firstToFall:mode.milestones?.firstToFall&&typeof mode.milestones.firstToFall==="object"?{...mode.milestones.firstToFall}:{},currentMoves:Number(mode.milestones?.currentMoves??0),matchFirstCapture:Boolean(mode.milestones?.matchFirstCapture)};mode.courtElo={w:Number(mode.courtElo?.w??1200),b:Number(mode.courtElo?.b??1200)};mode.balatroHints=Number(mode.balatroHints??0);mode.seasonRecord=mode.seasonRecord??{wins:0,draws:0,losses:0,league:0,rival:0,throne:0};mode.careerRecord=mode.careerRecord??{wins:0,draws:0,losses:0};mode.decreeOffers=Array.isArray(mode.decreeOffers)&&mode.decreeOffers.length?mode.decreeOffers:mode.phase==="decree"?IDLE_DECREES.map(({id})=>id):[];mode.lastDecree=mode.lastDecree??null;mode.unlocks=Array.isArray(mode.unlocks)?mode.unlocks:idleUnlocks(Number(mode.crowns??0));mode.parallelSummary={completed:Number(mode.parallelSummary?.completed??0),wins:Number(mode.parallelSummary?.wins??0),draws:Number(mode.parallelSummary?.draws??0),losses:Number(mode.parallelSummary?.losses??0),lastResult:mode.parallelSummary?.lastResult??null,lastMoves:Number(mode.parallelSummary?.lastMoves??0)};return;}if(state.mode!=="joker-classic")return;
  mode.hands={w:Array.isArray(mode.hands?.w)?mode.hands.w:[],b:Array.isArray(mode.hands?.b)?mode.hands.b:[]};mode.jokers={w:Array.isArray(mode.jokers?.w)?mode.jokers.w:[],b:Array.isArray(mode.jokers?.b)?mode.jokers.b:[]};mode.luck={w:Array.isArray(mode.luck?.w)?mode.luck.w:[],b:Array.isArray(mode.luck?.b)?mode.luck.b:[]};
  mode.pendingRewards={w:mode.pendingRewards?.w??null,b:mode.pendingRewards?.b??null};mode.openingFree={w:Number(mode.openingFree?.w??0),b:Number(mode.openingFree?.b??0)};mode.checklistStacks={w:Number(mode.checklistStacks?.w??0),b:Number(mode.checklistStacks?.b??0)};mode.checkStreak={w:Number(mode.checkStreak?.w??0),b:Number(mode.checkStreak?.b??0)};mode.oddsBonus={w:Number(mode.oddsBonus?.w??0),b:Number(mode.oddsBonus?.b??0)};mode.lastPlayed={w:mode.lastPlayed?.w??null,b:mode.lastPlayed?.b??null};
  mode.ply=Number(mode.ply??0);const effects=mode.effects??{},active=effects.activeMode;mode.effects={protected:Array.isArray(effects.protected)?effects.protected:[],webs:Array.isArray(effects.webs)?effects.webs:[],flowers:Array.isArray(effects.flowers)?effects.flowers:[],tentacles:Array.isArray(effects.tentacles)?effects.tentacles:[],catapults:Array.isArray(effects.catapults)?effects.catapults:[],ghosted:Array.isArray(effects.ghosted)?effects.ghosted:[],activeMode:active&&["woodie","wortox"].includes(active.id)&&(active.color==="w"||active.color==="b")?active:null,wx78:effects.wx78??null,maxwell:effects.maxwell??null,wanda:{w:Number(effects.wanda?.w??0),b:Number(effects.wanda?.b??0)}};
}

export function openSession(source: SessionSpec | SaveV2, dependencies: { clock?: Clock; rng?: SeededRng } = {}): GameSession {
  const now = dependencies.clock?.now() ?? Date.now();
  if ("schemaVersion" in source) {
    if (source.schemaVersion !== 2 || source.checksum !== stableHash(source.state)) throw new Error("Invalid or corrupt v2 save");
    const state = clone(source.state);normalizeLoadedState(state); applyOfflineProgress(state, now); return new Session(state);
  }
  return new Session(createState(source, now));
}

export function chooseBotMove(session: GameSession, color: Color, elo?: number): MoveCommand | DropCommand | null {
  return chooseBotCommand(session,color==="w"?"white":"black", elo) as MoveCommand|DropCommand|null;
}

export function actorForTurn(turn:TurnColor,fourPlayer=false):ActorId{return fourPlayer?fourActor(turn as FourColor):turn==="w"?"white":"black";}
export function sessionFen(session:GameSession):string|null{
  const state=session.snapshot().state;if(state.multi||state.bughouse||state.board.board.length!==64)return null;
  if(state.board.board.some((piece)=>piece&&["m","c","M","C"].includes(piece)))return null;
  const ranks:string[]=[];for(let rank=0;rank<8;rank++){let empty=0,text="";for(let file=0;file<8;file++){const piece=state.board.board[rank*8+file];if(!piece||piece.toLowerCase()==="x")empty++;else{if(empty){text+=empty;empty=0;}text+=piece;}}if(empty)text+=empty;ranks.push(text);}
  let castling="";
  if(rules(state).has("chess960")){
    if(state.board.castling.wk)castling+=String.fromCharCode(65+col(state.board.castleSource.wKingRook));if(state.board.castling.wq)castling+=String.fromCharCode(65+col(state.board.castleSource.wQueenRook));
    if(state.board.castling.bk)castling+=String.fromCharCode(97+col(state.board.castleSource.bKingRook));if(state.board.castling.bq)castling+=String.fromCharCode(97+col(state.board.castleSource.bQueenRook));
  }else{if(state.board.castling.wk)castling+="K";if(state.board.castling.wq)castling+="Q";if(state.board.castling.bk)castling+="k";if(state.board.castling.bq)castling+="q";}
  return `${ranks.join("/")} ${state.board.turn} ${castling||"-"} ${state.board.enPassant===null?"-":squareOf(state.board.enPassant)} ${state.board.halfmove} ${state.board.fullmove}`;
}

function simulateParallelCourt(seed:number,doctrine:string):{winner:Color|null;result:string;moves:number}{
  const game=openSession({mode:"battle",variant:"standard",seed}),rng=new SeededRng(seed^0xa5a5a5a5);let moves=0;
  while(game.view("public").status==="active"&&moves<800){const publicView=game.view("public"),actor=actorForTurn(publicView.turn),view=game.view(actor),ordered=orderedBotMoves(view);if(!ordered.length)break;let pool=ordered;if(doctrine==="aggressive"){const captures=ordered.filter((move)=>Boolean(view.board[indexOf(move.to)]));if(captures.length)pool=captures;}else if(doctrine==="positional")pool=ordered.slice(0,Math.min(8,ordered.length));const move=pool[Math.floor(rng.next()*pool.length)]!,result=game.submit(actor,`parallel-${moves}`,view.sequence,botCommand(move));if(!result.accepted)break;moves++;}
  const view=game.view("public");if(view.status==="complete")return{winner:view.winner,result:view.result??"Parallel court complete.",moves};const score=botScore(game,"white"),winner=score>250?"w":score< -250?"b":null;return{winner,result:winner==="w"?"Ivory wins by parallel adjudication.":winner==="b"?"Obsidian wins by parallel adjudication.":"Parallel court drawn by adjudication.",moves};
}
export function activeActors(session:GameSession):ActorId[]{
  const state=session.snapshot().state;
  if(state.mode==="joker-classic"){if(state.modeState.pendingRewards.w)return["white"];if(state.modeState.pendingRewards.b)return["black"];}
  if(state.bughouse)return state.bughouse.boards.map((board,index)=>bughouseActor(index as 0|1,board.turn));
  const view=session.view("public");return[actorForTurn(view.turn,view.boardSize===14)];
}

const BOT_VALUES:Readonly<Record<string,number>>={p:100,m:180,c:280,n:320,b:330,r:500,q:900,k:20_000,x:0};
interface BotBudget{nodes:number;limit:number;}

function botCommand(move:SessionView["legalMoves"][number]):GameCommand{
  if(move.drop)return{type:"drop",piece:move.drop as Exclude<PieceType,"k">,to:move.to};const command:MoveCommand={type:"move",from:move.from!,to:move.to,promotion:(move.promotion as MoveCommand["promotion"])??"q"};if(move.special)command.special=move.special;return command;
}

function botScore(session:GameSession,root:ActorId):number{
  const view=session.view(root),rootColor=actorColor(root);
  if(view.status==="complete")return view.winner===null?0:(view.winner===rootColor?100_000:-100_000);
  if(!rootColor||view.boardSize!==8)return 0;
  let material=0,position=0;
  for(let index=0;index<view.board.length;index++){
    const piece=view.board[index];if(!piece||piece.length!==1)continue;
    const sign=colorOf(piece)===rootColor?1:-1,type=typeOf(piece),value=BOT_VALUES[type]??0;
    material+=sign*value;
    const distance=Math.abs(3.5-col(index))+Math.abs(3.5-row(index));position+=sign*Math.round((7-distance)*(type==="p"||type==="m"?2:type==="n"||type==="b"||type==="c"?4:1));
  }
  const reserve=(color:Color)=>Object.entries(view.reserves[color]).reduce((sum,[piece,count])=>sum+(BOT_VALUES[piece]??0)*count,0);
  material+=(reserve(rootColor)-reserve(opposite(rootColor)))*.8;
  if(view.variant==="antichess")material=-material;
  return material+position+(view.checksGiven[rootColor]-view.checksGiven[opposite(rootColor)])*180;
}

function orderedBotMoves(view:SessionView):SessionView["legalMoves"]{
  const target=(move:SessionView["legalMoves"][number])=>{const index=view.boardSize===8?indexOf(move.to):fourIndex(move.to),piece=view.board[index];return piece?BOT_VALUES[piece.at(-1)!.toLowerCase()]??0:0;};
  return [...view.legalMoves].sort((a,b)=>target(b)-target(a)||`${a.from??a.drop}${a.to}`.localeCompare(`${b.from??b.drop}${b.to}`));
}

function botSearch(session:GameSession,root:ActorId,depth:number,alpha:number,beta:number,budget:BotBudget,path:string):number{
  if(depth===0||budget.nodes>=budget.limit)return botScore(session,root);
  const publicView=session.view("public");if(publicView.status==="complete")return botScore(session,root);
  const actor=actorForTurn(publicView.turn),view=session.view(actor),moves=orderedBotMoves(view);if(!moves.length)return botScore(session,root);
  const maximizing=actor===root;let best=maximizing?-Infinity:Infinity;
  for(let index=0;index<moves.length&&budget.nodes<budget.limit;index++){
    const child=openSession(session.snapshot()),result=child.submit(actor,`bot-${path}-${index}`,view.sequence,botCommand(moves[index]!));if(!result.accepted)continue;
    budget.nodes++;const score=botSearch(child,root,depth-1,alpha,beta,budget,`${path}-${index}`);
    if(maximizing){best=Math.max(best,score);alpha=Math.max(alpha,best);}else{best=Math.min(best,score);beta=Math.min(beta,best);}if(beta<=alpha)break;
  }
  return Number.isFinite(best)?best:botScore(session,root);
}

export interface MoveAnnotation {
  symbol: "!!" | "!" | "!?" | "?!" | "?" | "??" | "(#)" | "(-)" | "";
  label: string;
  cpLoss: number;
  accuracy: number;
}

export function evaluateMoveQuality(before: GameSession, actor: ActorId, command: GameCommand): MoveAnnotation {
  const view = before.view(actor);
  if (view.boardSize !== 8 || command.type !== "move" && command.type !== "drop") {
    return { symbol: "", label: "Played", cpLoss: 0, accuracy: 92 };
  }
  const legal = view.legalMoves;
  if (legal.length <= 1) return { symbol: "(-)", label: "Forced / Only move", cpLoss: 0, accuracy: 100 };
  const beforeScore = botScore(before, actor);
  const playedChild = openSession(before.snapshot());
  const step = playedChild.submit(actor, `eval-played-${view.sequence}`, view.sequence, command);
  if (!step.accepted) return { symbol: "", label: "Played", cpLoss: 0, accuracy: 90 };
  if (playedChild.view("public").status === "complete" && playedChild.view("public").winner === actorColor(actor)) {
    return { symbol: "(#)", label: "Winning blow!", cpLoss: 0, accuracy: 100 };
  }
  const budget: BotBudget = { nodes: 0, limit: 160 };
  const playedScore = botSearch(playedChild, actor, 1, -Infinity, Infinity, budget, "eval-p");
  let bestScore = playedScore;
  const candidates = orderedBotMoves(view).slice(0, 12);
  for (let i = 0; i < candidates.length; i++) {
    const child = openSession(before.snapshot());
    if (!child.submit(actor, `eval-c-${i}`, view.sequence, botCommand(candidates[i]!)).accepted) continue;
    const sc = botScore(child, actor);
    if (sc > bestScore) bestScore = sc;
  }
  const cpLoss = Math.max(0, bestScore - playedScore);
  const accuracy = Math.max(10, Math.min(100, Math.round(100 * Math.exp(-cpLoss / 260))));
  if (cpLoss <= 15 && playedScore - beforeScore >= 180) return { symbol: "!!", label: "Brilliant tactical surge!", cpLoss, accuracy: 100 };
  if (cpLoss <= 20) return { symbol: "!", label: "Best / Strong move", cpLoss, accuracy: Math.max(95, accuracy) };
  if (cpLoss <= 65) return { symbol: "!?", label: "Interesting idea", cpLoss, accuracy: Math.max(84, accuracy) };
  if (cpLoss <= 140) return { symbol: "?!", label: "Inaccuracy", cpLoss, accuracy };
  if (cpLoss <= 280) return { symbol: "?", label: "Mistake", cpLoss, accuracy };
  return { symbol: "??", label: "Blunder", cpLoss, accuracy };
}

export function chooseBotCommand(session:GameSession,actor:ActorId,elo?:number):GameCommand|null{
  const view=session.view(actor),color=actorColor(actor);if(view.mode==="joker-classic"&&color){const state=view.modeState as any,reward=state.pendingRewards?.[color];if(reward){if(reward.kind==="luck")return{type:"classic-reward",action:"keep"};const definition=JOKERS.find(({id})=>id===reward.id),owned:string[]=state.jokers[color];if(!definition||(!definition.stackable&&owned.includes(reward.id)))return{type:"classic-reward",action:"discard"};if(owned.length<5)return{type:"classic-reward",action:"keep"};const rank=(rarity:CardRarity)=>["common","uncommon","rare","ultra","legendary"].indexOf(rarity),replaceIndex=owned.findIndex((id)=>JOKERS.find((joker)=>joker.id===id)?.rarity==="common");return replaceIndex>=0&&rank(reward.rarity)>0?{type:"classic-reward",action:"keep",replaceIndex}:{type:"classic-reward",action:"discard"};}}
  let moves=orderedBotMoves(view);if(view.mode==="regicide-eternal"){const doctrine=String(view.modeState.doctrine);if(doctrine==="aggressive")moves=[...moves].sort((a,b)=>Number(Boolean(view.board[indexOf(b.to)]))-Number(Boolean(view.board[indexOf(a.to)])));else if(doctrine==="chaotic"&&moves.length){const offset=view.sequence%moves.length;moves=[...moves.slice(offset),...moves.slice(0,offset)];}}if(!moves.length)return null;
  if(view.boardSize!==8||actorColor(actor)===null)return botCommand(moves[0]!);
  let selected=moves[0]!,best=-Infinity;const idle=view.modeState as {upgrades?:{library?:number};reliquary?:{tactics?:number}},library=view.mode==="regicide-eternal"?Number(idle.upgrades?.library??0)+Number(idle.reliquary?.tactics??0):0;
  const eloDepth = elo !== undefined ? (elo < 900 ? 1 : elo < 1700 ? 2 : 3) : Math.min(5, 3 + Math.floor(library / 5));
  const maxDepth = view.mode === "regicide-eternal" ? Math.min(5, 3 + Math.floor(library / 5)) : eloDepth;
  const budget:BotBudget={nodes:0,limit:elo!==undefined&&elo<1200?320:900+library*150};
  const scored: Array<{ move: SessionView["legalMoves"][number]; score: number }> = [];
  for(let depth=1;depth<=maxDepth&&budget.nodes<budget.limit;depth++){
    let depthBest=selected,depthScore=-Infinity;
    scored.length = 0;
    for(let index=0;index<moves.length&&budget.nodes<budget.limit;index++){
      const child=openSession(session.snapshot()),result=child.submit(actor,`bot-root-${depth}-${index}`,view.sequence,botCommand(moves[index]!));if(!result.accepted)continue;
      budget.nodes++;const score=botSearch(child,actor,depth-1,-Infinity,Infinity,budget,`${depth}-${index}`);
      scored.push({ move: moves[index]!, score });
      if(score>depthScore){depthScore=score;depthBest=moves[index]!;}
    }
    if(Number.isFinite(depthScore)){best=depthScore;selected=depthBest;}if(Math.abs(best)>=99_000)break;
  }
  if (elo !== undefined && elo < 2400 && scored.length > 1) {
    const noise = Math.max(0, (2400 - elo) * 0.14);
    const rng = new SeededRng((view.sequence + 1) * 2654435761 ^ (elo >>> 0));
    let bestNoisy = -Infinity;
    for (const entry of scored) {
      const adjusted = entry.score + (rng.next() - 0.5) * 2 * noise;
      if (adjusted > bestNoisy) {
        bestNoisy = adjusted;
        selected = entry.move;
      }
    }
  }
  return botCommand(selected);
}
