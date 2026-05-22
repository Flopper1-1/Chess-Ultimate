const { _electron: electron } = require('playwright');
const path = require('path');
const fs   = require('fs');
const ROOT  = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots', 'ui-check');

async function run() {
  const app = await electron.launch({ args: [ROOT], cwd: ROOT, env: { ...process.env }, timeout: 20000 });
  const page = await app.firstWindow();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForLoadState('domcontentloaded');

  await page.goto(`file:///${ROOT.replace(/\\/g,'/')}/index6.html`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await new Promise(r => setTimeout(r, 6000));
  await page.screenshot({ path: path.join(SHOTS, 'regicide-full.png'), fullPage: false });
  console.log('regicide-full.png');
  await app.close();
}
run().catch(e => console.error(e.message));
