import test from "node:test";
import assert from "node:assert/strict";
import { activeActors, chooseBotCommand, openSession } from "../src/core/session";
import { JOKERS, LUCK_CARDS } from "../src/core/joker-content";

function stateHash(value:unknown):string{const text=JSON.stringify(value);let hash=2166136261;for(let index=0;index<text.length;index++){hash^=text.charCodeAt(index);hash=Math.imul(hash,16777619);}return(hash>>>0).toString(16).padStart(8,"0");}
function altered(session:ReturnType<typeof openSession>,change:(state:any)=>void){const save:any=session.snapshot();change(save.state);save.checksum=stateHash(save.state);return openSession(save);}

test("Classic preserves legacy IDs under original royal-occult identities", () => {
  assert.equal(JOKERS.length, 39);
  assert.equal(LUCK_CARDS.length, 4);
  assert.ok(JOKERS.some(({id})=>id==="wilson"));
  assert.doesNotMatch(JOKERS.map(({name,description})=>`${name} ${description}`).join(" "),/Wilson|Woodie|Warly|Walter|Wigfrid|Don't Starve/i);
});

test("Classic Joker positions can be moved and survive save/load",()=>{
  const session=altered(openSession({mode:"joker-classic",seed:19}),state=>{state.modeState.jokers.w=["joker","refunds","checklist"];});
  const moved=session.submit("white","reorder",0,{type:"classic-reorder",fromIndex:0,toIndex:2});
  assert.equal(moved.accepted,true);assert.deepEqual((session.view("white").modeState as any).jokers.w,["refunds","checklist","joker"]);
  assert.deepEqual((openSession(session.snapshot()).view("white").modeState as any).jokers.w,["refunds","checklist","joker"]);
  assert.equal(session.submit("white","bad-reorder",1,{type:"classic-reorder",fromIndex:3,toIndex:0}).error,"illegal-command");
});

test("Classic capture rewards are server-replay deterministic", () => {
  const fen="4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";
  let seed=1,first;
  do { first=openSession({mode:"joker-classic",seed:seed++,initialFen:fen}); } while(!(first.view("white").modeState.hands as any).w.includes("p"));
  const chosenSeed=seed-1,second=openSession({mode:"joker-classic",seed:chosenSeed,initialFen:fen});
  const one=first.submit("white","capture",0,{type:"move",from:"e4",to:"d5"});
  const two=second.submit("white","capture",0,{type:"move",from:"e4",to:"d5"});
  assert.equal(one.accepted,true);assert.equal(two.accepted,true);
  assert.deepEqual(one.events,two.events);
  assert.ok(one.events.some(({type})=>type==="card-reward"));
});

test("Classic capture reward is private, resumable, and blocks play until chosen",()=>{
  const fen="4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";let seed=1,session;
  do{session=openSession({mode:"joker-classic",seed:seed++,initialFen:fen});}while(!(session.view("white").modeState.hands as any).w.includes("p"));
  assert.equal(session.submit("white","capture",0,{type:"move",from:"e4",to:"d5"}).accepted,true);
  const white=session.view("white").modeState as any,black=session.view("black").modeState as any,publicMode=session.view("public").modeState as any;
  assert.ok(white.pendingRewards.w);assert.equal(black.pendingRewards.w,null);assert.equal(publicMode.pendingRewards.w,null);assert.deepEqual(activeActors(session),["white"]);
  assert.equal(session.submit("black","skip-choice",1,{type:"move",from:"e8",to:"e7"}).error,"illegal-command");
  const restored=openSession(session.snapshot());assert.deepEqual((restored.view("white").modeState as any).pendingRewards.w,white.pendingRewards.w);
  const choice=chooseBotCommand(restored,"white");assert.equal(choice?.type,"classic-reward");assert.equal(restored.submit("white","choice",1,choice!).accepted,true);assert.equal((restored.view("white").modeState as any).pendingRewards.w,null);assert.deepEqual(activeActors(restored),["black"]);
});

test("Classic reward can replace a full Joker slot",()=>{
  const fen="4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";let seed=1,session;
  do{session=openSession({mode:"joker-classic",seed:seed++,initialFen:fen});}while(!(session.view("white").modeState.hands as any).w.includes("p"));
  assert.equal(session.submit("white","capture",0,{type:"move",from:"e4",to:"d5"}).accepted,true);const reward=(session.view("white").modeState as any).pendingRewards.w;
  if(reward.kind!=="joker")return;
  session=altered(session,state=>{state.modeState.jokers.w=JOKERS.filter(({id,stackable})=>id!==reward.id||stackable).slice(0,5).map(({id})=>id);});
  assert.equal(session.submit("white","keep-full",1,{type:"classic-reward",action:"keep"}).accepted,false);
  assert.equal(session.submit("white","replace",1,{type:"classic-reward",action:"keep",replaceIndex:0}).accepted,true);assert.equal((session.view("white").modeState as any).jokers.w[0],reward.id);
});

test("Black Market trades four cards for one deterministic Joker reward",()=>{
  const make=()=>altered(openSession({mode:"joker-classic",seed:18}),state=>{state.modeState.hands.w=["p","n","b","r","q"];state.modeState.jokers.w=["black_market"];});const first=make(),second=make();
  const one=first.submit("white","market",0,{type:"classic-joker",jokerId:"black_market"}),two=second.submit("white","market",0,{type:"classic-joker",jokerId:"black_market"});
  assert.equal(one.accepted,true);assert.deepEqual(one.events,two.events);assert.ok(one.events.some(({type})=>type==="joker"));assert.equal((first.view("white").modeState as any).hands.w.length,1);assert.equal((first.view("white").modeState as any).pendingRewards.w.kind,"joker");assert.equal(first.view("white").legalMoves.length,0);
});

test("Classic card-engine actives are deterministic, consumable, and resumable",()=>{
  const make=(seed:number,joker:string,change?:(state:any)=>void)=>altered(openSession({mode:"joker-classic",seed}),state=>{state.modeState.hands.w=["p","n","b","r","q"];state.modeState.jokers.w=[joker];change?.(state);});
  const clone=make(11,"cloning"),cloned=clone.submit("white","clone",0,{type:"classic-joker",jokerId:"cloning",cardIndex:1});assert.equal(cloned.accepted,true);assert.deepEqual((clone.view("white").modeState as any).hands.w,["p","n","b","n"]);assert.deepEqual((clone.view("white").modeState as any).jokers.w,[]);assert.deepEqual(openSession(clone.snapshot()).snapshot().state,clone.snapshot().state);
  const terror=()=>make(21,"terror_joker",state=>{state.modeState.jokers.b=["joker","refunds","checklist","wilson"];state.modeState.checklistStacks.b=3;}),firstTerror=terror(),secondTerror=terror(),terrorOne=firstTerror.submit("white","terror",0,{type:"classic-joker",jokerId:"terror_joker"}),terrorTwo=secondTerror.submit("white","terror",0,{type:"classic-joker",jokerId:"terror_joker"});assert.deepEqual(terrorOne.events,terrorTwo.events);assert.deepEqual((firstTerror.view("black").modeState as any).jokers.b,(secondTerror.view("black").modeState as any).jokers.b);assert.equal((firstTerror.view("black").modeState as any).jokers.b.length,2);assert.equal((firstTerror.view("black").modeState as any).checklistStacks.b,0);
  const archive=make(31,"wickerbottom",state=>state.modeState.jokers.w.push("joker","refunds"));assert.equal(archive.submit("white","archive",0,{type:"classic-joker",jokerId:"wickerbottom"}).accepted,true);assert.equal((archive.view("white").modeState as any).oddsBonus.w,8);assert.deepEqual((archive.view("white").modeState as any).jokers.w,["joker","refunds"]);
  const foolA=make(41,"wes"),foolB=make(41,"wes"),one=foolA.submit("white","fool",0,{type:"classic-joker",jokerId:"wes"}),two=foolB.submit("white","fool",0,{type:"classic-joker",jokerId:"wes"});assert.deepEqual(one.events,two.events);assert.ok((foolA.view("white").modeState as any).pendingRewards.w);assert.deepEqual((foolA.view("white").modeState as any).jokers.w,[]);
});

test("Classic targeted rites protect, transmute, haunt, and fire deterministically",()=>{
  const rite=(joker:string,fen="4k3/8/8/8/8/8/4P3/4K2R w - - 0 1")=>altered(openSession({mode:"joker-classic",seed:55,initialFen:fen}),state=>{state.modeState.hands.w=["p","r","k"];state.modeState.hands.b=["r","k"];state.modeState.jokers.w=[joker];});
  const shield=rite("warly","4k3/8/8/8/4r3/8/4P3/4K2R w - - 0 1");assert.equal(shield.submit("white","shield",0,{type:"classic-joker",jokerId:"warly",target:"e2"}).accepted,true);assert.equal(shield.submit("white","pass",1,{type:"move",from:"h1",to:"h2"}).accepted,true);assert.ok(!shield.view("black").legalMoves.some(({to})=>to==="e2"));assert.deepEqual(openSession(shield.snapshot()).snapshot().state,shield.snapshot().state);
  const transmute=rite("wigfrid");assert.equal(transmute.submit("white","transmute",0,{type:"classic-joker",jokerId:"wigfrid",target:"e2",piece:"n"}).accepted,true);assert.equal(transmute.view("white").board[52],"N");assert.ok(!(transmute.view("white").modeState as any).jokers.w.includes("wigfrid"));
  const haunted=rite("wendy","4k3/8/8/8/4r3/8/4P3/4K2R w - - 0 1");assert.equal(haunted.submit("white","haunt",0,{type:"classic-joker",jokerId:"wendy",target:"e2"}).accepted,true);assert.equal(haunted.submit("white","pass",1,{type:"move",from:"h1",to:"h2"}).accepted,true);assert.equal(haunted.submit("black","capture-ghost",2,{type:"move",from:"e4",to:"e2"}).accepted,true);assert.equal(haunted.view("public").board[52],null);
  const catapult=rite("winona","4k3/8/8/8/8/8/4P2q/4K2R w - - 0 1");assert.equal(catapult.submit("white","catapult",0,{type:"classic-joker",jokerId:"winona",target:"a4"}).accepted,true);const save:any=catapult.snapshot();save.state.modeState.effects.catapults[0].readyAt=1;save.checksum=stateHash(save.state);const armed=openSession(save);assert.equal(armed.submit("white","advance",1,{type:"move",from:"e2",to:"e3"}).accepted,true);assert.ok(!armed.view("public").board.includes("q"));
});

test("Classic capture hazards preserve webs, flower shields, and delayed tentacles",()=>{
  const make=(joker:string,fen="4k2r/8/5n2/3p4/4P3/8/8/4K3 w - - 0 1")=>altered(openSession({mode:"joker-classic",seed:61,initialFen:fen}),state=>{state.modeState.hands.w=["p","p","k"];state.modeState.hands.b=["r","n","k"];state.modeState.jokers.w=[joker];});
  const capture=(session:ReturnType<typeof openSession>)=>{assert.equal(session.submit("white","capture",0,{type:"move",from:"e4",to:"d5"}).accepted,true);assert.equal(session.submit("white","discard",1,{type:"classic-reward",action:"discard"}).accepted,true);};
  const web=make("webber");capture(web);assert.equal((web.view("white").modeState as any).effects.webs[0].square,27);assert.equal(web.submit("black","rook-wait",2,{type:"move",from:"h8",to:"h7"}).accepted,true);assert.equal(web.submit("white","clear-web",3,{type:"move",from:"d5",to:"d6"}).accepted,true);const restored=openSession(web.snapshot());assert.ok(restored.view("black").legalMoves.some(({from,to})=>from==="f6"&&to==="d5"));assert.equal(restored.submit("black","take-web",4,{type:"move",from:"f6",to:"d5"}).accepted,true);assert.equal((restored.view("black").modeState as any).effects.webs.length,0);assert.equal(restored.view("public").board[27],"n");
  const flower=make("wormwood");capture(flower);assert.ok(!flower.view("black").legalMoves.some(({from,to})=>from==="f6"&&to==="d5"));assert.equal(flower.submit("black","rook-wait",2,{type:"move",from:"h8",to:"h7"}).accepted,true);assert.equal(flower.submit("white","leave-flower",3,{type:"move",from:"d5",to:"d6"}).accepted,true);assert.equal((flower.view("white").modeState as any).effects.flowers.length,0);
  const tentacle=make("wurt","4k2r/8/8/2bp4/4P3/8/8/4K3 w - - 0 1");capture(tentacle);assert.equal(tentacle.submit("black","rook-wait",2,{type:"move",from:"h8",to:"h7"}).accepted,true);assert.equal(tentacle.view("public").board[26],"b");const strike=tentacle.submit("white","wake-tentacle",3,{type:"move",from:"e1",to:"e2"});assert.equal(strike.accepted,true);assert.ok(strike.events.some((event)=>event.type==="capture"&&event.at==="c5"&&event.piece==="b"));assert.equal(tentacle.view("public").board[26],null);assert.equal((tentacle.view("white").modeState as any).effects.tentacles.length,0);assert.deepEqual(openSession(tentacle.snapshot()).snapshot().state,tentacle.snapshot().state);
});

test("Classic Woodie and Wortox replace one turn with their original movement rules",()=>{
  const armed=(joker:string,fen:string,hand:string[])=>altered(openSession({mode:"joker-classic",seed:72,initialFen:fen}),state=>{state.modeState.hands.w=hand;state.modeState.jokers.w=[joker];});
  const woodie=armed("woodie","4k3/8/8/8/3p4/8/3P4/4K3 w - - 0 1",["k"]);assert.equal(woodie.submit("white","arm-woodie",0,{type:"classic-joker",jokerId:"woodie"}).accepted,true);assert.deepEqual((woodie.view("white").modeState as any).jokers.w,[]);assert.equal((woodie.view("white").modeState as any).effects.activeMode.id,"woodie");assert.ok(woodie.view("white").legalMoves.some(({from,to})=>from==="d2"&&to==="d4"));assert.ok(!woodie.view("white").legalMoves.some(({from,to})=>from==="e1"||to==="d8"));const woodieRestored=openSession(woodie.snapshot());assert.equal(woodieRestored.submit("white","woodie-capture",1,{type:"move",from:"d2",to:"d4"}).accepted,true);assert.equal((woodieRestored.view("white").modeState as any).effects.activeMode,null);assert.equal(woodieRestored.view("public").board[35],"P");
  const wortox=armed("wortox","k7/5q2/8/5r2/8/8/4P3/1N2K3 w - - 0 1",["p"]);assert.equal(wortox.submit("white","arm-wortox",0,{type:"classic-joker",jokerId:"wortox"}).accepted,true);const moves=wortox.view("white").legalMoves;assert.ok(moves.some(({from,to})=>from==="b1"&&to==="c3"));assert.ok(!moves.some(({from,to})=>from==="e2"&&to==="e8"));assert.ok(!moves.some(({from,to})=>from==="b1"&&to==="d6"));const wortoxRestored=openSession(wortox.snapshot());assert.equal(wortoxRestored.submit("white","wortox-safe",1,{type:"move",from:"b1",to:"c3"}).accepted,true);assert.equal((wortoxRestored.view("white").modeState as any).effects.activeMode,null);assert.equal(wortoxRestored.view("public").board[42],"N");assert.deepEqual(openSession(wortoxRestored.snapshot()).snapshot().state,wortoxRestored.snapshot().state);
});

test("Classic WX-78, Maxwell, and Wanda preserve their timed authoritative effects",()=>{
  const armed=(joker:string,fen:string,hands:{w:string[];b:string[]})=>altered(openSession({mode:"joker-classic",seed:81,initialFen:fen}),state=>{state.modeState.hands=hands;state.modeState.jokers.w=[joker];});
  const wx=armed("wx78","4k3/8/8/8/8/8/4R3/4K3 w - - 0 1",{w:["r","r"],b:["k"]});assert.equal(wx.submit("white","arm-wx",0,{type:"classic-joker",jokerId:"wx78"}).accepted,true);assert.equal(wx.submit("white","first",1,{type:"move",from:"e2",to:"d2"}).accepted,true);assert.equal(wx.view("public").turn,"w");assert.equal((wx.view("white").modeState as any).effects.wx78.active,true);assert.ok(wx.view("white").legalMoves.some(({from,to})=>from==="d2"&&to==="d3"));assert.ok(!wx.view("white").legalMoves.some(({from,to})=>from==="d2"&&to==="d8"));assert.equal(wx.submit("white","extra",2,{type:"move",from:"d2",to:"d3"}).accepted,true);assert.equal(wx.view("public").turn,"b");assert.equal((wx.view("white").modeState as any).effects.wx78,null);
  const maxwell=armed("maxwell","4k3/8/8/8/8/8/4P3/4K3 w - - 0 1",{w:["p"],b:["k"]});assert.equal(maxwell.submit("white","arm-maxwell",0,{type:"classic-joker",jokerId:"maxwell"}).accepted,true);assert.equal(maxwell.submit("white","drain",1,{type:"move",from:"e2",to:"e3"}).accepted,true);assert.deepEqual((maxwell.view("white").modeState as any).effects.maxwell.sanity,{w:97,b:95});
  const claimed=altered(openSession({mode:"joker-classic",seed:82,initialFen:"4k2r/8/8/8/8/8/4P3/4K3 b - - 0 1"}),state=>{state.modeState.hands.b=["r"];state.modeState.effects.maxwell={expiresAt:40,sanity:{w:1,b:100}};});const claim=claimed.submit("black","shadow-claim",0,{type:"move",from:"h8",to:"h7"});assert.equal(claim.accepted,true);assert.ok(claim.events.some((event)=>event.type==="capture"&&event.at==="e2"&&event.piece==="P"));assert.equal(claimed.view("public").board[52],null);assert.equal((claimed.view("white").modeState as any).effects.maxwell.sanity.w,25);
  const wanda=armed("wanda","4k3/8/8/8/8/8/8/4K3 w - - 0 1",{w:[],b:["k"]});assert.equal(wanda.submit("white","arm-wanda",0,{type:"classic-joker",jokerId:"wanda"}).accepted,true);assert.ok(wanda.view("white").legalMoves.some(({from,to})=>from==="e1"&&to==="e4"));const wandaRestored=openSession(wanda.snapshot());assert.equal(wandaRestored.submit("white","time-walk",1,{type:"move",from:"e1",to:"e4"}).accepted,true);assert.equal(wandaRestored.view("public").board[36],"K");assert.equal((wandaRestored.view("white").modeState as any).effects.wanda.w,6);assert.deepEqual(openSession(wandaRestored.snapshot()).snapshot().state,wandaRestored.snapshot().state);
});

test("Classic Maxwell deterministically possesses a human piece instead of the bot turn",()=>{
  const make=()=>altered(openSession({mode:"joker-classic",seed:83,initialFen:"4k3/8/8/8/8/8/4P3/4K2R b - - 0 1"}),state=>{state.modeState.hands.w=[];state.modeState.ply=6;state.modeState.effects.maxwell={expiresAt:40,sanity:{w:84,b:100},lastControlAt:null};}),first=make(),second=make();
  assert.equal(first.submit("black","forged-possession",0,{type:"classic-possession",color:"w"}).error,"wrong-seat");const one=first.submit("system","possess",0,{type:"classic-possession",color:"w"}),two=second.submit("system","possess",0,{type:"classic-possession",color:"w"});assert.equal(one.accepted,true);assert.deepEqual(one.events,two.events);assert.ok(one.events.some((event)=>event.type==="joker"&&event.id==="maxwell-possession"));assert.ok(one.events.some(({type})=>type==="move"));assert.ok(!one.events.some(({type})=>type==="check"));assert.equal(first.view("public").turn,"w");assert.equal(first.snapshot().state.board.fullmove,2);assert.equal((first.view("white").modeState as any).effects.maxwell.lastControlAt,6);assert.deepEqual(openSession(first.snapshot()).snapshot().state,first.snapshot().state);
  const cooldown=altered(first,state=>{state.board.turn="b";state.modeState.ply=9;});assert.equal(cooldown.submit("system","too-soon",1,{type:"classic-possession",color:"w"}).error,"illegal-command");
});

test("Classic deals its normal draw after both courts have moved",()=>{
  let seed=1,session;do{session=openSession({mode:"joker-classic",seed:seed++});}while(!(session.view("white").modeState.hands as any).w.includes("p")||!(session.view("black").modeState.hands as any).b.includes("p"));
  assert.equal(session.submit("white","white-pawn",0,{type:"move",from:"e2",to:"e4"}).accepted,true);assert.equal((session.view("white").modeState.hands as any).w.length,4);
  assert.equal(session.submit("black","black-pawn",1,{type:"move",from:"e7",to:"e5"}).accepted,true);const hands=session.view("white").modeState.hands as any;assert.equal(hands.w.length,5);assert.equal((session.view("black").modeState.hands as any).b.length,5);
});

test("Classic checklist and Opening Theory preserve their legacy lifetimes",()=>{
  let session=altered(openSession({mode:"joker-classic",seed:4,initialFen:"4k3/8/8/8/8/8/4R3/4K3 w - - 0 1"}),state=>{state.modeState.hands.w=["r"];state.modeState.jokers.w=["checklist"];});
  assert.equal(session.submit("white","check",0,{type:"move",from:"e2",to:"e7"}).accepted,true);assert.equal((session.view("white").modeState as any).checklistStacks.w,1);
  session=altered(openSession({mode:"joker-classic",seed:7}),state=>{state.modeState.hands.w=[];state.modeState.jokers.w=["opening_theory"];state.modeState.openingFree.w=1;});
  assert.equal(session.submit("white","theory",0,{type:"move",from:"e2",to:"e4"}).accepted,true);const mode=session.view("white").modeState as any;assert.equal(mode.openingFree.w,0);assert.deepEqual(mode.jokers.w,[]);
});

test("Classic movement Jokers add their intended captures and Ghost Queen expires",()=>{
  const withJoker=(fen:string,hand:string,joker:string)=>altered(openSession({mode:"joker-classic",seed:2,initialFen:fen}),state=>{state.modeState.hands.w=[hand];state.modeState.jokers.w=[joker];});
  const bunny=withJoker("4k3/8/8/8/8/4p3/3P4/2B1K3 w - - 0 1","b","bunny_bishop");assert.ok(bunny.view("white").legalMoves.some(({from,to})=>from==="c1"&&to==="e3"));
  const wolfgang=withJoker("4k3/8/8/4p3/3R4/8/8/4K3 w - - 0 1","r","wolfgang");assert.ok(wolfgang.view("white").legalMoves.some(({from,to})=>from==="d4"&&to==="e5"));
  const ghost=withJoker("4k3/8/8/8/3r4/8/3P4/3QK3 w - - 0 1","q","ghost_queen");assert.ok(ghost.view("white").legalMoves.some(({from,to})=>from==="d1"&&to==="d4"));assert.equal(ghost.submit("white","ghost",0,{type:"move",from:"d1",to:"d4"}).accepted,true);assert.ok(!(ghost.view("white").modeState as any).jokers.w.includes("ghost_queen"));
});

test("Classic Siege Rook exposes and executes its previously unreachable push choice",()=>{
  const session=altered(openSession({mode:"joker-classic",seed:91,initialFen:"4k3/8/8/8/3n4/8/3R4/4K3 w - - 0 1"}),state=>{state.modeState.hands.w=["r"];state.modeState.jokers.w=["heavy_rook"];});const choices=session.view("white").legalMoves.filter(({from,to})=>from==="d2"&&to==="d4");assert.equal(choices.length,2);assert.ok(choices.some(({special})=>special==="push"));const result=session.submit("white","siege-push",0,{type:"move",from:"d2",to:"d4",special:"push"});assert.equal(result.accepted,true);assert.ok(result.events.some((event)=>event.type==="push"&&event.from==="d4"&&event.to==="d5"&&event.piece==="n"));assert.ok(!result.events.some(({type})=>type==="capture"));assert.equal(session.view("public").board[35],"R");assert.equal(session.view("public").board[27],"n");assert.equal((session.view("white").modeState as any).pendingRewards.w,null);assert.deepEqual(openSession(session.snapshot()).snapshot().state,session.snapshot().state);
});

test("Classic permission and draw passives preserve the original card economy",()=>{
  const make=(fen:string,hand:string[],jokers:string[],enemy:string[]=[])=>altered(openSession({mode:"joker-classic",seed:101,initialFen:fen}),state=>{state.modeState.hands.w=hand;state.modeState.hands.b=[];state.modeState.jokers.w=jokers;state.modeState.jokers.b=enemy;});
  const blood=make("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1",["k"],["bloodthirst"]);assert.ok(blood.view("white").legalMoves.some(({from,to})=>from==="e4"&&to==="d5"));
  const fear=make("4k3/8/8/8/4r3/8/4R3/K7 w - - 0 1",["k"],["fear_response"]);assert.ok(fear.view("white").legalMoves.some(({from,to})=>from==="e2"&&to==="d2"));
  const refund=make("4k3/8/8/8/8/8/4R3/4K3 w - - 0 1",[],["refunds"]);const restored=altered(refund,state=>state.modeState.lastPlayed.w="r");assert.ok(restored.view("white").legalMoves.some(({from,to})=>from==="e2"&&to==="e3"));assert.equal(restored.submit("white","refund",0,{type:"move",from:"e2",to:"e3"}).accepted,true);
  const horse=make("4k3/8/8/8/8/8/8/1N2K3 w - - 0 1",["n"],["horsepower"]);assert.equal(horse.submit("white","spur",0,{type:"move",from:"b1",to:"c3"}).accepted,true);assert.equal((horse.view("white").modeState as any).hands.w.length,1);
  const walter=make("4k3/8/8/8/3q4/8/3R4/4K3 w - - 0 1",["r"],[],["walter"]);assert.equal(walter.submit("white","threat",0,{type:"move",from:"d2",to:"d3"}).accepted,true);assert.equal((walter.view("black").modeState as any).hands.b.length,1);
  const round=make("4k3/4p3/8/8/8/8/4P3/4K3 w - - 0 1",["p"],["joker","joker"],["anti_joker"]);assert.equal(round.submit("white","round-w",0,{type:"move",from:"e2",to:"e3"}).accepted,true);assert.equal(round.submit("black","round-b",1,{type:"move",from:"e7",to:"e6"}).accepted,true);assert.equal((round.view("white").modeState as any).hands.w.length,2);
  const emergency=make("4k3/4p3/8/8/8/8/4P3/4K3 w - - 0 1",["p"],["emergency_funds"]);emergency.submit("white","poor-w",0,{type:"move",from:"e2",to:"e3"});emergency.submit("black","poor-b",1,{type:"move",from:"e7",to:"e6"});assert.equal((emergency.view("white").modeState as any).hands.w.length,2);
});

test("Classic capture, insurance, privacy, and victory passives have golden behavior",()=>{
  const capture=(victim:string,white:string[],black:string[])=>altered(openSession({mode:"joker-classic",seed:111,initialFen:`4k3/8/8/3${victim}4/4P3/8/8/4K3 w - - 0 1`}),state=>{state.modeState.hands.w=["p"];state.modeState.hands.b=[];state.modeState.jokers.w=white;state.modeState.jokers.b=black;});
  const atomic=capture("p",["atomic"],[]);atomic.snapshot();const atomicWithNeighbor=altered(atomic,state=>state.board.board[28]="n");assert.equal(atomicWithNeighbor.submit("white","atomic",0,{type:"move",from:"e4",to:"d5"}).accepted,true);assert.equal(atomicWithNeighbor.view("public").board[27],null);assert.equal(atomicWithNeighbor.view("public").board[28],null);
  const reserve=capture("n",["crazyhouse"],[]);assert.equal(reserve.submit("white","reserve",0,{type:"move",from:"e4",to:"d5"}).accepted,true);assert.equal(reserve.view("white").reserves.w.n,1);
  const insured=capture("n",[],["piece_insurance"]);insured.submit("white","insured",0,{type:"move",from:"e4",to:"d5"});assert.deepEqual((insured.view("black").modeState as any).hands.b,["n"]);
  const royal=capture("q",[],["royal_insurance"]);royal.submit("white","royal",0,{type:"move",from:"e4",to:"d5"});assert.equal((royal.view("black").modeState as any).hands.b.length,3);
  const warden=capture("p",["wilson","wilson"],[]);warden.submit("white","warden",0,{type:"move",from:"e4",to:"d5"});assert.equal((warden.view("white").modeState as any).hands.w.length,2);
  const hidden=altered(openSession({mode:"joker-classic",seed:112}),state=>state.modeState.jokers.b=["joker","refunds","occult_joker"]);assert.deepEqual((hidden.view("white").modeState as any).jokers.b,["joker","hidden","hidden"]);assert.deepEqual((hidden.view("black").modeState as any).jokers.b,["joker","refunds","occult_joker"]);
  const bell=altered(openSession({mode:"joker-classic",seed:113,initialFen:"4k3/8/8/8/8/8/4R3/4K3 w - - 0 1"}),state=>{state.modeState.hands.w=["r"];state.modeState.jokers.w=["three_check"];state.modeState.checkStreak.w=2;});const third=bell.submit("white","third-bell",0,{type:"move",from:"e2",to:"e7"});assert.equal(third.accepted,true);assert.equal(bell.view("public").status,"complete");assert.equal(bell.view("public").winner,"w");
});

test("Classic Pawn Shop and every Clover measurably alter seeded production odds",()=>{
  const pawnDraws=(shop:boolean)=>{let pawns=0;for(let seed=1;seed<=96;seed++){const session=altered(openSession({mode:"joker-classic",seed,initialFen:"4k3/8/8/8/8/8/8/4K3 b - - 0 1"}),state=>{state.modeState.hands={w:[],b:["k"]};state.modeState.jokers.w=shop?["pawn_shop"]:[];});session.submit("black",`draw-${seed}`,0,{type:"move",from:"e8",to:"e7"});if((session.view("white").modeState as any).hands.w[0]==="p")pawns++;}return pawns;};assert.ok(pawnDraws(true)>pawnDraws(false));
  const rarityCount=(luck:string|undefined,target:string)=>{let count=0;for(let seed=1;seed<=96;seed++){const session=altered(openSession({mode:"joker-classic",seed,initialFen:"4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1"}),state=>{state.modeState.hands.w=["p"];state.modeState.luck.w=luck?[luck]:[];});session.submit("white",`reward-${seed}`,0,{type:"move",from:"e4",to:"d5"});if((session.view("white").modeState as any).pendingRewards.w.rarity===target)count++;}return count;};for(const [luck,target] of [["clover_3","uncommon"],["clover_4","rare"],["clover_5","ultra"],["clover_6","legendary"]])assert.ok(rarityCount(luck,target)>rarityCount(undefined,target),`${luck} did not improve ${target}`);
});

test("Classic fixture ledger names every preserved Joker and Luck ID",()=>{
  const families={economy:["joker","anti_joker","fear_response","bloodthirst","opening_theory","pawn_shop","horsepower","royal_insurance","emergency_funds","refunds","occult_joker","piece_insurance","checklist","wilson","walter"],rules:["atomic","crazyhouse","three_check","bunny_bishop","heavy_rook","ghost_queen","wolfgang"],cardEngine:["black_market","cloning","terror_joker","wes","wickerbottom"],targeted:["warly","wigfrid","winona","wendy"],movement:["woodie","wortox"],hazards:["webber","wormwood","wurt"],timed:["wx78","maxwell","wanda"]};assert.deepEqual(Object.values(families).flat().sort(),JOKERS.map(({id})=>id).sort());assert.deepEqual(LUCK_CARDS.map(({id})=>id).sort(),["clover_3","clover_4","clover_5","clover_6"]);
});
