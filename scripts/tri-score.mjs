import {createHash} from "node:crypto";
export const hash=v=>createHash("sha256").update(typeof v==="string"||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest("hex");
export const arms=["A","B","C","D"];
export const themes=["signature","hallym","spectrum","bloom","mono","oxide"];
export const cross=themes.flatMap(theme=>["light","dark"].flatMap(tone=>["adaptive","dense","sparse"].flatMap(density=>
  arms.flatMap(meaning=>arms.map(layout=>({meaning,layout,theme,tone,density}))))));
export const keyOf=({meaning,layout,theme,tone,density})=>[meaning+layout,theme,tone,density].join("-");
export const reviewKey=({source,anchors,evidence,before,after,pixels})=>hash([source,anchors,evidence,before,after,pixels]);
const key=f=>JSON.stringify([f.id,f.kind,f.span,f.subject??null,f.field??null,f.labels,f.values??[],f.conditions??[]]);
export function score(units,observed){
  const wanted=units.filter(s=>s.status==="positive").flatMap(u=>u.expected.map(e=>key({...e,id:u.id})));
  const gold=new Set(wanted);
  if(gold.size!==wanted.length)throw Error("Duplicate expected fact");
  const negative=units.filter(u=>u.status==="negative");
  const intersects=(f,u)=>u.id===f.id&&f.span[0]<u.end&&f.span[1]>u.start;
  let tp=0,fp=0,counter=0,unscored=0;
  for(const f of observed){
    const violation=negative.some(u=>intersects(f,u));
    if(violation)counter++;
    if(!violation&&f.proven!==false&&gold.delete(key(f)))tp++;
    else if(violation||units.some(u=>u.status!=="unknown"&&intersects(f,u)))fp++;
    else unscored++;
  }
  const precision=tp/Math.max(tp+fp,1),recall=tp/Math.max(wanted.length,1);
  const f1=2*tp/Math.max(1,wanted.length+tp+fp);
  return {tp,fp,fn:gold.size,want:wanted.length,negative:negative.length,counter,unscored,
    precision,recall,f1,pass:!unscored&&!counter&&precision>=.98&&recall>=.85};
}

// This is transferred into the browser with no dependencies. Report
// incomplete proof as a miss, never delete it from the precision denominator.
export function observeDocument(groups,raw){
  const facts=[],candidates=[],nodes=[];
  const pair=s=>s&&[s.start,s.end];
  for(const [group,g] of groups.entries())for(const b of g.blocks){
    if(!b.node)continue;
    const sem=b.semantics,origin=b.node.source.start;
    nodes.push([group,b.node.id,origin,b.node.source.end]);
    if(!sem)continue;
    for(const r of sem.triangulation??[])
      candidates.push({kind:r.kind,status:r.status,range:pair(r.range),labels:r.labels.map(pair),values:r.values.map(pair),origins:r.origins,readers:r.readers,reason:r.reason});
    for(const f of sem.relations){
      if(f.status!=="confirmed")continue;
      const p=f.proof;
      const match=(spans,texts)=>spans.length===texts.length&&spans.every((s,i)=>raw.slice(s.start,s.end)===texts[i]);
      const subject=f.kind==="hierarchy"?f.labels[0]:f.subject;
      const labels=f.kind==="hierarchy"?f.labels.slice(1):f.labels;
      const proven=!!p&&match(p.labels,labels)&&match(p.values,f.observations??[])&&
        (!subject||(!!p.subject&&raw.slice(p.subject.start,p.subject.end)===subject))&&
        (!f.measure||(!!p.field&&raw.slice(p.field.start,p.field.end)===f.measure))&&
        match(p.conditions??[],f.conditions??[]);
      facts.push({kind:f.kind,span:pair(p?.span)??[origin+f.start,origin+f.end],
        labels:p?.labels.map(pair)??[],values:p?.values.map(pair)??[],subject:pair(p?.subject),
        field:pair(p?.field),conditions:p?.conditions?.map(pair)??[],proven});
    }
  }
  return {facts,candidates,nodes};
}

export function geometry(area,raster=true) {
  const doc=area.ownerDocument;
  const box = area.getBoundingClientRect();
  const tracks = [...area.querySelectorAll(".v4-board>*,.v4-source>.v4-cell,.v4-story>*,.v4-poster>p,.prose.columns>*")].filter(e=>e.getClientRects().length);
  const bounds = [...area.querySelectorAll("h1,h2,h3,p,li,th,td,figure,.v4-cell,pre,img")].filter(e=>e.getClientRects().length);
  const floor = selector => Math.min(...[...area.querySelectorAll(selector)].filter(e=>e.getClientRects().length).map(el =>
    parseFloat(doc.defaultView.getComputedStyle(el).fontSize)));
  const overflow = bounds.some(el => {
    const r = el.getBoundingClientRect();
    const outside=x=>x.left<box.left-1||x.right>box.right+1||x.bottom>box.bottom+1||x.top<box.top-1;
    if(outside(r))return true;
    const x=el.clientWidth>0&&el.scrollWidth>el.clientWidth+1;
    const y=el.clientHeight>0&&el.scrollHeight>el.clientHeight+2;
    if(!x&&!y)return false;
    const style=doc.defaultView.getComputedStyle(el);
    if(x&&style.overflowX!=="visible"||y&&style.overflowY!=="visible")return true;
    // A font's ascender can extend outside the H1 line box without a
    // single clipped pixel. Test actual ink against the usable rectangle.
    const content=doc.createRange();content.selectNodeContents(el);
    return Array.from(content.getClientRects()).some(outside);
  });
  const rects = tracks.map(el => el.getBoundingClientRect());
  const overlap = rects.some((a, i) => rects.slice(i + 1).some((b,k) => tracks[i].parentElement===tracks[i+k+1].parentElement &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1));
  const base = { overflow, overlap, body: floor("p:not(figure *,td *,th *,figcaption *),li:not(td *,th *)"), evidence: floor("th,td"),
    shape: rects.map(r => Math.round(6 * r.width / box.width)).join("-") };
  if (!raster) return base;
  const w = 640, h = 360, map = new Uint8Array(w * h);
  const walker = doc.createTreeWalker(area, NodeFilter.SHOW_TEXT), range = doc.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      const x = Math.max(0, Math.round((r.left - box.left) / box.width * w));
      const z = Math.min(w, Math.round((r.right - box.left) / box.width * w));
      const y = Math.max(0, Math.round((r.top - box.top) / box.height * h));
      const u = Math.min(h, Math.round((r.bottom - box.top) / box.height * h));
      for (let j = y; j < u; j++) map.fill(1, w * j + x, w * j + z);
    }
  }
  let total = 0;
  for (let x = 0; x < w; x++) {
    let span = 0, peak = 0;
    for (let y = 0; y < h; y++) {
      span = map[y * w + x] ? 0 : span + 1;
      peak = Math.max(peak, span);
    }
    total += peak;
  }
  return { ...base, blank: total / map.length, ink: map.reduce((a,b) => a+b, 0) / map.length };
}
