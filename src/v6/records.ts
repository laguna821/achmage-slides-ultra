import type { Block, Group } from "../v2/source";
import { validLabel } from "../v2/atlas";
import { idField } from "./document";
import { ground } from "./spans";
import type { RelationEvidence } from "../v4/evidence";
import type { Passage } from "../v4/binding";

// A record is a complete field projection. All members in a contiguous set
// must admit the same projection. Do not salvage a prefix of a failed set.
const keyValue=/^([^:：=\n]{1,48}?)\s*[:：=]\s*(\d+(?:,\d{3})*(?:\.\d+)?\s*([\p{L}%°²³µ]+))$/u;
const itemEnd=/[.。]$/u;
const cut=/\s*(?:[,，;；·]|\band\b|및)\s*(?=[^\d,，;；:：=]{1,45}[:：=])/iu;
const norm=(s:string)=>s.trim().normalize("NFC").replace(/\s+/gu," ").toLowerCase();
function row(p:Passage) {
  const pieces=p.value.replace(itemEnd,"").split(cut).map(s=>s.trim());
  if(!pieces.every(s=>/[:：=]/u.test(s)))return;
  return pieces.map(s=>keyValue.exec(s));
}
const eligible=(b:Block)=>!!b.node&&!b.restricted&&!b.media?.length&&!b.clips?.length&&
  !!b.semantics?.graph&&!b.semantics.graph.unavailable&&!b.semantics.graph.callout&&
  (b.kind==="flow"||b.kind==="list"&&!b.branches);
function project(blocks:Block[]):RelationEvidence|undefined {
  const origin=blocks[0].node!.source.start;
  const units=blocks.flatMap(b=>{
    const offset=b.node!.source.start-origin;
    return b.semantics!.graph!.units.map(p=>({...p,start:p.start+offset,end:p.end+offset,roots:p.roots.map(r=>r+offset)}));
  });
  if(!units.length||units.some(p=>p.guard||p.task===false||p.fenced||p.voice))return;
  const rows=units.flatMap(p=>row(p)??[null]);
  if(rows.length<2||rows.length>7)return;
  const labels:string[]=[],values:string[]=[],keys=new Set<string>();
  const unit=rows[0]?.[3];
  for(const r of rows){
    if(!r||!unit||r[3]!==unit)return;
    const label=r[1].trim(),key=norm(label);
    if(!validLabel(label)||!/\p{L}/u.test(label)||idField.test(key)||keys.has(key))return;
    keys.add(key);labels.push(label);values.push(r[2]);
  }
  const fact:RelationEvidence={kind:"comparison",labels,observations:values,rule:"반복 필드 · 고유 항목과 같은 단위",
    status:"confirmed",start:units[0].start,end:units.at(-1)!.end,
    support:units.map(({start,end})=>({start,end})),...(blocks.length>1?{through:blocks.length-1}:{})};
  fact.proof=ground(fact,units,origin);
  if(fact.proof)return fact;
}
export function collectRecords(g:Group) {
  for(let i=0;i<g.blocks.length;i++){
    const first=g.blocks[i];
    if(!eligible(first)||!first.semantics?.graph?.units.some(p=>row(p)))continue;
    let stop=i;
    if(first.kind==="flow")while(stop+1<g.blocks.length){
      const b=g.blocks[stop+1];
      if(b.kind!=="flow"||!eligible(b)||!b.semantics?.graph?.units.some(p=>row(p)))break;
      stop++;
    }
    const blocks=g.blocks.slice(i,stop+1);
    i=stop;
    if(blocks.length>7||blocks.some(b=>b.semantics?.relations.length))continue;
    const fact=project(blocks);
    if(fact)first.semantics.relations.push(fact);
  }
}
