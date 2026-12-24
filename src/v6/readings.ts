import { boundaryMatches } from "../textBoundary";
import type {Block,Group} from "../v2/source";
import type {RelationEvidence as Fact} from "../v4/evidence";
import type {Passage} from "../v4/binding";
import {idField,wholeMention} from "./document";
import {cellRange,original,type SourceSpan} from "./spans";
import {copyAtom,propagate,type ReadingCandidate} from "./evidenceGraph";

interface Cell extends SourceSpan {text:string}
interface IndexEntry {owner:Block; group:number; block:number; rows:Cell[][]; ref:string}
export type SourceIndex=Map<string,IndexEntry[]>;
const fold=(text:string)=>text.normalize("NFC").toLowerCase().trim().replace(/\s+/gu," ");
// These are tokens, not sentence forms. No aliases from arbitrary proximity.
const reference=/(?:\btable\b|표)\s*[\d]+(?:[.-]\d+)*/giu;
const quantity=/^([+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*([%‰°\p{L}²³]+)$/u;
const boundary=/[\d.,+−-]/u;
function matrix(b:Block){
  if(b.kind!=="table"||!b.node||!b.semantics||b.restricted||b.media?.length||
      b.rows.length<2||b.rows.length>512||b.head.length<2||b.rows.some(r=>r.length!==b.head.length))return;
  const rows=new Map<number,Cell[]>();
  for(const s of b.semantics.spans){
    const c=cellRange(s,b.node.source.start);
    if(s.row===undefined||s.column===undefined||!c)return;
    const row=rows.get(s.row)??[];
    if(s.column!==row.length)return;
    row.push(c);rows.set(s.row,row);
  }
  const output=[...rows.values()];
  if(output.length!==b.rows.length+1||output.some(r=>r.length!==b.head.length))return;
  return output;
}
export function indexTables(groups:Group[],source:string):SourceIndex {
  const index:SourceIndex=new Map();
  for(const [group,g] of groups.entries())for(const [block,owner] of g.blocks.entries()){
    if(owner.kind!=="table")continue;
    const prior=g.blocks[block-1];
    const heading=block===0?g.headingSource:prior?.kind==="flow"&&!prior.restricted?prior.node?.source:undefined;
    if(!heading)continue;
    if(heading.token!=="heading_open"&&prior?.semantics?.graph?.units.some(u=>u.guard||u.voice))continue;
    const caption=source.slice(heading.start,heading.end).trim().replace(/^#{1,6}\s+/u,"");
    const refs=[...boundaryMatches(caption, reference, (left, m) => m[0][0] !== "표" || !/[\p{L}\p{N}]$/u.test(left))];
    if(refs.length!==1||refs[0].index!==0||caption.length>180||
       !/^(?:$|[\s:：.)\]–—-])/u.test(caption.slice(refs[0][0].length)))continue;
    const ref=fold(refs[0][0]);
    // A qualifying caption remains a collision even if its table cannot be read.
    const rows=matrix(owner)??[];
    const entries=index.get(ref)??[];
    entries.push({group,owner,block,rows,ref});
    index.set(ref,entries);
  }
  return index;
}
function occurrence(p:Passage,value:string,role:"field"|"quantity"|"key"){
  const text=p.value,start=text.indexOf(value);
  if(start<0||text.indexOf(value,start+1)!==-1)return;
  if(wholeMention(p,start,start+value.length,role))return {start,end:start+value.length};
}
interface Hit {candidate:ReadingCandidate; group:number; block:number}
export function crossReference(p:Passage,b:Block,index:SourceIndex,source:string):Hit|undefined{
  if(!index.size||p.voice||p.guard||p.fenced||p.task===false||b.restricted||!b.node||
     b.semantics?.graph?.callout||b.kind!=="flow")return;
  const refs=[...boundaryMatches(p.value, reference, (left, m) => m[0][0] !== "표" || !/[\p{L}\p{N}]$/u.test(left))];
  if(refs.length!==1||!wholeMention(p,refs[0].index,refs[0].index+refs[0][0].length,"reference"))return;
  const targets=index.get(fold(refs[0][0]));
  if(targets?.length!==1)return;
  const {rows,owner,group,block}=targets[0];
  if(!owner.node||rows.length<3||rows.length>8)return;
  const [head,...records]=rows;
  const offset=b.node.source.start;
  const names=records.map(r=>r[0]);
  if(idField.test(head[0].text)||new Set(names.map(c=>fold(c.text))).size!==records.length||
    names.some(c=>!c.text.trim()||c.text.length>48||source.slice(c.start,c.end)!==c.text))return;
  const fields=head.flatMap((c,i)=>{
    if(!i||!c.text||idField.test(c.text))return [];
    const at=occurrence(p,c.text,"field");
    return at?[{i,at}]:[];
  });
  if(fields.length!==1)return;
  const {i,at}=fields[0];
  const column=records.map(r=>r[i]);
  const units=column.map(c=>quantity.exec(c.text)?.[2]);
  if(!units[0]||new Set(units).size!==1||new Set(column.map(c=>c.text)).size!==column.length)return;
  // Different condition fields cannot be dropped. They must be constant or
  // independent nonnumeric identifiers, never competing dates or amounts.
  for(let k=1;k<head.length;k++)if(k!==i&&!idField.test(head[k].text)){
    const values=new Set(records.map(r=>r[k].text));
    if(values.size>1&&[...values].some(v=>/\d/u.test(v)))return;
  }
  const observed:{span:SourceSpan;raw:SourceSpan;row:number}[]=[];
  for(const [row,c] of column.entries()){
    const raw=occurrence(p,c.text,"quantity");
    if(!raw||boundary.test(p.value[raw.start-1]??"")||/[\p{Script=Latin}\d%‰]/u.test(p.value[raw.end]??""))return;
    const span=original(p,raw.start,raw.end,offset);
    if(!span||source.slice(span.start,span.end)!==c.text)return;
    observed.push({span,raw,row});
  }
  observed.sort((a,b)=>a.raw.start-b.raw.start);
  const supports=[at,{start:refs[0].index,end:refs[0].index+refs[0][0].length},...observed.map(v=>v.raw)];
  for(const n of p.value.matchAll(/\d+/gu))if(!supports.some(s=>n.index>=s.start&&n.index+n[0].length<=s.end))return;
  // Any named owner supplies another constraint. A partial naming or an
  // inconsistent name/value assignment prevents the join.
  const mentions=names.map(c=>occurrence(p,c.text,"key"));
  if(mentions.some(Boolean)&&!mentions.every(Boolean))return;
  const rowIds=names.map((_,i)=>String(i));
  const domains=observed.map(()=>rowIds);
  const constraints=observed.map((o,j)=>{
    const allowed:[string,string][]=[];
    const name=mentions[o.row];
    if((!name||name.start>=(observed[j-1]?.raw.end??0)&&name.end<=o.raw.start))
      allowed.push([String(o.row),"field"]);
    return {left:j,right:observed.length,allowed};
  });
  const live=propagate([...domains,["field"]],constraints);
  if(live.some(s=>s.length!==1))return;
  const aligned=observed.map((_,j)=>names[Number(live[j][0])]);
  const span={start:offset+p.start,end:offset+p.end};
  const proof={span,field:head[i],labels:aligned,values:observed.map(o=>o.span)};
  const fact:Fact={kind:"comparison",start:p.start,end:p.end,status:"confirmed",proof,
    labels:aligned.map(c=>c.text),observations:observed.map(o=>column[o.row].text),measure:head[i].text,
    rule:"명시한 원표 참조와 유일하게 일치하는 지표·단위·수치",
    binding:{state:"bound",shared:{role:"field",span:head[i]},
      rows:aligned.map((label,j)=>({label,field:head[i],value:observed[j].span}))}};
  const atoms=[copyAtom(span,"discourse",b.node.source.hash,"reference"),
    ...[head[i],...aligned,...column].map(c=>copyAtom(c,"quantity",owner.node!.source.hash,"cell"))];
  return {candidate:{fact,atoms},group,block};
}
