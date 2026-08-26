const { execSync } = require("child_process");
const path = require("path");
const fs = require("fs");

const OUT = "C:\\Temp\\ChessUltimateV2Build";

// Clean outside-workspace output dir
if (fs.existsSync(OUT)) {
  fs.rmSync(OUT, { recursive: true, force: true });
}
fs.mkdirSync(OUT, { recursive: true });

const root = path.resolve(__dirname, "..");
const ignores = [
  "^/node_modules", "dist/server\\.cjs", "dist/server\\.cjs\\.map", "\\.map$",
  "\\.git$", "\\.gitignore", "build-out", "build-fresh", "build-release",
  "pkg-out", "dist-pkg", "screenshots", "scripts", "src", "test", "research", "review", "tools", "tmp", "^/assets", "dist-test",
  "build-strip\\.js", "package-lock\\.json", "README\\.md", "BUILDING\\.md", "SERVER-README\\.md", "REBUILD-PLAN\\.md", "RELEASE-AUDIT\\.md",
  "IMPLEMENTATION_PLAN\\.md", "Chess Ultimate Idea Board\\.txt", "AGENTS\\.md", "\\.vscode"
].map(i => `--ignore="${i}"`).join(" ");

const packagerCmd = [
  // Use the pinned devDependency from node_modules. The previous `npx
  // @electron/packager` form could try to resolve a fresh package from the
  // network even when the lockfile already provided the packager.
  "npx --no-install electron-packager",
  `"${root}"`,
  "ChessUltimate",
  "--platform=win32",
  "--arch=x64",
  "--icon=icon.ico",
  `--out="${OUT}"`,
  "--overwrite",
  "--prune=true",
  "--asar.unpackDir=vendor/stockfish-18",
  ignores
].join(" ");

console.log("Running packager…");
execSync(packagerCmd, { stdio: "inherit", cwd: root });

console.log("Running build-strip…");
process.env.CHESS_ULTIMATE_BUILD_DIR = path.join(OUT, "ChessUltimate-win32-x64");
execSync(`node "${path.join(root, "build-strip.js")}"`, { stdio: "inherit", cwd: root, env: process.env });
