import test from "node:test";
import assert from "node:assert/strict";
import { openSession } from "../src/core/session";
import { applyFourMove, createFourPlayer, fourIndex, fourLegalMoves } from "../src/core/four-player";

test("four-player variants use a real 14 by 14 four-seat session",()=>{
  for(const variant of ["four_player_teams","four_player_ffa","chaturaji"] as const){
    const session=openSession({mode:"battle",variant,seed:3}),blue=session.view("blue");
    assert.equal(blue.boardSize,14);assert.equal(blue.board.length,196);assert.equal(blue.blockedSquares.length,36);assert.equal(blue.turn,"b");assert.ok(blue.legalMoves.length>0);
    assert.equal(session.view("green").legalMoves.length,0);
    const move=blue.legalMoves[0],result=session.submit("blue","blue-1",0,{type:"move",from:move.from!,to:move.to,promotion:(move.promotion as any)??"q"});
    assert.equal(result.accepted,true);assert.equal(session.view("public").turn,"g");assert.ok(session.view("green").legalMoves.length>0);
    assert.deepEqual(openSession(session.snapshot()).view("green"),session.view("green"));
  }
});

test("four-player Teams treats the partner as an ally while FFA does not",()=>{
  const position=(variant:"four_player_teams"|"four_player_ffa")=>{const state=createFourPlayer(variant);state.board.fill(null);state.board[fourIndex("h8")]="bK";state.board[fourIndex("d4")]="bR";state.board[fourIndex("d6")]="yP";state.board[fourIndex("d7")]="gR";return state;};
  const teams=fourLegalMoves(position("four_player_teams"));assert.ok(!teams.some(({to})=>to===fourIndex("d6")||to===fourIndex("d7")));const ffa=fourLegalMoves(position("four_player_ffa"));assert.ok(ffa.some(({from,to,captured})=>from===fourIndex("d4")&&to===fourIndex("d6")&&captured==="yP"));
});

test("four-player no-move elimination immediately resolves Teams and FFA",()=>{
  const teams=createFourPlayer("four_player_teams");teams.board.fill(null);teams.board[fourIndex("h8")]="bK";teams.board[fourIndex("d4")]="bR";teams.eliminated=["r"];applyFourMove(teams,{from:fourIndex("d4"),to:fourIndex("d5"),piece:"bR"});assert.deepEqual(teams.eliminated,["r","g"]);assert.equal(teams.result,"Blue and Yellow win.");
  const ffa=createFourPlayer("four_player_ffa");ffa.board.fill(null);ffa.board[fourIndex("h8")]="bK";ffa.board[fourIndex("d4")]="bR";ffa.eliminated=["g","r"];applyFourMove(ffa,{from:fourIndex("d4"),to:fourIndex("d5"),piece:"bR"});assert.deepEqual(ffa.eliminated,["g","r","y"]);assert.equal(ffa.result,"Blue wins.");
});

test("four-player surrender eliminates only that seat and resolves its team when applicable",()=>{
  const game=openSession({mode:"battle",variant:"four_player_teams",seed:8});assert.equal(game.submit("green","early",0,{type:"surrender"}).accepted,true);assert.deepEqual((game.view("public").modeState as any).eliminated,["g"]);assert.equal(game.view("public").status,"active");const red=game.submit("red","team-out",1,{type:"surrender"});assert.equal(red.accepted,true);assert.equal(game.view("public").status,"complete");assert.match(game.view("public").result!,/blue and yellow win/i);assert.ok(red.events.some((event)=>event.type==="game-over"));
});

test("every four-color pawn promotes to the commanded piece on its far court",()=>{
  const destinations={blue:["d4","d3","bN"],green:["d4","c4","gN"],red:["d11","d12","rN"],yellow:["k4","l4","yN"]} as const;
  for(const [actor,[from,to,piece]] of Object.entries(destinations)){
    const game=openSession({mode:"battle",variant:"four_player_ffa",seed:14}),save:any=game.snapshot(),color=piece[0];save.state.multi.board.fill(null);save.state.multi.turnIndex=({b:0,g:1,r:2,y:3} as any)[color];save.state.multi.board[fourIndex(from)]=`${color}P`;for(const [side,square] of Object.entries({b:"h8",g:"k8",r:"h11",y:"d8"}))save.state.multi.board[fourIndex(square)]=`${side}K`;save.checksum=hash(save.state);const restored=openSession(save),result=restored.submit(actor as any,`promote-${actor}`,0,{type:"move",from,to,promotion:"n"});assert.equal(result.accepted,true,`${actor}: ${result.error}`);assert.equal(restored.view("public").board[fourIndex(to)],piece);assert.ok(result.events.some((event)=>event.type==="promotion"&&event.piece===piece));
  }
});

test("capturing a king eliminates its seat and resolves only completed matches",()=>{
  const restore=(variant:"four_player_teams"|"four_player_ffa",eliminated:string[])=>{const game=openSession({mode:"battle",variant,seed:15}),save:any=game.snapshot();save.state.multi.board.fill(null);save.state.multi.turnIndex=0;save.state.multi.eliminated=eliminated;for(const [piece,square] of Object.entries({bK:"h8",bR:"d4",gK:"k8",rK:"d6",yK:"h11"}))save.state.multi.board[fourIndex(square)]=piece;save.checksum=hash(save.state);return openSession(save);};
  const teams=restore("four_player_teams",["g"]),win=teams.submit("blue","capture-red",0,{type:"move",from:"d4",to:"d6"});assert.equal(win.accepted,true,win.error);assert.deepEqual((teams.view("public").modeState as any).eliminated,["g","r"]);assert.equal(teams.view("public").status,"complete");assert.match(teams.view("public").result!,/blue and yellow win/i);assert.ok(win.events.some((event)=>event.type==="capture"&&event.piece==="rK"));assert.ok(win.events.some((event)=>event.type==="game-over"));
  const ffa=restore("four_player_ffa",[]),continues=ffa.submit("blue","capture-red",0,{type:"move",from:"d4",to:"d6"});assert.equal(continues.accepted,true,continues.error);assert.deepEqual((ffa.view("public").modeState as any).eliminated,["r"]);assert.equal(ffa.view("public").status,"active");assert.equal(ffa.view("public").turn,"g");assert.ok(!continues.events.some((event)=>event.type==="game-over"));
});

function hash(value:unknown):string{const text=JSON.stringify(value);let result=2166136261;for(let index=0;index<text.length;index++){result^=text.charCodeAt(index);result=Math.imul(result,16777619);}return(result>>>0).toString(16).padStart(8,"0");}
