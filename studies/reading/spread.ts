import {focusDebt,references} from "./surface";
import {adjacentChoice} from "./prose/rhythm";
import {physicalEvidence} from "./physical";
import type {Edge} from "../document/planner";

// Track the principal reading direction of actual ink-bearing siblings.
// A change in colour, a CSS class or a 2px nudge is not a new composition.
export function track(widths:number[]){
  if(!widths.length)return "";
  if(widths.length===1)return "stream";
  if(widths.length>2)return "matrix";
  return widths[0]>1.45*widths[1]?"left":widths[1]>1.45*widths[0]?"right":"pair";
}

function bands(cells:DOMRect[]){
  const ys=[...new Set(cells.flatMap(r=>[r.top,r.bottom]))].sort((a,b)=>a-b);
  const rows:DOMRect[][]=[];
  for(let i=1;i<ys.length;i++){
    if(ys[i]-ys[i-1]<3)continue;
    const mid=(ys[i]+ys[i-1])/2;
    const row=cells.filter(r=>r.top<mid&&mid<r.bottom).sort((a,b)=>a.left-b.left);
    // Centred columns can begin at different heights. A partial view
    // of one row is not another row.
    const previous=rows.at(-1);
    if(!row.length||previous&&row.every(r=>previous.includes(r)))continue;
    if(previous?.every(r=>row.includes(r)))rows.pop();
    rows.push(row);
  }
  return rows.map((row,i)=>{
    const mean=row.reduce((n,b)=>n+b.width,0)/row.length;
    const pair=track(row.map(r=>r.width));
    const widths=pair==="left"?"ls":pair==="right"?"sl":
      row.map(r=>r.width<mean*.75?"s":r.width>mean*1.25?"l":"m").join("");
    return row.map((r,j)=>rows[i-1]?.includes(r)?widths[j].toUpperCase():widths[j]).join("");
  }).join("/");
}
type Reading={purpose:NonNullable<Edge["intent"]>["purpose"];status:string;slices?:readonly unknown[]};
function readingTrack(f:string,reading?:Reading){
  if(!reading?.purpose||!f||f.includes("|")||f.startsWith("columns:"))return f;
  const role=reading.status==="protected"||reading.slices?.length?"fixed":reading.purpose;
  return role+"|"+f;
}
function siblings(root:HTMLElement){
  if(root.matches?.(".asu-relation")){
    const parts=root.querySelectorAll<HTMLElement>("[data-prose-part]");
    if(parts.length>1)return Array.from(parts);
  }
  if(root.matches?.(".asu-series"))return Array.from(root.querySelectorAll<HTMLElement>(":scope > div:first-child > section,:scope > .asu-focus"));
  if(root.matches?.(".s51")&&root.children.length===1&&root.children[0].matches?.(".s51-card"))root=root.children[0] as HTMLElement;
  if(root.matches?.(".asu-passage,.asu-linked-list")){
    while(root.children.length===1&&root.children[0].children?.length)root=root.children[0] as HTMLElement;
    // Inline emphasis inside a paragraph is not a second column.
    if(root.matches?.("p,strong,em,mark")&&root.ownerDocument.defaultView?.getComputedStyle(root).display!=="grid")return [];
  }
  return Array.from(root.children);
}
export function footprint(area:HTMLElement,semantic=false,reading?:Reading){
  const boards=".s51,.doc-pair,.s52-witness,.doc-board,.v4-source,.v4-board,.prose";
  const roots=area.querySelectorAll<HTMLElement>(semantic?
    ".asu-passage,.asu-passages,.asu-relation,.asu-linked-list,.asu-measure,.asu-series,article.asu-editorial,.schema-map,"+boards:boards);
  for(const root of Array.from(roots)){
    const cells=(semantic?siblings(root):Array.from(root.children)).map(x=>x.getBoundingClientRect()).filter(b=>b.width>1&&b.height>1);
    if(semantic&&cells.length>1){
      const pattern=bands(cells);
      if(pattern){
        const view=root.matches?.(".asu-measure")?"comparison":root.dataset?.proseView;
        const role:Reading|undefined=reading?.purpose==="context"&&(view==="sequence"||view==="contrast"||view==="comparison")?
          {...reading,purpose:view}:reading;
        return readingTrack("bands:"+pattern,role);
      }
    }
    const widths=cells.flatMap(a=>{
      const peers=cells.filter(b=>Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1);
      if(peers.length<2||peers.some((b,j)=>j&&peers[j-1].right>b.left+1))return [];
      return [peers.map(b=>b.width)];
    });
    if(widths.length)return readingTrack(track(widths[0]),reading);
  }
  return readingTrack("stream",reading);
}

// An index, repeated register or continuation of the same table needs
// alignment. The transition is a bounded soft cost and never licenses a mark.
export function matchCost(prior:readonly string[],current:string,aligned:boolean){
 const last=prior.at(-1);
 if(!aligned||!current.startsWith("columns:")||!last?.startsWith("columns:"))return 0;
 try{
   const [owner,a]=JSON.parse(last.slice(8)) as [string|number,number[]];
   const [other,b]=JSON.parse(current.slice(8)) as [string|number,number[]];
   if(owner!==other||!Array.isArray(a)||!Array.isArray(b)||!a.length||a.length!==b.length||
     !a.every(Number.isFinite)||!b.every(Number.isFinite))return 0;
   const shift=Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
   return Math.min(36,Math.round(Math.max(0,shift-5)/4));
 }catch{return 0}
}
const continuous=new Set(["sequence","comparison","contrast","trend","lookup"]);
export function rhythmCost(prior:readonly string[],current:string){
  const last=prior.at(-1);
  if(!last||!current)return 0;
  if(current.startsWith("columns:")||last.startsWith("columns:"))return matchCost(prior,current,true);
  const [from,before]=last.includes("|")?last.split("|"):["",last];
  const [to,now]=current.includes("|")?current.split("|"):["",current];
  if(from==="fixed"||to==="fixed")return 0;
  if(from===to&&continuous.has(to))return Number(before!==now);
  const newRole=from&&to&&from!==to;
  const grid=/^bands:.*[sml]{2}|^(?:pair|left|right|matrix)$/.test(now);
  return Number(before===now&&(newRole||grid));
}
type Profile=Edge & {foot?:string;aligned?:boolean;focusLoss?:number};
export type SourceDuty={id:string;start:number;end:number;required:readonly number[]};
export type RouteSummary={pages:number;exact:boolean;states:number;transitions:number;split:number;unresolved:number};
export type RoutePolicy={
  obligations?:readonly SourceDuty[]; fences?:ReadonlySet<number>; keep?:ReadonlySet<number>;
  resume?:{at:number;prior:string[]};
  documentRhythm?:boolean; measuredOnly?:boolean; compact?:boolean; requireReceipt?:boolean; summary?:(result:RouteSummary)=>void;
};
type Path<T>={
  cost:number;rhythm:number;retained:number;focusLoss:number;broken:number;unresolved:number;uncertainCuts:number;pages:number;risk:number;last:string[];
  split:string[];doubt:string[];anonymous:boolean;pending:boolean;deferred:number;generic:boolean;genericRisk:number;
  from?:Path<T>;edge?:T;
};
const cmp=(a:string,b:string)=>a===b?0:a<b?-1:1;
function order<T>(a:Path<T>,b:Path<T>,policy:RoutePolicy){
  return b.retained-a.retained||a.broken-b.broken||a.unresolved-b.unresolved||a.deferred-b.deferred||
    a.risk-b.risk||a.focusLoss-b.focusLoss||
    // Protect uncertain runs locally. A distant unresolved page must not
    // turn off the price of readability for every subsequent decision.
    (policy.compact!==false?a.uncertainCuts-b.uncertainCuts:0)||a.cost-b.cost||
    (policy.measuredOnly?a.rhythm-b.rhythm:policy.compact?a.pages-b.pages:0);
}

// An obligation is specified by source occurrences. A projection can contain
// unrelated material before or after those occurrences. It cannot create a
// new obligation, even if a proposed slide reports an intact hierarchy.
function indexDuties(n:number,policy:RoutePolicy){
  const byId=new Map<string,{start:number;end:number}>();
  for(const task of policy.obligations??[]){
    const anchors=task.required.filter(k=>Number.isInteger(k)&&k>=task.start&&k<task.end&&k>=0&&k<n);
    if(!anchors.length)continue;
    const old=byId.get(task.id);
    byId.set(task.id,{start:Math.min(old?.start??n,...anchors),end:Math.max(old?.end??0,...anchors.map(k=>k+1))});
  }
  const gaps=Array.from({length:n+1},()=>[] as string[]);
  for(const [id,o] of byId)for(let i=o.start+1;i<o.end;i++)gaps[i].push(id);
  // The legacy keep set expresses a source bond. Do not also charge it
  // separately when it names an interior of the same proved decision.
  for(const at of policy.keep??[])if(at>0&&at<n&&!gaps[at].length){
    const id="gap/"+at;
    gaps[at].push(id);byId.set(id,{start:at-1,end:at+1});
  }
  const nextFence=new Int32Array(n+1);
  nextFence[n]=n;
  for(let i=n-1;i>=0;i--)nextFence[i]=policy.fences?.has(i+1)?i+1:nextFence[i+1];
  return {gaps,byId,nextFence};
}
export function readPath<T extends Profile>(lines:T[][],prior:string[],start=0,policy:RoutePolicy={}){
 const {gaps,byId,nextFence}=indexDuties(lines.length,policy);
 const standalone=references(lines);
 const paths=Array.from({length:lines.length+1},()=>new Map<string,Path<T>>());
 paths[start].set("",{cost:0,rhythm:0,retained:0,focusLoss:0,broken:0,unresolved:0,uncertainCuts:0,pages:0,risk:0,last:prior.slice(-2),
   split:[],doubt:[],anonymous:false,pending:false,deferred:0,generic:false,genericRisk:0});
 let states=1,transitions=0;
 for(let i=start;i<lines.length;i++){
   if(!paths[i].size)continue;
   states=Math.max(states,paths[i].size);
   const ordered=lines[i].filter(e=>e.start===i&&Number.isInteger(e.end)&&e.end>i&&
     (!policy.measuredOnly||e.verdict?.reasons?.[0]!=="native-pending")&&
     e.end<=nextFence[i]&&Number.isFinite(e.cost)&&e.verdict?.status!=="violation")
     .sort((a,b)=>a.cost-b.cost||b.end-a.end||cmp(a.shape,b.shape)||cmp(a.foot??"",b.foot??"")||
       cmp(a.intent?.key??"",b.intent?.key??"")||cmp(a.html??"",b.html??""));
   for(const e of ordered){
     const ends=e.pageEnds??[e.end];
     if(ends.at(-1)!==e.end||ends.some((k,j)=>!Number.isInteger(k)||k<=i||j>0&&k<ends[j-1]))continue;
     const observed=e.sheets&&physicalEvidence(e.sheets,i,e.end,ends);
     if(e.sheets&&!observed)continue;
     const lost=standalone.size?focusDebt(e,standalone,n=>!!gaps[n].length):0;
     const review=e.verdict;
     const uncertainty=review?.status==="unknown";
     const pending=uncertainty&&review.reasons?.[0]==="native-pending";
     const generic=uncertainty&&review.reasons?.length===1&&review.reasons[0]==="unresolved-intent";
     const affected:string[]=[];
     if(uncertainty||policy.requireReceipt||review?.satisfied){
       // A protected gap is a cut constraint, not a proof. Lack of a
       // evidence for any reason must not be multiplied by heading count.
       for(const [id,v] of byId)if(!id.startsWith("gap/")&&v.end>i&&v.start<e.end&&
           (uncertainty&&!(observed?observed.proved(id,v.start,v.end):
              review?.reasons.length===1&&review.reasons[0]==="incomplete-reading-group"&&review.satisfied?.includes(id))&&
              (!e.sheets||e.sheets.some(({verdict:s})=>s.status==="unknown"&&(s.first??i)<v.end&&(s.end??e.end)>v.start))||
            v.start>=i&&v.end<=e.end&&
            !(observed?observed.proved(id,v.start,v.end):ends.length===1&&review?.satisfied?.includes(id))))affected.push(id);
     }
     const tracks=e.sheets?.map(s=>s.foot??"")??[readingTrack(e.foot??"",policy.measuredOnly?e.intent:undefined)];
     const partialIds=observed?[...byId].filter(([,v])=>[...observed.partial].some(k=>k>=v.start&&k<v.end)).map(([id])=>id):[];
     for(const p of paths[i].values()){
       transitions++;
       // Adjacent reservations consume a single *lower bound*. They never
       // count as a measured sheet or prove that a split is avoidable.
       const joined=pending&&p.pending&&!policy.fences?.has(i);
       const mergeGeneric=generic&&p.generic&&!policy.fences?.has(i);
       // An unresolved run has one temporary charge until an actual
       // source obligation is found. Distinct measured pages stay distinct.
       const continuing=joined||mergeGeneric;
       const anonymous=(pending||generic)&&!affected.length&&(!continuing||p.anonymous);
       const replaceAnonymous=continuing&&p.anonymous&&!!affected.length;
       const history=policy.resume?.at===i?policy.resume.prior.slice(-2):p.last;
       if(!adjacentChoice(e,history,rhythmCost))continue;
       let last=history,shift=0,rhythm=p.rhythm;
       if(!joined)for(const f of tracks){
         if(policy.documentRhythm){
           if(!e.aligned&&f&&last.at(-1)===f)shift+=last.at(-2)===f?35:24;
         }else if(policy.measuredOnly&&review?.status!=="protected"&&!e.retained){
           if(f.startsWith("columns:"))shift+=matchCost(last,f,true);
           else if(!e.aligned)rhythm+=rhythmCost(last,f);
         }
         const fixed=policy.measuredOnly&&(e.retained||review?.status==="protected"||e.aligned);
         last=[...last,fixed&&!f.startsWith("columns:")?"":f].slice(-2);
       }
       const split=new Set(p.split),doubt=new Set(p.doubt);
       if(p.edge&&!joined)for(const id of gaps[i])split.add(id);
       for(const [j,at] of ends.slice(0,-1).entries()){
         for(const id of gaps[at])split.add(id);
         if(at===ends[j+1])for(const [id,v] of byId)if(v.start<at&&v.end>=at)split.add(id);
       }
       for(const id of partialIds)split.add(id);
       for(const id of affected)doubt.add(id);
       const opened=split.size-p.split.length,missing=doubt.size-p.doubt.length;
       // At the end of a run only unfinished dependencies affect a suffix.
       const open=(s:Set<string>)=>[...s].filter(id=>byId.get(id)!.end>e.end).sort();
       const candidate:Path<T>={
         retained:p.retained+(e.retained??0),focusLoss:p.focusLoss+(e.focusLoss??0)+lost,
         from:p,last,edge:e,split:open(split),doubt:open(doubt),generic,pending,anonymous,
         genericRisk:generic?Math.max(mergeGeneric?p.genericRisk:0,review?.risk??0):0,
         broken:p.broken+opened+Number(!!e.breaksObligation&&!policy.keep),
         unresolved:p.unresolved+missing-Number(replaceAnonymous)+Number(uncertainty&&!affected.length&&!joined&&!mergeGeneric),
         uncertainCuts:p.uncertainCuts+Number(!!p.edge&&!joined&&!(policy.measuredOnly&&mergeGeneric)&&!policy.fences?.has(i)&&
           (uncertainty||p.edge.verdict?.status==="unknown")&&
           !(p.generic&&review?.status==="pass"&&!gaps[i].length&&!policy.keep?.has(i)&&e.composition?.independent)),
         deferred:p.deferred+Number(pending&&!joined),
         pages:p.pages+ends.length-Number(joined),
         risk:p.risk+(pending?0:mergeGeneric?
           Math.max(0,(review?.risk??0)-p.genericRisk):review?.risk??0),
         cost:p.cost+e.cost+shift,rhythm
       };
       const key=JSON.stringify([last,e.intent?.purpose,e.intent?.key,candidate.split,candidate.doubt,
         pending,anonymous,generic,uncertainty,candidate.genericRisk,e.continuation]);
       const dest=paths[e.end],current=dest.get(key);
       if(!current||order(candidate,current,policy)<0)dest.set(key,candidate);
     }
   }
   paths[i].clear();
 }
 const result:T[]=[];
 let head:Path<T>|undefined=[...paths.at(-1)!.values()].sort((a,b)=>order(a,b,policy))[0];
 if(head)policy.summary?.({pages:head.pages,exact:head.deferred===0,states,transitions,
   split:head.broken,unresolved:head.unresolved});
 while(head?.edge){result.push(head.edge);head=head.from}
 return result.reverse();
}
type Item={kind:string;weight:number;owner:number;i:number};
// Alternative cuts separate supporting material from the reader's primary
// evidence. Keep the source in order and protect a caption, heading or owner.
export function partitions<T extends Item>(items:T[],attached:Set<number>){
 const candidates:Array<{groups:T[][];shape:string;ratio:number;gain:number;score:number}>=[];
 if(items.length<2||items.some((x,i)=>x.owner!==items[0].owner||x.i!==items[0].i+i))return candidates;
 const space=(xs:T[])=>xs.reduce((s,x)=>s+x.weight,0);
 const visual=(x:T)=>["table","evidence","image","code"].includes(x.kind);
 const authored=(x:T)=>visual(x)||["list","quote","callout"].includes(x.kind);
 if(!items.some(authored))return candidates;
 const total=space(items);
 for(let i=1;i<items.length;i++){
   const a=items[i-1],b=items[i];
   if(a.kind==="heading"||attached.has(b.i))continue;
   const left=items.slice(0,i),right=items.slice(i);
   const l=left.some(visual),r=right.some(visual);
   const mass=space(left)/Math.max(1,total);
   const balanced=Math.min(mass,1-mass);
   // A compact example can sit in a marginal column. A broad table and its
   // labels get priority over prose even if it contains fewer words.
   const lead=l!==r?l:mass>.5;
   if(balanced<.14||l===r&&!authored(a)&&!authored(b))continue;
   const ratio=lead?62:38;
   const score=Math.abs(mass-ratio/100)+Number(!authored(b))*.13+Number(l===r)*.1;
   candidates.push({groups:[left,right],shape:lead?"s52-primary":"s52-support",ratio,gain:5,score});
 }
 return candidates.sort((a,b)=>a.score-b.score).slice(0,3);
}
export function quotePanel(html:string,pic:string){
 if(!html.startsWith("<blockquote>")||!html.endsWith("</blockquote>")||
    html.split("<blockquote").length!==2||html.split("</blockquote>").length!==2||!pic)return;
 return '<blockquote class="s52-witness"><div class="s52-statement">'+html.slice(12,-13)+'</div><div class="s52-exhibit">'+pic+'</div></blockquote>';
}
export const spreadStyle=`
.sheet .asu-series{width:100%;font-size:var(--series-base);line-height:1.4}
.sheet .asu-series>div:first-child{display:grid;grid-template-columns:repeat(var(--series-columns),minmax(0,1fr));gap:1.16em}
.sheet .asu-series section{min-width:0;border-top:.12em solid var(--accent);padding-block:.62em}
.sheet .asu-series section :is(h1,h2,h3,h4,h5,h6){font-size:1.24em;line-height:1.22;font-weight:760;margin:0 0 .58em;color:var(--key)}
.sheet .asu-series section p{font-size:1em;line-height:1.42;word-break:keep-all;margin:0 0 .44em}
.sheet .asu-series>.asu-focus{border-top:1px solid var(--border);padding-top:.81em;margin-top:.35em}
.sheet .asu-series>.asu-focus p{font-weight:780;font-size:1.52em;color:var(--key);letter-spacing:-.03em;line-height:1.23;word-break:keep-all;margin:0}
@media(max-width:840px){#stage.reading .sheet .asu-series>div:first-child{grid-template-columns:1fr}#stage.reading .sheet :is(.asu-series,.asu-editorial) p,#stage.reading .sheet p.asu-editorial{font-size:1em!important}}

.sheet :is(.s52-primary,.s52-support) .s51-card{justify-content:flex-start;padding:1em 1.03em;gap:.63em}
.sheet :is(.s52-primary,.s52-support) .s51-card>div:only-child{margin-block:auto}
.sheet .s52-primary .s51-card:first-child,.sheet .s52-support .s51-card:last-child{box-shadow:inset .20em 0 var(--accent);background:color-mix(in srgb,var(--paper) 97%,transparent)}
.sheet .s52-primary .s51-card:last-child,.sheet .s52-support .s51-card:first-child{box-shadow:none;border-top:2px solid var(--key);background:color-mix(in srgb,var(--paper) 91%,var(--key))}
.sheet :is(.s52-primary,.s52-support) .s51-card p{overflow-wrap:break-word;text-wrap:pretty}
.sheet .doc-board .s52-witness{display:grid;grid-template-columns:minmax(0,1.62fr) minmax(0,1fr);align-items:center;gap:1.25em;padding:1.3em 1.4em;margin:0;border-inline-start:.2em solid var(--accent)}
.sheet .s52-witness .s52-exhibit{border-inline-start:1px solid var(--border);padding-inline-start:1em;min-width:0}
.sheet .doc-board .s52-witness figure{margin:0;padding:0}
.sheet .s52-witness .s52-statement{font-size:1.21em;line-height:1.34;letter-spacing:-.016em;text-wrap:pretty}
.sheet .s52-witness .s52-statement p{font-size:1em}
.sheet .s52-witness figcaption{font-weight:720;color:var(--key)}
.sheet .s52-witness :is(.bar,.v4-values>div){font-size:max(16px,.87em);line-height:1.28}
@media(max-width:780px){body.reading .sheet .doc-board .s52-witness{grid-template-columns:minmax(0,1fr);font-size:var(--base,20px)}body.reading .sheet .s52-witness .s52-exhibit{border:0;border-block-start:1px solid var(--border);padding:.85em 0 0}}
`;
