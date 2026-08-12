import type { ModeId } from "./modes";
import type { SemanticEvent } from "../core/session";

export interface AchievementDefinition{id:string;name:string;description:string;}
export interface AchievementLedger{unlocked:Record<string,string>;stats:{gamesStarted:number;moves:number;captures:number;checks:number;mates:number;};}
export const ACHIEVEMENTS:readonly AchievementDefinition[]=[
  {id:"first-court",name:"Enter the Court",description:"Begin any finished edition."},{id:"first-blood",name:"First Blood",description:"Make a capture."},{id:"royal-threat",name:"Royal Threat",description:"Give check."},{id:"checkmate",name:"Court Sealed",description:"Win by checkmate."},
  {id:"battle-born",name:"Battle Born",description:"Begin Battle Edition."},{id:"occult-deal",name:"Occult Deal",description:"Receive a Classic reward."},{id:"court-cleared",name:"Court Conqueror",description:"Defeat a Crown Run King."},{id:"ascended",name:"Eternal Crown",description:"Ascend in Regicide Eternal."},
] as const;
export function emptyLedger():AchievementLedger{return{unlocked:{},stats:{gamesStarted:0,moves:0,captures:0,checks:0,mates:0}};}
export function updateAchievements(ledger:AchievementLedger,mode:ModeId,events:readonly SemanticEvent[],started=false,now=new Date().toISOString()):string[]{
  const ids:string[]=[];const unlock=(id:string)=>{if(!ledger.unlocked[id]){ledger.unlocked[id]=now;ids.push(id);}};
  if(started){ledger.stats.gamesStarted++;unlock("first-court");if(mode==="battle")unlock("battle-born");}
  for(const event of events){if(event.type==="move")ledger.stats.moves++;if(event.type==="capture"){ledger.stats.captures++;unlock("first-blood");}if(event.type==="check"){ledger.stats.checks++;unlock("royal-threat");}if(event.type==="game-over"&&/checkmate/i.test(event.result)){ledger.stats.mates++;unlock("checkmate");}if(event.type==="card-reward")unlock("occult-deal");if(event.type==="reward"&&event.crowns)unlock("court-cleared");if(event.type==="prestige")unlock("ascended");}
  return ids;
}
export function achievementProgress(ledger:AchievementLedger):Array<AchievementDefinition&{unlockedAt:string|null}>{return ACHIEVEMENTS.map(item=>({...item,unlockedAt:ledger.unlocked[item.id]??null}));}
