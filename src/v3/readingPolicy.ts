import {samePassage} from "../../studies/reading/prose/visible-passage";
import {resolveFocus} from "../../studies/reading/relations";
import {readingGroups,type ReadingGroup} from "../../studies/reading/physical";
import {editorialChoices,editorialScope,introducesList,introducesVoice,structured} from "../../studies/reading/editorial";
import {slideIntent,type SlideIntent} from "../../studies/reading/slide-intent";
import {taskObligations} from "../../studies/reading/task-tree";
import type { Block } from "../v2/source";
import type { DocumentGroup, OutlineNode } from "../../studies/document/ownership";
import type { Choice } from "../../studies/document/planner";
import { gridReceipt, receipt } from "../../studies/reading/rights";
import { claimsOf, readingLedger } from "../../studies/reading/intent";
import { evaluate,readingIntent,type Facts,type Review } from "./decision";
import { explicitTypes,structureGuide } from "./selectionIndex";
import type {SelectionTrace} from "./selectionProof";

type Kind="paragraph"|"quote"|"list"|"image"|"headings"|"table"|"relation"|"compound";
function kind(b:Block):Kind{
  if(b.media?.length||b.node?.role==="figure")return "image";
  if(b.kind==="table"||b.kind==="list")return b.kind;
  if(b.kind==="code")return "relation";
  if(b.node?.role==="heading"||/^<h[1-6]\b/.test(b.html))return "headings";
  if(b.node?.role==="quote"||/^<blockquote\b/.test(b.html))return "quote";
  return "paragraph";
}
type Source={index:number;kind:Kind;parent:number;protected:boolean;linked:boolean;level:number;relation?:string;facts:Facts};
export type Board={useWhen:string[];avoidWhen:string[];pitfalls:string[];benefit:number;cost:number};
function sourceStructure(g:DocumentGroup){
  const blocks=g.blocks.map((b,index):Source=>{
    const role=kind(b);
    const explicit=b.kind==="code"?b.text.trim().split(/[\s({]/,1)[0]:"";
    const relation=Object.hasOwn(explicitTypes,explicit)?explicitTypes[explicit]??undefined:
      b.node?.role==="steps"?"flowchart":b.kind==="table"?"table":undefined;
    const facts:Facts={...readingIntent(g.name),presentation:true,
      peerPoints:b.kind==="list"?b.items.length:undefined,proceduralOrder:b.kind==="list"&&b.start!=null||undefined,
      showHierarchy:b.kind==="list"&&!!b.branches?.length||undefined,
      noImage:role==="image"?false:undefined};
    return {index,kind:role,parent:-1,protected:!!(b.restricted||b.superseded||b.clips?.length||b.kind==="code"||
        (b.kind==="table"&&b.tableProtected)),linked:!!b.readWithNext,level:0,relation,facts};
  });
  function attach(parent:OutlineNode){
    for(const i of parent.own)if(blocks[i])blocks[i].parent=parent.from;
    for(const c of parent.children){
      if(blocks[c.from]){blocks[c.from].parent=parent.from;blocks[c.from].level=c.level}
      attach(c);
    }
  }
  if(g.structure50)attach(g.structure50.tree);
  return blocks;
}
// A candidate must have a legal interval before styling, measuring or comparing it.
// Disallowed content may always keep its original rendering in the native paginator.
function judge(blocks:Source[],c:Choice):Board{
  const range=blocks.slice(c.start,c.end),first=range[0],last=range.at(-1);
  const uses:string[]=[],deny:string[]=[],risks:string[]=[];
  const claims=claimsOf(c);
  let benefit=0,cost=0;
  if(!first||!last||c.end>blocks.length||c.start<0)deny.push("invalid-range");
  if(range.some(x=>x.protected)&&claims.length)deny.push("protected-owner");
  if(claims.some(x=>!x.license?.ok))deny.push("unlicensed");
  if(new Set(claims.map(x=>x.license?.sourceOccurrenceId)).size!==claims.length)deny.push("duplicate-evidence");
  const quotes=range.filter(x=>x.kind==="quote");
  if(claims.some(x=>x.license?.scope==="quote")&&
    (quotes.length!==1||range.length!==1||!c.html.includes("<blockquote")))deny.push("quote-scope");
  if(claims.some(x=>x.license?.scope==="body")&&quotes.length&&range.length===quotes.length)deny.push("speaker-change");
  if(last?.kind==="headings"&&c.end<blocks.length)deny.push("orphan-heading");
  if(last?.linked&&c.end<blocks.length){risks.push("breaks-source-link");cost+=32}
  if(first?.kind==="headings"&&range[1]?.parent===first.index){uses.push("heading-with-body");benefit+=10}
  const titles=range.filter(x=>x.kind==="headings");
  const siblings=titles.length>1&&titles.every(x=>x.parent===titles[0].parent&&x.level===titles[0].level);
  if(/^(records-|s51-siblings|record-table)/.test(c.shape)&&titles.length>1&&!siblings)deny.push("mixed-parent");
  if(siblings){
    const lead=first?.kind==="paragraph"&&first.parent===titles[0].parent;
    uses.push(lead?"shared-lead":"parallel-siblings");benefit+=lead?20:10;
    if(c.shape==="records-feature"){risks.push("unproved-emphasis");cost+=25}
  }
  if(first?.kind==="paragraph"&&last?.kind==="paragraph"&&range.length>1){
    if(first.parent===last.parent){uses.push("continuous-reading");benefit+=4}
    else if(!titles.length)deny.push("cross-owner");
  }
  if(range.some(x=>x.kind==="list")&&claims.length)uses.push("local-list-scope");
  if(range.some(x=>x.kind==="image")&&range.length===1&&first?.linked){cost+=22;risks.push("detached-caption")}
  if(range.some(x=>x.kind==="table")&&claims.length){benefit+=16;uses.push("source-and-claim")}
  if(c.extent&&c.extent.em<c.extent.floor){cost+=26;risks.push("below-reading-floor")}
  return {useWhen:uses,avoidWhen:deny,pitfalls:risks,benefit,cost};
}
export function readingPolicy(g:DocumentGroup,saved:ReadonlySet<string>=new Set()){
  const allowed=(p:import("../../studies/document/ownership").Projection)=>
    structured(g,p)||!!p.license?.ok&&saved.has(p.license.sourceOccurrenceId);
  const blocks=sourceStructure(g),ledger=readingLedger(g);
  const notes=blocks.map(()=>new Set<string>()),shapes=blocks.map(()=>new Set<string>());
  const cache=new Map<string,Board>();
  const intervals=new Map<string,SlideIntent>();
  let groups:ReadingGroup[]=[];
  function bind(current:SlideIntent){
    const {start,end}=current.scope;
    const complete=groups.filter(o=>o.start>=start&&o.end<=end&&
      !current.slices?.some(s=>o.required.includes(s.block)));
    return complete.length?samePassage<SlideIntent>(current,{...current,readingGroups:complete}):current;
  }
  function intent(start:number,end:number){
    const key=start+"/"+end;
    let current=intervals.get(key);
    if(!current){
      current=bind(slideIntent(g,start,end));
      intervals.set(key,current);
    }
    return current;
  }
  const whole=intent(0,blocks.length);
  const scope=editorialScope(g,whole);
  const editorial=(parts:readonly (string|undefined)[],fences:ReadonlySet<number>,base:number)=>
    editorialChoices(scope,parts,fences,base);
  const tree=taskObligations(g);
  groups=readingGroups(g,scope,tree);
  if(groups.length)intervals.set("0/"+blocks.length,bind(whole));
  const obligations=[...tree,...groups];
  const owners=new Map((g.structure50?.charts??[]).flatMap(p=>p.license?[[p.license.sourceOccurrenceId,p] as const]:[]));
  // Author obligations are computed once, before a page, a graphic or a font exists.
  // A boundary is the gap before block k. Several justifications still count as one gap.
  const links=new Map<number,Set<string>>();
  function link(k:number,reason:string){
    if(k<=0||k>=blocks.length)return;
    const reasons=links.get(k)??new Set<string>();
    reasons.add(reason);links.set(k,reasons);
  }
  for(const b of blocks){
    const next=blocks[b.index+1];
    if(b.linked)link(b.index+1,b.kind==="image"?"image-caption":"source-link");
    if(b.kind==="headings"&&next?.parent===b.index)link(b.index+1,"heading-body");
  }
  const reviews=new Map<string,Review>();
  for(const [id,p] of owners){
    if(!allowed(p)){notes[p.first]?.add("deny/unstructured-source");continue}
    for(let k=p.first+1;k<=p.last;k++)link(k,"same-observation");
    const l=p.license!;
    // A registered projection still needs a compatible structural origin.
    const review=evaluate("bar-horizontal",{...blocks[p.first]?.facts,
      categories:new Set(l.labels).size,observations:l.values.length,numericComparison:true});
    reviews.set(id,review);
  }
  // A question may face its supporting list on the same page. Only exact
  // source links, heading bodies, observations and their conditions must
  // remain on the same track. Page obligations still cover every join.
  for(const b of blocks)if(introducesVoice(g,b.index))link(b.index+1,"quoted-reply");
  const columnTies=new Set(links.keys());
  for(const b of blocks)if(blocks[b.index+1]?.kind==="list"&&introducesList(g,b.index))
    link(b.index+1,"list-introduction");
  for(const s of scope.spans)if(s.role==="qualifier"&&s.block>0)columnTies.add(s.block);
  for(const gap of scope.joins)link(gap,"meaning-group");
  const together=[...links.keys()].sort((a,b)=>a-b);
  const boundaries=[...scope.turns].sort((a,b)=>a-b).filter(k=>k>0&&k<blocks.length&&!links.has(k)&&
    !blocks[k-1].protected&&!blocks[k].protected);
  const breaks=[...new Set([...(g.structure50?.breaks??[]),...boundaries])].filter(k=>!links.has(k)).sort((a,b)=>a-b);
  function admit(id:string){
    const owner=owners.get(id),review=reviews.get(id);
    if(!owner||!review)return false;
    if(review.blocked)notes[owner.first].add("deny/encoding");
    return !review.blocked;
  }
  function rank(rows:Choice[][]){
    return rows.map(row=>row.flatMap(c=>{
      const task=c.intent?bind(c.intent):intent(c.start,c.end);
      const goal=c.links?.length?samePassage<SlideIntent>(task,{...task,focus:resolveFocus(task,c.links)}):task;
      const ids=claimsOf(c).map(x=>x.license?.sourceOccurrenceId);
      const k=JSON.stringify([c.start,c.end,c.shape,goal.key,c.links,c.composition?.rule,goal.slices,ids,c.extent?.em,c.extent?.floor,c.html.includes("<blockquote")]);
      let result=cache.get(k);
      if(!result){
        result=judge(blocks,c);
        if(boundaries.some(k=>k>c.start&&k<c.end)||goal.status==="conflict")
          result.avoidWhen.push("competing-messages");
        if(goal.status==="protected"&&ids.length)result.avoidWhen.push("source-owned");
        if(goal.status==="resolved")result.useWhen.push("purpose/"+goal.purpose);
        for(const id of ids){
          const claim=id?owners.get(id):undefined;
          if(!claim||!allowed(claim))result.avoidWhen.push("unstructured-source");
          if(claim&&(claim.first<c.start||claim.last>=c.end))result.avoidWhen.push("partial-evidence");
          const review=id?reviews.get(id):undefined;
          if(review?.blocked)result.avoidWhen.push("encoding");
          if(review)result.cost+=review.cost;
        }
        // Whichever representation is tried, an internal gap cannot become
        // a preferred page break simply because the section changes style.
        if(links.has(c.end)&&!blocks[c.end-1]?.linked){
          result.pitfalls.push(...links.get(c.end)!);
        }
        for(const why of result.useWhen){
          notes[c.start]?.add("use/"+why);
        }
        cache.set(k,result);
      }
      const n=notes[c.start];if(!n)return [];
      for(const reason of result.avoidWhen)n.add("deny/"+reason);
      if(result.avoidWhen.length)return [];
      for(const reason of result.pitfalls)n.add("risk/"+reason);
      shapes[c.start].add(c.shape);
      ledger.count(c,"generated");
      const retained=ids.filter(id=>id&&saved.has(id)).length;
      return [{...c,intent:goal,retained,benefit:c.benefit+result.benefit,cost:c.cost+result.cost}];
    }));
  }
  function report(first:number,last:number,sheet:HTMLElement,grids:ReadonlyMap<string,{key:string;proofs:import("../../studies/reading/claim").License[]}>){
    const output:SelectionTrace[]=[];
    const validSeries=sheet.querySelector("figure[data-grid-series]")&&gridReceipt(sheet,grids);
    for(const f of Array.from(sheet.querySelectorAll<HTMLElement>("figure[data-measure],figure[data-grid-series]"))){
      const id=f.dataset.measure;
      if(id){
        const proof=owners.get(id)?.license;
        if(proof&&f.dataset.figure&&receipt(sheet,proof,f.dataset.figure))ledger.visible(proof);
      }else if(validSeries){
        const proof=grids.get(f.dataset.gridOwner??"")?.proofs[Number(f.dataset.gridSeries)];
        if(proof){ledger.series([proof],"chosen");ledger.visible(proof)}
      }
    }
    for(const b of blocks.slice(Math.max(0,first),last+1)){
      const diagnostics=b.relation?evaluate(b.relation,b.facts):undefined;
      const guide=structureGuide[b.kind];
      output.push({block:b.index,structure:b.kind,evidence:b.protected?"protected":"owner:"+b.parent,
        question:guide.says,choices:[...shapes[b.index]].sort(),exclusions:[...notes[b.index]].filter(x=>!x.startsWith("use/")).sort(),
        grounds:[...notes[b.index]].filter(x=>x.startsWith("use/")).sort(),
        continuations:[...links.get(b.index+1)??[]].sort(),
        checks:diagnostics?.decisions,advice:diagnostics?.active.map(a=>a.target),
        layout:"source",verified:"source"});
    }
    for(const path of ledger.report(first,last)){
      const review=reviews.get(path.occurrence);
      output.push({block:path.first,structure:"observation",evidence:path.authorization,question:"comparison",path,
        checks:review?.decisions,advice:review?.active.map(a=>a.target),
        choices:[...shapes[path.first]].sort(),exclusions:path.shown?[]:[path.stage,...path.reasons],
        layout:path.shown?"paired":"source",verified:path.shown?"existing":"source"});
    }
    return output;
  }
  return {rank,report,ledger,editorial,bind,together,columnTies,standalone:scope.standalone,breaks,admit,boundaries,intent,obligations};
}
