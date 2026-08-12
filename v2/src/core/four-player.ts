export type FourColor="b"|"g"|"r"|"y";
export type FourVariant="four_player_teams"|"four_player_ffa"|"chaturaji";
export interface FourMove{from:number;to:number;piece:string;captured?:string;promotion?:string;}
export interface FourPlayerState{variant:FourVariant;board:Array<string|null>;turnIndex:number;eliminated:FourColor[];result:string|null;}

export const FOUR_SIZE=14,FOUR_COLORS:readonly FourColor[]=["b","g","r","y"];
export const FOUR_NAMES:Record<FourColor,string>={b:"Blue",g:"Green",r:"Red",y:"Yellow"};
const STEP=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]] as const;
const KNIGHT=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]] as const;
const ROOK=[[-1,0],[1,0],[0,-1],[0,1]] as const,BISHOP=[[-1,-1],[-1,1],[1,-1],[1,1]] as const;
const idx=(row:number,col:number)=>row*FOUR_SIZE+col,rc=(square:number)=>({row:Math.floor(square/FOUR_SIZE),col:square%FOUR_SIZE});
export function fourVoid(row:number,col:number):boolean{return row<0||row>=FOUR_SIZE||col<0||col>=FOUR_SIZE||((row<3||row>=11)&&(col<3||col>=11));}
const color=(piece:string)=>piece[0] as FourColor,type=(piece:string)=>piece[1];
const allied=(state:FourPlayerState,first:FourColor,second:FourColor)=>first===second||(state.variant==="four_player_teams"&&((first==="b"||first==="y")&&(second==="b"||second==="y")||(first==="r"||first==="g")&&(second==="r"||second==="g")));
const updateResult=(state:FourPlayerState):boolean=>{const alive=FOUR_COLORS.filter((side)=>!state.eliminated.includes(side));if(state.variant==="four_player_teams"){if(state.eliminated.includes("r")&&state.eliminated.includes("g"))state.result="Blue and Yellow win.";else if(state.eliminated.includes("b")&&state.eliminated.includes("y"))state.result="Red and Green win.";}else if(alive.length===1)state.result=`${FOUR_NAMES[alive[0]]} wins.`;return Boolean(state.result);};
function advance(state:FourPlayerState):void{if(updateResult(state))return;for(let step=1;step<=4;step++){const next=(state.turnIndex+step)%4,side=FOUR_COLORS[next];if(state.eliminated.includes(side))continue;state.turnIndex=next;if(fourLegalMoves(state).length)return;state.eliminated.push(side);if(updateResult(state))return;}}

export function createFourPlayer(variant:FourVariant):FourPlayerState{
  const board=new Array<string|null>(FOUR_SIZE*FOUR_SIZE).fill(null),put=(r:number,c:number,piece:string)=>board[idx(r,c)]=piece;
  const red=["R","N","B","K","Q","B","N","R"],blue=["R","N","B","Q","K","B","N","R"],yellow=red,green=blue;
  for(let offset=0;offset<8;offset++){put(13,offset+3,`r${red[offset]}`);put(12,offset+3,"rP");put(0,offset+3,`b${blue[offset]}`);put(1,offset+3,"bP");put(offset+3,0,`y${yellow[offset]}`);put(offset+3,1,"yP");put(offset+3,13,`g${green[offset]}`);put(offset+3,12,"gP");}
  return{variant,board,turnIndex:0,eliminated:[],result:null};
}

function pseudo(state:FourPlayerState,side:FourColor):FourMove[]{
  const result:FourMove[]=[],eliminated=new Set(state.eliminated);
  const add=(from:number,row:number,col:number,promotion?:string)=>{if(fourVoid(row,col))return;const to=idx(row,col),target=state.board[to];if(!target||!allied(state,color(target),side))result.push({from,to,piece:state.board[from]!,captured:target??undefined,promotion});};
  const ray=(from:number,dr:number,dc:number)=>{let{row,col}=rc(from);row+=dr;col+=dc;while(!fourVoid(row,col)){const target=state.board[idx(row,col)];if(target&&allied(state,color(target),side))break;add(from,row,col);if(target)break;row+=dr;col+=dc;}};
  for(let from=0;from<state.board.length;from++){
    const piece=state.board[from];if(!piece||color(piece)!==side||eliminated.has(side))continue;const{row,col}=rc(from),pieceType=type(piece);
    if(pieceType==="K")for(const[dr,dc]of STEP)add(from,row+dr,col+dc);
    else if(pieceType==="N")for(const[dr,dc]of KNIGHT)add(from,row+dr,col+dc);
    else if(pieceType==="R"||pieceType==="Q")for(const[dr,dc]of ROOK)ray(from,dr,dc);
    if(pieceType==="B"||pieceType==="Q")for(const[dr,dc]of BISHOP)ray(from,dr,dc);
    if(pieceType==="P"){
      const dr=side==="r"?-1:side==="b"?1:0,dc=side==="y"?1:side==="g"?-1:0,promotes=(r:number,c:number)=>side==="r"?r<=2:side==="b"?r>=11:side==="y"?c>=11:c<=2;
      const oneR=row+dr,oneC=col+dc;if(!fourVoid(oneR,oneC)&&!state.board[idx(oneR,oneC)]){if(promotes(oneR,oneC))for(const next of["Q","R","B","N"])add(from,oneR,oneC,`${side}${next}`);else add(from,oneR,oneC);const start=side==="r"?row===12:side==="b"?row===1:side==="y"?col===1:col===12,twoR=row+2*dr,twoC=col+2*dc;if(start&&!fourVoid(twoR,twoC)&&!state.board[idx(twoR,twoC)])add(from,twoR,twoC);}
      const captures=dr?[ [dr,-1],[dr,1] ]:[[-1,dc],[1,dc]];for(const[cdr,cdc]of captures){const r=row+cdr,c=col+cdc,target=fourVoid(r,c)?null:state.board[idx(r,c)];if(target&&!allied(state,color(target),side)){if(promotes(r,c))for(const next of["Q","R","B","N"])add(from,r,c,`${side}${next}`);else add(from,r,c);}}
    }
  }
  return result;
}

function inCheck(state:FourPlayerState,side:FourColor):boolean{
  const king=state.board.indexOf(`${side}K`);if(king<0)return true;
  return FOUR_COLORS.some((attacker)=>!allied(state,attacker,side)&&!state.eliminated.includes(attacker)&&pseudo(state,attacker).some(({to})=>to===king));
}
export function fourLegalMoves(state:FourPlayerState):FourMove[]{
  const side=FOUR_COLORS[state.turnIndex];return pseudo(state,side).filter((move)=>{const copy=structuredClone(state);copy.board[move.from]=null;copy.board[move.to]=move.promotion??move.piece;if(move.captured&&type(move.captured)==="K")copy.eliminated.push(color(move.captured));return!inCheck(copy,side);});
}

export function applyFourMove(state:FourPlayerState,move:FourMove):void{
  state.board[move.from]=null;state.board[move.to]=move.promotion??move.piece;if(move.captured&&type(move.captured)==="K")state.eliminated.push(color(move.captured));
  advance(state);
}

export function resignFour(state:FourPlayerState,side:FourColor):void{if(state.eliminated.includes(side)||state.result)return;state.eliminated.push(side);if(FOUR_COLORS[state.turnIndex]===side)advance(state);else updateResult(state);}

export function fourSquare(index:number):string{return`${"abcdefghijklmn"[index%FOUR_SIZE]}${FOUR_SIZE-Math.floor(index/FOUR_SIZE)}`;}
export function fourIndex(square:string):number{if(!/^[a-n](?:[1-9]|1[0-4])$/.test(square))return-1;return(FOUR_SIZE-Number(square.slice(1)))*FOUR_SIZE+"abcdefghijklmn".indexOf(square[0]);}
