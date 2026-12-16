import type {RelationEvidence as Fact} from "../../src/v4/evidence";
import {verbatimPair} from "./claim";
import {escape,type Block} from "../../src/v2/source";

// A producer may offer exactly one source cut. Keep the entire connective,
// punctuation and all qualifications. Never derive amounts from a ratio.
export function proposeCut(raw:string,labels:string[]){
 const [a,b]=labels;
 if(labels.length!==2||!a||!b||!raw.startsWith(a)||raw.trim()!==raw)return;
 const core=raw.endsWith(".")||raw.endsWith("。")?raw.slice(0,-1):raw;
 if(!core.endsWith(b))return;
 const j=core.length-b.length;
 if(j<=a.length||raw[j-1]!==" "||raw[j-2]===" "||raw.includes("\n")||raw.includes("\r"))return;
 return [raw.slice(0,j-1),raw.slice(j)];
}

// Extend, never replace, the selected fact. Its original prompt and every
// alias candidate remain bound to the key calculated before composition.
// Only a non-numeric statement certificate travels to the panel.
export function authoredContrasts(groups:Group[],raw:string){
 for(const group of groups)for(const b of group.blocks){
   const sem=b.semantics;
   if(!sem||sem.relations.length!==1||!sem.graph||sem.graph.callout||sem.graph.units.length!==1||
      b.kind!=="flow"||!b.node||b.restricted||b.media?.length||b.clips?.length||b.superseded)continue;
   const [old]=sem.relations,[p]=sem.graph.units;
   if(!old.cutEligible||!old.copyParts||old.binding?.state!=="incomplete"||
      old.status!=="suggested"||!old.option||!old.proof||old.through||old.proof.values.length||
      old.labels.length!==2||old.proof.labels.length!==2||p.item!==undefined||p.parent!==undefined)continue;
   const labels=old.copyParts;
   const span=old.proof.span;
   if(p.value!==labels.join(" ")||p.value!==raw.slice(span.start,span.end)||
      b.html.trim()!=="<p>"+escape(p.value)+"</p>")continue;
   const offsets=[{start:span.start,end:span.start+labels[0].length},{start:span.end-labels[1].length,end:span.end}];
   if(!old.proof.labels.every((v,i)=>v.start===offsets[i].start&&v.end<=offsets[i].end&&
      raw.slice(v.start,v.end)===old.labels[i]))continue;
   // Require an independent finite statement after the final measured
   // noun. A nominalized, quoted or conditional embedded predicate does
   // not state the magnitude as the author's own observation.
   // Never use an arbitrary later numeral as a new tail boundary. Only
   // the same parser that compared quantities can certify their extents.
   const marks=old.cutProof;
   if(!marks||marks.length<2||marks.some(([i,j,text],k)=>i<0||j<=i||p.value.slice(i,j)!==text||
      k>0&&i<marks[k-1][1]))continue;
   const nums=p.terms.filter(t=>["SN","NR","MM","NUM"].includes(t.tag));
   const owns=(t:typeof nums[number],[l,r]:[number,number,string])=>l<=t.start&&t.end<=r;
   if(marks.some(m=>!nums.some(t=>owns(t,m)))||nums.some(t=>!marks.some(m=>owns(t,m))))continue;
   const end=marks[marks.length-1][1];
   if(end<=labels[0].length||p.terms.some(t=>t.start<end&&t.end>end))continue;
   const words=p.terms.filter(t=>t.start>=end);
   let at=words.length-1;
   while(at>=0&&["SF","PUNCT"].includes(words[at].tag))at--;
   if(at<1||words[at--].tag!=="EF")continue;
   while(at>=0&&words[at].tag==="EP")at--;
   if(at<0||!["VV","VA","VCP","XSV","XSA"].includes(words[at].tag))continue;
   if(words.slice(0,at).some(t=>!["JKO","JKB","JX","JKS","JKC","VCP"].includes(t.tag)))continue;
   const proof={...old.proof,labels:offsets};
   const fact:Fact={...old,labels,status:"confirmed",excerpt:true,proof,
     binding:{state:"bound",rows:offsets.map(label=>({label}))},
     option:undefined,rule:"두 진술과 그 조건을 원문대로 대조"};
   if(verbatimPair(raw,fact,p))sem.relations.push(fact);
 }
}

// Only render once, inside the original plain paragraph. Inline markup,
// competing owners and even harmless-looking coordinate drift retain source.
export function presentExcerpt(b:Block,f:Fact,raw:string){
 if(b.kind!=="flow"||b.restricted||!b.node||!f.excerpt||f.binding?.state!=="bound"||
    f.status!=="confirmed"||f.labels.length!==2||f.observations?.length!==0||
    !f.proof||b.semantics?.relations.length!==2||f.proof.labels.length!==2||
    f.proof.values.length||f.binding.rows.length!==2)return false;
 const [a,z]=f.labels,span=f.proof.span,at=b.node.source;
 if(span.start<at.start||span.end>at.end||raw.slice(span.start,span.end)!==a+" "+z||
    b.html.trim()!=="<p>"+escape(a+" "+z)+"</p>"||!f.proof.labels.every((v,i)=>
     raw.slice(v.start,v.end)===f.labels[i]&&v.start===f.binding!.rows[i].label.start&&v.end===f.binding!.rows[i].label.end))return false;
 f.direct=true;
 return true;
}

import type {FigureBook, EditorEntry} from "../../src/v2/edits";
import type {Group} from "../../src/v2/source";

// This component owns the source itself. It participates in the same
// pagination as its paragraph. A label edit can only add a caption, never
// overwrite a number, a qualifier or a user's original sentence.
export async function panels(g:Group,book:FigureBook,eligible:(b:Block)=>boolean,editedOnly=false){
 const ids=new Map<string,EditorEntry>();
 const reset:(()=>void)[]=[];
 if(!book.anchor||!g.lineage||!g.localSource)return;
 const address=g.lineage+":"+g.localSource;
 for(const [i,b] of g.blocks.entries()){
   const f=b.semantics?.relations.find(v=>v.direct);
   if(b.kind!=="flow"||!b.node||!f?.direct||!f.excerpt||f.status!=="confirmed"||!eligible(b)||
      f.labels.length!==2||b.html.trim()!=="<p>"+escape(f.labels.join(" "))+"</p>")continue;
   // Conservatively hold when any member of the enclosing group changes.
   const previous=b.html;
   const staged=book.trial();
   const entry=await staged.add({family:"bar",values:[],labels:f.labels,assertion:"paired-copy:"+address+":"+i},
     g.heading,previous,-1);
   if(editedOnly&&!Object.keys(book.options(entry.key)).length)continue;
   if(entry.custom||entry.current.labels.length!==2)continue;
   const key=entry.key;
   const edited=entry.current.labels.some((v,j)=>v!==f.labels[j]);
   const captions=edited?entry.current.labels.map((v,j)=>
     '<small class="copy-caption" data-caption="'+j+'">'+(v!==f.labels[j]?escape(v):"")+'</small>').join(""):"";
   const rows=f.labels.map((v,j)=>'<span data-phrase="'+j+'">'+escape(v)+'</span>');
   const panel=entry.hidden?'<span data-pair-id="'+key+'">'+escape(f.labels.join(" "))+'</span>':
     '<span class="paired-copy relation-figure'+(edited?' copy-titled':'')+'" role="figure" data-pair-id="'+key+'" data-figure="'+key+'">'+captions+rows.join(" ")+'</span>';
   ids.set(key,entry);
   reset.push(()=>{b.html=previous});
   b.html=previous.replace("<p>"+escape(f.labels.join(" "))+"</p>",()=>"<p>"+panel+"</p>");
 }
 if(!ids.size)return;
 function valid(el:HTMLElement){
    const e=ids.get(el.dataset.pairId!);
    if(!e)return false;
    if(e.hidden)return el.textContent===e.original.labels.join(" ");
    const spans=el.querySelectorAll<HTMLElement>("[data-phrase]");
    return spans.length===2&&e.original.labels.every((s,i)=>spans[i].textContent===s)&&
      el.offsetHeight>0&&el.offsetWidth>0&&el.scrollHeight<=el.clientHeight+2&&el.scrollWidth<=el.clientWidth+1;
 }
 return {
   trial:(area:HTMLElement)=>Array.from(area.querySelectorAll<HTMLElement>("[data-pair-id]")).every(valid),
   commit:(area:HTMLElement,page:number)=>{
     for(const el of Array.from(area.querySelectorAll<HTMLElement>("[data-pair-id]"))){
       const entry=ids.get(el.dataset.pairId!);
       if(!entry||entry.page!==-1||!valid(el))continue;
       // Assertion keys live in an isolated namespace. Never apply a stale
       // trial's ordinal state over other figures committed on this page.
       entry.page=page;book.entries.push(entry);
     }
   },
   restore:()=>reset.forEach(fn=>fn())
 };
}
// Inspect the actual saved instance, not another paragraph with the same
// words. Parse inert template content so this check cannot fetch media.
export function panelRestored(base:{html:string}[],entry:EditorEntry){
 const pages=base.filter(p=>p.html.includes('data-pair-id="'+entry.key+'"'));
 if(pages.length!==1)return false;
 const parsed=new DOMParser().parseFromString("<template>"+pages[0].html+"</template>","text/html");
 const copies=parsed.querySelector("template")?.content.querySelectorAll('[data-pair-id="'+entry.key+'"]');
 if(!copies||copies.length!==1)return false;
 const view=copies[0],labels=entry.original.labels;
 if(!view.classList.contains("paired-copy")||view.getAttribute("data-figure")!==entry.key)return false;
 const phrases=view.querySelectorAll(":scope > [data-phrase]");
 const captions=view.querySelectorAll(":scope > [data-caption]");
 return phrases.length===labels.length&&labels.every((v,i)=>{
   const title=entry.current.labels[i]===v?"":entry.current.labels[i];
   return phrases[i].getAttribute("data-phrase")===String(i)&&phrases[i].textContent===v&&
     (captions[i]?.textContent??"")===title;
 });
}
export const excerptCss=`
.sheet .paired-copy{display:grid;width:100%;grid-template-columns:repeat(auto-fit,minmax(min(100%,13em),1fr));gap:.58em;line-height:1.43;text-align:start;font-weight:600}
.sheet .paired-copy.copy-titled{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:.16em}
.sheet .paired-copy .copy-caption{display:block;overflow-wrap:anywhere;font-size:.82em;line-height:1.3;margin-block-end:.3em;font-weight:500}
.sheet .paired-copy [data-phrase]{text-wrap:balance;overflow-wrap:anywhere}
.sheet .paired-copy>span{display:block;padding:.7em .85em;border-top:.14em solid var(--key);background:color-mix(in srgb,var(--key) 7%,transparent);min-width:0}
.sheet .paired-copy>span+span{border-top-color:currentColor;background:color-mix(in srgb,currentColor 6%,transparent)}
`;
