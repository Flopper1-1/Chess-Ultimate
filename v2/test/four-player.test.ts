import test from "node:test";
import assert from "node:assert/strict";
import { openSession } from "../src/core/session";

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
