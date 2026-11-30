import { build } from "esbuild";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist-test");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await build({
  entryPoints: [path.join(root, "test/session.test.ts"), path.join(root, "test/modes.test.ts"), path.join(root, "test/crown.test.ts"), path.join(root, "test/joker.test.ts"), path.join(root, "test/migration.test.ts"), path.join(root, "test/pgn.test.ts"), path.join(root, "test/achievements.test.ts"), path.join(root, "test/four-player.test.ts"), path.join(root, "test/bughouse.test.ts"), path.join(root, "test/audio.test.ts"), path.join(root, "test/v1-parity.test.ts")],
  outdir: out,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
});
const tests = (await readdir(out)).filter((name) => name.endsWith(".test.js")).map((name) => path.join(out, name));
const result = spawnSync(process.execPath, ["--test", ...tests], { stdio: "inherit" });
process.exit(result.status ?? 1);
