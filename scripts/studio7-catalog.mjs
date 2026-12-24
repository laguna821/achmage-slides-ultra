import {extractGrid} from "./studio7-grids.mjs";
// Only metadata is read. Do not copy example pages, runtime code or screenshots.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {charts,peleCases} from "./atlas-fixtures.mjs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const catalog=read("scripts/selection-catalog.json");
const path=process.argv[2];
const file="src/studio7/catalog.generated.ts";
const rows=path?read(join(path,"index.json")).pieces.map(p=>{
  const record=catalog.pieces[p.slug];
  assert.equal(record.type,p.type);
  return [p.slug,p.type,p.ko,[p.kind,p.question,...(p.aliases??[])].join(" "),p.family,record.support.state??record.support];
}):JSON.parse(readFileSync(file,"utf8").replaceAll("\r\n","\n").split("export const examples:string[][]=")[1].split(";\n")[0]);
assert.equal(rows.length,476);
assert.equal(Object.keys(catalog.pieces).length,476);
assert.equal(new Set(rows.map(r=>r[0])).size,476);
for(const [slug,type] of rows)assert.equal(catalog.pieces[slug].type,type);
const grids=path?Object.fromEntries(Object.entries(catalog.templates).map(([key,t])=>[key,extractGrid(path,key,t)])):JSON.parse(readFileSync(file,"utf8").replaceAll("\r\n","\n").split("export const grids:Record<string,[string,number,number,number,number][]>=")[1].split(";\n")[0]);
assert.equal(Object.keys(grids).length,35);
const items={
  "grids:Record<string,[string,number,number,number,number][]>":grids,
  "examples:string[][]":rows,
  "templates:Record<string,string>":Object.fromEntries(Object.entries(catalog.templates).map(([id,t])=>[id,t.useWhen])),
  "routes:Record<string,string[]>":Object.fromEntries(Object.entries(catalog.routes).map(([id,r])=>[id,[...new Set(r.slides.flatMap(s=>s.layouts))]])),
  "sampleCharts:Record<string,string[][]>":Object.fromEntries(charts.map(c=>[c.kind,[c.head,...c.rows].map(r=>r.map(String))])),
  "sampleDiagrams:Record<string,[string,string]>":Object.fromEntries(peleCases.map(c=>[c.kind,[c.title,c.md.split("\n").slice(1,-1).join("\n")]])),
};
const mit=readFileSync("src/v3/selectionIndex.ts","utf8").replaceAll("\r\n","\n").split("*/")[0]+"*/\n";
const result=mit+Object.entries(items).map(([key,v])=>"export const "+key+"="+JSON.stringify(v)+";\n").join("");
if(path)writeFileSync(file,result);
else assert.equal(readFileSync(file,"utf8").replaceAll("\r\n","\n"),result);
console.log("Catalog",rows.length,"types",new Set(rows.map(r=>r[1])).size,"tables",rows.filter(r=>r[0].startsWith("table-")).length,"charts",charts.length,"diagrams",peleCases.length,"source",Buffer.byteLength(result));
