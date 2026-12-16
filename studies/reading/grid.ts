import type { ResolutionTrace, SourceRef } from "../../src/v6/binding/model";
import type { Atom, MaterialReport } from "../../src/v6/materials/model";
import {measuredPoints} from "./marks";
import {visibleName,distinctNames} from "./visible-name";
import {nominalField} from "./level";
import {escape} from "../../src/v2/source";
import { license, type License } from "./claim";

type Cell = Atom & {row:number;column:number};
type Point = {index:number; coordinates:string[]; orientation:"row"|"column"; proof:License};
type Ref = SourceRef|undefined;
const id=(cell:Cell)=>cell.row+"/"+cell.column;
const inside=(r:SourceRef,c:Cell)=>c.start<=r.start&&r.end<=c.end;
const cell=(a:Atom):a is Cell=>(a.kind==="header"||a.kind==="cell")&&a.row!==undefined&&a.column!==undefined;

type Surface={head:string[];rows:string[][]};
const decoration=[["**","strong"],["__","strong"],["*","em"],["_","em"]] as const;

// A source cell and its printed content are different coordinates.
// Only the actual Markdown renderer can license removing a delimiter.
// Obscured or mixed content must never be inferred from a loose text match.
export function printedCell(raw:string,c:Cell,display:Surface):Cell|undefined{
  const html=c.row===0?display.head[c.column]:display.rows[c.row-1]?.[c.column];
  if(typeof html!=="string"||raw.slice(c.start,c.end)!==c.text)return;
  const value=c.text;
  if(escape(value)===html)return c;
  for(const [mark,tag] of decoration){
    const n=mark.length;
    if(value.length<=2*n||!value.startsWith(mark)||!value.endsWith(mark))continue;
    const text=value.slice(n,-n);
    if(text!==text.trim()||html!=="<"+tag+">"+escape(text)+"</"+tag+">")continue;
    return {...c,start:c.start+n,end:c.end-n,text};
  }
}

// A grammatical observation and a visible grid have independent authority.
// The former describes roles. Only the actual table can prove a complete
// non-crossing axis and a one-to-one correspondence with the displayed data.
export function series(raw:string,d:MaterialReport,owner:number,traces:ResolutionTrace[],display?:Surface):License[] {
 const b=d.blocks[owner];
 if(!b||b.kind!=="table"||b.scope!=="body"||b.issues.length)return [];
 const source=b.atoms.filter(cell);
 if(source.length<4||source.length>4096)return [];
 const cells:Cell[]=[];
 for(const rawCell of source){
   const visible=display?printedCell(raw,rawCell,display):rawCell;
   if(!visible)return [];
   cells.push(visible);
 }
 const width=cells.filter(c=>c.row===0).length;
 const height=cells.length/width;
 if(width<2||height<2||height>65||width>64||!Number.isInteger(height))return [];
 const keys=new Set<string>();
 for(const c of cells){
  if(c.row<0||c.column<0||c.row>=height||c.column>=width||keys.has(id(c))||c.start>=c.end)return [];
  keys.add(id(c));
 }
 const address=(r:Ref)=>r?.owner===owner?cells.find(c=>inside(r,c)):undefined;
 function check(t:ResolutionTrace):Point|undefined{
  if(t.kind!=="table"||t.scope!=="body"||t.status!=="confirmed"||t.rows.length>14||t.rows.length<2)return;
  const rows=t.rows;
  if(rows.some(r=>!r.field||nominalField(r.field.text)))return;
  const vs=rows.map(r=>address(r.value)),axes=rows.map(r=>address(r.axis)),fields=rows.map(r=>address(r.field));
  const v=vs[0],f=fields[0];
  if(!v||!f||!v.row||fields.some(x=>x!==f))return;
  const down=f.row===0&&v.column===f.column&&vs.length===height-1&&vs.every((c,i)=>c?.column===v.column&&c.row===i+1)
   &&axes.every((a,i)=>a?.row===i+1&&a.column!==v.column&&a.column===axes[0]?.column);
  const across=f.row===v.row&&v.column>f.column&&vs.length===width-v.column&&vs.every((c,i)=>c?.row===f.row&&c.column===v.column+i)
   &&axes.every((a,i)=>a?.row===0&&a.column===v.column+i);
  if(down===across)return;
  for(const [i,r] of rows.entries()){
   const c=vs[i]!,u=address(r.unit);
   if(r.unit&&(!u||!(u===c||u===f||(!u.row&&!u.column))||r.field&&r.unit.start<r.field.end&&r.field.start<r.unit.end))return;
   for(const role of [r.entity,r.condition]){
    if(!role)continue;
    const a=address(role);
    if(!a||!(a===f||a===axes[i]||!a.row&&!a.column||a.row===c.row&&a.column!==c.column))return;
   }
   // Protect complete header and axis cells as well as numbers. A
   // bracketed unit is structural only when that very unit has a witness.
   for(const slot of [f,axes[i]!]){
     const written=[r.axis,r.field,r.entity,r.condition,r.unit]
       .filter((ref):ref is SourceRef=>!!ref&&address(ref)===slot)
       .sort((a,b)=>a.start-b.start);
     let next=slot.start;
     for(const ref of written){
       if(ref.start<next)return;
       const gap=raw.slice(next,ref.start).trim();
       next=ref.end;
       if(!gap)continue;
       const close=gap==="("?")":gap==="["?"]":"";
       if(!close||ref!==r.unit||raw.slice(next,slot.end).trim()!==close)return;
       next=slot.end;
     }
     if(raw.slice(next,slot.end).trim())return;
   }
   // Reject silently truncated values, qualifications, bounds or deltas.
   const covered=[r.value,...(u===c&&r.unit?[r.unit]:[])].sort((a,b)=>a.start-b.start);
   let cursor=c.start;
   for(const key of covered){
    if(cursor>key.start||raw.slice(cursor,key.start).trim())return;
    cursor=key.end;
   }
   if(raw.slice(cursor,c.end).trim())return;
  }
  const proof=license(raw,t,d,[]);
  if(!proof.ok||!distinctNames(proof.labels))return;
  if(across&&f.column===0){
   const corner=cells.find(c=>!c.row&&!c.column);
   if(!corner||nominalField(corner.text))return;
   // A corner can be a scope, a unit or a dimension. It must survive
   // transposition even when its role cannot be resolved from the row.
   if(!rows.every(r=>[r.condition,r.unit,r.entity].some(k=>address(k)===corner)))
     proof.corner=corner.text;
  }
  proof.values=rows.map((r,i)=>{
   const unit=r.unit;
   if(!unit)return r.value.text;
   if(address(unit)===vs[i])return raw.slice(Math.min(unit.start,r.value.start),Math.max(unit.end,r.value.end));
   const cp=unit.text.codePointAt(0)??0;
   return r.value.text+((cp>=65&&cp<=90||cp>=97&&cp<=122)?" ":"")+unit.text;
  });
  proof.coordinates=vs.map(c=>({row:c!.row,column:c!.column}));
  proof.marks=measuredPoints(rows,proof.values);
  proof.requiredVisibleFields=[proof.metric,...proof.labels.flatMap((l,i)=>[l,proof.values[i]])];
  return {index:v.row*width+v.column,orientation:down?"column":"row",coordinates:vs.map(c=>id(c!)),proof};
 }
 const admitted=traces.map(check).filter((p):p is Point=>!!p);
 const uniq=Array.from(new Map(admitted.map(p=>[p.proof.representationId,p])).values()).sort((a,b)=>a.index-b.index);
 // Distinct cell addresses do not imply distinct reader-visible axes.
 const seen=new Set<string>();
 const names=uniq.map(({proof:p})=>JSON.stringify([p.corner??"",p.metric,...p.labels].map(
   visibleName)));
 if(new Set(names).size!==names.length)return [];
 if(new Set(uniq.map(p=>p.orientation)).size>1)return [];
 for(const p of uniq)for(const coordinate of p.coordinates){
   if(seen.has(coordinate))return [];
   seen.add(coordinate);
 }
 // A rejected axis is allowed to overlap an accepted transpose, but
 // a measured observation left out of *every* series is not disposable.
 // Consult the source cell, not the choice of a particular solver.
 for(const t of traces){
   if(t.kind!=="table"||!t.rows.some(r=>r.value.owner===owner))continue;
   for(const r of t.rows){
     const c=address(r.value);
     if(!c||!seen.has(id(c)))return [];
   }
 }
 return uniq.map(p=>p.proof);
}
