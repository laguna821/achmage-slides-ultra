import {build} from "esbuild";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import "./seal-v5.mjs";
const bytes=readFileSync("build/v5/sealed.json");
if(createHash("sha256").update(bytes).digest("hex")!=="53283ced837505d381b2bc2075ae1733df7085fa02d4745cb6544fc332489092")throw Error("seal mismatch");
await build({entryPoints:["src/v4/evidence.ts"],bundle:true,platform:"node",format:"esm",outfile:"build/v5/test.mjs"});
const {relations}=await import(pathToFileURL("build/v5/test.mjs"));
const key=f=>JSON.stringify([f.kind,f.labels,(f.obs??f.observations??[]).map(x=>x.replace(/\s+/gu,""))]);
const counts={};
for(const r of JSON.parse(bytes)){
 const c=counts[r.lang]??={want:0,found:0,correct:0,negative:0};
 const actual=relations(r.line).filter(f=>f.status==="confirmed"), expected=new Set(r.expected.map(key));
 c.want+=expected.size;c.found+=actual.length;
 for(const a of actual)if(expected.delete(key(a)))c.correct++;
 if(r.negative)c.negative+=actual.length;
}
console.table(counts);
if(Object.values(counts).some(c=>c.negative||c.correct/c.want<.85||c.correct/c.found<.98))process.exitCode=1;
