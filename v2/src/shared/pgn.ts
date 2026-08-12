import type { GameCommand, SemanticEvent, SessionView } from "../core/session";

const FILES="abcdefgh";
function index(square:string):number{return(8-Number(square[1]))*8+FILES.indexOf(square[0]!);}
function sameSide(piece:string,other:string):boolean{return(piece===piece.toUpperCase())===(other===other.toUpperCase());}

export function sanMove(view:SessionView,command:GameCommand,events:readonly SemanticEvent[]):string{
  if(command.type!=="move")return command.type==="drop"?`${command.piece.toUpperCase()}@${command.to}`:"";
  const from=index(command.from),to=index(command.to),piece=view.board[from];if(!piece)return`${command.from}${command.to}`;
  const castle=events.find(event=>event.type==="castle");let san="";
  if(castle)san=castle.side==="king"?"O-O":"O-O-O";
  else{
    const type=piece.toLowerCase(),target=view.board[to],capture=Boolean(target)||type==="p"&&command.from[0]!==command.to[0],letter=type==="p"?"":type.toUpperCase();let disambiguation="";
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
