import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { WebSocket } from "ws";

function inbox(socket) {
  const messages = [], waiters = [];
  socket.on("message", (raw) => {
    const message = JSON.parse(raw.toString());
    const index = waiters.findIndex(({ type }) => type === message.type);
    if (index >= 0) waiters.splice(index, 1)[0].resolve(message); else messages.push(message);
  });
  return (type) => {
    const index = messages.findIndex((message) => message.type === type);
    if (index >= 0) return Promise.resolve(messages.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${type}`)), 5_000);
      waiters.push({ type, resolve: (value) => { clearTimeout(timer); resolve(value); } });
    });
  };
}

async function connect(port) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/v2`, { origin: "app://bundle" });
  const next = inbox(socket);
  await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
  await next("hello");
  return { socket, next };
}

async function stateAt(client,sequence){for(;;){const message=await client.next("state");if(message.view.sequence===sequence)return message;}}

async function waitForServer(port) {
  for (let attempt = 0; attempt < 50; attempt++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Server failed to start");
}

test("room stays authoritative after its creator leaves", { timeout: 20_000 }, async () => {
  const data = await mkdtemp(path.join(tmpdir(), "chess-ultimate-server-"));
  const port = 20_000 + Math.floor(Math.random() * 10_000);
  const launch = () => spawn(process.execPath, [path.resolve("dist/server.cjs")], { env: { ...process.env, PORT: String(port), CHESS_DATA_DIR: data,CHESS_BOT_GRACE_MS:"300" }, stdio: "ignore" });
  let server = launch();
  const sockets = [];
  try {
    await waitForServer(port);
    const creator = await connect(port), opponent = await connect(port); sockets.push(creator.socket, opponent.socket);
    creator.socket.send(JSON.stringify({ protocol: 2, type: "create", spec: { mode: "battle", variant: "not-a-variant" } }));
    assert.equal((await creator.next("error")).error, "unsupported-variant");
    creator.socket.send(JSON.stringify({ protocol: 2, type: "create", spec: { mode: "battle", variant: "standard", seed: 7 }, policy: "wait" }));
    const created = await creator.next("created"); await creator.next("state");
    opponent.socket.send(JSON.stringify({ protocol: 2, type: "join", room: created.room }));
    const joined = await opponent.next("joined"); await opponent.next("state");
    assert.equal(joined.actor, "black");
    opponent.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"wrong-turn",expectedSequence:0,command:{type:"move",from:"e7",to:"e5"}}));assert.equal((await opponent.next("rejected")).error,"wrong-seat");
    opponent.socket.send(JSON.stringify({protocol:2,type:"chat",text:"<b>plain text</b>"}));
    const chat=await creator.next("chat");assert.equal(chat.text,"<b>plain text</b>");
    creator.socket.send(JSON.stringify({ protocol: 2, type: "command", commandId: "white-1", expectedSequence: 0, command: { type: "move", from: "e2", to: "e4" } }));
    await opponent.next("accepted"); const afterWhite = await opponent.next("state"); assert.equal(afterWhite.view.sequence, 1);
    creator.socket.close();
    opponent.socket.send(JSON.stringify({ protocol: 2, type: "command", commandId: "stale-black", expectedSequence: 0, command: { type: "move", from: "e7", to: "e5" } }));assert.equal((await opponent.next("rejected")).error,"stale-sequence");
    opponent.socket.send(JSON.stringify({ protocol: 2, type: "command", commandId: "black-1", expectedSequence: 1, command: { type: "move", from: "e7", to: "e5" } }));
    await opponent.next("accepted"); const afterBlack = await opponent.next("state"); assert.equal(afterBlack.view.sequence, 2);
    opponent.socket.send(JSON.stringify({ protocol: 2, type: "command", commandId: "black-1", expectedSequence: 2, command: { type: "move", from: "e7", to: "e5" } }));
    const duplicate=await opponent.next("rejected");assert.equal(duplicate.error,"duplicate-command");
    opponent.socket.close(); server.kill(); await new Promise((resolve) => server.once("exit", resolve));
    server = launch(); await waitForServer(port);
    const resumed = await connect(port); sockets.push(resumed.socket);
    resumed.socket.send(JSON.stringify({ protocol: 2, type: "resume", room: created.room, token: joined.token }));
    await resumed.next("resumed"); const recovered = await resumed.next("state"); assert.equal(recovered.view.sequence, 2);
    const duplicateResume=await connect(port);sockets.push(duplicateResume.socket);duplicateResume.socket.send(JSON.stringify({protocol:2,type:"resume",room:created.room,token:joined.token}));assert.equal((await duplicateResume.next("error")).error,"invalid-reconnect");
    resumed.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"black-surrenders",expectedSequence:2,command:{type:"surrender"}}));await resumed.next("accepted");const surrendered=await resumed.next("state");assert.equal(surrendered.view.status,"complete");assert.equal(surrendered.view.winner,"w");assert.match(surrendered.view.result,/surrendered/i);

    const blue=await connect(port),green=await connect(port),red=await connect(port),yellow=await connect(port);sockets.push(blue.socket,green.socket,red.socket,yellow.socket);
    blue.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"battle",variant:"four_player_teams",seed:11},policy:"wait"}));
    const fourCreated=await blue.next("created"),blueState=await blue.next("state");assert.equal(fourCreated.actor,"blue");assert.equal(blueState.view.boardSize,14);
    for(const [client,actor] of [[green,"green"],[red,"red"],[yellow,"yellow"]]){client.socket.send(JSON.stringify({protocol:2,type:"join",room:fourCreated.room}));assert.equal((await client.next("joined")).actor,actor);await client.next("state");}
    await green.next("state");await green.next("state");
    const opening=blueState.view.legalMoves[0];blue.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"blue-1",expectedSequence:0,command:{type:"move",from:opening.from,to:opening.to,promotion:"q"}}));
    await green.next("accepted");const fourAfter=await green.next("state");assert.equal(fourAfter.view.sequence,1);assert.equal(fourAfter.view.turn,"g");assert.ok(fourAfter.view.legalMoves.length>0);

    const owner=await connect(port);sockets.push(owner.socket);owner.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"battle",variant:"standard",seed:19},policy:"wait"}));const owned=await owner.next("created");await owner.next("state");owner.socket.close();await new Promise((resolve)=>setTimeout(resolve,100));const newcomer=await connect(port);sockets.push(newcomer.socket);newcomer.socket.send(JSON.stringify({protocol:2,type:"join",room:owned.room}));assert.equal((await newcomer.next("joined")).actor,"black");await newcomer.next("state");const full=await connect(port);sockets.push(full.socket);full.socket.send(JSON.stringify({protocol:2,type:"join",room:owned.room}));assert.equal((await full.next("error")).error,"room-full");const reclaimed=await connect(port);sockets.push(reclaimed.socket);reclaimed.socket.send(JSON.stringify({protocol:2,type:"resume",room:owned.room,token:owned.token}));assert.equal((await reclaimed.next("resumed")).actor,"white");await reclaimed.next("state");

    const bugWhite=await connect(port),bugBlack=await connect(port),bugRed=await connect(port),bugBlue=await connect(port);sockets.push(bugWhite.socket,bugBlack.socket,bugRed.socket,bugBlue.socket);bugWhite.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"battle",variant:"bughouse",seed:23},policy:"wait"}));const bugCreated=await bugWhite.next("created");await bugWhite.next("state");for(const [client,actor] of [[bugBlack,"black"],[bugRed,"red"],[bugBlue,"blue"]]){client.socket.send(JSON.stringify({protocol:2,type:"join",room:bugCreated.room}));assert.equal((await client.next("joined")).actor,actor);await client.next("state");}for(const [client,id,from,to,sequence] of [[bugWhite,"a1","e2","e4",0],[bugRed,"b1","e2","e4",1],[bugBlack,"a2","d7","d5",2],[bugBlue,"b2","d7","d5",3]]){client.socket.send(JSON.stringify({protocol:2,type:"command",commandId:id,expectedSequence:sequence,command:{type:"move",from,to}}));await bugBlue.next("accepted");await stateAt(bugBlue,sequence+1);}bugWhite.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"a3",expectedSequence:4,command:{type:"move",from:"e4",to:"d5"}}));await bugBlue.next("accepted");const transferred=await stateAt(bugBlue,5);assert.equal(transferred.view.modeState.board,"B");assert.equal(transferred.view.reserves.b.p,1);assert.equal(transferred.view.board.filter(Boolean).length,32);

    const botOwner=await connect(port);sockets.push(botOwner.socket);botOwner.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"battle",variant:"standard",seed:29},policy:"bot"}));await botOwner.next("created");await botOwner.next("state");const takeover=await botOwner.next("seat-bot");assert.equal(takeover.actor,"black");botOwner.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"human-opener",expectedSequence:0,command:{type:"move",from:"e2",to:"e4"}}));await botOwner.next("accepted");await botOwner.next("state");const botReply=await botOwner.next("state");assert.equal(botReply.view.sequence,2);assert.equal(botReply.view.turn,"w");

    const classicWhite=await connect(port),classicBlack=await connect(port);sockets.push(classicWhite.socket,classicBlack.socket);
    const captureFen="k7/3pp3/7p/1p6/8/1pN5/P7/2BRQ2K w - - 0 1";
    classicWhite.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"joker-classic",variant:"standard",seed:1,initialFen:captureFen},policy:"wait"}));
    const classicCreated=await classicWhite.next("created"),classicInitial=await classicWhite.next("state");
    classicBlack.socket.send(JSON.stringify({protocol:2,type:"join",room:classicCreated.room}));await classicBlack.next("joined");await classicBlack.next("state");await classicWhite.next("state");
    const captures={p:["a2","b3"],n:["c3","b5"],b:["c1","h6"],r:["d1","d7"],q:["e1","e7"]},piece=classicInitial.view.modeState.hands.w[0],[from,to]=captures[piece];
    classicWhite.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"classic-capture",expectedSequence:0,command:{type:"move",from,to}}));
    await classicWhite.next("accepted");await classicBlack.next("accepted");const privateReward=await classicWhite.next("state"),hiddenReward=await classicBlack.next("state");
    assert.ok(privateReward.view.modeState.pendingRewards.w);assert.equal(hiddenReward.view.modeState.pendingRewards.w,null);assert.ok(privateReward.events.some(({type})=>type==="card-reward"));assert.ok(!hiddenReward.events.some(({type})=>type==="card-reward"));assert.equal(hiddenReward.view.legalMoves.length,0);
    classicWhite.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"classic-discard",expectedSequence:1,command:{type:"classic-reward",action:"discard"}}));
    await classicWhite.next("accepted");await classicBlack.next("accepted");await classicWhite.next("state");const choiceResolved=await classicBlack.next("state");assert.equal(choiceResolved.view.sequence,2);assert.ok(choiceResolved.view.legalMoves.length>0);

    const timedWhite=await connect(port),timedBlack=await connect(port);sockets.push(timedWhite.socket,timedBlack.socket);timedWhite.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"battle",variant:"standard",seed:5,clock:{initialMs:1600,incrementMs:0}},policy:"wait"}));const timedCreated=await timedWhite.next("created");await timedWhite.next("state");timedBlack.socket.send(JSON.stringify({protocol:2,type:"join",room:timedCreated.room}));await timedBlack.next("joined");await timedBlack.next("state");await timedWhite.next("state");const clockState=await timedWhite.next("state");assert.ok(clockState.view.clocks.white<1600&&clockState.view.clocks.white>0);await timedWhite.next("state");const flagged=await timedWhite.next("state");assert.equal(flagged.view.status,"complete");assert.equal(flagged.view.winner,"b");assert.match(flagged.view.result,/loses on time/i);

    const variantClient=await connect(port);sockets.push(variantClient.socket);
    for(const variant of ["standard","chess960","three_check","atomic","king_of_the_hill","fog_of_war","antichess","crazyhouse","four_player_teams","four_player_ffa","bughouse","chaturaji","setup_chess","petrified","superchess"]){
      variantClient.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"battle",variant,seed:41},policy:"wait"}));
      const opened=await variantClient.next("created"),state=await variantClient.next("state");assert.match(opened.room,/^[A-Z2-9]{6}$/);assert.equal(state.view.variant,variant);assert.ok(state.view.legalMoves.length>0,variant);
    }

    const hostile=new WebSocket(`ws://127.0.0.1:${port}/v2`,{origin:"https://untrusted.invalid"});
    const hostileResult=await new Promise((resolve)=>{hostile.once("open",()=>resolve("opened"));hostile.once("error",()=>resolve("rejected"));hostile.once("close",()=>resolve("rejected"));});assert.equal(hostileResult,"rejected");
    const oversized=await connect(port);sockets.push(oversized.socket);const oversizedClosed=new Promise(resolve=>oversized.socket.once("close",(code)=>resolve(code)));oversized.socket.send("x".repeat(16*1024+1));assert.equal(await oversizedClosed,1009);
  } finally {
    for (const socket of sockets) socket.close();
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
    await rm(data, { recursive: true, force: true });
  }
});
