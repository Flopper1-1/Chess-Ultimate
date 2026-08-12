import { build } from "esbuild";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

await import("./refresh-asset-manifest.mjs");

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, "renderer"), { recursive: true });

await Promise.all([
  build({
    entryPoints: [path.join(root, "src/main/main.ts")],
    outfile: path.join(dist, "main.cjs"),
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node24",
    external: ["electron"],
    sourcemap: true,
  }),
  build({
    entryPoints: [path.join(root, "src/main/preload.ts")],
    outfile: path.join(dist, "preload.cjs"),
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node24",
    external: ["electron"],
    sourcemap: true,
  }),
  build({
    entryPoints: [path.join(root, "src/renderer/app.ts")],
    outfile: path.join(dist, "renderer/app.js"),
    bundle: true,
    platform: "browser",
    format: "iife",
    target: "chrome142",
    sourcemap: true,
  }),
  build({
    entryPoints: [path.join(root, "src/renderer/bot-worker.ts")],
    outfile: path.join(dist, "renderer/bot-worker.js"),
    bundle: true,
    platform: "browser",
    format: "iife",
    target: "chrome142",
    sourcemap: true,
  }),
  build({
    entryPoints: [path.join(root, "server/index.ts")],
    outfile: path.join(dist, "server.cjs"),
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node24",
    external: ["better-sqlite3"],
    sourcemap: true,
  }),
]);

const serverUrl=process.env.CHESS_SERVER_URL??"ws://localhost:8787/v2";
if(!/^(?:wss:\/\/[^\s]+|ws:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/[^\s]*)$/.test(serverUrl))throw new Error("CHESS_SERVER_URL must be wss:// or a localhost ws:// URL");
const rendererHtml=(await readFile(path.join(root,"src/renderer/index.html"),"utf8")).replace("ws://localhost:8787/v2",serverUrl);
await Promise.all([
  writeFile(path.join(dist, "renderer/index.html"),rendererHtml,"utf8"),
  copyFile(path.join(root, "src/renderer/styles.css"), path.join(dist, "renderer/styles.css")),
  copyFile(path.join(root, "node_modules/phaser/LICENSE.md"), path.join(dist, "renderer/PHASER-LICENSE.md")),
]);

const manifestPath = path.join(root, "assets/v2/manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const productionAssets = manifest.assets.filter(({ status }) => status.startsWith("production"));
await Promise.all(productionAssets.map(async ({ path: relative }) => {
  const target = path.join(dist, "renderer/assets", relative);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(root, "assets/v2", relative), target);
}));
await writeFile(path.join(dist, "renderer/assets/manifest.json"), `${JSON.stringify({
  ...manifest,
  packagingPolicy: "This distribution manifest contains production assets only.",
  assets: productionAssets,
}, null, 2)}\n`, "utf8");
