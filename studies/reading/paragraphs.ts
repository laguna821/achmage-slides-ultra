import type {DocumentGroup} from "../document/ownership";
import type {SourceDuty} from "./spread";
import {sourceFlags} from "./task-tree";
import type {Density} from "../../src/v3/semantic";

type Passage={html:string; em:number; quoted:boolean};
type Page={end:number; parts:Passage[]};
type Constraints={
  together:readonly number[];
  columnTies:ReadonlySet<number>;
  obligations:readonly SourceDuty[];
  boundaries:readonly number[];
};
const sentences=new Intl.Segmenter("ko",{granularity:"sentence"});

// A gap is addressable only between two real source blocks. A soft wrap,
// a split made by a previous paginator and two fragments of one paragraph
// cannot acquire the same rights as an authored blank line.
export function paragraphPages(g:DocumentGroup,reader:Constraints,density:Density,
    base:number,natural:(html:string)=>number,lock:(i:number)=>number){
  const pages=new Map<number,Page>(),owned=new Set<number>(),fences=new Set<number>();
  const tied=new Set(reader.columnTies),blocked=new Set<number>(),turns=new Set(reader.boundaries);
  const gap=(i:number)=>{
    const left=g.blocks[i-1]?.node?.source,right=g.blocks[i]?.node?.source;
    return !!left&&!!right&&left.end<right.start;
  };
  for(let i=0;i<g.blocks.length;i++){
    const n=lock(i);
    for(let j=i;j<i+n;j++)blocked.add(j);
    if(g.blocks[i].readWithNext)tied.add(i+1);
  }
  // A resolved task has stronger evidence than a paragraph break.
  // Reading groups also include soft question/answer joins. Keep those
  // joins when packing columns, without letting them annex an essay.
  for(const o of reader.obligations)if(!("words" in o)||("sharedClosing" in o&&o.sharedClosing))
    for(let j=o.start;j<o.end;j++)blocked.add(j);
  const parts=g.blocks.map((b,i):Passage|undefined=>{
    if(b.kind!=="flow"||b.node?.source.token!=="paragraph_open"||b.node.source.tokenLevel!==0||
       b.media?.length||b.clips?.length||b.semantics?.graph?.callout||blocked.has(i)||
       !/^<p>[\s\S]+<\/p>$/i.test(b.html)||/<(?:img|math|svg|figure|code|pre|br|s|del|video)\b/i.test(b.html))return;
    const flags=sourceFlags(b);
    // A reported voice inside ordinary prose is not a quote block.
    // It retains its exact markup but never becomes an automatic headline.
    if(flags.fixed||b.node.role==="quote"||/<blockquote\b/i.test(b.html))return;
    return {html:b.html,em:natural(b.html)/base,quoted:flags.quoted};
  });
  const joins=new Set(reader.together);
  for(let start=0;start<parts.length;){
    if(!parts[start]){start++;continue}
    let end=start+1;
    while(end<parts.length&&parts[end]&&gap(end))end++;
    const run=parts.slice(start,end) as Passage[];
    // Measure in em, so choosing a smaller body font cannot license an
    // arbitrarily large passage. Short parallel bullets keep their layouts.
    const ink=run.reduce((n,x)=>n+x.em,0);
    if((gap(start)||gap(end)||run.length>1)&&ink>=120&&run.some(x=>x.em>=64)){
      const max=density==="sparse"?1:density==="dense"?3:2;
      for(let at=start;at<end;){
        let until=at+1,weight=parts[at]!.em;
        while(until<end&&until-at<max&&!turns.has(until)){
          const next=parts[until]!.em;
          if(weight+next>(density==="dense"?345:300)||Math.max(next,parts[at]!.em)>200)break;
          if(joins.has(until+1)&&!joins.has(until)&&until+1<end)break;
          weight+=next;until++;
        }
        // In a sparse deck a short answer can still share its question's
        // page. Give it a distinct column instead of returning the pair
        // to an unbounded run of surrounding paragraphs.
        if(until===at+1&&until<end&&joins.has(until)&&!turns.has(until)&&
           parts[until]!.em<50&&weight+parts[until]!.em<=240)until++;
        // A short qualification, explicit binding or heading belongs with
        // its owner. Do not cut it loose to complete a grid.
        const containsBinding=parts.slice(at,until).some((_,offset)=>tied.has(at+offset));
        if(!containsBinding&&!tied.has(until)&&
            !(joins.has(until)&&until<end&&parts[until]!.em<50)&&
            !(joins.has(at)&&at>start&&parts[at]!.em<50)&&
            (until>at+1||weight>=55)){
          pages.set(at,{end:until,parts:parts.slice(at,until) as Passage[]});
          for(let j=at;j<until;j++)owned.add(j);
          if(at>0)fences.add(at);
          if(until<parts.length)fences.add(until);
        }
        at=until;
      }
    }
    start=end;
  }
  return {pages,owned,fences};
}

// A newspaper-style column break in the middle of a sentence destroys the
// cue to continue on the right. Move only complete siblings, splitting at
// most one text node. No inline element (including a link) is cloned.
function sentenceColumns(root:HTMLElement,text:string){
  const cuts=Array.from(sentences.segment(text),s=>s.index)
    .filter(at=>at>=text.length*.32&&at<=text.length*.68)
    .sort((a,b)=>Math.abs(a-text.length/2)-Math.abs(b-text.length/2));
  for(const at of cuts){
    let left=at;
    for(const n of Array.from(root.childNodes)){
      const len=n.textContent?.length??0;
      if(left>=len){left-=len;continue}
      if(left&&n.nodeType!==3)break;
      const stop=left?(n as Text).splitText(left):n;
      const first=root.ownerDocument.createElement("span");
      const rest=root.ownerDocument.createElement("span");
      while(root.firstChild!==stop)first.append(root.firstChild!);
      while(root.firstChild)rest.append(root.firstChild);
      rest.style.cssText="padding-left:.85em;border-left:2px solid var(--border)";
      const share=Math.round(100*at/text.length);
      root.style.cssText="display:grid;grid-template-columns:minmax(0,"+share+"fr) minmax(0,"+(100-share)+"fr);gap:.85em";
      root.append(first,rest);
      return true;
    }
  }
  return false;
}

// Preserve one P and all original inline nodes per card. A sentence may
// become the lead only at an intact text boundary. Never split a link,
// clone a mark, or repeat the lead as a generated heading.
function typeset({html,em,quoted}:Passage,columns:number){
  const p=new DOMParser().parseFromString(html,"text/html").body.firstElementChild as HTMLElement;
  const whole=p.children.length===1&&p.firstElementChild?.matches("strong,em,mark")&&
    p.firstElementChild.textContent===p.textContent;
  const root=whole?p.firstElementChild as HTMLElement:p;
  const text=root.textContent??"";
  if(columns===1&&em>=235&&sentenceColumns(root,text)){
    p.style.cssText+=";min-width:0;margin:0;border-top:6px solid var(--accent);padding-top:.82em";
    return p.outerHTML;
  }
  // Give an authored, sentence-sized emphasis its own line, in situ. It
  // stays in the paragraph between its original lead-in and explanation.
  const marked=root.querySelectorAll<HTMLElement>(":scope > strong,:scope > mark");
  if(!whole&&columns===1&&marked.length===1){
    const mark=marked[0],ink=mark.textContent??"";
    let from=0;
    for(const n of Array.from(root.childNodes)){
      if(n===mark)break;
      from+=n.textContent?.length??0;
    }
    if(ink.length<text.length*.55&&
        Array.from(sentences.segment(text)).some(s=>s.index===from&&s.segment.trim()===ink.trim())){
      mark.style.cssText="display:block;font-size:1.12em;line-height:1.34;margin-block:.6em";
    }
  }
  const lead=sentences.segment(text)[Symbol.iterator]().next().value?.segment??"";
  const fraction=lead.length/Math.max(1,text.length);
  const first=root.firstChild;
  const accent=(!quoted||columns===1)&&(whole||!p.querySelector("strong,mark"))&&first?.nodeType===3&&(first.nodeValue??"").startsWith(lead)&&
    lead.trim().length>1&&fraction<=.46&&em*fraction<=(columns===1?47:32);
  const spread=columns===1&&!quoted&&accent&&em>=115&&em<265&&em*fraction<=30;
  if(accent){
    const span=p.ownerDocument.createElement("span");
    span.textContent=lead;
    span.style.cssText=quoted?"display:block;margin-bottom:.52em":"display:block;color:var(--key);font-size:"+(spread?"1.46em":columns===1?"1.28em":"1.15em")+
      ";font-weight:760;line-height:1.29;letter-spacing:-.035em;text-wrap:balance;margin-bottom:.66em";
    first.nodeValue=(first.nodeValue??"").slice(lead.length);
    root.prepend(span);
    if(spread){
      const body=p.ownerDocument.createElement("span");
      while(span.nextSibling)body.append(span.nextSibling);
      root.append(body);
      root.style.cssText="display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);align-items:start;gap:6%";
      span.style.cssText+=";border-top:7px solid var(--accent);padding-top:.52em";
    }
  }
  const style=columns>1
    ?"border-top:6px solid var(--accent);padding:1.05em 1.13em 1.15em;background:var(--card);border-radius:5px 5px 20px 20px"
    :spread?"":"border-left:7px solid var(--accent);padding-left:1em";
  p.style.cssText+=";min-width:0;margin:0;"+style;
  return p.outerHTML;
}

export function fitParagraphs(page:Page,base:number,width:number,height:number,fit:(html:string)=>boolean){
  const {parts}=page,n=parts.length;
  const cols=parts.map(p=>"minmax(0,"+Math.round(Math.sqrt(Math.max(32,p.em)))+"fr)").join(" ");
  const solo=n===1;
  const grid=solo?"width:92%;align-self:center":"grid-template-columns:"+cols+";gap:36px;align-items:stretch";
  const body=parts.map(p=>typeset(p,n)).join("");
  const em=parts.reduce((sum,x)=>sum+x.em,0);
  const floor=Math.max(28,base);
  const size=Math.min(solo?52:40,Math.round(Math.sqrt(width*height/(Math.max(1,em)*(solo?2.02:2.3)))));
  for(let px=Math.max(floor,size);;px=Math.max(floor,px-3)){
    const html='<div class="'+(solo?"asu-passage":"pair asu-passages")+'" style="'+grid+
      ';font-size:'+px+'px;line-height:1.48;letter-spacing:-.018em;word-break:keep-all;text-wrap:pretty">'+body+'</div>';
    if(fit(html))return html;
    if(px===floor)break;
  }
}
