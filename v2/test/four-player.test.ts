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
