import { execFileSync } from "node:child_process";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root=path.resolve(import.meta.dirname,".."),stage="C:\\Temp\\ChessUltimateV2Server",output=path.join(root,"dist-pkg","ChessUltimate-v2.0.0-server.zip");
await rm(stage,{recursive:true,force:true});await mkdir(stage,{recursive:true});await mkdir(path.dirname(output),{recursive:true});await rm(output,{force:true});
const packageJson={name:"chess-ultimate-server",version:"2.0.0",private:true,type:"commonjs",engines:{node:">=24"},scripts:{start:"node server.cjs"},dependencies:{"better-sqlite3":"13.0.3"}};
await Promise.all([
  copyFile(path.join(root,"dist","server.cjs"),path.join(stage,"server.cjs")),
  copyFile(path.join(root,"SERVER-README.md"),path.join(stage,"README.md")),
  copyFile(path.join(root,"LICENSE"),path.join(stage,"LICENSE")),
  copyFile(path.join(root,"node_modules","ws","LICENSE"),path.join(stage,"LICENSE-ws")),
  writeFile(path.join(stage,"package.json"),`${JSON.stringify(packageJson,null,2)}\n`),
]);
await mkdir(path.join(stage,"deploy"));
await Promise.all(["Caddyfile","chess-ultimate.service","chess-ultimate.env.example"].map(file=>copyFile(path.join(root,"deploy",file),path.join(stage,"deploy",file))));
if(!process.env.npm_execpath)throw new Error("Run this packager through npm run package:server");
execFileSync(process.execPath,[process.env.npm_execpath,"install","--package-lock-only","--ignore-scripts","--no-audit","--no-fund"],{cwd:stage,stdio:"inherit"});
execFileSync("powershell",["-NoProfile","-Command",`Compress-Archive -Path '${stage}\\*' -DestinationPath '${output}'`],{stdio:"inherit"});
console.log(`Server package: ${output}`);console.log("Local package only. Nothing was uploaded or published.");
