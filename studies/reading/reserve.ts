import type { Choice } from "../document/planner";

type Part = { i: number; owner: number; kind: string; weight: number };
export type Window = { end: number; cuts: number[] };
const width = 8;

// Price sustained full-measure body copy on the painted page. A single
// statement, narrow columns, figures and authored emphasis are not a wall
// of prose. Cap the charge below one transition so it cannot force a cut.
export function proseCost(area:HTMLElement){
  const blocks=Array.from(area.children).filter((el):el is HTMLParagraphElement=>
    el.tagName==="P"&&!el.querySelector("img,svg,video,strong,mark,em"));
  if(blocks.length<2)return 0;
  const width=area.getBoundingClientRect().width;
  let count=0,lines=0;
  for(const block of blocks){
    const r=block.getBoundingClientRect();
    if(r.width<width*.78||!r.height)continue;
    const style=getComputedStyle(block),line=parseFloat(style.lineHeight)||1.45*parseFloat(style.fontSize);
    if(!line)continue;
    count++;lines+=Math.max(1,Math.round(r.height/line));
  }
  return count<2?0:Math.min(116,Math.max(0,lines-5)*9);
}

// Keep the normal prefix proposals. Beyond them only consider a whole
// eligible run, bounded by two ordinary windows and two columns of mass.
// Missing pieces include reserved claims, locked edits and native renderers.
export function reserveWindow(items: (Part | undefined)[], start: number, captions: Set<number>): Window | undefined {
  const first = items[start];
  if (!first || captions.has(start)) return;
  const mass = [0], cuts: number[] = [];
  let end = start;
  while (end < items.length) {
    const part = items[end];
    if (!part || part.owner !== first.owner) break;
    if (part.i !== end || (end > start && part.kind === "heading")) return;
    const count = end - start, weight = mass[count] + part.weight;
    if (count >= 2 * width || weight > 2 * 42) return;
    mass.push(weight);
    end++;
  }
  const total = mass.at(-1)!;
  if (end - start <= width || captions.has(end) || items[end - 1]?.kind === "heading") return;
  for (let i = start + 2; i <= start + width && i <= end - 2; i++) {
    if (!captions.has(i) && items[i - 1]?.kind !== "heading") cuts.push(i);
  }
  const imbalance = (i: number) => Math.abs(total - 2 * mass[i - start]);
  cuts.sort((a, b) => imbalance(a) - imbalance(b) || a - b);
  return { end, cuts };
}

// Score no new facts here. Both halves must already be admissible at
// their own source positions. Only measured, accepted probes can win.
export function reserveProbes(bounded: (Choice & { scope52?: Window })[], rows: Choice[][]) {
  const whole = bounded.find(e => e.scope52?.end === e.end);
  if (!whole?.scope52) return [];
  const picks = [whole];
  const viable = whole.scope52.cuts.filter(i => rows[i].some(e => e.end === whole.end));
  const split = viable.map(i => bounded.find(e => e.end === i)).find(e => !!e);
  if (split) picks.push(split);
  const alternate = bounded.find(e => e.scope52 === whole.scope52 && e.shape !== whole.shape);
  if (alternate) picks.push(alternate);
  // Also keep a longer, less even prefix if a heavy object resists
  // the balanced cut. A one- or two-block residue would defeat this test.
  const longer = bounded.find(e => viable.includes(e.end) && e.end > (split?.end ?? 0) && whole.end - e.end >= 3);
  if (longer) picks.push(longer);
  // Keep the shortest previously eligible source for each approved
  // drawing before admitting further whole-run sizes and shape variants.
  // The same prepared object identifies an occurrence within this graph.
  const shortest = new Map<NonNullable<Choice["figure"]>, Choice>();
  for (const e of bounded) {
    if (e.scope52) continue;
    for (const witness of e.claims ?? (e.figure ? [e.figure] : [])) {
      const prior = shortest.get(witness);
      if (!prior || prior.end > e.end) shortest.set(witness, e);
    }
  }
  return [...shortest.values(), ...picks];
}

// A raw leading paragraph/heading can be consumed by a following licensed
// page. Submit this as one new interval, with a fresh intent and proof;
// treating its prefix as another page would charge an invented break.
export function prefixSurfaces(rows:Choice[][],parts:readonly (string|undefined)[],fences:ReadonlySet<number>){
  return rows.map((row,start)=>{
    if(!parts[start]||row.some(c=>c.figure||c.claims?.length))return [];
    const extra:Choice[]=[];
    let prefix="";
    for(let at=start;at<Math.min(start+width,rows.length-1);at++){
      const part=parts[at];
      if(!part||fences.has(at+1))break;
      prefix+=part;
      const next=rows[at+1].filter(c=>c.figure||c.claims?.length);
      if(!next.length)continue;
      for(const c of next){
        const claims=c.claims??(c.figure?[c.figure]:[]);
        if(!claims.length||claims.some(f=>!f.license?.ok)||c.start!==at+1||!c.html)continue;
        if(c.shape==="s52-matrix"||c.shape==="measured-table")continue;
        extra.push({...c,start,html:prefix+c.html,intent:undefined,pageEnds:[c.end]});
      }
      break;
    }
    return extra;
  });
}

// Source HTML is already escaped by the parser. A missing part is a lease,
// non-flow block or editor boundary owned by the full native paginator.
// The candidate is an exact contiguous slice. Its caller performs the same
// geometry and visible checks as for every authored surface, then stages
// exactly the markup that passed. Long runs are represented by adjacent
// measured prefixes, never by one hypothetical page per skipped paragraph.
export function nativeSurfaces(parts:readonly (string|undefined)[],fences:ReadonlySet<number>,
  obligations:readonly import("./spread").SourceDuty[]):Choice[][]{
  const wanted=new Map<number,Set<number>>();
  for(const o of obligations){
    const list=wanted.get(o.start)??new Set<number>();
    list.add(o.end);wanted.set(o.start,list);
  }
  return parts.map((first,start)=>{
    if(!first)return [];
    const ends:number[]=[];
    for(let at=start;at<parts.length&&at<start+2*width;at++){
      const body=parts[at];
      if(!body||at>start&&fences.has(at))break;
      if(!/^<h[1-6]\b/i.test(body))ends.push(at+1);
    }
    if(!ends.length)return [];
    const whole=ends.at(-1)!;
    const requested=ends.filter(end=>wanted.get(start)?.has(end)).reverse();
    // A maximal remainder and a smaller fallback can attain different
    // boundaries. Later starts also get an independent, bounded chance.
    const half=ends[Math.floor((ends.length-1)/2)];
    return [...new Set([...requested,whole,half])].slice(0,3).map(end=>({
      start,end,shape:"native-source",html:parts.slice(start,end).join(""),
      benefit:0,cost:38,pageEnds:[end]
    }));
  });
}

// A native interval incurs one page transition, independent of how many
// source blocks the paginator consumes. The existing 215/112/0 opportunity
// prices are separate. Estimate only the gap to the 139-point page baseline
// plus the allocator's dense void allowance for a short run. Each appended
// block replaces the previous estimate, so even a long run pays just once.
export function nativeDelta(length: number) {
  const estimate = (n: number) => n === 0 ? 0 :
    139 - 112 + Math.round(145 * .53 * Math.max(0, 3 - n) / 2);
  return length ? estimate(length) - estimate(length - 1) : 0;
}
