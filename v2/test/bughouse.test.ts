import test from "node:test";
import assert from "node:assert/strict";
import { activeActors, openSession } from "../src/core/session";

test("Bughouse keeps two independent boards and transfers captures to the partner",()=>{
  const game=openSession({mode:"battle",variant:"bughouse",seed:9});
  assert.deepEqual(activeActors(game),["white","red"]);
  const move=(actor:"white"|"black"|"red"|"blue",id:string,from:string,to:string)=>{
    const result=game.submit(actor,id,game.view(actor).sequence,{type:"move",from,to,promotion:"q"});
    assert.equal(result.accepted,true,result.error);return result;
  };
  move("white","a1","e2","e4");move("red","b1","e2","e4");
  move("black","a2","d7","d5");move("blue","b2","d7","d5");
  move("white","a3","e4","d5");
  assert.equal(game.view("blue").reserves.b.p,1);
  assert.equal(game.view("black").reserves.b.p,0);
  move("red","b3","g1","f3");
  const drop=game.view("blue").legalMoves.find((candidate)=>candidate.drop==="p");
  assert.ok(drop);assert.equal(game.submit("blue","b4",game.view("blue").sequence,{type:"drop",piece:"p",to:drop.to}).accepted,true);
  assert.equal(game.view("blue").reserves.b.p,0);
  assert.deepEqual(openSession(game.snapshot()).view("white"),game.view("white"));
});

test("Bughouse surrender ends both boards for the opposing team",()=>{
  const game=openSession({mode:"battle",variant:"bughouse",seed:10}),result=game.submit("blue","resign",0,{type:"surrender"});assert.equal(result.accepted,true);assert.equal(game.view("public").status,"complete");assert.match(game.view("public").result!,/black and red win bughouse by surrender/i);assert.equal(game.view("public").winner,"b");assert.deepEqual(openSession(game.snapshot()).view("red"),game.view("red"));
});

test("Board B checkmate maps its local color to the correct Bughouse team",()=>{
  const game=openSession({mode:"battle",variant:"bughouse",seed:12}),move=(actor:"red"|"blue",id:string,from:string,to:string)=>game.submit(actor,id,game.view(actor).sequence,{type:"move",from,to});
  assert.equal(move("red","b1","f2","f3").accepted,true);assert.equal(move("blue","b2","e7","e5").accepted,true);assert.equal(move("red","b3","g2","g4").accepted,true);const mate=move("blue","b4","d8","h4");assert.equal(mate.accepted,true);assert.equal(game.view("public").status,"complete");assert.equal(game.view("public").winner,"w");assert.match(game.view("public").result!,/white and blue win bughouse/i);assert.ok(mate.events.some((event)=>event.type==="game-over"&&event.winner==="w"));
});
