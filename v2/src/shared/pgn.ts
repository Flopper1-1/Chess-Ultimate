import { actorForTurn, openSession, VARIANT_MODIFIERS, type GameCommand, type GameSession, type PieceType, type SaveV2, type SemanticEvent, type SessionView, type VariantId } from "../core/session";

const FILES="abcdefgh";
function index(square:string):number{return(8-Number(square[1]))*8+FILES.indexOf(square[0]!);}
function sameSide(piece:string,other:string):boolean{return(piece===piece.toUpperCase())===(other===other.toUpperCase());}
function cleanSan(text:string):string{return String(text||"").replace(/[!?]+/g,"").replace(/[+#]+/g,"").replace(/=/g,"").replace(/^0-0-0$/i,"O-O-O").replace(/^0-0$/i,"O-O").trim();}

export function sanMove(view:SessionView,command:GameCommand,events:readonly SemanticEvent[]):string{
  if(command.type!=="move")return command.type==="drop"?`${command.piece.toUpperCase()}@${command.to}`:"";
  const from=index(command.from),to=index(command.to),piece=view.board[from];if(!piece)return`${command.from}${command.to}`;
  const castle=events.find(event=>event.type==="castle");let san="";
  if(castle)san=castle.side==="king"?"O-O":"O-O-O";
  else{
    const type=piece.toLowerCase(),target=view.board[to],capture=Boolean(target)||events.some(event=>event.type==="capture")||type==="p"&&command.from[0]!==command.to[0],letter=type==="p"?"":type.toUpperCase();let disambiguation="";
    if(type!=="p"){
      const rivals=view.legalMoves.filter(move=>move.from&&move.from!==command.from&&move.to===command.to&&view.board[index(move.from)]?.toLowerCase()===type&&sameSide(piece,view.board[index(move.from)]!));
      if(rivals.length){const fileUnique=!rivals.some(move=>move.from![0]===command.from[0]),rankUnique=!rivals.some(move=>move.from![1]===command.from[1]);disambiguation=fileUnique?command.from[0]!:rankUnique?command.from[1]!:command.from;}
    }
    const promotion=events.find(event=>event.type==="promotion");
    san=`${letter}${type==="p"&&capture?command.from[0]:disambiguation}${capture?"x":""}${command.to}${promotion?`=${promotion.piece.at(-1)!.toUpperCase()}`:""}`;
  }
  if(events.some(event=>event.type==="game-over"&&/checkmate/i.test(event.result)))return`${san}#`;
  if(events.some(event=>event.type==="check"))return`${san}+`;
  return san;
}

export function exportPgn(view:SessionView,moves:readonly string[],event="Chess Ultimate v2"):string{
  const result=view.winner==="w"?"1-0":view.winner==="b"?"0-1":view.status==="complete"?"1/2-1/2":"*",body:string[]=[];
  for(let index=0;index<moves.length;index+=2)body.push(`${index/2+1}. ${moves[index]??""}${moves[index+1]?` ${moves[index+1]}`:""}`);
  return[`[Event "${event}"]`,`[Variant "${view.variant}"]`,`[Result "${result}"]`,"",`${body.join(" ")} ${result}`].join("\n").trim();
}

export function tokenizePgn(pgn:string):string[]{
  return String(pgn||"")
    .replace(/\{[^}]*\}/g," ")
    .replace(/\[[^\]]*\]/g," ")
    .replace(/\([^)]*\)/g," ")
    .split(/\s+/)
    .map(token=>token.trim().replace(/^\d+\.(\.\.)?/,"").trim())
    .filter(Boolean)
    .filter(token=>!/^\d+\.(\.\.)?$/.test(token))
    .filter(token=>!/^\$\d+$/.test(token))
    .filter(token=>!/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token));
}

export function importPgn(pgn:string,seed=1):{session:GameSession;moves:string[];snapshots:SaveV2[];variant:VariantId}{
  const variantMatch=/\[Variant\s+"([^"]+)"\]/i.exec(pgn);
  const fenMatch=/\[FEN\s+"([^"]+)"\]/i.exec(pgn);
  const rawVariant=(variantMatch?.[1]?.toLowerCase().replace(/[\s-]+/g,"_")??"standard") as VariantId;
  const variant:VariantId=rawVariant in VARIANT_MODIFIERS?rawVariant:"standard";
  const session=openSession({mode:"battle",variant,seed,initialFen:fenMatch?.[1]});
  const tokens=tokenizePgn(pgn),moves:string[]=[],snapshots:SaveV2[]=[session.snapshot()];
  for(let stepIndex=0;stepIndex<tokens.length;stepIndex++){
    const token=tokens[stepIndex]!,cleaned=cleanSan(token),lower=cleaned.toLowerCase();
    const publicView=session.view("public");if(publicView.status==="complete")break;
    const actor=actorForTurn(publicView.turn,publicView.boardSize===14),view=session.view(actor);
    let matchedCommand:GameCommand|null=null,matchedSan="";
    for(const legal of view.legalMoves){
      const command:GameCommand=legal.drop
        ?{type:"drop",piece:legal.drop as Exclude<PieceType,"k">,to:legal.to}
        :{type:"move",from:legal.from!,to:legal.to,promotion:(legal.promotion as "q"|"r"|"b"|"n"|undefined)??undefined,special:legal.special};
      const probe=openSession(session.snapshot());
      const res=probe.submit(actor,`pgn-probe-${stepIndex}`,view.sequence,command);
      if(!res.accepted)continue;
      const san=sanMove(view,command,res.events),sanClean=cleanSan(san),coord=command.type==="move"?`${command.from}${command.to}${command.promotion??""}`.toLowerCase():`${command.piece}@${command.to}`.toLowerCase();
      if(sanClean===cleaned||sanClean.toLowerCase()===lower||coord===lower||(legal.promotion&&sanClean.replace(/[QRBN]$/i,"").toLowerCase()===lower)){
        matchedCommand=command;matchedSan=san;break;
      }
    }
    if(!matchedCommand)throw new Error(`Illegal or unrecognized PGN move at ply ${stepIndex+1}: "${token}"`);
    const result=session.submit(actor,`pgn-${stepIndex}`,view.sequence,matchedCommand);
    if(!result.accepted)throw new Error(`Rejected PGN move at ply ${stepIndex+1}: "${token}"`);
    moves.push(matchedSan);
    snapshots.push(session.snapshot());
  }
  return{session,moves,snapshots,variant};
}
