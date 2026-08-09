export interface LegacyExport { schemaVersion: 1; exportedAt: string; sourceVersion: string; checksum?: string; values: Record<string, unknown>; }
export interface MigrationReport {
  hash: string;
  imported: string[];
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

function hashText(text: string): string {
  let first=0x811c9dc5,second=0x9e3779b9;
  for(let index=0;index<text.length;index++){const value=text.charCodeAt(index);first=Math.imul(first^value,0x01000193);second=Math.imul(second+value+index,0x85ebca6b);}
  return `${(first>>>0).toString(16).padStart(8,"0")}${(second>>>0).toString(16).padStart(8,"0")}`;
}

export function inspectLegacyExport(value: unknown): { export: LegacyExport; report: MigrationReport } {
  if(!value||typeof value!=="object")throw new Error("Migration export must be an object");
  const candidate=value as Partial<LegacyExport>;
  if(candidate.schemaVersion!==1||!candidate.values||typeof candidate.values!=="object"||Array.isArray(candidate.values))throw new Error("Unsupported migration schema");
  const imported:string[]=[],legacyOnly:string[]=[],unsupported:string[]=[],malformed:MigrationReport["malformed"]=[];
  for(const [key,record] of Object.entries(candidate.values)){
    if(key.startsWith("chessUltimate_saves_v1:")){
      if(!Array.isArray(record))malformed.push({key,reason:"save collection is not an array"});else imported.push(key);
    }else if(DIRECT_KEYS.has(key)){
      if(record===undefined)malformed.push({key,reason:"value is missing"});else imported.push(key);
    }else if(/^chessUltimate_(terraria|dontstarve|kerbal)_/.test(key))legacyOnly.push(key);
    else unsupported.push(key);
  }
  const progress=candidate.values.chessUltimate_global_progress_v1 as any;
  const achievementCount=progress?.achievements&&typeof progress.achievements==="object"?Object.keys(progress.achievements).length:0;
  const canonical=JSON.stringify(candidate.values),hash=hashText(canonical);
  return { export:{schemaVersion:1,exportedAt:String(candidate.exportedAt??""),sourceVersion:String(candidate.sourceVersion??"unknown"),checksum:candidate.checksum,values:candidate.values},report:{hash,imported,legacyOnly,unsupported,malformed,achievementCount} };
}
