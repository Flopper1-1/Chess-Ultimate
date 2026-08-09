import { build } from "esbuild";
import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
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

await Promise.all([
  copyFile(path.join(root, "src/renderer/index.html"), path.join(dist, "renderer/index.html")),
  copyFile(path.join(root, "src/renderer/styles.css"), path.join(dist, "renderer/styles.css")),
]);

const manifestPath = path.join(root, "assets/v2/manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
await Promise.all(manifest.assets.map(async ({ path: relative }) => {
  const target = path.join(dist, "renderer/assets", relative);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(root, "assets/v2", relative), target);
}));
await copyFile(manifestPath, path.join(dist, "renderer/assets/manifest.json"));
