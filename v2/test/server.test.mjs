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
    opponent.socket.send(JSON.stringify({protocol:2,type:"chat",text:"<b>plain text</b>"}));
    const chat=await creator.next("chat");assert.equal(chat.text,"<b>plain text</b>");
    creator.socket.send(JSON.stringify({ protocol: 2, type: "command", commandId: "white-1", expectedSequence: 0, command: { type: "move", from: "e2", to: "e4" } }));
    await opponent.next("accepted"); const afterWhite = await opponent.next("state"); assert.equal(afterWhite.view.sequence, 1);
    creator.socket.close();
    opponent.socket.send(JSON.stringify({ protocol: 2, type: "command", commandId: "black-1", expectedSequence: 1, command: { type: "move", from: "e7", to: "e5" } }));
    await opponent.next("accepted"); const afterBlack = await opponent.next("state"); assert.equal(afterBlack.view.sequence, 2);
    opponent.socket.send(JSON.stringify({ protocol: 2, type: "command", commandId: "black-1", expectedSequence: 2, command: { type: "move", from: "e7", to: "e5" } }));
    const duplicate=await opponent.next("rejected");assert.equal(duplicate.error,"duplicate-command");
    opponent.socket.close(); server.kill(); await new Promise((resolve) => server.once("exit", resolve));
    server = launch(); await waitForServer(port);
    const resumed = await connect(port); sockets.push(resumed.socket);
    resumed.socket.send(JSON.stringify({ protocol: 2, type: "resume", room: created.room, token: joined.token }));
    await resumed.next("resumed"); const recovered = await resumed.next("state"); assert.equal(recovered.view.sequence, 2);
    resumed.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"black-surrenders",expectedSequence:2,command:{type:"surrender"}}));await resumed.next("accepted");const surrendered=await resumed.next("state");assert.equal(surrendered.view.status,"complete");assert.equal(surrendered.view.winner,"w");assert.match(surrendered.view.result,/surrendered/i);

    const blue=await connect(port),green=await connect(port),red=await connect(port),yellow=await connect(port);sockets.push(blue.socket,green.socket,red.socket,yellow.socket);
    blue.socket.send(JSON.stringify({protocol:2,type:"create",spec:{mode:"battle",variant:"four_player_teams",seed:11},policy:"wait"}));
    const fourCreated=await blue.next("created"),blueState=await blue.next("state");assert.equal(fourCreated.actor,"blue");assert.equal(blueState.view.boardSize,14);
    for(const [client,actor] of [[green,"green"],[red,"red"],[yellow,"yellow"]]){client.socket.send(JSON.stringify({protocol:2,type:"join",room:fourCreated.room}));assert.equal((await client.next("joined")).actor,actor);await client.next("state");}
    await green.next("state");await green.next("state");
    const opening=blueState.view.legalMoves[0];blue.socket.send(JSON.stringify({protocol:2,type:"command",commandId:"blue-1",expectedSequence:0,command:{type:"move",from:opening.from,to:opening.to,promotion:"q"}}));
    await green.next("accepted");const fourAfter=await green.next("state");assert.equal(fourAfter.view.sequence,1);assert.equal(fourAfter.view.turn,"g");assert.ok(fourAfter.view.legalMoves.length>0);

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
  } finally {
    for (const socket of sockets) socket.close();
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
    await rm(data, { recursive: true, force: true });
  }
});
