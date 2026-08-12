import test from "node:test";
import assert from "node:assert/strict";
import { openSession, type GameSession } from "../src/core/session";
import { CROWN_FENS, CROWN_RELICS, CROWN_TACTICS, CROWN_UNLOCKS, ROYAL_DECREES, crownShopCost } from "../src/core/crown-content";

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

function chooseReward(session:GameSession,id:string):void{
  const result=session.submit("white",id,session.view("public").sequence,{type:"crown-reward",choice:0});
  assert.equal(result.accepted,true);
}

test("Crown launch catalog has the promised content counts", () => {
  assert.equal(CROWN_TACTICS.length, 36);
  assert.equal(CROWN_RELICS.length, 24);
  assert.equal(ROYAL_DECREES.length, 9);
  assert.equal(CROWN_UNLOCKS.length,18);
  assert.equal(CROWN_FENS.length, 9);
  assert.equal(new Set([...CROWN_TACTICS,...CROWN_RELICS,...CROWN_UNLOCKS].map(({id})=>id)).size,78);
  assert.ok([...CROWN_TACTICS,...CROWN_RELICS,...CROWN_UNLOCKS].every(({description})=>description.length>20));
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

test("Crown Run completes all three Courts and all nine encounters",()=>{
  let session=openSession({mode:"crown-run",seed:19,initialFen:STANDARD_FEN,modeOptions:{house:"iron"}});
  for(let encounter=1;encounter<=9;encounter++){
    session=resetToScholar(session);winTrial(session);
    const run=session.view("white").modeState as any;
    assert.equal(run.encounter,encounter);
    if(encounter%3!==0){
      assert.equal(run.phase,"reward");chooseReward(session,`reward-${encounter}`);
      if(encounter%3===2){
        assert.equal(session.view("white").modeState.phase,"shop");
        const result=session.submit("white",`king-${encounter}`,session.view("public").sequence,{type:"crown-continue"});
        assert.equal(result.accepted,true);assert.equal(session.view("white").modeState.encounter,encounter+1);
      }
    }else if(encounter<9){
      assert.equal(run.phase,"court-cleared");assert.equal(run.crowns,encounter/3);
      const restored=openSession(session.snapshot());assert.deepEqual(restored.view("white"),session.view("white"));
      const result=restored.submit("white",`court-${encounter}`,restored.view("public").sequence,{type:"crown-continue"});
      assert.equal(result.accepted,true);session=restored;
    }
  }
  const view=session.view("white"),run=view.modeState as any;
  assert.equal(view.status,"complete");assert.equal(run.phase,"complete");assert.equal(run.court,3);assert.equal(run.encounter,9);assert.equal(run.crowns,3);
  assert.match(view.result??"",/Crown Run complete with 3 Crowns/);
  assert.equal(session.submit("white","past-ending",view.sequence,{type:"crown-continue"}).accepted,false);
});

test("Crown defeat ends the run without erasing secured boss Crowns",()=>{
  let session=openSession({mode:"crown-run",seed:3,initialFen:STANDARD_FEN});
  session=altered(session,state=>{state.modeState.court=2;state.modeState.encounter=4;state.modeState.crowns=1;});
  for(const [actor,from,to] of [["white","f2","f3"],["black","e7","e5"],["white","g2","g4"],["black","d8","h4"]] as const){
    const result=session.submit(actor,crypto.randomUUID(),session.view("public").sequence,{type:"move",from,to});assert.equal(result.accepted,true);
  }
  const view=session.view("white"),run=view.modeState as any;
  assert.equal(view.status,"complete");assert.equal(view.winner,"b");assert.equal(run.phase,"failed");assert.equal(run.crowns,1);
  assert.equal(session.submit("white","retry",view.sequence,{type:"crown-continue"}).accepted,false);
});

test("Crown Tactics mutate the board, reroll offers, and reject atomically",()=>{
  let session=openSession({mode:"crown-run",seed:7,initialFen:STANDARD_FEN});
  session=altered(session,state=>{state.modeState.tactics=["tactic-02","tactic-35","tactic-04"];});
  let result=session.submit("white","transmute",session.view("public").sequence,{type:"crown-tactic",tacticId:"tactic-02"});
  assert.equal(result.accepted,true);assert.ok(result.events.some(event=>event.type==="promotion"&&event.piece==="N"));assert.ok(session.view("white").board.includes("N"));
  result=session.submit("white","banish",session.view("public").sequence,{type:"crown-tactic",tacticId:"tactic-35"});
  assert.equal(result.accepted,true);assert.equal(session.view("white").board.includes("q"),false);
  const before=session.snapshot();result=session.submit("white","bad-reroll",session.view("public").sequence,{type:"crown-tactic",tacticId:"tactic-04"});
  assert.equal(result.accepted,false);const after=session.snapshot();assert.equal(after.checksum,before.checksum);assert.deepEqual(after.state,before.state);
  session=altered(session,state=>{state.status="complete";state.winner="w";state.result="Trial won.";state.modeState.phase="reward";state.modeState.rewardOffers=["tactic-01","relic-01","tactic-02"];});
  const offers=[...(session.view("white").modeState.rewardOffers as string[])];result=session.submit("white","reroll",session.view("public").sequence,{type:"crown-tactic",tacticId:"tactic-04"});
  assert.equal(result.accepted,true);assert.notDeepEqual(session.view("white").modeState.rewardOffers,offers);
  assert.deepEqual(openSession(session.snapshot()).view("white"),session.view("white"));
});

test("Crown Relics alter capture income and shop prices deterministically",()=>{
  const base=openSession({mode:"crown-run",seed:5,initialFen:"4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1"});
  const boosted=altered(base,state=>{state.modeState.relics=["relic-01","relic-02","relic-06","relic-05"]});
  const capture={type:"move",from:"e4",to:"d5"} as const;
  assert.equal(base.submit("white","base",0,capture).accepted,true);assert.equal(boosted.submit("white","boosted",0,capture).accepted,true);
  assert.ok(Number(boosted.view("white").modeState.favor)>Number(base.view("white").modeState.favor));
  assert.equal(crownShopCost(["relic-05"],"tactic-01"),10);assert.equal(crownShopCost(["relic-05"],"relic-01"),22);
});
