import test from "node:test";
import assert from "node:assert/strict";
import { openSession, type GameSession } from "../src/core/session";
import { CROWN_FENS, CROWN_RELICS, CROWN_TACTICS, ROYAL_DECREES } from "../src/core/crown-content";

const STANDARD_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const scholar = [["white","e2","e4"],["black","e7","e5"],["white","d1","h5"],["black","b8","c6"],["white","f1","c4"],["black","g8","f6"],["white","h5","f7"]] as const;
function stateHash(value:unknown):string{const text=JSON.stringify(value);let hash=2166136261;for(let index=0;index<text.length;index++){hash^=text.charCodeAt(index);hash=Math.imul(hash,16777619);}return(hash>>>0).toString(16).padStart(8,"0");}
function altered(session:GameSession,change:(state:any)=>void):GameSession{const save:any=session.snapshot();change(save.state);save.checksum=stateHash(save.state);return openSession(save);}
function resetToScholar(session:GameSession):GameSession{const board=(openSession({mode:"crown-run",seed:1,initialFen:STANDARD_FEN}).snapshot() as any).state.board;return altered(session,state=>{state.board=board;state.status="active";state.result=null;state.winner=null;});}

function winTrial(session: GameSession): void {
  for (const [actor, from, to] of scholar) {
    const result = session.submit(actor, crypto.randomUUID(), session.view("public").sequence, { type:"move",from,to });
    assert.equal(result.accepted, true, `${from}-${to}`);
  }
}

test("Crown launch catalog has the promised content counts", () => {
  assert.equal(CROWN_TACTICS.length, 36);
  assert.equal(CROWN_RELICS.length, 24);
  assert.equal(ROYAL_DECREES.length, 9);
  assert.equal(CROWN_FENS.length, 9);
});

test("Crown rewards are deterministic and resume exactly", () => {
  const first = openSession({ mode:"crown-run",seed:19,initialFen:STANDARD_FEN,modeOptions:{house:"veils"} });
  const second = openSession({ mode:"crown-run",seed:19,initialFen:STANDARD_FEN,modeOptions:{house:"veils"} });
  winTrial(first); winTrial(second);
  const offers = first.view("white").modeState.rewardOffers as string[];
  assert.deepEqual(offers, second.view("white").modeState.rewardOffers);
  assert.equal(first.view("white").modeState.phase, "reward");
  const reward = first.submit("white",crypto.randomUUID(),first.view("public").sequence,{type:"crown-reward",choice:0});
  assert.equal(reward.accepted,true);
  assert.equal(first.view("white").modeState.encounter,2);
  assert.equal(first.view("white").status,"active");
  const restored=openSession(first.snapshot());
  assert.deepEqual(restored.view("white"),first.view("white"));
});

test("Crown first Court runs Trial, reward, shop, King Decree, and victory exactly",()=>{
  let session=openSession({mode:"crown-run",seed:19,initialFen:STANDARD_FEN,modeOptions:{house:"ash"}});winTrial(session);assert.equal(session.view("white").modeState.phase,"reward");
  let result=session.submit("white","reward-one",session.view("public").sequence,{type:"crown-reward",choice:0});assert.equal(result.accepted,true);assert.ok(result.events.some(({type})=>type==="run-choice"));assert.equal(session.view("white").modeState.encounter,2);
  session=resetToScholar(session);winTrial(session);assert.equal(session.view("white").modeState.phase,"reward");result=session.submit("white","reward-two",session.view("public").sequence,{type:"crown-reward",choice:0});assert.equal(result.accepted,true);assert.equal(session.view("white").modeState.phase,"shop");
  session=altered(session,state=>{state.modeState.favor=100;});const item=(session.view("white").modeState.shopOffers as string[])[0];result=session.submit("white","purchase",session.view("public").sequence,{type:"crown-purchase",itemId:item});assert.equal(result.accepted,true);assert.ok(result.events.some((event)=>event.type==="run-choice"&&event.kind==="purchase"));
  const shopping=openSession(session.snapshot());assert.deepEqual(shopping.view("white"),session.view("white"));result=shopping.submit("white","face-king",shopping.view("public").sequence,{type:"crown-continue"});assert.equal(result.accepted,true);assert.ok(result.events.some(({type})=>type==="boss-decree"));assert.equal(shopping.view("white").modeState.encounter,3);assert.ok(shopping.view("white").modeState.decree);
  session=resetToScholar(shopping);winTrial(session);const court=session.view("white").modeState as any;assert.equal(court.phase,"court-cleared");assert.equal(court.crowns,1);assert.equal(session.view("white").status,"complete");
  const restored=openSession(session.snapshot());assert.deepEqual(restored.view("white"),session.view("white"));result=restored.submit("white","next-court",restored.view("public").sequence,{type:"crown-continue"});assert.equal(result.accepted,true);assert.equal(restored.view("white").modeState.encounter,4);assert.equal(restored.view("white").modeState.court,2);
});
