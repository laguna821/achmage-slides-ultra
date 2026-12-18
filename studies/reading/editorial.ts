import type {DocumentGroup,Projection} from "../document/ownership";
import type {Choice} from "../document/planner";
import type {SlideIntent} from "./slide-intent";
import {ask,conclusion,guarded,plain,qualification,quotation,sourceFlags,symmetry,withdrawnGoals} from "./task-tree";

// A single Markdown paragraph can still be a passage. Use the same
// sentence segmentation as the source collector, before offering a poster.
const sentenceUnits=new Intl.Segmenter("ko",{granularity:"sentence"});
function isolatedLine(text:string){
  if(!text||text.length>172)return false;
  const units=sentenceUnits.segment(text)[Symbol.iterator]();
  return !units.next().done&&!!units.next().done;
}

// A one-page overview is the list itself. Extracting the labels into an
// introductory page would repeat them and separate each term from its entry.
export function listOverview(b:Extract<DocumentGroup["blocks"][number],{kind:"list"}>){
  if(b.start!==null||b.branches||b.restricted||b.superseded||b.media?.length||b.clips?.length||
      b.items.length<2||b.items.length>12||!["comparison","definition"].includes(b.node?.role??"")||
      b.items.some(item=>!plain(item)||/<(?:ol|ul|img|figure|table|pre|svg|math)\b/iu.test(item)))return;
  return '<div class="schema-map" data-grammar="overview" role="list">'+
    b.items.map(item=>'<div role="listitem" tabindex="0" style="color:inherit">'+item+'</div>').join("")+'</div>';
}

// The original grid has already cleared source coverage, caption and lock
// checks. Reuse that interval only, with no extra page or figure rights.
export function listChoice(b:DocumentGroup["blocks"][number],row:readonly Choice[]):Choice|undefined{
  if(b.kind!=="list")return;
  const grid=row.find(c=>c.shape==="ordered-grid"&&c.end===c.start+1&&!c.figure&&!c.claims?.length);
  const html=grid&&listOverview(b);
  if(grid&&html)return {start:grid.start,end:grid.end,shape:"editorial-list",html,benefit:74,cost:0};
}

// A license proves the numbers. Admission also needs the same sentence,
// measure, units and actor in a visible, unambiguous source interval.
function witnessedComparison(g:DocumentGroup,p:Projection){
  const l=p.license,t=p.reading;
  if(!l?.ok||!p.assertion||p.card||p.tableBound||p.siblings||g.semantic?.provisional||
     t.status!=="confirmed"||t.scope!=="body"||l.scope!=="body"||!l.metric||
     t.rows.length<2||t.rows.length>8||t.rows.length!==l.labels.length||
     l.values.length!==l.labels.length||!l.evidenceIds?.length||
     t.rows.map(r=>r.value.start+"-"+r.value.end).join("_")!==l.sourceOccurrenceId)return false;
  const run=g.blocks.slice(p.first,p.last+1);
  const unit=t.rows[0].unit?.text;
  if(!unit||run.some((b,i)=>{
    if(b.kind!=="flow"||!b.node?.source||b.node.source.token!=="paragraph_open"||
       b.semantics?.graph?.callout||sourceFlags(b).fixed||sourceFlags(b).quoted||
       !/^<p>[\s\S]+<\/p>$/iu.test(b.html)||/<(?:br|s|code|math|del|img)\b/iu.test(b.html))return true;
    const text=plain(b.html);
    return guarded.test(text)||quotation.test(text)||ask.test(text)||withdrawnGoals(g).has(i+p.first);
  }))return false;
  const owns=(ref:{start:number;end:number;text:string})=>run.some(b=>{
    const s=b.node!.source;
    return s.start<=ref.start&&ref.start<ref.end&&ref.end<=s.end&&
      b.kind==="flow"&&plain(b.html).includes(ref.text);
  });
  return t.rows.every((r,i)=>r.axis&&owns(r.axis)&&owns(r.value)&&r.unit?.text===unit&&owns(r.unit)&&
    r.field&&owns(r.field)&&r.field.text===t.rows[0].field?.text&&
    l.labels[i].split(" · ")[0]===r.axis.text&&l.values[i].includes(r.value.text)&&
    l.evidenceIds.includes("axis@"+r.axis.start+"-"+r.axis.end)&&
    l.evidenceIds.includes("value@"+r.value.start+"-"+r.value.end));
}

// An authored list belongs to its introductory clause even when a long
// paragraph precedes it. Only attach an open clause or an explicit lead-in.
export function introducesList(g:DocumentGroup,i:number){
  const a=g.blocks[i],b=g.blocks[i+1];
  if(a?.kind!=="flow"||b?.kind!=="list"||a.node?.source.token!=="paragraph_open"||
    a.media?.length||a.clips?.length||b.media?.length||b.clips?.length||
    sourceFlags(a).fixed||sourceFlags(b).fixed||a.semantics?.graph?.callout||
    !/^<p>[\s\S]+<\/p>$/iu.test(a.html)||/<(?:img|svg|math|code|del|s|br)\b/iu.test(a.html))return false;
  const end=plain(a.html);
  return !!end&&end.length<=320&&(!/[.!。…！]["'”’)]?$/u.test(end)||
    /(?:다음과\s*같(?:다|습니다)|아래와\s*같(?:다|습니다)|as follows|the following)[.。]$/iu.test(end));
}

// A lead ending in a colon introduces the following quotation. It cannot
// be spent as the final cell of the preceding board. Keep the exact speaker,
// lead and utterance, including inline markup, in their source order.
export function introducesVoice(g:DocumentGroup,i:number){
  const a=g.blocks[i],b=g.blocks[i+1];
  if(a?.kind!=="flow"||b?.kind!=="flow"||a.node?.source.token!=="paragraph_open"||
    !/^<p>[\s\S]+<\/p>$/iu.test(a.html)||!/[：:]$/u.test(plain(a.html).trim())||
    plain(a.html).length>190||[a,b].some(x=>x.restricted||x.superseded||x.media?.length||x.clips?.length||
    sourceFlags(x).fixed||/<(?:img|pre|table|video|a|br|math|del|s)\b/iu.test(x.html)))return false;
  const text=plain(b.html).trim();
  return text.length>=8&&text.length<=440&&b.node?.source.token==="paragraph_open"&&
    /^(?:“[\s\S]+”|‘[\s\S]+’|"[\s\S]+"|「[\s\S]+」|『[\s\S]+』)[.!?。]?$/.test(text);
}

// Body size is tied to the whole reading surface. Try a descending set
// of physical sizes and retain the author's minimum at every level.
export function readingScales(length:number,base:number){
  const floor=Math.max(28,base);
  const high=Math.min(60,Math.round(790/Math.sqrt(Math.max(1,length))));
  return [...new Set([high,Math.round(.88*high),Math.round(.76*high),floor].map(x=>Math.max(x,floor)))];
}
export function linkedVoice(g:DocumentGroup,i:number,base:number,available:(j:number)=>boolean):Choice[]{
  const first=g.blocks[i];
  if(first?.kind!=="flow"||!available(i))return [];
  const note=first.node?.source.token==="blockquote_open"&&first.html.startsWith("<blockquote")&&
    first.html.includes("asu-quote")&&!first.restricted&&!first.superseded&&!first.media?.length&&!first.clips?.length&&
    !sourceFlags(first).fixed&&!/<(?:img|math|pre|ol|ul|table|figure|video|br|a)\b/iu.test(first.html)&&
    (first.html.match(/<p\b/g)??[]).length===1&&plain(first.html).length<=165;
  const start=i+Number(note);
  if(!introducesVoice(g,start)||!available(start)||!available(start+1))return [];
  const a=g.blocks[start],b=g.blocks[start+1];
  if(a.kind!=="flow"||b.kind!=="flow")return [];
  const markup=(note?first.html:"")+a.html+b.html;
  const size=readingScales(plain(markup).length,base);
  return size.map((px,k)=>({start:i,end:start+2,shape:"editorial-voice",benefit:(note?205:157)-k*9,cost:0,
    html:'<article class="asu-voice-layout" style="font-size:'+px+'px"><div class="asu-introduction">'+
      (note?first.html:"")+a.html+'</div><div class="asu-utterance">'+b.html+'</div></article>'}));
}

export function linkedList(g:DocumentGroup,start:number,base:number):Choice[]{
  if(!introducesList(g,start))return [];
  const a=g.blocks[start],b=g.blocks[start+1];
  if(a.kind!=="flow"||b.kind!=="list"||b.branches||b.items.length<2||b.items.length>8||
     b.items.some(x=>!plain(x)||/<(?:img|svg|video|ul|ol|figure|table|math|pre|code)\b/iu.test(x)))return [];
  const tag=b.start===null?"ul":"ol",attr=b.start===null?"":' start="'+b.start+'"';
  const list="<"+tag+attr+">"+b.items.map(x=>"<li>"+x+"</li>").join("")+"</"+tag+">";
  const length=b.items.reduce((n,x)=>n+plain(x).length,plain(a.html).length);
  const px=Math.max(base,Math.min(52,Math.round(530/Math.sqrt(length))));
  return [...new Set([px,Math.max(28,base)])].map((size,j)=>({
    start,end:start+2,shape:"editorial-linked-list",benefit:132-10*j,cost:0,
    html:'<article class="asu-linked-list" style="font-size:'+size+'px">'+a.html+list+'</article>'
  }));
}

export function comparisonPage(g:DocumentGroup,row:readonly Choice[],base:number,
    portions:readonly (string|undefined)[]):Choice[]{
  const direct=row.find(c=>c.shape==="observations"&&c.figure?.license?.ok);
  if(!direct?.figure)return [];
  const f=direct.figure;
  const proof=g.structure50?.charts.find(p=>p.first===direct.start&&p.last+1===direct.end&&
    p.reading.kind==="prose"&&p.license?.sourceOccurrenceId===f.license?.sourceOccurrenceId);
  if(!proof||!structured(g,proof))return [];
  let end=direct.end;
  const note=g.blocks[end];
  if(note?.kind==="flow"&&portions[end]===note.html&&qualification.test(plain(note.html))&&!sourceFlags(note).fixed&&
     !note.media?.length&&!note.clips?.length&&/^<p>[^]*<\/p>$/iu.test(note.html)&&
     !/<(?:img|math|code|br|svg|video)\b/iu.test(note.html)&&!note.semantics?.graph?.callout)end++;
  const body=g.blocks.slice(direct.start,direct.end).map(b=>b.kind==="flow"?b.html:"").join("");
  const aside=end>direct.end&&note.kind==="flow"?'<aside>'+note.html+'</aside>':"";
  return [...new Set([Math.max(base,38),Math.max(base,28)])].map((size,i)=>({
    start:direct.start,end,figure:f,shape:"editorial-comparison",benefit:138-i*9,cost:0,
    html:'<article class="asu-measure" style="font-size:'+size+'px"><div>'+body+aside+'</div>'+f.markup+'</article>'
  }));
}

export const compositionCss=`
.sheet .area>.asu-coda,.sheet .asu-voice-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.12fr);gap:5.2%;width:100%;align-items:center;letter-spacing:-.025em;line-height:1.42;word-break:keep-all;overflow-wrap:anywhere;text-wrap:pretty;margin:0}
.sheet .asu-coda .asu-context,.sheet .asu-coda .asu-insight,.sheet .asu-voice-layout>div{display:block;min-width:0}
.sheet .asu-coda .asu-context{border-top:.14em solid var(--accent);padding-top:.65em}
.sheet .asu-coda .asu-example-intro{display:block;margin:0 0 .72em;font-weight:650;text-wrap:balance}
.sheet .asu-coda .asu-expression{display:block;padding:.48em 0;border-top:2px solid var(--border);font-size:.83em}
.sheet .asu-coda .asu-expression code{color:var(--key);font-family:inherit;font-weight:740;background:transparent;font-size:1.18em;white-space:normal;letter-spacing:-.02em;padding:0}
.sheet .asu-coda .asu-insight{align-self:center}
.sheet .asu-coda .asu-emphasis{display:block;margin-top:.52em;line-height:1.21;font-size:1.52em;letter-spacing:-.04em;text-wrap:balance}
.sheet .asu-coda .asu-emphasis:first-child{margin-top:0}
.sheet .asu-coda .asu-emphasis strong{font-size:1em;color:var(--accent);font-weight:800}
.sheet .asu-voice-layout{grid-template-columns:minmax(0,.86fr) minmax(0,1.54fr);align-items:stretch;padding-block:.38em}
.sheet .asu-voice-layout .asu-introduction{display:flex;flex-direction:column;gap:.86em;justify-content:center}
.sheet .asu-voice-layout .asu-introduction code{font-family:inherit;font-weight:690;display:inline-block;max-width:100%;white-space:normal;overflow-wrap:anywhere}
.sheet .asu-voice-layout .asu-introduction p{margin:0;line-height:1.4;font-size:1em}
.sheet .asu-voice-layout .asu-introduction .asu-callout{padding:.62em .78em;background:var(--card);margin:0;font-size:1em}
.sheet .asu-voice-layout .asu-introduction .asu-callout p{font-size:.84em}
.sheet .asu-voice-layout .asu-introduction .asu-callout-title{margin-bottom:.25em;display:flex;align-items:center;gap:.36em;color:var(--key);font-size:.95em}
.sheet .asu-voice-layout .asu-introduction .asu-callout-title svg{width:1em;height:1em}
.sheet .asu-voice-layout .asu-utterance{display:flex;align-items:center;padding-left:.96em;border-left:.11em solid var(--accent)}
.sheet .asu-voice-layout .asu-utterance p{margin:0;font-size:1.16em;line-height:1.36;font-weight:650;letter-spacing:-.028em;text-wrap:pretty}
.sheet .asu-voice-layout .asu-utterance p em{font-style:normal}
.sheet .area:has(>.asu-voice-layout)>.headline :is(h1,h2,h3,h4,h5,h6){font-size:max(50px,1em);text-wrap:balance;line-height:1.18}
@media(max-width:840px){
 #stage.reading .sheet .area>.asu-coda,#stage.reading .sheet .asu-voice-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:1em;font-size:clamp(18px,4.2vw,26px)!important}
 #stage.reading .sheet .asu-voice-layout .asu-utterance{padding-left:.72em}
 #stage.reading .sheet .area:has(>.asu-voice-layout)>.headline :is(h1,h2,h3,h4,h5,h6){font-size:1.45em!important}
 #stage.reading .sheet .asu-coda .asu-emphasis{font-size:1.36em}
}
.sheet .asu-measure,.sheet .asu-linked-list{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:5%;align-items:center;width:100%;line-height:1.37;word-break:keep-all;overflow-wrap:anywhere}
.sheet .asu-measure>div>p,.sheet .asu-linked-list>p{font-size:1.14em;font-weight:740;letter-spacing:-.025em;text-wrap:balance;color:var(--key);margin:0}
.sheet .asu-measure aside{border-top:2px solid var(--border);margin-top:1em;padding-top:.6em}
.sheet .asu-measure aside p{font-size:.77em;font-weight:450;margin:0;line-height:1.45}
.sheet .asu-measure>figure.chart{width:100%;min-width:0;margin:0;font-size:1em;box-sizing:border-box}
.sheet .asu-measure figure.chart .bar{min-height:2.15em}
.sheet .asu-linked-list>:is(ol,ul){padding:0;margin:0;list-style-position:inside}
.sheet .asu-linked-list li{font-size:1em;line-height:1.33;border-top:2px solid var(--border);padding:.56em 0;margin:0}
.sheet .asu-linked-list li:first-child{border-top:5px solid var(--accent)}
.sheet .asu-linked-list li::marker{color:var(--accent);font-weight:760}
@media(max-width:840px){
  #stage.reading .sheet :is(.asu-measure,.asu-linked-list){grid-template-columns:minmax(0,1fr);gap:1em;font-size:clamp(18px,4.2vw,26px)!important}
  #stage.reading .sheet :is(.asu-measure aside p,.asu-linked-list li){font-size:1em}
  #stage.reading .sheet .asu-sequence>div{font-size:clamp(18px,4.2vw,26px)!important}
  #stage.reading .sheet .asu-quote p{display:block!important;font-size:clamp(18px,4.2vw,26px)!important}
}
`;

export function structured(g:DocumentGroup,p:Projection){
  if(!p.license?.ok||p.item!==undefined||p.first<0||p.last<p.first||p.last>=g.blocks.length)return false;
  const run=g.blocks.slice(p.first,p.last+1),b=run.at(-1);
  if(!b||run.some(part=>part.restricted||part.superseded||part.media?.length||part.clips?.length))return false;
  if(p.reading.kind==="prose")return witnessedComparison(g,p);
  // The ledger builder checks every tab cell and the rendered paragraph.
  if(p.reading.kind==="table")return run.length===1&&(b.kind==="table"?!b.tableProtected:b.kind==="flow"&&!!p.card);
  if(p.reading.kind!=="list"||b.kind!=="list"||b.branches||b.start!==null||
    b.items.length!==p.reading.rows.length||b.items.length!==p.license.values.length||
    b.items.length!==p.license.labels.length)return false;
  return run.length===1||run.length===2&&!!p.siblings&&run[0].kind==="flow";
}

// Keep break opportunities distinct from authored links. A repeated question
// is a turn only when both questions govern their own material. A comparison
// or an authored shared conclusion may span many parallel observations.
export function editorialScope(g:DocumentGroup,whole:SlideIntent){
  const turns=new Set(whole.boundaries),joins=new Set(whole.keep);
  const spans=whole.spans.filter(s=>s.block>=0);
  const withdrawn=withdrawnGoals(g);
  const primary=new Set<number>(),marked=new Set<number>(),inline=new Set<number>();
  const standalone=new Set<number>();
  const protectedAt=(i:number)=>{
    const b=g.blocks[i];
    return !b||b.restricted||b.superseded||b.clips?.length||b.kind==="code"||
      b.kind==="table"&&b.tableProtected||spans[i]?.voice!=="author";
  };
  const together=(left:number,right:number)=>{
    for(let j=left+1;j<=right;j++)if(!turns.has(j))joins.add(j);
  };
  const proof=(i:number)=>["evidence","lookup","comparison","example","sequence"].includes(spans[i]?.role);
  const same=(a:number,b:number)=>!protectedAt(a)&&!protectedAt(b)&&spans[a].parent===spans[b].parent;
  const parallel=whole.purpose==="contrast"||symmetry.test(plain(g.heading||g.name||""));
  let question=-1;
  for(const {block:i,role} of spans){
    if(protectedAt(i)||role==="heading"){question=-1;continue}
    const b=g.blocks[i];
    if(withdrawn.has(i))continue;
    if(b.kind==="flow"&&!sourceFlags(b).fixed&&!b.media?.length&&!b.semantics?.graph?.callout&&
        /^<p>[\s\S]*<\/p>$/iu.test(b.html)&&!/<(?:code|img|math|svg|s|del)\b/iu.test(b.html)){
      const text=plain(b.html);
      if(isolatedLine(text)&&!/<br\b/iu.test(b.html))standalone.add(i);
      if(/^<p>\s*<(strong|em|mark)>[^<>]+<\/\1>\s*<\/p>$/iu.test(b.html))marked.add(i);
      else if(/<(?:strong|em|mark)>/iu.test(b.html))inline.add(i);
    }
    if(role==="question"){
      if(question>=0&&i>question+1&&!parallel&&same(question,i)&&same(i,i+1)&&
          spans[i+1].role!=="question"&&spans[i+1].role!=="heading"&&!joins.has(i)&&!g.blocks[i-1].readWithNext)turns.add(i);
      question=i;
      if(same(i,i+1)&&!["question","heading"].includes(spans[i+1].role))together(i,i+1);
    }
    if(role==="claim"||role==="decision"){
      primary.add(i);
      // Only extend an evidenced link, never bind across another claim.
      if(joins.has(i)||role==="claim"||whole.keep.includes(i)){
        let start=i;
        while(start>0&&same(start-1,i)&&!turns.has(start)&&proof(start-1))start--;
        together(start,i);
      }
    }
    if(i&&same(i-1,i)&&role==="qualifier")together(i-1,i);
    if(i&&same(i-1,i)&&proof(i)&&proof(i-1)&&question>=0)together(i-1,i);
  }
  for(const gap of joins)turns.delete(gap);
  // Preserve the comparison window without assigning all local
  // exceptions to all branches. The conclusion stays after its evidence.
  const headings=spans.filter(s=>s.role==="heading").map(s=>s.block);
  const last=spans.length-1;
  const tail=g.blocks[last];
  const series=tail?.kind==="flow"&&conclusion.test(plain(tail.html))&&ask.test(plain(g.heading||g.name||""))&&!turns.size&&primary.size===1&&primary.has(last)&&
    headings[0]===0&&headings.length>=2&&spans.every((s,i)=>!protectedAt(i)&&s.role!=="question")&&
    headings.every((at,j)=>{
      const block=g.blocks[at],first=g.blocks[0];
      if(block.kind!=="flow"||first.kind!=="flow"||block.html.slice(0,3)!==first.html.slice(0,3))return false;
      const limit=headings[j+1]??last;
      return at+1<limit&&spans.slice(at+1,limit).some(s=>s.role!=="qualifier");
    });
  if(series)together(0,last);
  return {primary,marked,inline,standalone,turns,joins,spans,headings,series};
}

type Scope=ReturnType<typeof editorialScope>;

// The input is the already-rendered Markdown paragraph. Keep tag nesting,
// links and source text intact, enlarging only the outermost marked range.
function accentWords(html:string){
  let depth=0;
  return html.replace(/<(\/?)(?:strong|em|mark)>/giu,(tag,close)=>{
    if(close){depth--;return tag}
    if(depth++>0)return tag;
    return tag.slice(0,-1)+' class="asu-focus" style="font-size:1.24em;font-weight:760;color:var(--key)">';
  });
}

// Each source part is inserted once, at its own address. Nothing is lifted
// from the end of a proof to make an extra title or a second takeaway.
export function editorialChoices(scope:Scope,parts:readonly (string|undefined)[],fences:ReadonlySet<number>,base:number){
  return parts.map((first,start):Choice[]=>{
    if(!first)return [];
    const result:Choice[]=[];
    const boundary=(k:number)=>fences.has(k)||scope.turns.has(k);
    let last=start+1;
    while(last<parts.length&&parts[last]&&!boundary(last)&&last-start<18)last++;
    if(scope.series&&start===0&&last===parts.length){
      const at=last-1,n=scope.headings.length;
      const columns=n===2?2:n%2===0&&n%3!==0?2:3;
      const branches=scope.headings.map((pos,k)=>'<section>'+parts.slice(pos,scope.headings[k+1]??at).join("")+'</section>').join("");
      for(const ratio of [1.23,1]){
        const style='--series-columns:'+columns+';--series-base:'+Math.round(base*ratio)+'px';
        result.push({start,end:last,shape:"editorial-series",cost:0,benefit:ratio>1?138:120,
          html:'<article class="asu-series" style="'+style+'"><div>'+branches+'</div><div class="asu-focus">'+parts[at]+'</div></article>'});
      }
    }
    const ends=new Set([last]);
    for(let j=start+1;j<last;j++)if(scope.joins.has(j)&&!scope.joins.has(j+1))ends.add(j+1);
    for(const end of ends){
      const whole=(start===0||boundary(start))&&(end===parts.length||boundary(end));
      const closed=!scope.joins.has(start)&&!scope.joins.has(end);
      const single=whole&&closed&&end===start+1;
      const ids=Array.from({length:end-start},(_,i)=>start+i);
      const goals=ids.filter(i=>scope.primary.has(i));
      const accents=ids.filter(i=>scope.marked.has(i));
      const asked=ids.filter(i=>scope.spans[i]?.role==="question");
      // Being a question or being entirely bold does not turn a passage
      // into a headline. Preserve author emphasis at body size.
      const focus=(goals.length?goals:accents.length?accents:asked).filter(i=>scope.standalone.has(i));
      const inline=ids.some(i=>scope.inline.has(i));
      const neutral=!focus.length&&!inline&&single&&scope.standalone.has(start);
      if(focus.length>1||(!focus.length&&!inline&&!neutral)||!closed||ids.some(i=>scope.spans[i]?.role==="heading")||
          (ids.length===1&&!single))continue;
      const target=focus[0]??(neutral?start:-1);
      if(target>=0&&!/^<p\b/i.test(parts[target]!))continue;
      // A subordinate slice must not become a new message by losing its peers.
      if(!whole&&scope.joins.has(target)&&!ids.includes(target-1))continue;
      for(const scale of single?(neutral||inline?[3.4,2.15,1.48]:[5.2,3.4,2.15]):[2.14,1.48]){
        const body=ids.map(i=>{
          const raw=scope.inline.has(i)?accentWords(parts[i]!):parts[i]!;
          if(target===-1||neutral)return raw.replace(/^<p\b/i,'<p class="asu-editorial'+(neutral?' asu-focus':'')+
            '" style="'+(single?'text-align:center;':'')+'font-size:'+Math.round(base*(single?scale:scale>2?1.34:1))+'px;line-height:1.4;word-break:keep-all;margin-block:.26em"');
          if(i===target)return raw.replace(/^<p\b/i,'<p class="asu-focus" style="font-size:'+Math.round(base*scale)+'px;line-height:1.21;font-weight:780;color:var(--key);word-break:keep-all;text-wrap:balance;margin-block:.36em"');
          return raw.replace(/^<p\b/i,'<p style="font-size:'+Math.round(base*(scale>2?1.34:1))+'px;line-height:1.4;margin-block:.22em"');
        }).join("");
        const shape=single?"editorial-turn":"editorial-proof";
        // A standalone lead in 5.2.0 was a DIV containing a paragraph.
        // Its tag and the P ancestor of each text run are editing addresses.
        // Keep multi-block proofs as separate editable units.
        const sourceBody=single&&parts.length===1?'<div class="asu-lead">'+body+'</div>':body;
        result.push({start,end,shape,cost:0,benefit:Math.min(138,100+Math.round(scale*(single?7:17))),
          html:neutral||target===-1?sourceBody:'<article class="asu-editorial" style="max-width:100%;text-align:'+(single?'center':'start')+';font-size:'+base+'px;line-height:1.38">'+body+'</article>'});
      }
    }
    return result;
  });
}

// Evaluate the actual ink, not the proposed class or a template name.
export function focusLoss(intent:SlideIntent,area:HTMLElement){
  const shared=intent.readingGroups?.find(group=>group.sharedClosing);
  if(shared){
    const text=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/\s+/gu,"").trim();
    const nodes=Array.from(area.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6,p"))
      .filter(el=>el.getBoundingClientRect().width&&!el.closest("figure,blockquote,li,td"));
    const hits=nodes.filter(el=>text(el.textContent??"")===text(shared.words.at(-1)!));
    if(hits.length!==1)return 2;
    const closing=hits[0],box=closing.getBoundingClientRect();
    const preceding=new Set(shared.words.slice(0,-1).map(text));
    const peers=nodes.filter(el=>el!==closing&&preceding.has(text(el.textContent??"")));
    const size=(el:HTMLElement)=>parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).fontSize);
    return Number(peers.some(el=>el.getBoundingClientRect().bottom>box.top+1))+
      Number(peers.some(el=>el.tagName==="P"&&size(el)>=size(closing)));
  }
  if(intent.status!=="resolved"||intent.hierarchy||intent.primary.length!==1||
     !["claim","decision","question","definition"].includes(intent.purpose))return 0;
  const nodes=Array.from(area.querySelectorAll<HTMLElement>("p")).filter(n=>!n.closest("figure,blockquote,li,td")&&n.getBoundingClientRect().width);
  if(nodes.length<2)return 0;
  const norm=(s:string)=>s.normalize("NFKC").replace(/\s+/gu," ").trim();
  const hits=nodes.filter(n=>norm(n.textContent||"").startsWith(norm(intent.primary[0])));
  if(hits.length!==1||!isolatedLine(norm(hits[0].textContent??"")))return 0;
  const size=(n:HTMLElement)=>parseFloat(n.ownerDocument.defaultView!.getComputedStyle(n).fontSize);
  const point=size(hits[0]),others=nodes.filter(n=>n!==hits[0]).map(size);
  return point>Math.max(...others)*1.08?0:1;
}
