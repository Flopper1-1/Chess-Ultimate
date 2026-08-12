import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { _electron as electron } from "playwright";

test("packaged Windows app launches with unpacked Stockfish", { timeout:30_000 }, async()=>{
  const executablePath=process.env.CHESS_PACKAGED_EXE;
  assert.ok(executablePath,"Set CHESS_PACKAGED_EXE to the packaged ChessUltimate.exe");
  const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>name!=="ELECTRON_RUN_AS_NODE"));
  const application=await electron.launch({executablePath,env:environment});
  try{
    const page=await application.firstWindow();
    await page.waitForSelector(".edition-card");
    assert.equal(await page.locator(".edition-card").count(),4);
    const profile=await application.evaluate(({app})=>({userData:app.getPath("userData"),temporary:app.getPath("temp")}));assert.equal(path.relative(profile.temporary,profile.userData).startsWith(".."),false);assert.match(profile.userData,/chess-ultimate-tests/i);
    assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.webContents.isAudioMuted()),true);
    assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.isVisible()),true);
    assert.equal(await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.getOpacity()),0);
    const bestMove=await page.evaluate(()=>window.chessUltimate.bestMove("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",false,100,10));
    assert.match(bestMove,/^[a-h][1-8][a-h][1-8][qrbn]?$/);
  }finally{await application.close();}
});
