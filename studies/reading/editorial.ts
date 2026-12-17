import type {DocumentGroup,Projection} from "../document/ownership";
import type {Choice} from "../document/planner";
import type {SlideIntent} from "./slide-intent";
import {ask,conclusion,plain,symmetry,withdrawnGoals} from "./task-tree";

// Permission is a property of the original occurrence. A parser's flattened
// paragraph, an automatic suggestion, or a sibling heading cannot grant it.
export function structured(g:DocumentGroup,p:Projection){
  if(!p.license?.ok||p.item!==undefined||p.first<0||p.last<p.first||p.last>=g.blocks.length)return false;
  const run=g.blocks.slice(p.first,p.last+1),b=run.at(-1);
  if(!b||run.some(part=>part.restricted||part.superseded||part.media?.length||part.clips?.length))return false;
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
  const primary=new Set<number>(),marked=new Set<number>();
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
    if(b.kind==="flow"&&/^<p[^>]*>\s*<(strong|em)\b[^>]*>[^<>]+<\/\1>\s*<\/p>$/iu.test(b.html))marked.add(i);
    if(withdrawn.has(i))continue;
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
  return {primary,marked,turns,joins,spans,headings,series};
}

type Scope=ReturnType<typeof editorialScope>;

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
      const focus=goals.length?goals:accents.length?accents:asked;
      if(focus.length!==1||!closed||ids.some(i=>scope.spans[i]?.role==="heading")||
          (ids.length===1&&!single))continue;
      const target=focus[0];
      if(!/^<p\b/i.test(parts[target]!))continue;
      // A subordinate slice must not become a new message by losing its peers.
      if(!whole&&scope.joins.has(target)&&!ids.includes(target-1))continue;
      for(const scale of single?[5.2,3.4,2.15]:[2.14,1.48]){
        const body=ids.map(i=>{
          const raw=parts[i]!;
          if(i===target)return raw.replace(/^<p\b/i,'<p class="asu-focus" style="font-size:'+Math.round(base*scale)+'px;line-height:1.21;font-weight:780;color:var(--key);word-break:keep-all;text-wrap:balance;margin-block:.36em"');
          return raw.replace(/^<p\b/i,'<p style="font-size:'+Math.round(base*(scale>2?1.34:1))+'px;line-height:1.4;margin-block:.22em"');
        }).join("");
        const shape=single?"editorial-turn":"editorial-proof";
        result.push({start,end,shape,cost:0,benefit:Math.min(138,100+Math.round(scale*(single?7:17))),
          html:'<article class="asu-editorial" style="max-width:100%;text-align:'+(single?'center':'start')+';font-size:'+base+'px;line-height:1.38">'+body+'</article>'});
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
  if(hits.length!==1)return 0;
  const size=(n:HTMLElement)=>parseFloat(n.ownerDocument.defaultView!.getComputedStyle(n).fontSize);
  const point=size(hits[0]),others=nodes.filter(n=>n!==hits[0]).map(size);
  return point>Math.max(...others)*1.08?0:1;
}
