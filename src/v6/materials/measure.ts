import { boundaryMatches } from "../../textBoundary";
import { dateFields } from "../../v4/chronology";
import { quantities } from "../../v4/quantity";
import { add, type Block, type Window } from "./model";

// A partial calendar point has its own precision. Neither the machine clock
// nor neighbouring paragraphs can supply a missing year.
const months=new Map<string,number>();
for(const month of [1,2,3,4,5,6,7,8,9,10,11,12]){
  for(const form of ["short","long"] as const){
    const name=new Intl.DateTimeFormat("en",{month:form,timeZone:"UTC"}).format(Date.UTC(2000,month-1));
    months.set(name.toLowerCase(),month);
  }
}
function calendar(s:string) {
  const fields=dateFields(s);
  const tokens=Array.from(s.matchAll(/\d+|\p{Script=Latin}+|[^\s]/gu),m=>({
    value:m[0].toLowerCase(),start:m.index,end:m.index+m[0].length,
    integer:/^\d+$/.test(m[0])?Number(m[0]):undefined
  }));
  for(let i=0;i<tokens.length-1;i++){
    const a=tokens[i],b=tokens[i+1],c=tokens[i+2],d=tokens[i+3];
    let month=months.get(a.value),day=b.integer,end=b.end;
    if(a.integer!==undefined&&b.value==="월"&&c?.integer!==undefined&&d?.value==="일"){
      month=a.integer;day=c.integer;end=d.end;
    }else if(a.integer!==undefined&&months.has(b.value)){
      month=months.get(b.value);day=a.integer;
    }
    if(!month||!day||month>12||day>[31,29,31,30,31,30,31,31,30,31,30,31][month-1])continue;
    const start=a.start;
    // A failed full date still owns its complete extent.
    if(fields.some(t=>t.start<end&&t.end>start))continue;
    fields.push({start,end,axis:"month-day",valid:true,raw:s.slice(start,end),order:month*32+day});
  }
  return fields.sort((a,b)=>a.start-b.start);
}
// Bound the input of an existing reader without losing the tail of large
// owners. Never emit a value cut by an artificial window boundary.
export function measures(raw:string,b:Block,w:Window) {
  const seen=new Set<string>();
  const push=(kind:"amount"|"time"|"number",start:number,end:number,unit?:string)=>{
    const key=[kind,start,end].join("/");
    if(!seen.has(key)){
      seen.add(key);
      add(raw,b,kind,kind==="time"?"calendar":"quantity",w.start+start,w.start+end,{unit});
    }
  };
  const covered:{start:number;end:number}[]=[];
  for(const t of calendar(w.value)){
    if(!t.valid){covered.push(t);continue;}
    push("time",t.start,t.end,t.axis);
    covered.push(t);
  }
  for(let base=0;base<w.value.length;base+=384){
    const cut=w.value.slice(base,base+480);
    for(const q of quantities(cut)){
      const start=base+q.at,end=base+q.end;
      if((!q.at&&base!==0)||(q.end===cut.length&&end<w.value.length))continue;
      if(covered.some(c=>start<c.end&&end>c.start))continue;
      push("amount",start,end,q.unit);
      covered.push({start,end});
    }
    if(base+cut.length===w.value.length)break;
  }
  // Unbound numbers remain visible, without guessing their measurement unit.
  for(const m of boundaryMatches(w.value, /[+-]?\d+(?:[,.]\d+)*(?![\d\p{Script=Latin}_])/gu, left => !/[\d\p{Script=Latin}_]$/u.test(left))){
    const end=m.index+m[0].length;
    if(!covered.some(c=>m.index<c.end&&end>c.start))push("number",m.index,end);
  }
}
