import type {DocumentGroup} from "../document/ownership";
import type {Edge} from "../document/planner";
import type {VisibleText} from "../section/visible-structure";
import type {SourceSlice} from "./slide-intent";
import type {SourceDuty} from "./spread";
import type {editorialScope} from "./editorial";
import {plain} from "./task-tree";
import {visibleName} from "./visible-name";

export type ReadingGroup=SourceDuty & {words:string[];sharedClosing?:boolean;branches?:number[];conditions?:number[]};
export type Sheet={
  optics?:readonly import("./surface").Optics[];
  foot?:string;
  verdict:NonNullable<Edge["verdict"]>&{first?:number;end?:number;slices?:readonly SourceSlice[]};
};

// Freeze the smallest connected proof before generating layouts. A qualified
// claim with three premises is one obligation, however many gaps it spans.
// Do not combine sibling branches or grant captions a new interpretation.
export function readingGroups(g:DocumentGroup,scope:ReturnType<typeof editorialScope>,tree:readonly SourceDuty[]){
  const groups:ReadingGroup[]=[];
  if(scope.series&&g.blocks.every(b=>b.kind==="flow")){
    const end=g.blocks.length,required=g.blocks.map((_,i)=>i);
    const words=g.blocks.map(b=>b.kind==="flow"?visibleName(plain(b.html)):"");
    if(words.every(Boolean))return [{id:"reading/0/"+end,start:0,end,required,words,sharedClosing:true,branches:scope.headings}];
  }
  const eligible=(i:number)=>{
    const b=g.blocks[i],s=scope.spans[i];
    return b?.kind==="flow"&&s?.voice==="author"&&s.role!=="heading"&&
      !b.restricted&&!b.superseded&&!b.media?.length&&!b.clips?.length&&/^<p\b/i.test(b.html);
  };
  for(let start=0;start<g.blocks.length;){
    if(!eligible(start)){start++;continue}
    let end=start+1;
    while(end<g.blocks.length&&scope.joins.has(end)&&!scope.turns.has(end)&&
      scope.spans[end]?.parent===scope.spans[start].parent&&eligible(end))end++;
    if(end>start+1&&!tree.some(t=>t.start<=start&&t.end>=end)){
      const required=Array.from({length:end-start},(_,i)=>start+i);
      const words=required.map(i=>{
        const b=g.blocks[i];
        return b.kind==="flow"?visibleName(plain(b.html)):"";
      });
      if(words.every(Boolean))groups.push({id:"reading/"+start+"/"+end,start,end,required,words,
        conditions:required.flatMap((k,i)=>i&&scope.spans[k]?.role==="qualifier"?[i]:[])});
    }
    start=end;
  }
  return groups;
}

// A split sequence needs its entire sentence in contiguous, visible,
// physically ordered runs, including the last step.
// Never extend lookup, numbers, qualifiers or ownership across tracks.
export function sequenceInk(anchor:string,items:readonly VisibleText[]){
  const clean=(s:string)=>visibleName(s).replace(/\s+/gu,"");
  const key=clean(anchor);
  if(key.length<10||!/[\p{L}]/u.test(key))return false;
  for(let i=0;i<items.length;i++){
    let text="";
    for(let j=i;j<Math.min(items.length,i+16);j++){
      const item=items[j],b=item.box;
      if(item.kind!=="text"||item.cropped||(item.contrast??21)<1.5||b.w<=0||b.h<=0)break;
      if(j>i){
        const prev=items[j-1],a=prev.box;
        const below=b.y>=a.y+a.h-2;
        const right=b.x>=a.x+a.w-2&&Math.max(a.y,b.y)<Math.min(a.y+a.h,b.y+b.h);
        if(!below&&!right&&!(item.flow!==undefined&&item.flow===prev.flow&&b.y>=a.y-2&&b.x>=a.x))break;
      }
      text+=clean(item.text);
      if(j>i&&text===key)return true;
      if(!key.startsWith(text)||text.length===key.length)break;
    }
  }
  return false;
}

// Full rendered text runs in document order. IDs, styling classes and
// candidate assertions do not attest that an occurrence actually survived.
export function provedGroups(groups:readonly ReadingGroup[],items:readonly VisibleText[]){
  const runs=new Map<number,VisibleText[]>();
  let missing=-1;
  for(const item of items){
    if((item.kind!=="text"&&item.kind!=="heading")||item.cropped||(item.contrast??21)<1.5)continue;
    const key=item.flow??missing--,run=runs.get(key)??[];
    run.push(item);runs.set(key,run);
  }
  const rows=[...runs.values()];
  const lines=rows.map(parts=>visibleName(parts.map(t=>t.text).join("")).replace(/\s+/gu,""));
  const boxes=rows.map(parts=>({
    x:Math.min(...parts.map(p=>p.box.x)),right:Math.max(...parts.map(p=>p.box.x+p.box.w)),
    y:Math.min(...parts.map(p=>p.box.y)),bottom:Math.max(...parts.map(p=>p.box.y+p.box.h))
  }));
  const follows=(a:number,b:number)=>boxes[a].bottom<=boxes[b].y+2&&
    Math.min(boxes[a].right,boxes[b].right)>Math.max(boxes[a].x,boxes[b].x);
  const satisfied:string[]=[];
  let from=0;
  for(const group of groups){
    const need=group.words.map(s=>s.replace(/\s+/gu,""));
    for(let at=from;at+need.length<=lines.length;at++){
      if(!need.every((s,j)=>s===lines[at+j]))continue;
      if(group.conditions?.some(i=>!follows(at+i-1,at+i)))continue;
      // Inline order alone cannot attest a CSS grid. Successive occurrences
      // must advance down a common track, or start a column to its right.
      if(!group.sharedClosing&&need.some((_,i)=>{
        if(!i)return false;
        const prev=boxes[at+i-1],next=boxes[at+i];
        return !follows(at+i-1,at+i)&&next.x<prev.right-2;
      }))continue;
      if(group.sharedClosing){
        const last=at+need.length-1;
        if(boxes.slice(at,last).some(b=>b.bottom>boxes[last].y+2))continue;
        const heads=group.branches??[];
        const bound=heads.every((head,i)=>{
          const limit=heads[i+1]??need.length-1;
          for(let j=head+1;j<limit;j++){
            const nearest=heads.filter(h=>follows(at+h,at+j))
              .sort((a,b)=>boxes[at+b].bottom-boxes[at+a].bottom);
            if(nearest[0]!==head)return false;
          }
          return true;
        });
        if(!bound)continue;
      }
      satisfied.push(group.id);from=at+need.length;break;
    }
  }
  return satisfied;
}

// A run may span several physical pages. A partial occurrence is never a
// whole witness, even if the next page ends at a different block number.
export function physicalEvidence(sheets:readonly Sheet[],first:number,end:number,ends:readonly number[]){
  const partial=new Set<number>();
  if(!sheets.length||sheets.length!==ends.length)return;
  const observed=new Map<string,Array<[number,number]>>();
  for(const [i,s] of sheets.entries()){
    const v=s.verdict,lo=v.first??(i?ends[i-1]:first),hi=v.end??ends[i];
    if(!Number.isInteger(lo)||lo<first||lo>=hi||hi!==ends[i]||hi>end||
       (i?lo>ends[i-1]:lo!==first)||v.status==="violation")return;
    if(i)for(let k=lo;k<ends[i-1];k++)partial.add(k);
    for(const slice of v.slices??[]){
      if(slice.block<lo||slice.block>=hi||!Number.isInteger(slice.block)||!Number.isInteger(slice.from)||!Number.isInteger(slice.to)||slice.from<0||slice.to<=slice.from)return;
      partial.add(slice.block);
    }
    if(v.status==="pass"||v.status==="unknown"&&v.reasons.length===1&&v.reasons[0]==="incomplete-reading-group")
      for(const id of v.satisfied??[]){
      const pages=observed.get(id)??[];
      pages.push([lo,hi]);observed.set(id,pages);
    }
  }
  return {partial,proved:(id:string,start:number,stop:number)=>
    observed.get(id)?.some(([lo,hi])=>lo<=start&&hi>=stop)&&
      ![...partial].some(k=>k>=start&&k<stop)};
}

// Commit and, if necessary, discard only an inseparable source component.
// A manual boundary ends the journal even if an older link straddles it.
export function replayComponents(path:readonly Edge[],gaps:ReadonlySet<number>|undefined,fences:ReadonlySet<number>){
  const windows=new Map<number,number>();
  for(let i=0;i<path.length;){
    const start=path[i].start;
    let end=path[i++].end;
    while(path[i]?.start===end&&gaps?.has(end)&&!fences.has(end))end=path[i++].end;
    windows.set(start,end);
  }
  return windows;
}

export type FocusDelta={state:"preserved"|"dependent"|"reversed"|"unmatched";block:number;from:number;to:number};
export function compareFocus(reference:readonly Pick<Sheet,"optics">[],candidate:readonly Pick<Sheet,"optics">[],
    tied:(k:number)=>boolean=()=>false):FocusDelta[]{
  const now=candidate.flatMap(p=>p.optics??[]);
  return reference.flatMap(p=>(p.optics??[]).filter(x=>x.prominent).map(a=>{
    const {block,from,to}=a;
    const found=now.filter(b=>b.block===block&&b.from===from&&b.to===to);
    const b=found[0];
    const state=found.length!==1?"unmatched":b.prominent&&
      (b.size/b.rest>=Math.min(1.1,a.size/a.rest)-.02||b.weight-b.restWeight>=100)?"preserved":
      tied(block)?"dependent":"reversed";
    return {block,from,to,state} as FocusDelta;
  }));
}

export function agrees(planned:readonly Sheet[],actual:readonly Sheet[]){
  return planned.length===actual.length&&planned.every(({foot,verdict:v},i)=>{
    const a=actual[i];
    return JSON.stringify(a.optics??[])===JSON.stringify(planned[i].optics??[])&&a.foot===foot&&a.verdict.first===v.first&&a.verdict.end===v.end&&
      a.verdict.status===v.status&&JSON.stringify(a.verdict.slices)===JSON.stringify(v.slices)&&
      (v.satisfied??[]).every(id=>a.verdict.satisfied?.includes(id));
  });
}

// A native source page can finish with text still in the active area.
// A measured transition is not an authored break. Recheck the entire
// resulting page (and only its actual witnesses) before accepting the join.
export function openTail(planned:readonly Sheet[],printed:readonly Sheet[],first:number,
  next:Edge|undefined,fences:ReadonlySet<number>,nextWindowEnd?:number){
  // Never consume the start of a separate recovery journal. A later
  // native mismatch needs the counters, source ledger and pages saved there.
  if(nextWindowEnd!==undefined&&next&&nextWindowEnd>next.end)return;
  const tail=planned.at(-1);
  if(!tail||!next?.html||!next.verdict||next.shape==="editorial-turn"||next.retained||
     fences.has(next.start)||tail.verdict.first!==first||tail.verdict.end!==next.start||
     tail.verdict.slices?.length||tail.foot?.startsWith("columns:")||
     [tail.verdict,next.verdict].some(v=>v.status==="protected"||v.status==="violation")||
     printed.some(sheet=>!sheet.verdict)||!agrees(planned.slice(0,-1),printed))return;
  return tail;
}

export function preservesJoin(left:Sheet,right:NonNullable<Edge["verdict"]>,actual:NonNullable<Edge["verdict"]>){
  if(actual.status==="violation"||actual.status==="protected")return false;
  if(actual.status!=="pass"&&left.verdict.status==="pass"&&right.status==="pass")return false;
  const ids=[...left.verdict.satisfied??[],...right.satisfied??[]];
  return ids.every(id=>actual.satisfied?.includes(id))&&
    actual.risk<=left.verdict.risk+right.risk;
}

// Store only quantized positions and a source fingerprint. The chart answer
// and the table contents never become part of a public geometry receipt.
export function tableTrack(g:DocumentGroup,start:number,end:number,area:HTMLElement){
  let owner=-1;
  for(let i=start;i<end;i++)if(g.blocks[i]?.kind==="table"){
    if(owner>=0)return;
    owner=i;
  }
  if(owner<0)return;
  const block=g.blocks[owner];
  if(block.kind!=="table")return;
  const tables=area.querySelectorAll("table");
  if(tables.length!==1)return;
  const cells=Array.from(tables[0].rows[0]?.cells??[]);
  const frame=area.getBoundingClientRect();
  if(cells.length<2||!frame.width)return;
  const positions=cells.map(cell=>Math.round((cell.getBoundingClientRect().left-frame.left)*1000/frame.width));
  if(positions.some((p,i)=>!Number.isFinite(p)||i&&p<=positions[i-1]))return;
  const key=JSON.stringify([block.head,block.rows,cells.map(c=>c.textContent)]);
  let hash=2166136261;
  for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);
  return "columns:"+JSON.stringify([hash,positions]);
}
