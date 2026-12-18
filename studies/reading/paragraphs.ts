import { makeElement, layoutStyles } from "../../src/v2/dom";
import type {Choice} from "../document/planner";
import type {DocumentGroup} from "../document/ownership";
import type {SourceDuty} from "./spread";
import {sourceFlags} from "./task-tree";
import {readingScales} from "./editorial";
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
  return {pages,owned,fences,parts};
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
      const first=makeElement(root.ownerDocument,"span");
      const rest=makeElement(root.ownerDocument,"span");
      while(root.firstChild!==stop)first.append(root.firstChild!);
      while(root.firstChild)rest.append(root.firstChild);
      layoutStyles(rest,{"padding-left":".85em","border-left":"2px solid var(--border)"});
      const share=Math.round(100*at/text.length);
      root.removeAttribute("style");
      layoutStyles(root,{display:"grid","grid-template-columns":"minmax(0,"+share+"fr) minmax(0,"+(100-share)+"fr)",gap:".85em"});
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
    layoutStyles(p,{"min-width":"0",margin:"0","border-top":"6px solid var(--accent)","padding-top":".82em"});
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
      mark.removeAttribute("style");
      layoutStyles(mark,{display:"block","font-size":"1.12em","line-height":"1.34","margin-block":".6em"});
    }
  }
  const firstSentence=sentences.segment(text)[Symbol.iterator]().next();
  const lead=firstSentence.done?"":firstSentence.value.segment;
  const fraction=lead.length/Math.max(1,text.length);
  const first=root.firstChild;
  const accent=(!quoted||columns===1)&&(whole||!p.querySelector("strong,mark"))&&first?.nodeType===3&&(first.nodeValue??"").startsWith(lead)&&
    lead.trim().length>1&&fraction<=.46&&em*fraction<=(columns===1?47:32);
  const spread=columns===1&&!quoted&&accent&&em>=115&&em<265&&em*fraction<=30;
  if(accent){
    const span=makeElement(p.ownerDocument,"span");
    span.textContent=lead;
    layoutStyles(span,quoted?{display:"block","margin-bottom":".52em"}:
      {display:"block",color:"var(--key)","font-size":spread?"1.46em":columns===1?"1.28em":"1.15em",
       "font-weight":"760","line-height":"1.29","letter-spacing":"-.035em","text-wrap":"balance","margin-bottom":".66em"});
    first.nodeValue=(first.nodeValue??"").slice(lead.length);
    root.prepend(span);
    if(spread){
      const body=makeElement(p.ownerDocument,"span");
      while(span.nextSibling)body.append(span.nextSibling);
      root.append(body);
      root.removeAttribute("style");
      layoutStyles(root,{display:"grid","grid-template-columns":"minmax(0,2fr) minmax(0,3fr)","align-items":"start",gap:"6%"});
      layoutStyles(span,{"border-top":"7px solid var(--accent)","padding-top":".52em"});
    }
  }
  layoutStyles(p,{"min-width":"0",margin:"0"});
  if(columns>1) layoutStyles(p,{"border-top":"6px solid var(--accent)",padding:"1.05em 1.13em 1.15em",background:"var(--card)","border-radius":"5px 5px 20px 20px"});
  else if(!spread) layoutStyles(p,{"border-left":"7px solid var(--accent)","padding-left":"1em"});
  return p.outerHTML;
}

// Inline examples are not a timeline. The writer's delimiters establish
// which words are peers and which phrase is stressed. Move the original
// nodes once; never repeat a quote as its own autogenerated heading.
function markedLayout(p:HTMLElement){
  const doc=p.ownerDocument,marks=p.querySelectorAll(":scope>strong,:scope>mark");
  if(marks.length!==1||p.parentElement?.matches("blockquote")||
     p.querySelector("br,del,s,a,img,svg,math,video,pre"))return;
  const key=marks[0],text=p.textContent??"",stress=key.textContent?.trim().length??0;
  if(stress<10||stress>105||stress>text.length*.68||text.length<52||text.length>355)return;
  const nodes=Array.from(p.childNodes),at=nodes.indexOf(key);
  const last=nodes.slice(at+1);
  if(last.some(n=>n.nodeType!==3)||last.map(n=>n.textContent).join("").trim().length>12)return;
  const examples=Array.from(p.querySelectorAll<HTMLElement>(":scope>code"));
  const group=(part:string)=>{
    const span=makeElement(doc,"span");
    span.className=part;
    return span;
  };
  const context=group("asu-context"),point=group("asu-insight");
  if(examples.length>=2&&examples.length<=5&&examples.every(c=>c.textContent.length<=52&&
      c.textContent.trim()&&!c.children.length)&&nodes.slice(0,at).every(n=>n.nodeType===3||n.nodeName==="CODE")){
    const first=nodes.indexOf(examples[0]);
    if(!first||nodes.slice(0,first).map(n=>n.textContent).join("").length>100)return;
    const edges=examples.map(c=>nodes.indexOf(c));
    if(edges.some((k,i)=>k>=at||i>0&&nodes.slice(edges[i-1]+1,k).map(n=>n.textContent).join("").length>20))return;
    const head=group("asu-example-intro");
    head.append(...nodes.slice(0,first));context.append(head);
    for(const [i,k] of edges.entries()){
      const line=group("asu-expression");
      line.append(...nodes.slice(k,edges[i+1]??at));
      if(i===edges.length-1&&line.lastChild?.nodeType===3){
        const trail=line.lastChild as Text;
        const cut=Array.from(sentences.segment(trail.data))[1]?.index;
        if(cut&&cut<trail.length-8)point.append(trail.splitText(cut));
      }
      context.append(line);
    }
  }else if(!examples.length&&at>0){
    context.append(...nodes.slice(0,at));
  }else return;
  const focus=group("asu-emphasis");focus.append(...nodes.slice(at));point.append(focus);
  p.classList.add("asu-coda");p.replaceChildren(context,point);
  return p.textContent===text;
}

// Inline code is an authored example, not an editable metric. This path
// only moves the original child nodes, without interpreting their contents.
export function exampleChoices(_doc:Document,b:DocumentGroup["blocks"][number],start:number,base:number):Choice[]{
  if(b.kind!=="flow"||b.restricted||b.superseded||b.clips?.length||b.media?.length||
    b.node?.source?.token!=="paragraph_open"||b.node.source.tokenLevel!==0||
    !b.html.includes("<code>")||!/^<p>/u.test(b.html))return [];
  const root=new DOMParser().parseFromString(b.html,"text/html").body;
  // Only code and emphasis with no active content can be re-serialized.
  if(Array.from(root.querySelectorAll("*")).some(e=>
    !["P","CODE","STRONG","EM","MARK","B","I","S","DEL","U","SMALL","BR"].includes(e.tagName)||e.attributes.length))return [];
  const p=root.querySelector("p");
  if(!p||root.children.length!==1||!markedLayout(p)||!p.querySelector(".asu-expression"))return [];
  return [...new Set([Math.max(base,42),Math.max(base,34)])].map(size=>{
    layoutStyles(p,{"font-size":size+"px"});
    return {start,end:start+1,shape:"editorial-examples",html:root.innerHTML,cost:0,benefit:138};
  });
}


// Refit only one *complete* source unit. A continuation must never become
// a headline. The measured range excludes quote decorations and the title.
export function fitIsolated(area:HTMLElement,html:string,b:DocumentGroup["blocks"][number],
    base:number,fit:(markup:string)=>boolean){
  if(b.kind!=="flow"||sourceFlags(b).fixed||b.media?.length||b.clips?.length||
     !b.node?.source||!["paragraph_open","blockquote_open"].includes(b.node.source.token)||
     b.node.source.tokenLevel!==0||!fit(html))return;
  const root=new DOMParser().parseFromString(b.html,"text/html").body;
  const original=root.querySelector("p");
  const nodes=area.querySelectorAll("p");
  if(!original||nodes.length!==1||root.querySelectorAll("p").length!==1||
     area.querySelector("h1,h2,h3,h4,h5,h6,pre,img,video,table,figure,math,ul,ol,.missing,.asu-prose-view,.v4-focus,.headline")||
     root.querySelector("a,br,s,del,pre,figure,table,video,img,math")||
     area.querySelector('blockquote[data-callout]:not(.asu-quote)')||
     area.textContent?.trim()!==root.textContent?.trim())return;
  const p=nodes[0];
  if(p.textContent!==original.textContent||!p.textContent?.trim()||p.textContent.trim().length>360)return;
  const old=parseFloat(area.ownerDocument.defaultView!.getComputedStyle(p).fontSize);
  if(p.parentElement===area&&p.innerHTML===original.innerHTML&&p.querySelector("strong,mark")){
    const material=area.cloneNode(true) as HTMLElement,copy=material.querySelector("p")!;
    if(markedLayout(copy))for(const px of readingScales(p.textContent.length,base)){
      layoutStyles(copy,{"font-size":Math.min(Math.max(42,base),px)+"px"});
      const view=material.innerHTML;
      if(fit(view))return view;
    }
    fit(html);
  }
  if(old>=42||p.getBoundingClientRect().height>old*3.75)return;
  const box=area.cloneNode(true) as HTMLElement;
  const copy=box.querySelector("p")!;
  const sizes=readingScales(p.textContent.length,base);
  for(const size of sizes){
    if(size<=Math.max(old,base))break;
    layoutStyles(copy,{"font-size":size+"px","line-height":"1.42","word-break":"keep-all","text-wrap":"balance"});
    const label=copy.querySelector<HTMLElement>(".asu-callout-title");
    if(label)layoutStyles(label,{"font-size":".68em"});
    const next=box.innerHTML;
    if(fit(next))return next;
  }
  fit(html);
}

// Multiple attributed quotations are an aligned set. Keep each source
// box and its editable children intact, with a shared speaker column when
// the body is a single run. Never reflow a rich or partial quotation.
export function fitVoices(area:HTMLElement,html:string,blocks:DocumentGroup["blocks"],base:number,fit:(s:string)=>boolean){
  if(blocks.length<2||blocks.length>6||!html.includes("asu-quote")||!fit(html)||
     blocks.some(b=>b.kind!=="flow"||sourceFlags(b).fixed||b.clips?.length||b.media?.length))return;
  const body=Array.from(area.children).filter(n=>!n.classList.contains("headline"));
  if(body.length!==blocks.length||body.some((n,i)=>{
    const b=blocks[i];
    if(b.kind!=="flow"||!(n.matches("blockquote.asu-quote")||n.matches("p"))||
        n.querySelector("pre,ul,ol,table,figure,img,video,br,a,math,blockquote"))return true;
    const source=new DOMParser().parseFromString(b.html,"text/html").body;
    return source.textContent?.trim()!==n.textContent?.trim();
  }))return;
  const grid=body.every(n=>n.matches("blockquote.asu-quote"));
  const copy=area.cloneNode(true) as HTMLElement;
  const rows=Array.from(copy.querySelectorAll("p"));
  if(rows.length!==body.length)return;
  const fonts=Array.from(area.querySelectorAll("p"),p=>parseFloat(area.ownerDocument.defaultView!.getComputedStyle(p).fontSize));
  const high=Math.max(...fonts,base);
  if(high>=34)return;
  const heading=copy.querySelector<HTMLElement>(".headline :is(h1,h2,h3,h4,h5,h6)");
  const placed=area.querySelector<HTMLElement>(".headline :is(h1,h2,h3,h4,h5,h6)");
  const headerSize=placed?parseFloat(placed.ownerDocument.defaultView!.getComputedStyle(placed).fontSize):0;
  for(const px of readingScales(area.textContent.length,base)){
    if(heading&&headerSize){
      layoutStyles(heading,{"font-size":Math.max(headerSize,Math.round(px*1.22))+"px","line-height":"1.2"});
    }
    if(px<=high)break;
    for(const p of rows){
      layoutStyles(p,{"font-size":px+"px","line-height":"1.4","word-break":"keep-all"});
      const title=p.querySelector<HTMLElement>(":scope > .asu-callout-title");
      if(grid&&title&&p.childNodes.length===2&&p.firstChild===title){
        layoutStyles(p,{"display":"grid","grid-template-columns":"minmax(0,1fr) minmax(0,4fr)","column-gap":"1.1em","align-items":"start"});
        layoutStyles(title,{"font-size":".94em"});
      }
    }
    const next=copy.innerHTML;
    if(fit(next))return next;
  }
  fit(html);
}

// In compact boards the base type belongs to the author, but an
// almost-empty frame may have room for a larger *whole* composition.
// Retain the original hierarchy, editorial addresses and manual locks.
export function fitCompactBoard(area:HTMLElement,html:string,fit:(s:string)=>boolean){
  if(!/\b(?:s51|s52-support|s52-primary|schema-map|ordered-grid)\b/u.test(html)||!fit(html)||
     area.querySelector("img,figure,table,video,pre,math,.diagram,.asu-prose-view,.asu-linked-list,.asu-measure"))return;
  const selector="p,h1,h2,h3,h4,h5,h6,li:not(:has(p,li)),[role=listitem]:not(:has(p,li))";
  const nodes=Array.from(area.querySelectorAll<HTMLElement>(selector));
  if(!nodes.length||nodes.length>9||area.textContent.length>560)return;
  const blocks=Array.from(area.children,n=>n.getBoundingClientRect());
  const depth=Math.max(...blocks.map(r=>r.bottom))-Math.min(...blocks.map(r=>r.top));
  if(depth>=area.getBoundingClientRect().height*.56)return;
  const sizes=nodes.map(n=>parseFloat(n.ownerDocument.defaultView!.getComputedStyle(n).fontSize));
  if(Math.min(...sizes)>=34||Math.max(...sizes)>78)return;
  const copy=area.cloneNode(true) as HTMLElement;
  const parts=Array.from(copy.querySelectorAll<HTMLElement>(selector));
  copy.querySelectorAll<HTMLElement>(".s51-card>.s51-callout:only-child>.asu-quote:only-child").forEach(n=>{
    // A complete quote already has a containing surface and title.
    layoutStyles(n,{"background":"transparent","box-shadow":"none","border":"0","padding":"0"});
  });
  const min=Math.min(...sizes);
  for(const target of readingScales(area.textContent.length,min)){
    const scale=target/min;
    if(scale<=1)break;
    if(Math.max(...sizes)*scale>100)continue;
    parts.forEach((n,i)=>{
      layoutStyles(n,{"font-size":Math.round(sizes[i]*scale)+"px","line-height":n.matches("p,li,[role=listitem]")?"1.42":"1.22","word-break":"keep-all"});
    });
    const next=copy.innerHTML;
    if(fit(next))return next;
  }
  fit(html);
}

export function paragraphChoices(run:ReturnType<typeof paragraphPages>,base:number,width:number,height:number,
    density:Density,together:readonly number[],stops:ReadonlySet<number>){
  const joined=new Set(together);
  return run.parts.map((item,start):Choice[]=>{
    if(!item||!run.owned.has(start))return [];
    const parts:Passage[]=[],choices:Choice[]=[];
    const limit=density==="dense"?3:density==="sparse"?1:2;
    for(let i=start;i<start+limit;i++){
      const part=run.parts[i];
      if(!part||!run.owned.has(i)||i>start&&(stops.has(i)||joined.has(i)))break;
      parts.push(part);
      if(joined.has(i+1))continue;
      const mass=parts.reduce((n,p)=>n+p.em,0);
      if(parts.length>1&&(mass>(density==="dense"?345:300)||parts.some(p=>p.em>200)))break;
      const page={end:i+1,parts};
      const html=fitParagraphs(page,base,width,height,()=>true);
      if(!html)continue;
      const solo=parts.length===1;
      const benefit=solo?(mass>170||density==="sparse"?105:78):95;
      choices.push({start,end:i+1,shape:solo?"passage-single":"passage-pair",html,benefit,cost:0});
      if(parts.length===2&&mass<=235){
        const sizes=parts.map(p=>Math.max(base,Math.min(46,Math.round(Math.sqrt(width*height/(mass*2.9))*(p.em<60?1.12:1)))));
        const rows=parts.map((p,j)=>'<div style="font-size:'+sizes[j]+'px">'+typeset(p,1)+'</div>').join("");
        choices.push({start,end:i+1,shape:"passage-stack",benefit:95,cost:0,
          html:'<div class="asu-passage asu-sequence" style="display:grid;gap:1.4em;line-height:1.42;word-break:keep-all">'+rows+'</div>'});
      }
    }
    return choices;
  });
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
