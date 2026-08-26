import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { _electron as electron } from "playwright";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let corePromise;
function loadCore(){
  return corePromise??=(async()=>{const output=await build({entryPoints:[path.join(root,"src/core/session.ts")],bundle:true,platform:"node",format:"esm",target:"node24",write:false});return import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].contents).toString("base64")}`);})();
}
function stateHash(value){const text=JSON.stringify(value);let hash=2166136261;for(let index=0;index<text.length;index++){hash^=text.charCodeAt(index);hash=Math.imul(hash,16777619);}return(hash>>>0).toString(16).padStart(8,"0");}
function keyboardMoves(page,sequenceAdvance=1,logAdvance=1){const canvas=page.locator("canvas"),press=async(key)=>{await page.keyboard.press(key);await page.evaluate(()=>new Promise(requestAnimationFrame));},navigate=async(target)=>{const cursor=await canvas.getAttribute("data-cursor");assert.match(cursor??"",/^[a-n](?:[1-9]|1[0-4])$/);const fileDelta="abcdefghijklmn".indexOf(target[0])-"abcdefghijklmn".indexOf(cursor[0]),rankDelta=Number(target.slice(1))-Number(cursor.slice(1));for(let index=0;index<Math.abs(fileDelta);index++)await press(fileDelta>0?"ArrowRight":"ArrowLeft");for(let index=0;index<Math.abs(rankDelta);index++)await press(rankDelta>0?"ArrowUp":"ArrowDown");assert.equal(await canvas.getAttribute("data-cursor"),target,`cursor began at ${cursor}; requested file delta ${fileDelta}, rank delta ${rankDelta}`);};return async(from,to)=>{const count=await page.locator("#moveLog li").count(),sequence=Number(await canvas.getAttribute("data-sequence"));await navigate(from);await press("Enter");assert.equal(await canvas.getAttribute("data-selected"),from);await navigate(to);await press("Enter");await page.waitForFunction((expected)=>document.querySelectorAll("#moveLog li").length===expected,count+logAdvance);await page.waitForSelector(`canvas[data-sequence="${sequence+sequenceAdvance}"]`);};}

test("secure launcher opens and starts a Battle session", { timeout: 45_000 }, async () => {
  const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "ELECTRON_RUN_AS_NODE"));
  const application = await electron.launch({ args: [root], env: environment });
  try {
    const page = await application.firstWindow();
    assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.webContents.isAudioMuted()),true);
    const profile=await application.evaluate(({app})=>({userData:app.getPath("userData"),temporary:app.getPath("temp")}));assert.equal(path.relative(profile.temporary,profile.userData).startsWith(".."),false);assert.match(profile.userData,/chess-ultimate-tests/i);
    const failed=[];page.on("requestfailed",request=>failed.push(`${request.url()} ${request.failure()?.errorText}`));
    await page.waitForSelector(".edition-card");
    await page.evaluate(()=>{const input=document.querySelector("#serverUrl");input.value="wss://court.example.test/v2";input.dispatchEvent(new Event("change"));});await page.waitForFunction(async()=>((await window.chessUltimate.readJson("preferences"))?.serverUrl)==="wss://court.example.test/v2");await page.reload();await page.waitForSelector(".edition-card");assert.equal(await page.locator("#serverUrl").inputValue(),"wss://court.example.test/v2");
    await page.waitForTimeout(50);
    assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.isVisible()),true);
    assert.deepEqual(await application.evaluate(({BrowserWindow})=>{const window=BrowserWindow.getAllWindows()[0];return{focusable:window?.isFocusable(),opacity:window?.getOpacity(),x:window?.getBounds().x,y:window?.getBounds().y};}),{focusable:false,opacity:0,x:-32_000,y:-32_000});
    assert.equal(await page.locator(".edition-card").count(), 4);
    assert.equal(await page.locator(".legacy-card").count(), 3);
    if(process.env.LAUNCHER_SCREENSHOT)await page.screenshot({path:process.env.LAUNCHER_SCREENSHOT,fullPage:true});
    const launcherScore=await page.evaluate(async()=>{
      const response=await fetch("assets/audio/music/menu/the-crown-awaits.ogg"),context=new AudioContext();
      const buffer=await context.decodeAudioData(await response.arrayBuffer()),channels=[];
      for(let channel=0;channel<buffer.numberOfChannels;channel++){
        const samples=buffer.getChannelData(channel);
        channels.push(Math.abs(samples[0]-samples[samples.length-1]));
      }
      await context.close();
      return {duration:buffer.duration,sampleRate:buffer.sampleRate,channelCount:buffer.numberOfChannels,boundaryStep:Math.max(...channels)};
    });
    assert.equal(launcherScore.channelCount,2);
    assert.ok(launcherScore.sampleRate>=44_100);
    assert.ok(Math.abs(launcherScore.duration-192)<1/48_000,`duration ${launcherScore.duration}`);
    assert.ok(launcherScore.boundaryStep<.001,`decoded boundary ${launcherScore.boundaryStep}`);
    const modeScores=await page.evaluate(async()=>{
      const context=new AudioContext(),decoded=[];
      for(const [mode,duration] of [["battle",120],["classic",48*4*60/104],["crown",144],["idle",192]])for(const file of ["atmosphere","pulse","crisis"]){const response=await fetch(`assets/audio/music/${mode}/${file}.ogg`),buffer=await context.decodeAudioData(await response.arrayBuffer());decoded.push({mode,duration:buffer.duration,expected:duration,channels:buffer.numberOfChannels});}
      await context.close();return decoded;
    });
    assert.ok(modeScores.every(({duration,expected,channels})=>Math.abs(duration-expected)<1/48_000&&channels===2));
    await page.locator('[data-id="battle"] button').first().click();
    if(process.env.CHESS_VARIANT)await page.locator("#variantSelect").selectOption(process.env.CHESS_VARIANT);
    await page.locator("#startButton").click();
    await page.waitForSelector("#game:not(.hidden)");
    await page.waitForTimeout(500);
    assert.deepEqual(failed,[]);
    if(process.env.CHESS_SCREENSHOT)await page.screenshot({path:process.env.CHESS_SCREENSHOT,fullPage:true});
    assert.match(await page.locator("#statusText").innerText(), /court to move/i);
    const bestMove = await page.evaluate(() => window.chessUltimate.bestMove(
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      false,
      100,
      10,
    ));
    assert.match(bestMove, /^[a-h][1-8][a-h][1-8][qrbn]?$/);
    const preferences = await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences());
    assert.equal(preferences.sandbox, true);
    assert.equal(preferences.contextIsolation, true);
    assert.equal(preferences.nodeIntegration, false);
    assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.isAudioMuted()),true);
    assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible()),true);
  } finally {
    await application.close();
  }
});

test("the main window blocks unapproved local and remote navigation",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{
    const page=await application.firstWindow();await page.waitForSelector(".edition-card");
    for(const destination of ["https://example.com/","file:///C:/Windows/System32/drivers/etc/hosts"]){
      await page.evaluate(url=>{const anchor=document.createElement("a");anchor.href=url;anchor.textContent="leave";document.body.append(anchor);anchor.click();},destination);
      await page.waitForTimeout(100);assert.match(page.url(),/^app:\/\/bundle\/index\.html$/);
    }
  }finally{await application.close();}
});

test("background renderer gives immediate keyboard feedback and recovers suspended audio",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{
    const page=await application.firstWindow();await page.waitForSelector(".edition-card");
    await page.evaluate(()=>{const Native=window.AudioContext,contexts=[];class TrackedAudioContext extends Native{constructor(...args){super(...args);contexts.push(this);}}window.AudioContext=TrackedAudioContext;window.__testAudioContexts=contexts;});
    await page.evaluate(()=>window.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true})));
    await page.waitForFunction(()=>window.__testAudioContexts?.[0]?.state==="running");
    await page.evaluate(()=>window.__testAudioContexts[0].suspend());await page.waitForFunction(()=>window.__testAudioContexts[0].state==="suspended");
    await page.evaluate(()=>window.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true})));await page.waitForFunction(()=>window.__testAudioContexts[0].state==="running");
    await page.locator('[data-id="battle"] button').first().click();await page.locator("#opponentSelect").selectOption("local");await page.locator("#startButton").click();await page.waitForSelector('#game:not(.hidden) canvas[data-ready="true"]');
    const latency=await page.evaluate(()=>new Promise(resolve=>{const canvas=document.querySelector("canvas"),before=canvas.dataset.cursor,start=performance.now(),observer=new MutationObserver(()=>{if(canvas.dataset.cursor!==before){observer.disconnect();resolve(performance.now()-start);}});observer.observe(canvas,{attributes:true,attributeFilter:["data-cursor"]});canvas.focus();window.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true,cancelable:true}));}));
    assert.ok(latency<100,`keyboard feedback took ${latency} ms`);
  }finally{await application.close();}
});

test("Battle surrender is confirmed and sealed by the real client",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});try{const page=await application.firstWindow();await page.locator('[data-id="battle"] button').first().click();await page.getByRole("button",{name:"Begin"}).click();await page.waitForSelector('#game[data-mode="battle"] canvas[data-sequence="0"]');page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Surrender",exact:true}).click();await page.waitForSelector('canvas[data-sequence="1"]');await page.waitForSelector('#cinematicText.show[data-event="game-over"]');assert.match(await page.locator("#statusText").innerText(),/surrendered/i);assert.match(await page.locator("#cinematicText").innerText(),/court sealed/i);}
  finally{await application.close();}
});

test("launcher and game remain usable at every target viewport",{timeout:35_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow();for(const viewport of [{width:1280,height:720},{width:1920,height:1080},{width:2560,height:1440}]){await page.setViewportSize(viewport);await page.waitForTimeout(50);const metrics=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,visible:[...document.querySelectorAll(".edition-card")].every(node=>node.clientWidth>0)}));assert.ok(metrics.scrollWidth<=metrics.clientWidth+1,`${viewport.width} launcher overflow`);assert.equal(metrics.visible,true);}await page.locator('[data-id="battle"] button').first().click();await page.locator("#opponentSelect").selectOption("local");await page.locator("#startButton").click();await page.waitForSelector('#game:not(.hidden) canvas[data-ready="true"]');for(const viewport of [{width:1280,height:720},{width:1920,height:1080},{width:2560,height:1440}]){await page.setViewportSize(viewport);const box=await page.locator("canvas").boundingBox();assert.ok(box&&box.width>300&&box.height>300,`${viewport.width} board unreadable`);const chronicle=await page.evaluate(()=>{const title=document.querySelector(".moves-card h3").getBoundingClientRect(),actions=document.querySelector(".moves-card .panel-heading span").getBoundingClientRect();return{titleBottom:title.bottom,actionsTop:actions.top};});assert.ok(chronicle.actionsTop>=chronicle.titleBottom,`${viewport.width} Chronicle controls overlap`);}}
  finally{await application.close();}
});

test("Battle castling receives a dedicated board signature",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"battle",variant:"standard",seed:1,initialFen:"4k3/8/8/8/8/8/8/4K2R w K - 0 1"}).snapshot(),environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow();await page.evaluate(snapshot=>window.chessUltimate.saveJson("autosave-battle",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="battle"] button').nth(1).click();await page.waitForSelector('#game:not(.hidden) canvas[data-sequence="0"]');await page.locator("canvas").focus();await keyboardMoves(page)("e1","g1");assert.equal(await page.locator("canvas").getAttribute("data-last-special"),"castle");}
  finally{await application.close();}
});

test("Battle Chronicle uses SAN and compatible positions expose analysis",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow();await page.locator('[data-id="battle"] button').first().click();await page.locator("#opponentSelect").selectOption("local");await page.getByRole("button",{name:"Begin"}).click();await page.waitForSelector('#game[data-mode="battle"] canvas[data-sequence="0"]');await keyboardMoves(page)("e2","e4");assert.equal(await page.locator("#moveLog li").innerText(),"e4");await page.getByRole("button",{name:"Analyze"}).click();await page.waitForFunction(()=>document.querySelector("#analysisText")?.textContent?.includes("recommends"));assert.match(await page.locator("#analysisText").innerText(),/Stockfish recommends [a-h][1-8] → [a-h][1-8]/);assert.equal(await page.getByRole("button",{name:"PGN"}).isVisible(),true);}
  finally{await application.close();}
});

test("Battle clock selection ticks visibly and survives Continue",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});try{const page=await application.firstWindow();await page.locator('[data-id="battle"] button').first().click();await page.locator("#opponentSelect").selectOption("local");await page.locator("#clockSelect").selectOption("180000:2000");await page.getByRole("button",{name:"Begin"}).click();await page.waitForSelector('#game[data-mode="battle"] .clock-strip:not(.hidden)');assert.equal(await page.locator("#clockStrip span").count(),2);await page.waitForTimeout(1150);const ticking=await page.locator("#clockStrip span").first().innerText();assert.match(ticking,/2:5[89]/);await page.getByRole("button",{name:"Save",exact:true}).click();await page.getByRole("button",{name:"Return to launcher"}).click();await page.locator('[data-id="battle"] button').nth(1).click();await page.waitForSelector('#game[data-mode="battle"] .clock-strip:not(.hidden)');const restored=await page.locator("#clockStrip span").first().innerText();assert.match(restored,/2:5[89]/);}
  finally{await application.close();}
});

test("corrupt latest autosave recovers from the newest valid rolling backup",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{
    const page=await application.firstWindow(),{openSession}=await loadCore(),first=openSession({mode:"battle",seed:11}).snapshot(),second=openSession({mode:"battle",seed:12}).snapshot();
    await page.evaluate(async([one,two])=>{await window.chessUltimate.saveJson("autosave-battle",{snapshot:one,log:["recover-me"],opponent:"local"});await window.chessUltimate.saveJson("autosave-battle",{snapshot:two,log:["latest"],opponent:"local"});},[first,second]);
    const userData=await application.evaluate(({app})=>app.getPath("userData")),file=path.join(userData,"v2","autosave-battle.json");await writeFile(file,JSON.stringify({snapshot:{...second,checksum:"corrupt"},log:["bad"]}),"utf8");
    const recovered=await page.evaluate(()=>window.chessUltimate.readJson("autosave-battle"));assert.deepEqual(recovered.log,["recover-me"]);assert.equal(recovered.snapshot.checksum,first.checksum);
  }finally{await application.close();}
});

test("Joker Classic identity slice deals a tactile private hand",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{
    const page=await application.firstWindow();await page.locator('[data-id="joker-classic"] button').first().click();await page.locator("#opponentSelect").selectOption("local");await page.locator("#startButton").click();await page.waitForSelector('#game[data-mode="joker-classic"]:not(.hidden) canvas[data-ready="true"][data-sequence="0"]');
    const cards=page.locator(".playing-card");assert.equal(await cards.count(),5);for(let index=0;index<5;index++)assert.match(await cards.nth(index).getAttribute("aria-label"),/movement card$/);
    assert.match(await page.locator("#modePanel .eyebrow").innerText(),/your hand/i);if(process.env.CLASSIC_SLICE_SCREENSHOT)await page.screenshot({path:process.env.CLASSIC_SLICE_SCREENSHOT,fullPage:true});
  }finally{await application.close();}
});

test("Joker Classic identity slice resolves a Joker ritual and capture reward",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"joker-classic",seed:19,initialFen:"4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1"}).snapshot();
  fixture.state.modeState.hands.w=["n","b","r","q","p"];fixture.state.modeState.jokers.w=["black_market"];fixture.checksum=stateHash(fixture.state);
  const videoTarget=process.env.CLASSIC_REWARD_VIDEO,videoDir=videoTarget?path.dirname(videoTarget):undefined;if(videoDir)await mkdir(videoDir,{recursive:true});
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment,recordVideo:videoDir?{dir:videoDir,size:{width:1280,height:720}}:undefined});let video;
  try{
    const page=await application.firstWindow();video=page.video();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-joker-classic",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="joker-classic"] button').nth(1).click();await page.waitForSelector('#game[data-mode="joker-classic"] canvas[data-ready="true"][data-sequence="0"]');
    await page.getByRole("button",{name:"Invoke"}).click();await page.waitForSelector('.classic-reward');assert.match(await page.locator(".classic-reward").innerText(),/capture reward/i);await page.getByRole("button",{name:"Discard",exact:true}).click();await page.waitForSelector('.classic-reward',{state:"detached"});
    await page.locator("canvas").focus();await keyboardMoves(page)("e4","d5");await page.waitForSelector('.classic-reward');assert.equal(await page.locator("canvas").getAttribute("data-material"),"joker-classic");assert.equal(await page.locator("#moveLog li").count(),1);assert.ok(await page.locator(".classic-reward .occult-card").isVisible());
    if(process.env.CLASSIC_REWARD_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.CLASSIC_REWARD_SCREENSHOT});if(videoTarget)await page.waitForTimeout(10_000);
  }finally{await application.close();if(videoTarget&&video){const recorded=await video.path();await rm(videoTarget,{force:true});await rename(recorded,videoTarget);}}
});

test("Joker Classic exposes and resolves an authoritative Cloning target",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"joker-classic",seed:23}).snapshot();fixture.state.modeState.hands.w=["p","n","b","r","q"];fixture.state.modeState.jokers.w=["cloning"];fixture.checksum=stateHash(fixture.state);const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-joker-classic",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="joker-classic"] button').nth(1).click();await page.waitForSelector('#game[data-mode="joker-classic"] canvas[data-sequence="0"]');await page.getByRole("button",{name:"Copy N card"}).click();await page.waitForSelector('canvas[data-sequence="1"]');assert.equal(await page.locator(".playing-card").count(),4);assert.equal(await page.locator('.occult-card:has-text("Mirror Scribe")').count(),0);}
  finally{await application.close();}
});

test("Joker Classic can reorder owned Jokers from the game panel",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"joker-classic",seed:29}).snapshot();fixture.state.modeState.jokers.w=["joker","refunds","checklist"];fixture.checksum=stateHash(fixture.state);const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-joker-classic",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="joker-classic"] button').nth(1).click();await page.waitForSelector('#game[data-mode="joker-classic"] canvas[data-sequence="0"]');assert.deepEqual(await page.locator(".joker-row .occult-card b").allTextContents(),["Court Fool","Echoing Seal","Black Ledger"]);await page.getByLabel("Move Court Fool right").click();await page.waitForSelector('canvas[data-sequence="1"]');assert.deepEqual(await page.locator(".joker-row .occult-card b").allTextContents(),["Echoing Seal","Court Fool","Black Ledger"]);assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.isAudioMuted()),true);}
  finally{await application.close();}
});

test("Joker Classic exposes and resolves a targeted transmutation rite",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"joker-classic",seed:24}).snapshot();fixture.state.modeState.hands.w=["p","n","b","r","q"];fixture.state.modeState.jokers.w=["wigfrid"];fixture.checksum=stateHash(fixture.state);const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-joker-classic",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="joker-classic"] button').nth(1).click();await page.waitForSelector('#game[data-mode="joker-classic"] canvas[data-sequence="0"]');await page.getByLabel("Rite target").selectOption("e2");await page.getByLabel("Promotion piece").selectOption("n");await page.getByRole("button",{name:"Invoke rite"}).click();await page.waitForSelector('canvas[data-sequence="1"]');assert.equal(await page.locator('.occult-card:has-text("Valkyrie Exile")').count(),0);await page.waitForSelector('#cinematicText.show[data-event="promotion"]');}
  finally{await application.close();}
});

test("Joker Classic arms and resolves a board-driven movement Joker",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"joker-classic",seed:25,initialFen:"4k3/8/8/8/3p4/8/3P4/4K3 w - - 0 1"}).snapshot();fixture.state.modeState.hands.w=["k"];fixture.state.modeState.jokers.w=["woodie"];fixture.checksum=stateHash(fixture.state);const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-joker-classic",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="joker-classic"] button').nth(1).click();await page.waitForSelector('#game[data-mode="joker-classic"] canvas[data-sequence="0"]');await page.getByRole("button",{name:"Invoke"}).click();await page.waitForSelector('canvas[data-sequence="1"]');assert.match(await page.locator("#modePanel").innerText(),/Woodie armed/i);await page.locator("canvas").focus();await keyboardMoves(page)("d2","d4");await page.waitForSelector('canvas[data-sequence="2"]');assert.equal(await page.locator('.joker-row .occult-card:has-text("Iron Forester")').count(),0);assert.doesNotMatch(await page.locator("#modePanel").innerText(),/Woodie armed/i);assert.equal(await page.locator("#moveLog li").count(),1);}
  finally{await application.close();}
});

test("Joker Classic Maxwell possession consumes the bot turn in the real client",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"joker-classic",seed:83,initialFen:"4k3/8/8/8/8/8/4P3/4K2R w - - 0 1"}).snapshot();fixture.state.modeState.hands.w=["p"];fixture.state.modeState.ply=6;fixture.state.modeState.effects.maxwell={expiresAt:40,sanity:{w:87,b:100},lastControlAt:null};fixture.checksum=stateHash(fixture.state);const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{const page=await application.firstWindow(),errors=[];page.setDefaultTimeout(7_000);page.on("pageerror",error=>errors.push(error.message));await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-joker-classic",{snapshot,log:[],opponent:"bot"}),fixture);await page.locator('[data-id="joker-classic"] button').nth(1).click();const canvas=page.locator('#game[data-mode="joker-classic"] canvas[data-sequence="0"]');await canvas.waitFor();await canvas.focus();await keyboardMoves(page,2,2)("e2","e3");assert.equal(await page.locator("#moveLog li").count(),2);assert.match(await page.locator("#moveLog li").nth(1).innerText(),/^☾ /);assert.match(await page.locator("#turnBadge").innerText(),/ivory/i);assert.match(await page.locator(".classic-hazards").innerText(),/sanity/i);assert.deepEqual(errors,[]);}
  finally{await application.close();}
});

test("Crown identity slice crosses reward, shop, and King Decree",{timeout:60_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"crown-run",seed:19,modeOptions:{house:"ash"}}).snapshot();
  Object.assign(fixture.state.modeState,{court:1,encounter:2,phase:"reward",favor:100,rewardOffers:["tactic-01","relic-01","tactic-02"],shopOffers:[],decree:null});fixture.state.status="complete";fixture.state.result="Trial won.";fixture.state.winner="w";fixture.checksum=stateHash(fixture.state);
  const videoTarget=process.env.CROWN_SLICE_VIDEO,videoDir=videoTarget?path.dirname(videoTarget):undefined;if(videoDir)await mkdir(videoDir,{recursive:true});
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment,recordVideo:videoDir?{dir:videoDir,size:{width:1280,height:720}}:undefined});let video;
  try{
    const page=await application.firstWindow();video=page.video();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-crown-run",{snapshot,log:[],opponent:"bot"}),fixture);await page.locator('[data-id="crown-run"] button').nth(1).click();await page.waitForSelector('#game[data-mode="crown-run"][data-house="ash"] .crown-offers');assert.equal(await page.locator("canvas").getAttribute("data-material"),"crown-run");assert.equal(await page.locator("#game").evaluate((node)=>getComputedStyle(node).getPropertyValue("--crown-ui").trim()),"#ff8255");assert.match(await page.locator("#turnBadge").evaluate((node)=>getComputedStyle(node).backgroundImage),/linear-gradient/);assert.equal(await page.locator(".crown-card").count(),3);
    await page.locator(".crown-card button").first().click();await page.waitForSelector('.crown-card button:not([disabled])');assert.match(await page.locator("#modePanel").innerText(),/king's shop/i);await page.locator(".crown-card button:not([disabled])").first().click();await page.getByRole("button",{name:"Face the King"}).click();await page.waitForSelector('#game[data-crown-phase="boss"] .decree');await page.waitForSelector('canvas[data-sequence="3"]');assert.match(await page.locator(".decree").innerText(),/law|bells|throne|hand|blood|gate|king|coronation/i);
    if(process.env.CROWN_SLICE_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.CROWN_SLICE_SCREENSHOT});if(videoTarget)await page.waitForTimeout(10_000);
  }finally{await application.close();if(videoTarget&&video){const recorded=await video.path();await rm(videoTarget,{force:true});await rename(recorded,videoTarget);}}
});

test("Crown King victory secures a Crown and opens the next Court",{timeout:40_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"crown-run",seed:19,initialFen:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",modeOptions:{house:"ash"}}).snapshot();Object.assign(fixture.state.modeState,{court:1,encounter:3,phase:"battle",decree:"decree-debt"});fixture.checksum=stateHash(fixture.state);
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{
    const page=await application.firstWindow();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-crown-run",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="crown-run"] button').nth(1).click();await page.waitForSelector('#game[data-crown-phase="boss"] canvas[data-sequence="0"]');await page.locator("#motionSelect").selectOption("fast");await page.locator("canvas").focus();const move=keyboardMoves(page);
    for(const [,from,to] of [["white","e2","e4"],["black","e7","e5"],["white","d1","h5"],["black","b8","c6"],["white","f1","c4"],["black","g8","f6"],["white","h5","f7"]])await move(from,to);await page.getByRole("button",{name:"Enter the next Court"}).waitFor();assert.equal(await page.locator('.stat:has-text("Crowns") strong').innerText(),"1");if(process.env.CROWN_VICTORY_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.CROWN_VICTORY_SCREENSHOT});
  }finally{await application.close();}
});

test("Regicide Throne slice upgrades and resolves a Parallel Court",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"regicide-eternal",seed:44,modeOptions:{doctrine:"aggressive"}}).snapshot();Object.assign(fixture.state.modeState,{seasonMatch:10,souls:5000,offlineAward:0,lastOfflineClaim:Date.now()-120*60_000});fixture.checksum=stateHash(fixture.state);
  const videoTarget=process.env.IDLE_THRONE_VIDEO,videoDir=videoTarget?path.dirname(videoTarget):undefined;if(videoDir)await mkdir(videoDir,{recursive:true});
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment,recordVideo:videoDir?{dir:videoDir,size:{width:1280,height:720}}:undefined});let video;
  try{
    const page=await application.firstWindow();video=page.video();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-regicide-eternal",{snapshot,log:[],opponent:"bot"}),fixture);await page.locator('[data-id="regicide-eternal"] button').nth(1).click();await page.waitForSelector('#game[data-mode="regicide-eternal"][data-idle-phase="throne-match"]');assert.equal(await page.locator("canvas").getAttribute("data-material"),"regicide-eternal");assert.equal(await page.locator('.stat:has-text("Offline Souls") strong').innerText(),"120");await page.locator('.idle-upgrades article:has-text("Parallel Courts") button').click();await page.getByRole("button",{name:"Resolve a Parallel Court"}).click();await page.waitForFunction(()=>[...document.querySelectorAll(".stat")].some(node=>node.textContent?.includes("Parallel courts")&&node.querySelector("strong")?.textContent==="1"));assert.equal(await page.locator('.stat:has-text("Parallel courts") strong').innerText(),"1");assert.match(await page.locator("#modePanel").innerText(),/legal plies/i);if(process.env.IDLE_THRONE_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.IDLE_THRONE_SCREENSHOT});if(videoTarget)await page.waitForTimeout(10_000);
  }finally{await application.close();if(videoTarget&&video){const recorded=await video.path();await rm(videoTarget,{force:true});await rename(recorded,videoTarget);}}
});

test("Regicide Decree and Ascension reset the season without losing permanent Crowns",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"regicide-eternal",seed:52,modeOptions:{doctrine:"positional"}}).snapshot();Object.assign(fixture.state.modeState,{seasonMatch:11,souls:2500,upgrades:{library:2,treasury:1,hourglass:1,parallel:1}});fixture.state.status="complete";fixture.state.result="Throne match complete.";fixture.state.winner="w";fixture.checksum=stateHash(fixture.state);
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{
    const page=await application.firstWindow();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-regicide-eternal",{snapshot,log:[],opponent:"bot"}),fixture);await page.locator('[data-id="regicide-eternal"] button').nth(1).click();await page.waitForSelector('#game[data-idle-phase="ascension-ready"]');await page.getByRole("button",{name:/Choose The Gilded Tithe/i}).click();await page.getByRole("button",{name:"Ascend the throne"}).click();await page.waitForSelector('canvas[data-sequence="2"]');assert.equal(await page.locator('.stat:has-text("Crowns") strong').innerText(),"2");assert.equal(await page.locator('.stat:has-text("Ascensions") strong').innerText(),"1");assert.match(await page.locator("#modePanel").innerText(),/League Match/i);if(process.env.IDLE_ASCENSION_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.IDLE_ASCENSION_SCREENSHOT});
  }finally{await application.close();}
});

test("legacy experiments remain packaged behind the permanent warning",{timeout:30_000},async()=>{
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment});
  try{
    const page=await application.firstWindow();await page.locator(".legacy-panel summary").click();await page.waitForSelector('.legacy-card[data-id="wilderness"]');await page.locator('.legacy-card[data-id="wilderness"] button').click();
    assert.match(await page.locator("#legacyWarning").innerText(),/unfinished \/ broken/i);await page.locator("#legacyLaunch").click();await page.waitForURL(/legacy\/index3\.html$/);assert.match(await page.title(),/wilderness/i);
  }finally{await application.close();}
});

test("Battle identity slice presents an authored capture and readable result",{timeout:30_000},async()=>{
  const videoTarget=process.env.BATTLE_SLICE_VIDEO,videoDir=videoTarget?path.dirname(videoTarget):undefined;if(videoDir)await mkdir(videoDir,{recursive:true});
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment,recordVideo:videoDir?{dir:videoDir,size:{width:1280,height:720}}:undefined});let video;
  try{
    const page=await application.firstWindow();video=page.video();page.setDefaultTimeout(5_000);
    await page.locator('[data-id="battle"] button').first().click();
    await page.locator("#opponentSelect").selectOption("local");
    await page.locator("#startButton").click();
    await page.waitForSelector('#game:not(.hidden) canvas[data-ready="true"][data-sequence="0"]');
    await page.waitForTimeout(1_200);await page.locator("canvas").focus();const move=keyboardMoves(page);
    await move("e2","e4");assert.equal(await page.locator("#moveLog li").count(),1);
    await move("d7","d5");assert.equal(await page.locator("#moveLog li").count(),2);
    await move("e4","d5");await page.waitForSelector('canvas[data-sequence="3"]');
    assert.equal(await page.locator("#cinematicText.show[data-event='capture']").count(),0);
    if(process.env.BATTLE_SLICE_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.BATTLE_SLICE_SCREENSHOT});if(videoTarget)await page.waitForTimeout(10_000);
  }finally{await application.close();if(videoTarget&&video){const recorded=await video.path();await rm(videoTarget,{force:true});await rename(recorded,videoTarget);}}
});

test("Battle Knight capture uses the authored dive choreography",{timeout:30_000},async()=>{
  const videoTarget=process.env.BATTLE_KNIGHT_VIDEO,videoDir=videoTarget?path.dirname(videoTarget):undefined;if(videoDir)await mkdir(videoDir,{recursive:true});const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment,recordVideo:videoDir?{dir:videoDir,size:{width:1280,height:720}}:undefined});let video;
  try{
    const page=await application.firstWindow(),rendererErrors=[];video=page.video();page.on("pageerror",error=>rendererErrors.push(error.message));page.setDefaultTimeout(7_000);await page.locator('[data-id="battle"] button').first().click();await page.locator("#opponentSelect").selectOption("local");await page.locator("#startButton").click();await page.waitForSelector('#game:not(.hidden) canvas[data-sequence="0"]');await page.locator("canvas").focus();const move=keyboardMoves(page);
    for(const [from,to] of [["g1","f3"],["d7","d5"],["e2","e3"],["d5","d4"],["f3","d4"]])await move(from,to);
    const canvas=page.locator("canvas");assert.equal(await canvas.getAttribute("data-last-choreography"),"knight-dive");assert.equal(await canvas.getAttribute("data-piece-kit"),"monumental-edit-v4");assert.deepEqual(rendererErrors,[]);if(process.env.BATTLE_KNIGHT_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.BATTLE_KNIGHT_SCREENSHOT});if(videoTarget)await page.waitForTimeout(2500);
  }finally{await application.close();if(videoTarget&&video){const recorded=await video.path();await rm(videoTarget,{force:true});await rename(recorded,videoTarget);}}
});

test("Battle Rook heavy capture triggers the royal checkmate finisher",{timeout:30_000},async()=>{
  const {openSession}=await loadCore(),fixture=openSession({mode:"battle",variant:"standard",seed:1,initialFen:"k1r5/8/1K6/8/8/8/8/2R5 w - - 0 1"}).snapshot(),videoTarget=process.env.BATTLE_MATE_VIDEO,videoDir=videoTarget?path.dirname(videoTarget):undefined;if(videoDir)await mkdir(videoDir,{recursive:true});const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE")),application=await electron.launch({args:[root],env:environment,recordVideo:videoDir?{dir:videoDir,size:{width:1280,height:720}}:undefined});let video;
  try{
    const page=await application.firstWindow();video=page.video();page.setDefaultTimeout(7_000);await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-battle",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="battle"] button').nth(1).click();await page.waitForSelector('#game:not(.hidden) canvas[data-sequence="0"]');await page.locator("canvas").focus();await keyboardMoves(page)("c1","c8");
    assert.equal(await page.locator("canvas").getAttribute("data-last-choreography"),"rook-charge");assert.equal(await page.locator("canvas").getAttribute("data-last-finisher"),"rook-mate");await page.waitForSelector('#cinematicText[data-event="game-over"]');assert.equal(await page.locator("#cinematicText").innerText(),"CHECKMATE");assert.match(await page.locator("#statusText").innerText(),/checkmate/i);if(process.env.BATTLE_MATE_SCREENSHOT)await page.locator(".game-layout").screenshot({path:process.env.BATTLE_MATE_SCREENSHOT});if(videoTarget)await page.waitForTimeout(13_000);
  }finally{await application.close();if(videoTarget&&video){const recorded=await video.path();await rm(videoTarget,{force:true});await rename(recorded,videoTarget);}}
});

test("Battle promotion and check use local authored effects in every presentation preset",{timeout:40_000},async()=>{
  const {openSession}=await loadCore(),environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE"));
  for(const motion of ["full","fast","low-vfx","reduced"]){
    const fixture=openSession({mode:"battle",variant:"standard",seed:2,initialFen:"8/4k1P1/1K6/8/8/8/8/8 w - - 0 1"}).snapshot(),application=await electron.launch({args:[root],env:environment});
    try{const page=await application.firstWindow();await page.evaluate((snapshot)=>window.chessUltimate.saveJson("autosave-battle",{snapshot,log:[],opponent:"local"}),fixture);await page.locator('[data-id="battle"] button').nth(1).click();await page.waitForSelector('#game:not(.hidden) canvas[data-sequence="0"]');await page.locator("#motionSelect").selectOption(motion);await page.locator("#promotionSelect").selectOption("n");await page.locator("canvas").focus();await keyboardMoves(page)("g7","g8");const canvas=page.locator("canvas");assert.equal(await canvas.getAttribute("data-motion"),motion);assert.equal(await canvas.getAttribute("data-last-promotion"),"n");assert.equal(await canvas.getAttribute("data-last-check"),motion==="reduced"?"highlight":"pulse");}
    finally{await application.close();}
  }
});
