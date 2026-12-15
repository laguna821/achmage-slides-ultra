import {protectedScope} from "../../src/v4/evidence";
import type {ResolutionTrace,SourceRef} from "../../src/v6/binding/model";
import {literalUnit} from "../event/units";
const ascii=(c:string)=>"0"<=c&&c<="9";
function simple(label:string){
  if(!label||protectedScope(label))return false;
  const tokens=label.split(/\s+/u);
  if(tokens.some(t=>literalUnit(t)))return false;
  return [...label].every(c=>/[\p{L}\p{M}\p{N} -]/u.test(c));
}
export function member(r:SourceRef){return simple(r.text)}

// An interval in a caption may only describe those same dated columns.
// All digits must be owned. A footnote number, duration or other cohort
// cannot disappear merely because it precedes a recognised condition.
function period(xs:string[],range:string) {
  if(xs.some(s=>s.length!==4||![...s].every(ascii)))return false;
  const a=xs[0],b=xs.at(-1)!;
  const separators=[...range].filter(c=>!ascii(c));
  if(separators.length!==1||!"-–—".includes(separators[0]))return false;
  const [start,end]=range.split(separators[0]);
  return start===a&&(end===b||end.length===2&&a.slice(0,2)===b.slice(0,2)&&end===b.slice(2))&&
    xs.every((x,i)=>!i||(b>a?xs[i-1]<x:xs[i-1]>x));
}

function dates(xs:string[]){
 let suffix:string|undefined;
 for(const s of xs){
   const at=[...s].findIndex(c=>!ascii(c));
   if(at===0||at<0&&s.length!==4)return false;
   const unit=at<0?"":s.slice(at);
   if(!["","년","월","일","분기"].includes(unit)||suffix!==undefined&&suffix!==unit)return false;
   suffix=unit;
 }
 return new Set(xs).size===xs.length;
}

// Require a complete partition of the header band: a single dimension,
// one measure, optional period and condition, one optional unit line.
// Unknown material belongs in the native flow, not a truncated label.
export function covers(caption:SourceRef[],head:SourceRef[],base:ResolutionTrace["rows"][number]){
 const field=base.field;
 if(!field||!simple(field.text)||!base.entity||!caption.length||caption.length>2)return false;
 const xs=head.slice(1).map(r=>r.text),corner=head[0].text;
 if(!dates(xs)||corner&&!simple(corner))return false;
 let measure=0,unit=0;
 for(const r of caption){
   const s=r.text;
   if(protectedScope(s))return false;
   if(s.startsWith("[")&&s.endsWith("]")){
     const at=Math.max(s.indexOf(":"),s.indexOf("："));
     if(!["단위","unit","units"].includes(s.slice(1,at).trim().toLowerCase()))return false;
     const u=s.slice(at+1,-1).trim();
     if(!u||!literalUnit(u)||base.unit?.text!==u||++unit>1)return false;
     continue;
   }
   if(++measure>1||field.owner!==r.owner||field.start<r.start||field.end>r.end)return false;
   const before=s.slice(0,field.start-r.start).trim(),after=s.slice(field.end-r.start).trim();
   if(before){
     if(!before.endsWith("별")||after||base.condition)return false;
     const name=before.slice(0,-1).trim();
     if(!simple(name)||corner&&name!==corner)return false;
   }else{
     if(!corner)return false;
     const a=after.slice(0,2);
     if(a.toLowerCase()!=="by"||!after[2]||after[2].trim())return false;
     let group=after.slice(2).trim();
     const c=base.condition;
     if(c){
       if(c.owner!==r.owner||c.end!==r.end||!simple(c.text)||c.start<=field.end)return false;
       const rest=group.slice(0,-c.text.length).trimEnd(),comma=rest.lastIndexOf(",");
       if(comma<0||!period(xs,rest.slice(comma+1).trim()))return false;
       group=rest.slice(0,comma).trim();
     }
     if(group.toLowerCase()!==corner.toLowerCase())return false;
   }
 }
 return measure===1;
}

export type Scale={bounds:[number,number];points:number[]};
// Inspect DOM geometry after all edits. Equal printed magnitudes alone
// cannot prove that rows share the same origin and physical scale.
export function onScale(area:HTMLElement,keys:Map<string,Scale>){
 const figs=Array.from(area.querySelectorAll<HTMLElement>(".s52-facets figure[data-measure]"));
 if(figs.length!==keys.size)return false;
 let first:DOMRect|undefined;
 const visited=new Set<string>();
 for(const fig of figs) {
   const id=fig.dataset.figure;
   if(!id||visited.has(id)||!fig.matches(".chart"))return false;
   visited.add(id);
   const scale=keys.get(id);
   if(!scale)return false;
   const {bounds:[lo,hi],points}=scale;
   const bars=Array.from(fig.querySelectorAll<HTMLElement>(":scope > .bar"));
   if(!(lo<=0&&hi>=0&&hi>lo)||points.length!==bars.length)return false;
   for(const [i,row] of bars.entries()) {
     const track=row.querySelector<HTMLElement>(".track"),mark=track?.querySelector("i"),zero=track?.querySelector("b");
     if(!track||!mark||!zero)return false;
     const box=track.getBoundingClientRect(),bar=mark.getBoundingClientRect(),origin=zero.getBoundingClientRect();
     if(!first)first=box;
     if(box.width<1||bar.height<1||origin.height<1||origin.width<1||Math.abs(first.x-box.x)>1.1||
        Math.abs(first.width-box.width)>1.1)return false;
     const p=(x:number)=>box.x+box.width*(x-lo)/(hi-lo),n=points[i];
     if(!Number.isFinite(n)||n<lo||n>hi||Math.abs(p(0)-origin.x)>1.1||
        Math.abs(p(Math.min(0,n))-bar.x)>1.1||Math.abs(p(Math.max(0,n))-bar.right)>1.1||
        n!==0&&bar.width<.5)return false;
   }
 }
 return true;
}