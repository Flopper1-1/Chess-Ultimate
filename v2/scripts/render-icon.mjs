import { readFile } from "node:fs/promises";
import path from "node:path";
import { _electron as electron } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "ELECTRON_RUN_AS_NODE"));
const application = await electron.launch({ args: [root], env: environment });
try {
  const page = await application.firstWindow();
  await page.setViewportSize({ width: 1024, height: 1024 });
  const svg = await readFile(path.join(root, "icon.svg"), "utf8");
  await page.setContent(`<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}svg{display:block;width:100%;height:100%}</style>${svg}`);
  await page.screenshot({ path: path.join(root, "icon.png") });
  process.stdout.write("Rendered icon.png from icon.svg.\n");
} finally {
  await application.close();
}
