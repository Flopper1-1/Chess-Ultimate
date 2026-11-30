import type { ModeId } from "./modes";
import type { SemanticEvent, VariantId } from "../core/session";

export interface AchievementDefinition{id:string;name:string;description:string;icon?:string;difficulty?:"Trivial"|"Easy"|"Mild"|"Hard"|"Insane"|"Accidental";source?:"v2"|"battle"|"balatro"|"meta";}
export interface AchievementLedger{unlocked:Record<string,string>;stats:{gamesStarted:number;moves:number;captures:number;checks:number;mates:number;wins?:number;losses?:number;draws?:number;brilliants?:number;blunders?:number;longestGame?:number;};}
export const ACHIEVEMENTS:readonly AchievementDefinition[]=[
  {id:"first-court",name:"Enter the Court",description:"Begin any finished edition.",icon:"🏰",difficulty:"Trivial",source:"v2"},{id:"first-blood",name:"First Blood",description:"Make a capture.",icon:"⚔️",difficulty:"Trivial",source:"v2"},{id:"royal-threat",name:"Royal Threat",description:"Give check.",icon:"👑",difficulty:"Easy",source:"v2"},{id:"checkmate",name:"Court Sealed",description:"Win by checkmate.",icon:"⚡",difficulty:"Easy",source:"v2"},
  {id:"battle-born",name:"Battle Born",description:"Begin Battle Edition.",icon:"🗡️",difficulty:"Trivial",source:"v2"},{id:"occult-deal",name:"Occult Deal",description:"Receive a Classic reward.",icon:"🃏",difficulty:"Easy",source:"v2"},{id:"court-cleared",name:"Court Conqueror",description:"Defeat a Crown Run King.",icon:"👑",difficulty:"Mild",source:"v2"},{id:"ascended",name:"Eternal Crown",description:"Ascend in Regicide Eternal.",icon:"☠",difficulty:"Hard",source:"v2"},
] as const;

export const LEGACY_ACHIEVEMENTS:readonly AchievementDefinition[]=[
  {id:"first_blood",icon:"⚔️",name:"First Blood (Classic)",difficulty:"Trivial",description:"Make your first capture.",source:"battle"},
  {id:"brilliant",icon:"💡",name:"Brilliant!",difficulty:"Insane",description:"Play a brilliant move (!!).",source:"battle"},
  {id:"checkmate_v1",icon:"👑",name:"Checkmate!",difficulty:"Easy",description:"Win your first game.",source:"battle"},
  {id:"castle_king",icon:"🏰",name:"Fortified",difficulty:"Easy",description:"Castle kingside.",source:"battle"},
  {id:"promotion",icon:"⭐",name:"Crowned",difficulty:"Easy",description:"Promote a pawn.",source:"battle"},
  {id:"check10",icon:"🎯",name:"Relentless",difficulty:"Hard",description:"Give check 10 times total.",source:"battle"},
  {id:"win5",icon:"🏆",name:"Veteran",difficulty:"Mild",description:"Win 5 games.",source:"battle"},
  {id:"blunder_lose",icon:"💀",name:"Lesson Learned",difficulty:"Accidental",description:"Blunder and lose.",source:"battle"},
  {id:"long_game",icon:"⏱️",name:"Marathon",difficulty:"Mild",description:"Play a game with 40+ moves.",source:"battle"},
  {id:"sacrifice",icon:"🔥",name:"The Sacrifice",difficulty:"Accidental",description:"Sacrifice your queen.",source:"battle"},
  {id:"en_passant",icon:"👻",name:"En Passant!",difficulty:"Hard",description:"Capture en passant.",source:"battle"},
  {id:"speedrun",icon:"⚡",name:"Speedrun",difficulty:"Insane",description:"Win in under 15 moves.",source:"battle"},
  {id:"resourceful",icon:"🧰",name:"Resourceful",difficulty:"Mild",description:"Go 10 of your moves without losing a piece.",source:"battle"},
  {id:"quick_check",icon:"🚨",name:"Quick Check",difficulty:"Mild",description:"Give check within 10 moves.",source:"battle"},
  {id:"win50",icon:"🎖️",name:"Seasoned Player",difficulty:"Mild",description:"Win 50 games.",source:"battle"},
  {id:"chess960_win",icon:"🔀",name:"Chess960",difficulty:"Easy",description:"Win a game of Chess960.",source:"battle"},
  {id:"three_check_win",icon:"3️⃣",name:"Three-Check-Chess",difficulty:"Easy",description:"Win a game of Three-Check-Chess.",source:"battle"},
  {id:"five_check",icon:"5️⃣",name:"Five-Check-Chess",difficulty:"Mild",description:"Win Three-Check while you are on your last check.",source:"battle"},
  {id:"atomic_win",icon:"☢️",name:"Atomic Chess",difficulty:"Easy",description:"Win a game of Atomic Chess.",source:"battle"},
  {id:"nuclear_explosion",icon:"💥",name:"Nuclear Explosion!",difficulty:"Hard",description:"Capture 4 pieces with one explosion.",source:"battle"},
  {id:"hill_win",icon:"⛰️",name:"King of the Hill",difficulty:"Easy",description:"Win a game of King of the Hill.",source:"battle"},
  {id:"fog_win",icon:"🌫️",name:"Fog of War Chess",difficulty:"Mild",description:"Win a game of Fog of War Chess.",source:"battle"},
  {id:"antichess_win",icon:"🙃",name:"Antichess",difficulty:"Easy",description:"Win a game of Antichess.",source:"battle"},
  {id:"crazyhouse_win",icon:"🏚️",name:"Crazyhouse",difficulty:"Mild",description:"Win a game of Crazyhouse.",source:"battle"},
  {id:"crazycheck",icon:"🧩",name:"Crazycheck!",difficulty:"Hard",description:"Checkmate by dropping a piece in Crazyhouse.",source:"battle"},
  {id:"jokers_gambit_win",icon:"🃏",name:"Joker's Gambit",difficulty:"Easy",description:"Win a game of Joker's Gambit.",source:"balatro"},
  {id:"legendary_card",icon:"🌟",name:"Legendary",difficulty:"Hard",description:"Obtain a legendary card.",source:"balatro"},
  {id:"ultra_card",icon:"💎",name:"Ultra-rare",difficulty:"Hard",description:"Obtain an ultra-rare card.",source:"balatro"},
  {id:"we_are_chess",icon:"♟️",name:"We are Chess",difficulty:"Insane",description:"Collect every achievement for Chess Ultimate.",source:"meta"},
] as const;

export const ALL_ACHIEVEMENTS:readonly AchievementDefinition[]=[...ACHIEVEMENTS,...LEGACY_ACHIEVEMENTS];

export function emptyLedger():AchievementLedger{return{unlocked:{},stats:{gamesStarted:0,moves:0,captures:0,checks:0,mates:0}};}
export function updateAchievements(ledger:AchievementLedger,mode:ModeId,events:readonly SemanticEvent[],started=false,now=new Date().toISOString()):string[]{
  const ids:string[]=[];const unlock=(id:string)=>{if(!ledger.unlocked[id]){ledger.unlocked[id]=now;ids.push(id);}};
  if(started){ledger.stats.gamesStarted++;unlock("first-court");if(mode==="battle")unlock("battle-born");}
  for(const event of events){if(event.type==="move")ledger.stats.moves++;if(event.type==="capture"){ledger.stats.captures++;unlock("first-blood");}if(event.type==="check"){ledger.stats.checks++;unlock("royal-threat");}if(event.type==="game-over"&&/checkmate/i.test(event.result)){ledger.stats.mates++;unlock("checkmate");}if(event.type==="card-reward")unlock("occult-deal");if(event.type==="reward"&&event.crowns)unlock("court-cleared");if(event.type==="prestige")unlock("ascended");}
  return ids;
}
export function updateExtendedAchievements(ledger:AchievementLedger,context:{mode:ModeId;variant:VariantId;modifiers:readonly VariantId[];events:readonly SemanticEvent[];plyCount:number;annotationSymbol?:string;won?:boolean;lost?:boolean;drew?:boolean;checksAgainstPlayer?:number;now?:string}):string[]{
  const now=context.now??new Date().toISOString(),ids:string[]=[];
  const unlock=(id:string)=>{if(!ledger.unlocked[id]){ledger.unlocked[id]=now;ids.push(id);}};
  const rules=new Set([context.variant,...context.modifiers]);
  if(context.annotationSymbol==="!!"){ledger.stats.brilliants=(ledger.stats.brilliants??0)+1;unlock("brilliant");}
  if(context.annotationSymbol==="??"){ledger.stats.blunders=(ledger.stats.blunders??0)+1;}
  if(context.plyCount>=(ledger.stats.longestGame??0))ledger.stats.longestGame=context.plyCount;
  if(context.plyCount>=80)unlock("long_game");
  for(const event of context.events){
    if(event.type==="capture")unlock("first_blood");
    if(event.type==="castle"&&event.side==="king")unlock("castle_king");
    if(event.type==="promotion")unlock("promotion");
    if(event.type==="check"){
      if(ledger.stats.checks>=10)unlock("check10");
      if(context.plyCount<=20)unlock("quick_check");
    }
    if(event.type==="explosion"&&event.squares.length>=5)unlock("nuclear_explosion");
    if(event.type==="card-reward"){
      if(event.rarity==="legendary")unlock("legendary_card");
      if(event.rarity==="ultra")unlock("ultra_card");
    }
    if(event.type==="game-over"){
      if(context.won){
        ledger.stats.wins=(ledger.stats.wins??0)+1;
        unlock("checkmate_v1");
        if((ledger.stats.wins??0)>=5)unlock("win5");
        if((ledger.stats.wins??0)>=50)unlock("win50");
        if(context.plyCount>0&&context.plyCount<=30)unlock("speedrun");
        if(rules.has("chess960"))unlock("chess960_win");
        if(rules.has("three_check")){unlock("three_check_win");if((context.checksAgainstPlayer??0)>=2)unlock("five_check");}
        if(rules.has("atomic"))unlock("atomic_win");
        if(rules.has("king_of_the_hill"))unlock("hill_win");
        if(rules.has("fog_of_war"))unlock("fog_win");
        if(rules.has("antichess"))unlock("antichess_win");
        if(rules.has("crazyhouse")){unlock("crazyhouse_win");if(context.events.some(e=>e.type==="drop")&&/checkmate/i.test(event.result))unlock("crazycheck");}
        if(context.mode==="joker-classic")unlock("jokers_gambit_win");
      }else if(context.lost){
        ledger.stats.losses=(ledger.stats.losses??0)+1;
        if((ledger.stats.blunders??0)>0)unlock("blunder_lose");
      }else if(context.drew){
        ledger.stats.draws=(ledger.stats.draws??0)+1;
      }
    }
  }
  const nonMeta=ALL_ACHIEVEMENTS.filter(a=>a.id!=="we_are_chess");
  if(nonMeta.every(a=>Boolean(ledger.unlocked[a.id])))unlock("we_are_chess");
  return ids;
}
export function achievementProgress(ledger:AchievementLedger):Array<AchievementDefinition&{unlockedAt:string|null}>{return ACHIEVEMENTS.map(item=>({...item,unlockedAt:ledger.unlocked[item.id]??null}));}
export function allAchievementProgress(ledger:AchievementLedger):Array<AchievementDefinition&{unlockedAt:string|null}>{return ALL_ACHIEVEMENTS.map(item=>({...item,unlockedAt:ledger.unlocked[item.id]??null}));}
