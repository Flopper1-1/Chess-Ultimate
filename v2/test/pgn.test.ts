import test from "node:test";
import assert from "node:assert/strict";
import { openSession, type GameCommand, type GameSession } from "../src/core/session";
import { exportPgn, sanMove } from "../src/shared/pgn";

function play(session:GameSession,actor:"white"|"black",command:GameCommand):string{const before=session.view(actor),result=session.submit(actor,crypto.randomUUID(),before.sequence,command);assert.equal(result.accepted,true);return sanMove(before,command,result.events);}

test("PGN export uses SAN and a canonical result",()=>{
  const session=openSession({mode:"battle",variant:"standard",seed:1}),moves=[play(session,"white",{type:"move",from:"e2",to:"e4"}),play(session,"black",{type:"move",from:"e7",to:"e5"}),play(session,"white",{type:"move",from:"d1",to:"h5"}),play(session,"black",{type:"move",from:"b8",to:"c6"}),play(session,"white",{type:"move",from:"f1",to:"c4"}),play(session,"black",{type:"move",from:"g8",to:"f6"}),play(session,"white",{type:"move",from:"h5",to:"f7"})];
  assert.deepEqual(moves,["e4","e5","Qh5","Nc6","Bc4","Nf6","Qxf7#"]);const pgn=exportPgn(session.view("public"),moves);assert.match(pgn,/\[Result "1-0"\]/);assert.match(pgn,/1\. e4 e5 2\. Qh5 Nc6 3\. Bc4 Nf6 4\. Qxf7# 1-0$/);
});

test("SAN covers castling, promotion, and file disambiguation",()=>{
  let session=openSession({mode:"battle",initialFen:"4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1"});assert.equal(play(session,"white",{type:"move",from:"e1",to:"g1"}),"O-O");
  session=openSession({mode:"battle",initialFen:"4k3/6P1/8/8/8/8/8/4K3 w - - 0 1"});assert.match(play(session,"white",{type:"move",from:"g7",to:"g8",promotion:"n"}),/^g8=N/);
  session=openSession({mode:"battle",initialFen:"4k3/8/8/8/8/8/3N1N2/4K3 w - - 0 1"});assert.equal(play(session,"white",{type:"move",from:"d2",to:"e4"}),"Nde4");
});
