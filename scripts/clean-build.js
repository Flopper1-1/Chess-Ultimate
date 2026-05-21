const fs = require("fs");
const { execSync } = require("child_process");

const dirs = ["build-out", "build-fresh"];

function tryDelete(dir) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      if (!fs.existsSync(dir)) return;
    } catch (_) {}
    // Use PowerShell robocopy trick to force-delete on Windows
    try {
      execSync(`robocopy NUL "${dir}" /purge /njh /njs /ndl /nc /ns /np`, { stdio: "ignore" });
      fs.rmSync(dir, { recursive: true, force: true });
      if (!fs.existsSync(dir)) return;
    } catch (_) {}
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
  }
  console.warn(`Warning: could not fully delete ${dir} — build may fail`);
}

for (const dir of dirs) {
  if (fs.existsSync(dir)) {
    console.log(`Cleaning ${dir}…`);
    tryDelete(dir);
    console.log(`${dir} cleaned.`);
  }
}
