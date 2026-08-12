export type IdleDoctrine="aggressive"|"positional"|"chaotic";
export type IdleMatchKind="League Match"|"Rival House"|"Throne Match"|"Ascension Ready";
export type IdleDecreeEffect="starting-souls"|"retain-library"|"retain-hourglass";
export interface IdleDecree{id:string;name:string;description:string;effect:IdleDecreeEffect;value:number;}

export const IDLE_DECREES:readonly IdleDecree[]=[
  {id:"decree-tithe",name:"The Gilded Tithe",description:"Begin the next season with 150 additional Souls.",effect:"starting-souls",value:150},
  {id:"decree-archive",name:"The Sealed Archive",description:"Keep one Black Library level through Ascension.",effect:"retain-library",value:1},
  {id:"decree-hourglass",name:"The Unbroken Hour",description:"Keep one Graven Hourglass level through Ascension.",effect:"retain-hourglass",value:1},
];

export const IDLE_UNLOCKS=[
  {id:"doctrine-aggressive",crowns:1,name:"Aggressive Doctrine"},{id:"doctrine-chaotic",crowns:2,name:"Chaotic Doctrine"},
  {id:"cosmetic-cinder",crowns:1,name:"Cinder Court"},{id:"cosmetic-silver",crowns:3,name:"Silver Procession"},{id:"cosmetic-eclipse",crowns:5,name:"Eclipse Throne"},
  {id:"start-soul-1",crowns:2,name:"Ancestral Purse I"},{id:"start-soul-2",crowns:4,name:"Ancestral Purse II"},{id:"start-soul-3",crowns:6,name:"Ancestral Purse III"},
] as const;

export function idleMatchKind(match:number):IdleMatchKind{return match>10?"Ascension Ready":match===10?"Throne Match":match>=8?"Rival House":"League Match";}
export function idleUnlocks(crowns:number):string[]{return IDLE_UNLOCKS.filter(unlock=>crowns>=unlock.crowns).map(({id})=>id);}
export function idleStartingSouls(crowns:number):number{return Math.min(150,Math.floor(crowns/2)*50);}

const OPENINGS:Readonly<Record<IdleDoctrine,readonly string[]>>={
  aggressive:["r1bqkbnr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"],
  positional:["rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4"],
  chaotic:["rnbqkb1r/ppp2ppp/5n2/3pp3/2P5/2N3P1/PP1PPP1P/R1BQKBNR w KQkq - 0 4"],
};
export function idleOpening(doctrine:IdleDoctrine,seed:number,season:number,library:number):string{
  const pool=OPENINGS[doctrine]??OPENINGS.positional;return pool[(seed+season+library)%pool.length]!;
}
