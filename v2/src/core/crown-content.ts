import type { VariantId } from "./session";

export type TacticEffect = "favor" | "transmute" | "banish" | "reroll";
export interface Tactic { id: string; name: string; effect: TacticEffect; power: number; }
export interface Relic { id: string; name: string; favorMultiplier: number; }
export interface RoyalDecree { id: string; name: string; description: string; rule?: VariantId; }

const tacticNames = [
  "Pawn's Ransom","Knight's Oath","Ashen Feint","Veiled Advance","Iron Reserve","Royal Exchange",
  "Gambler's File","Bishop's Lantern","Rook's Toll","Crown's Mercy","Black Chapel","Last Procession",
  "Ember Fork","Silent Rank","Throne Tax","False Coronation","Grave Tempo","Mirror March",
  "King's Due","Widow's Pin","Sable Sacrifice","Fortress Key","Court Intrigue","Moonlit Skewer",
  "Hollow Triumph","Velvet Trap","Ossuary Map","Iron Reprieve","Ash Dividend","Veil Contract",
  "Royal Reversal","Cinder Claim","Phantom Levy","Broken Scepter","Final Audience","Crownfire"
] as const;
export const CROWN_TACTICS: readonly Tactic[] = tacticNames.map((name, index) => ({
  id: `tactic-${String(index + 1).padStart(2, "0")}`,
  name,
  effect: (["favor","transmute","banish","reroll"] as const)[index % 4],
  power: 3 + index % 6,
}));

const relicNames = [
  "Iron Signet","Ashen Rosary","Veiled Lens","Pawn Reliquary","Ivory Hourglass","Obsidian Ledger",
  "Thorn Crown","Bell of First Blood","Bishop's Seal","Knight's Spur","Rook Keystone","Queen's Shroud",
  "Kingmaker Coin","Censer of Odds","Broken Compass","Waxen Testament","Red Archive","Silent Diadem",
  "Grave Standard","Court Astrolabe","Royal Abacus","Cinder Chalice","Mirror Reliquary","Last Crown"
] as const;
export const CROWN_RELICS: readonly Relic[] = relicNames.map((name, index) => ({
  id: `relic-${String(index + 1).padStart(2, "0")}`,
  name,
  favorMultiplier: 1.05 + (index % 5) * .05,
}));

export const ROYAL_DECREES: readonly RoyalDecree[] = [
  { id:"decree-cinders",name:"The Cinder Law",description:"Every capture detonates its court.",rule:"atomic" },
  { id:"decree-mists",name:"The Veiled Law",description:"Only squares your army can witness are revealed.",rule:"fog_of_war" },
  { id:"decree-bells",name:"The Three Bells",description:"Three checks end the audience.",rule:"three_check" },
  { id:"decree-throne",name:"The Open Throne",description:"A king reaching the center claims victory.",rule:"king_of_the_hill" },
  { id:"decree-stone",name:"The Petrifying Hand",description:"Captured ground hardens into impassable stone.",rule:"petrified" },
  { id:"decree-debt",name:"The Debt of Blood",description:"The court pays double Favor for captures." },
  { id:"decree-closed",name:"The Closed Gate",description:"Neither king may castle." },
  { id:"decree-poor",name:"The Pauper King",description:"Pawn captures pay a royal premium." },
  { id:"decree-last",name:"The Last Coronation",description:"All secured Crowns are doubled if this King falls." },
];

export const CROWN_FENS: readonly string[] = [
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 2 3",
  "rnbqkbnr/ppp1pppp/8/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 1 3",
  "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5",
  "rnbq1rk1/pp2bppp/2p1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQK2R w KQ - 4 7",
  "r1bqk2r/pp1n1ppp/2pbpn2/8/2BPP3/2N2N2/PPP2PPP/R1BQ1RK1 w kq - 3 7",
  "r2q1rk1/ppp1bppp/2npbn2/8/2B1P3/2NP1N2/PPP2PPP/R1BQR1K1 w - - 5 9",
  "r1bq1rk1/pp2nppp/2np4/2p1p3/4P3/2PP1N2/PP1N1PPP/R1BQR1K1 w - - 4 9",
  "2rq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2P1PN2/PP1NBPPP/R2Q1RK1 w - - 2 10",
  "r2q1rk1/1pp1bppp/p1npbn2/8/2BPP3/2N2N2/PP3PPP/R1BQR1K1 w - - 3 10"
];
