import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root=path.resolve(import.meta.dirname,"..","assets","v2","pieces","cburnett","upstream");
const files=[
  ["Chess_nlt45.svg","https://upload.wikimedia.org/wikipedia/commons/7/70/Chess_nlt45.svg","3a2253429c0e39863b3f5ecf447209dccecdc337"],
  ["Chess_plt45.svg","https://upload.wikimedia.org/wikipedia/commons/4/45/Chess_plt45.svg","09d59e2770fcee23722ac53b26e875f76d2c1eb1"],
];

await mkdir(root,{recursive:true});
for(const [name,url,expected] of files){
  const response=await fetch(url);if(!response.ok)throw new Error(`${name}: HTTP ${response.status}`);
  const bytes=Buffer.from(await response.arrayBuffer()),actual=createHash("sha1").update(bytes).digest("hex");
  if(actual!==expected)throw new Error(`${name}: upstream SHA-1 ${actual}, expected ${expected}`);
  await writeFile(path.join(root,name),bytes);
}
