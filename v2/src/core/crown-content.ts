import type { VariantId } from "./session";

export type TacticEffect = "favor" | "transmute" | "banish" | "reroll";
export interface Tactic { id:string; name:string; description:string; effect:TacticEffect; power:number; piece?:"p"|"n"|"b"|"r"|"q"; }
export type RelicEffect = "favor-multiplier" | "capture-bonus" | "pawn-bonus" | "queen-bonus" | "shop-discount" | "tactic-bonus";
export interface Relic { id:string; name:string; description:string; effect:RelicEffect; value:number; }
export interface RoyalDecree { id:string; name:string; description:string; rule?:VariantId; }
export interface CrownUnlock { id:string; name:string; description:string; crowns:number; kind:"house"|"starting-choice"|"pool"|"cosmetic"; }

const tactic=(number:number,name:string,description:string,effect:TacticEffect,power:number,piece?:Tactic["piece"]):Tactic=>({id:`tactic-${String(number).padStart(2,"0")}`,name,description,effect,power,piece});
export const CROWN_TACTICS:readonly Tactic[]=[
  tactic(1,"Pawn's Ransom","Gain 6 Favor immediately.","favor",6),
  tactic(2,"Knight's Oath","Raise your first Pawn into a Knight.","transmute",0,"n"),
  tactic(3,"Ashen Feint","Banish the enemy's first Pawn.","banish",0,"p"),
  tactic(4,"Veiled Advance","Replace the current reward or shop offer.","reroll",1),
  tactic(5,"Iron Reserve","Gain 9 Favor immediately.","favor",9),
  tactic(6,"Royal Exchange","Raise your first Pawn into a Bishop.","transmute",0,"b"),
  tactic(7,"Gambler's File","Banish the enemy's first Rook, or a Pawn if none remains.","banish",0,"r"),
  tactic(8,"Bishop's Lantern","Replace the current offer twice and keep the second result.","reroll",2),
  tactic(9,"Rook's Toll","Gain 12 Favor immediately.","favor",12),
  tactic(10,"Crown's Mercy","Raise your first Pawn into a Rook.","transmute",0,"r"),
  tactic(11,"Black Chapel","Banish the enemy's first Bishop, or a Pawn if none remains.","banish",0,"b"),
  tactic(12,"Last Procession","Replace the current offer three times and keep the last result.","reroll",3),
  tactic(13,"Ember Fork","Gain 8 Favor immediately.","favor",8),
  tactic(14,"Silent Rank","Raise your first Pawn into a Knight.","transmute",0,"n"),
  tactic(15,"Throne Tax","Banish the enemy's first Knight, or a Pawn if none remains.","banish",0,"n"),
  tactic(16,"False Coronation","Replace the current reward or shop offer.","reroll",1),
  tactic(17,"Grave Tempo","Gain 11 Favor immediately.","favor",11),
  tactic(18,"Mirror March","Raise your first Pawn into a Bishop.","transmute",0,"b"),
  tactic(19,"King's Due","Banish the enemy's first Pawn.","banish",0,"p"),
  tactic(20,"Widow's Pin","Replace the current offer twice and keep the second result.","reroll",2),
  tactic(21,"Sable Sacrifice","Gain 15 Favor immediately.","favor",15),
  tactic(22,"Fortress Key","Raise your first Pawn into a Rook.","transmute",0,"r"),
  tactic(23,"Court Intrigue","Banish the enemy's first Bishop, or a Pawn if none remains.","banish",0,"b"),
  tactic(24,"Moonlit Skewer","Replace the current offer three times and keep the last result.","reroll",3),
  tactic(25,"Hollow Triumph","Gain 10 Favor immediately.","favor",10),
  tactic(26,"Velvet Trap","Raise your first Pawn into a Knight.","transmute",0,"n"),
  tactic(27,"Ossuary Map","Banish the enemy's first Knight, or a Pawn if none remains.","banish",0,"n"),
  tactic(28,"Iron Reprieve","Replace the current reward or shop offer.","reroll",1),
  tactic(29,"Ash Dividend","Gain 14 Favor immediately.","favor",14),
  tactic(30,"Veil Contract","Raise your first Pawn into a Bishop.","transmute",0,"b"),
  tactic(31,"Royal Reversal","Banish the enemy's first Rook, or a Pawn if none remains.","banish",0,"r"),
  tactic(32,"Cinder Claim","Replace the current offer twice and keep the second result.","reroll",2),
  tactic(33,"Phantom Levy","Gain 18 Favor immediately.","favor",18),
  tactic(34,"Broken Scepter","Raise your first Pawn into a Queen.","transmute",0,"q"),
  tactic(35,"Final Audience","Banish the enemy's first Queen, or a Pawn if none remains.","banish",0,"q"),
  tactic(36,"Crownfire","Replace the current offer three times and keep the last result.","reroll",3),
];

const relic=(number:number,name:string,description:string,effect:RelicEffect,value:number):Relic=>({id:`relic-${String(number).padStart(2,"0")}`,name,description,effect,value});
export const CROWN_RELICS:readonly Relic[]=[
  relic(1,"Iron Signet","Captures yield 10% more Favor.","favor-multiplier",1.1),relic(2,"Ashen Rosary","Every capture yields 1 extra Favor.","capture-bonus",1),
  relic(3,"Veiled Lens","Pawn captures yield 3 extra Favor.","pawn-bonus",3),relic(4,"Pawn Reliquary","Tactics that grant Favor gain 2 power.","tactic-bonus",2),
  relic(5,"Ivory Hourglass","Shop prices fall by 2 Favor.","shop-discount",2),relic(6,"Obsidian Ledger","Queen captures yield 5 extra Favor.","queen-bonus",5),
  relic(7,"Thorn Crown","Captures yield 15% more Favor.","favor-multiplier",1.15),relic(8,"Bell of First Blood","Every capture yields 2 extra Favor.","capture-bonus",2),
  relic(9,"Bishop's Seal","Pawn captures yield 4 extra Favor.","pawn-bonus",4),relic(10,"Knight's Spur","Tactics that grant Favor gain 3 power.","tactic-bonus",3),
  relic(11,"Rook Keystone","Shop prices fall by 3 Favor.","shop-discount",3),relic(12,"Queen's Shroud","Queen captures yield 7 extra Favor.","queen-bonus",7),
  relic(13,"Kingmaker Coin","Captures yield 20% more Favor.","favor-multiplier",1.2),relic(14,"Censer of Odds","Every capture yields 3 extra Favor.","capture-bonus",3),
  relic(15,"Broken Compass","Pawn captures yield 5 extra Favor.","pawn-bonus",5),relic(16,"Waxen Testament","Tactics that grant Favor gain 4 power.","tactic-bonus",4),
  relic(17,"Red Archive","Shop prices fall by 4 Favor.","shop-discount",4),relic(18,"Silent Diadem","Queen captures yield 9 extra Favor.","queen-bonus",9),
  relic(19,"Grave Standard","Captures yield 25% more Favor.","favor-multiplier",1.25),relic(20,"Court Astrolabe","Every capture yields 4 extra Favor.","capture-bonus",4),
  relic(21,"Royal Abacus","Pawn captures yield 6 extra Favor.","pawn-bonus",6),relic(22,"Cinder Chalice","Tactics that grant Favor gain 5 power.","tactic-bonus",5),
  relic(23,"Mirror Reliquary","Shop prices fall by 5 Favor.","shop-discount",5),relic(24,"Last Crown","Queen captures yield 12 extra Favor.","queen-bonus",12),
];

export function crownShopCost(relicIds:readonly string[],itemId:string):number{
  const discount=relicIds.reduce((sum,id)=>sum+(CROWN_RELICS.find(relic=>relic.id===id)?.effect==="shop-discount"?CROWN_RELICS.find(relic=>relic.id===id)!.value:0),0);
  return Math.max(4,(itemId.startsWith("tactic-")?12:24)-discount);
}

export const ROYAL_DECREES:readonly RoyalDecree[]=[
  {id:"decree-cinders",name:"The Cinder Law",description:"Every capture detonates its court.",rule:"atomic"},{id:"decree-mists",name:"The Veiled Law",description:"Only squares your army can witness are revealed.",rule:"fog_of_war"},
  {id:"decree-bells",name:"The Three Bells",description:"Three checks end the audience.",rule:"three_check"},{id:"decree-throne",name:"The Open Throne",description:"A king reaching the center claims victory.",rule:"king_of_the_hill"},
  {id:"decree-stone",name:"The Petrifying Hand",description:"Captured ground hardens into impassable stone.",rule:"petrified"},{id:"decree-debt",name:"The Debt of Blood",description:"The court pays double Favor for captures."},
  {id:"decree-closed",name:"The Closed Gate",description:"Neither king may castle."},{id:"decree-poor",name:"The Pauper King",description:"Pawn captures pay a royal premium."},
  {id:"decree-last",name:"The Last Coronation",description:"The final King yields two Crowns."},
];

export const CROWN_UNLOCKS:readonly CrownUnlock[]=[
  {id:"unlock-iron",name:"House of Iron",description:"Opens the positional House.",crowns:0,kind:"house"},{id:"unlock-ash",name:"House of Ash",description:"Opens the aggressive House.",crowns:1,kind:"house"},{id:"unlock-veils",name:"House of Veils",description:"Opens the tactical House.",crowns:2,kind:"house"},
  ...["Knight's Vow","Bishop's Vow","Rook's Vow","Queen's Vow"].map((name,index)=>({id:`unlock-start-${index+1}`,name,description:"Adds a new opening choice to future runs.",crowns:index+1,kind:"starting-choice" as const})),
  ...["Ember Archive","Silent Archive","Iron Archive","Royal Archive","Grave Archive"].map((name,index)=>({id:`unlock-pool-${index+1}`,name,description:"Adds new Tactics and Relics to future reward pools.",crowns:index+2,kind:"pool" as const})),
  ...["Ivory Halo","Ashen Trail","Veiled Board","Obsidian Crown","Cracked Throne","Final Procession"].map((name,index)=>({id:`unlock-cosmetic-${index+1}`,name,description:"Unlocks an original visual treatment.",crowns:index+1,kind:"cosmetic" as const})),
];

export const CROWN_FENS:readonly string[]=[
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 2 3","rnbqkbnr/ppp1pppp/8/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 1 3","r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5",
  "rnbq1rk1/pp2bppp/2p1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQK2R w KQ - 4 7","r1bqk2r/pp1n1ppp/2pbpn2/8/2BPP3/2N2N2/PPP2PPP/R1BQ1RK1 w kq - 3 7","r2q1rk1/ppp1bppp/2npbn2/8/2B1P3/2NP1N2/PPP2PPP/R1BQR1K1 w - - 5 9",
  "r1bq1rk1/pp2nppp/2np4/2p1p3/4P3/2PP1N2/PP1N1PPP/R1BQR1K1 w - - 4 9","2rq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2P1PN2/PP1NBPPP/R2Q1RK1 w - - 2 10","r2q1rk1/1pp1bppp/p1npbn2/8/2BPP3/2N2N2/PP3PPP/R1BQR1K1 w - - 3 10",
];
