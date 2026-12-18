// P-066. One immutable sample, numeric observations in RAM, aggregate output only.
// node scripts/source-screen-audit.mjs --self-test | --synthetic | --vault [--wait-for-candidate PATH]
import assert from "node:assert/strict";
import { isAbsolute, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { compile, launch, observe } from "./private-observe.mjs";
import { verify } from "./acceptance-private.mjs";
import { localLibrary } from "./private-sampling.mjs";

function selfTest() {
  const row = (start, role, page, size = 28, weight = 400) => ({
    start, end: start + 8, group: 0, role, pages: [page], seen: true,
    size, weight, x: 40, y: start * 8, w: 800, h: 42, long: false,
  });
  const a = [row(0, "claim", 1, 45, 750), row(10, "evidence", 1), row(20, "body", 2)];
  const b = [row(0, "claim", 4), row(10, "evidence", 5), row(20, "body", 6)];
  const doc = rows => ({rows, patterns: Array(8).fill("stack"), tracks: []});
  const compare = (l, r) => {const d = delta(); pair(doc(l), doc(r), d); return d};
  const split = compare(a, b);
  assert.equal(split.windows.oneToMany, 1);
  assert.equal(split.windows.oneToOne, 1);
  assert.equal(split.links.claimProof.separated, 1);
  assert.equal(compare(b, a).links.claimProof.joined, 1);
  assert.equal(compare(b, a).windows.manyToOne, 1);
  assert.equal(compare(a, [{...b[0]}, {...b[1], pages: [6]}, b[2]]).windows.manyToMany, 1);
  assert.equal(compare(a, [{...a[0], size: 28, weight: 400}, ...a.slice(1)]).emphasis.lost, 1);
  const gap = compare(a, [a[0], {...a[1], seen: false}, a[2]]);
  assert.equal(gap.windows.unverified, 1);
  assert.equal(gap.coverage.noLongerConfirmed, 1);
  assert.equal(gap.links.claimProof.separated, 0);
  assert.equal(compare(a, b.slice(1)).coverage.onlyBefore, 1);
  assert.equal(compare(a, a).windows.oneToOne, 2);
  assert.equal(compare([row(0,"intro",1), row(10,"list",2)], [row(0,"intro",5), row(10,"list",5)]).links.leadList.joined, 1);
  assert.equal(compare([a[0]], [{...a[0],pages:[1,2]}]).windows.oneToMany, 1);
  assert.equal(compare([a[0]], [{...a[0],end:10}]).windows.oneToOne, 0);
  assert.deepEqual(trackState([[1,0,[8,240]],[2,0,[8,242]],[3,0,[8,300]],[4,1,[8,300]]]), [1,1,1]);
  assert.equal(typeof instrument(), "function");
}

if (process.argv[2] === "--self-test") {
  selfTest();
  console.log(JSON.stringify({selfTest:true}));
}

// A column change is significant beyond 0.3% of the safe area. A new panel
// or a non-adjacent occurrence is not a repeated view of the same columns.
function trackState(tracks) {
  const counts = [0, 0, 0];
  for (let i=1; i<tracks.length; i++) {
    const [page,panel,x] = tracks[i], [prior,id,y] = tracks[i-1];
    if (prior+1 !== page || panel !== id || !x.length || x.length !== y.length) counts[2]++;
    else counts[Number(x.some((v,j) => Math.abs(v-y[j]) > 3))]++;
  }
  return counts;
}

function delta() {
  const link = () => ({together:0, apart:0, joined:0, separated:0, unverified:0});
  return {
    paired:0,
    coverage:{both:0, onlyBefore:0, onlyAfter:0, newlyConfirmed:0, noLongerConfirmed:0, neitherConfirmed:0},
    windows:{oneToOne:0, oneToMany:0, manyToOne:0, manyToMany:0, unverified:0},
    links:{claimProof:link(), condition:link(), questionAnswer:link(), leadList:link(), leadTable:link()},
    emphasis:{gained:0, lost:0, maintained:0, neither:0},
    longBold:{introduced:0, removed:0}, wholeParagraph:{split:0, reunited:0},
    visuals:{introduced:0, removed:0, retained:0},
    patterns:{}, witnesses:{},
  };
}
function add(hist, key) {hist[key] = (hist[key]??0) + 1}
function key(row) {return row.start + "-" + row.end}
function index(rows) {
  const mapped = new Map();
  for (const row of rows) {
    const at = key(row);
    if (mapped.has(at)) mapped.set(at, {...mapped.get(at),seen:false});
    else mapped.set(at, row);
  }
  return mapped;
}
function linked(left, right) {
  if (left.group !== right.group) return;
  const a = left.role, b = right.role;
  if (["intro","question","body","claim"].includes(a) && b === "list") return "leadList";
  if (["intro","question","body","claim","evidence"].includes(a) && b === "table") return "leadTable";
  if ((a === "claim" && b === "evidence") || (a === "evidence" && b === "claim")) return "claimProof";
  if (["claim","evidence","table"].includes(a) && b === "condition") return "condition";
  if (a === "question" && ["claim","evidence","body"].includes(b)) return "questionAnswer";
}
function sameScreen(a, b) {return a.pages.some(p => b.pages.includes(p))}
function stronger(a, b) {
  return a.size > 0 && b.size > 0 && (a.size >= b.size * 1.15 ||
    (a.size >= b.size * .95 && a.weight >= b.weight + 150));
}
function bold(row) {return row.long && row.weight>=700 && row.h>=3.6*row.size}
function edges(rows) {
  const result = [];
  for (let i=1; i<rows.length; i++) {
    const a = rows[i-1], b = rows[i], kind = linked(a,b);
    if (kind) result.push({a,b,kind});
  }
  return result;
}
function pair(before, after, d) {
  d.paired++;
  const left = index(before.rows), right = index(after.rows);
  const ids = new Set([...left.keys(), ...right.keys()]);
  // A source window closes only when every intersecting screen on both
  // sides is fully included. Never zip screen numbers across editions.
  const owner = new Map([...ids].map(k=>[k,k]));
  function find(k) {
    while (owner.get(k) !== k) {owner.set(k, owner.get(owner.get(k))); k=owner.get(k)}
    return k;
  }
  for (const rows of [before.rows, after.rows]) {
    const first = new Map();
    for (const row of rows) for (const p of row.pages) {
      const id = key(row);
      if (first.has(p)) owner.set(find(id),find(first.get(p)));
      else first.set(p,id);
    }
  }
  const groups = new Map();
  for (const id of ids) {
    const x=left.get(id), y=right.get(id);
    const field = !x ? "onlyAfter" : !y ? "onlyBefore" :
      x.seen ? y.seen ? "both" : "noLongerConfirmed" : y.seen ? "newlyConfirmed" : "neitherConfirmed";
    d.coverage[field]++;
    if (field==="both" && x.long && y.long) {
      if (bold(x)!==bold(y)) d.longBold[bold(y)?"introduced":"removed"]++;
      if ((x.pages.length===1)!==(y.pages.length===1)) d.wholeParagraph[x.pages.length===1?"split":"reunited"]++;
    }
    const root=find(id);
    if (!groups.has(root)) groups.set(root, {a:new Set(),b:new Set(),valid:true,roles:new Set()});
    const group=groups.get(root);
    group.valid &&= field==="both";
    for (const p of x?.pages??[]) group.a.add(p);
    for (const p of y?.pages??[]) group.b.add(p);
    group.roles.add((x??y).role);
  }
  const path = (v,pages) => [...pages].sort((a,b)=>a-b).map(p=>v.patterns[p-1]);
  for (const g of groups.values()) {
    if (!g.valid || !g.a.size || !g.b.size) {d.windows.unverified++;continue}
    const label = g.a.size===1 ? g.b.size===1 ? "oneToOne" : "oneToMany" : g.b.size===1 ? "manyToOne":"manyToMany";
    d.windows[label]++;
    const a=path(before,g.a), b=path(after,g.b);
    const has = p => p.some(t=>["graphic","tableGraphic","relationStack","relationColumns"].includes(t));
    const visual = has(a) ? has(b) ? "retained" : "removed" : has(b) ? "introduced" : "";
    if (visual) d.visuals[visual]++;
    const shape = p => p.length===1 ? p[0] : p[0]+".."+p.at(-1);
    const transition=shape(a)+" > "+shape(b);
    if (shape(a)!==shape(b)) add(d.patterns, transition);
    if (visual && visual!=="retained") {
      const role = ["table","list","claim","evidence","body"].find(r=>g.roles.has(r))??"other";
      add(d.witnesses, [visual,role,label,transition].join(" / "));
    }
  }
  for (const {a,b,kind} of edges(before.rows)) {
    const c=right.get(key(a)), e=right.get(key(b)), t=d.links[kind];
    if (![a,b,c,e].every(r=>r?.seen) || linked(c,e)!==kind) {t.unverified++;continue}
    const was=sameScreen(a,b), now=sameScreen(c,e);
    t[was ? now ? "together":"separated" : now ? "joined":"apart"]++;
    if (was!==now) add(d.witnesses,kind+(now?" / joined":" / separated"));
    if (!was || !now || !["claimProof","condition","questionAnswer"].includes(kind) ||
        ![a,b,c,e].every(r=>r.pages.length===1 && r.size>0)) continue;
    const reverse = kind==="claimProof" && a.role==="evidence";
    const old=reverse?stronger(b,a):stronger(a,b), next=reverse?stronger(e,c):stronger(c,e);
    d.emphasis[old ? next ? "maintained":"lost" : next ? "gained":"neither"]++;
  }
}

// This function runs inside the offline observer. Drop all text and source
// identifiers before returning. Offsets and page ordinals live in RAM only.
function project({frames,groups,tables,clean,plain,title,settings}) {
  const norm = x => clean(x).normalize("NFC");
  const bySource = new Map(), rows = [], patterns = [];
  const stamp = (group,span) => [group,span.start,span.end].join("/");
  for (const f of frames) {
    for (const s of f.spans) {
      const id=stamp(f.group,s);
      if (!bySource.has(id)) bySource.set(id,[]);
      bySource.get(id).push(f);
    }
    let at=0;
    f.paint = f.runs.map(r=>{
      r.start=at; at+=r.text.length; r.end=at;
      return r.text;
    }).join("");
    f.used=[];
    const blocks = [...new Set(f.runs.map(r=>r.box))].map(el=>el.getBoundingClientRect());
    const columns = blocks.some((x,i)=>blocks.slice(i+1).some(y=>
      Math.abs(x.top-y.top)<35 && Math.max(x.left,y.left)-Math.min(x.right,y.right)>8));
    const table=f.tables.some(t=>t.visible), media=f.images.some(t=>t.ok);
    const sizes=f.runs.map(r=>r.size);
    const focus=sizes.length>1 && Math.max(...sizes) >= Math.min(...sizes)*1.3;
    patterns.push(table ? f.graphic ? "tableGraphic":"table" : f.graphic ? "graphic" : media ? "image" :
      f.relation ? columns?"relationColumns":"relationStack" :
      f.code.length ? "code" : f.items.length ? columns?"itemColumns":"list" :
      columns ? "columns" : blocks.length===1 ? "single" : focus?"hierarchy":"stack");
  }
  const roleOf=(b,text)=>{
    if (b.kind!=="flow") return b.kind==="code" ? "code" : b.kind==="list" ? "list":"table";
    if (/^<h[1-6]\b/iu.test(b.html)) return "heading";
    if (!text && b.media?.length) return "image";
    if (/<blockquote\b/iu.test(b.html)) return "quote";
    if (/[?？]$/u.test(text)) return "question";
    if (/^(?:단[,，:\s]|조건|예외|다만|적용 범위|only if\b|unless\b|except\b|provided that\b)/iu.test(text)) return "condition";
    if (/^(?:결론|결국|따라서|결정|권고|요컨대|제안|핵심은|그러므로|in conclusion\b|we (?:must|should|recommend)\b|therefore\b|decision\b|conclusion\b)/iu.test(text)) return "claim";
    if (/^(?:근거|이유|왜냐하면|예컨대|예를 들|because\b|evidence\b|for example\b)|\d[\d.,]*\s*(?:%|명|건|원|점|개|회|시간|분|days?\b|hours?\b|people\b|units?\b)/iu.test(text)) return "evidence";
    return /[:：]$/u.test(text) ? "intro":"body";
  };
  function addRow(group,s,role,text,block) {
    const selected = bySource.get(stamp(group,s))??[];
    const pages = selected.map(f=>f.page);
    const target=norm(text);
    const r={start:s.start,end:s.end,group,role,pages,seen:false,weight:0,size:0,x:0,y:0,w:0,h:0,
      long:role==="body" && target.length>=70,tracks:[]};
    rows.push(r);
    if (!pages.length) return;
    if (role==="table") {
      const table=tables.find(t=>t.group===group && t.sourceId===block.node.id);
      if (!table) return;
      const keys=new Set(), actual=[];
      for (const f of selected) for (const part of f.tables) {
        if (!part.visible || !(table.rows.length ?
            part.keys.some(k=>k?.startsWith(table.key+"-")) : !part.keys.length && part.sourceIds?.includes(table.sourceId))) continue;
        for (const k of part.keys) keys.add(k);
        actual.push(f.page);
        r.tracks.push([f.page,part.panel,part.cols??[]]);
      }
      r.seen=actual.length>0 && table.rows.every((_,i)=>keys.has(table.key+"-"+i));
      if (r.seen) r.pages=[...new Set(actual)];
      return;
    }
    if (role==="image") {
      const live=selected.filter(f=>f.images.some(im=>im.ok));
      r.seen=!!live.length;
      if (r.seen) r.pages=live.map(f=>f.page);
      return;
    }
    if (!target) return;
    // Restrict matching to the exact source span. Consume each painted
    // occurrence once, including identical paragraphs in the same window.
    const body=selected.map(f=>f.paint).join("");
    let pos=body.indexOf(target);
    while (pos>=0) {
      let off=0;
      const chunks=[];
      for (const f of selected) {
        const lo=Math.max(0,pos-off), hi=Math.min(f.paint.length,pos+target.length-off);
        if (hi>lo) chunks.push({f,lo,hi});
        off+=f.paint.length;
      }
      if (chunks.some(({f,lo,hi})=>f.used.some(([a,b])=>a<hi&&b>lo))) {
        pos=body.indexOf(target,pos+1);
        continue;
      }
      let size=0,weight=0,count=0;
      let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
      for (const {f,lo,hi} of chunks) {
        f.used.push([lo,hi]);
        for (const t of f.runs) {
          const n=Math.min(t.end,hi)-Math.max(t.start,lo);
          if (n<=0) continue;
          size+=t.size*n; weight+=t.weight*n; count+=n;
          if (f!==chunks[0].f) continue;
          x=Math.min(x,t.x);y=Math.min(y,t.y);
          right=Math.max(right,t.right);bottom=Math.max(bottom,t.bottom);
        }
      }
      if (count===target.length) Object.assign(r,{seen:true,pages:chunks.map(c=>c.f.page),
        size:Math.round(size/count),weight:Math.round(weight/count),x,y,w:right-x,h:bottom-y});
      break;
    }
  }
  for (const [i,g] of groups.entries()) {
    if (g.headingSource) addRow(i,g.headingSource,"heading",plain(g.heading));
    for (const b of g.blocks) {
      if (!b.node) continue;
      const text=b.kind==="flow"?plain(b.html):b.kind==="list"?b.items.map(plain).join(""):b.kind==="code"?b.text:"";
      addRow(i,b.node.source,roleOf(b,text.trim()),text,b);
    }
  }
  const first=frames[0].paint;
  return {rows,patterns,base:settings.baseFontSize,
    fileCover:Number(!!title && first===norm(title) && !frames[0].spans.length),
    authoredCover:Number(!!groups[0]?.headingSource && !!groups[0].heading &&
      first===norm(plain(groups[0].heading)))};
}

function instrument() {
  // The observer owns the inert sheet, storage guards and geometry walk.
  // Inject only local, static observer code. Markdown is a separate argument.
  let code=observe.toString();
  function insert(marker, replacement) {
    if (code.split(marker).length!==2) throw Error("observer contract");
    code=code.replace(marker, ()=>replacement);
  }
  insert("const options = { editable: true, sourcePath: file };",
    'const title = file.split("/").at(-1).replace(/\\.md$/i,""); const options = { editable:true, sourcePath:file, title, titleOrigin:"file" };');
  insert("const groups = await parseNote(md, vault, settings, undefined, file);",
    'const groups = await parseNote(md, vault, settings, title, file, "file");');
  insert("const frame = {", `const parts=[...area.querySelectorAll(".asu-prose-view [data-prose-part],.asu-relation [role=listitem]")]
    .filter(el=>visible(el,4) && el.textContent.trim()).map(el=>el.getBoundingClientRect());
    const frame = {runs:[],
      relation:parts.length>1 && parts.some((a,i)=>parts.slice(i+1).some(b=>
        a.right<=b.left+1 || b.right<=a.left+1 || a.bottom<=b.top+1 || b.bottom<=a.top+1)),
      graphic:[...area.querySelectorAll("svg,canvas")].some(el=>visible(el,60) && !el.closest("math,.katex")) ||
        [...area.querySelectorAll("figure .track i,figure.chart .bar,figure.chart [data-vr],figure.viz .track")]
          .some(el=>visible(el,1) && visible(el.closest("figure"),40)),`);
  insert('const cell = el.closest("th,td");', 'const cell = el.closest("th,td");' +
    'if(!cell && !el.closest("[data-list-ordinal]") && rects.every(r=>within(el,r))){'+
    'const style=win.getComputedStyle(el);const block=el.closest("p,h1,h2,h3,h4,h5,h6,li,pre,blockquote,[role=listitem]")||el;'+
    'const text=clean(leaf.textContent).normalize("NFC");'+
    'if(text && style.color!=="rgba(0, 0, 0, 0)")frame.runs.push({text,box:block,size:parseFloat(style.fontSize),weight:Number(style.fontWeight),'+
    'x:Math.round(Math.min(...rects.map(r=>r.left))-bounds.left),y:Math.round(Math.min(...rects.map(r=>r.top))-bounds.top),'+
    'right:Math.round(Math.max(...rects.map(r=>r.right))-bounds.left),bottom:Math.round(Math.max(...rects.map(r=>r.bottom))-bounds.top)}); }');
  insert("visible: isVisible,", 'visible:isVisible,cols:[...t.querySelectorAll("thead th")].map(c=>Math.round((c.getBoundingClientRect().left-bounds.left)*1000/bounds.width)),');
  insert("decks: 1,", "decks:1,audit:("+project.toString()+")({frames,groups,tables,clean,plain,title,settings}),");
  return Function("return ("+code+")")();
}

function report(samples) {
  const total = {painted:0,unverified:0,fileCover:0,authoredCover:0,longBody:0,longBold:0,
    splitLong:0, stackedLong:0, columnLong:0, tableStable:0, tableShift:0, tableUnknown:0,
    sameShape:0,changedShape:0,tableContinuations:0,contentRepeats:0,
    sizeSum:0,weightSum:0,measured:0,patterns:{},pairings:{},unverifiedByRole:{}};
  for (const {rows,patterns,fileCover,authoredCover} of samples) {
    total.fileCover+=fileCover; total.authoredCover+=authoredCover;
    const continuations=new Set(), repeated=new Set(), byPage=new Map();
    for (const row of rows) {
      if (!row.seen) {total.unverified++;add(total.unverifiedByRole,row.role);continue}
      total.painted++;
      if (row.size && row.role!=="heading" && row.role!=="code") {
        total.sizeSum+=row.size;total.weightSum+=row.weight;total.measured++;
      }
      if (row.long) {
        total.longBody++;
        if (row.pages.length>1) total.splitLong++;
        if (bold(row)) total.longBold++;
        if (row.pages.length===1) {
          const p=row.pages[0], group=byPage.get(p)??[];
          group.push(row);byPage.set(p,group);
        }
      }
      for (let j=1;j<row.pages.length;j++) if (row.pages[j]===row.pages[j-1]+1) {
        (row.role==="table"?continuations:repeated).add(row.pages[j]);
      }
      if (row.role==="table") {
        const [stable,shift,other]=trackState(row.tracks);
        total.tableStable+=stable;total.tableShift+=shift;total.tableUnknown+=other;
      }
    }
    for (const group of byPage.values()) for (let j=1;j<group.length;j++) {
      const a=group[j-1],b=group[j];
      const separate=Math.max(a.x,b.x)>=Math.min(a.x+a.w,b.x+b.w)+8;
      total[separate?"columnLong":"stackedLong"]++;
    }
    for (let i=0;i<patterns.length;i++) {
      add(total.patterns,patterns[i]);
      if (!i) continue;
      if (continuations.has(i+1)) total.tableContinuations++;
      else if (repeated.has(i+1)) total.contentRepeats++;
      else total[patterns[i]===patterns[i-1]?"sameShape":"changedShape"]++;
    }
    for (const {a,b,kind} of edges(rows)) {
      const state=!a.seen||!b.seen?"unknown":sameScreen(a,b)?"together":"apart";
      add(total.pairings,kind+"."+state);
    }
  }
  return total;
}

const emit = value => process.stdout.write(JSON.stringify(value)+"\n");
const losses = "lost unmapped invalid protectedFailures networkRefs blockedStorage tableFailure codeWarnings imageErrors missingImages fallbackGaps overflowPages overlapPages missingFlow missingLists missingNumbers supportErrors budgetOverruns".split(" ");
const densities=["dense","adaptive","sparse"];
const matrix = instrument();
let stage="preflight";
async function openHost(engine) {
  const h=await launch(engine);
  try {
    await h.page.evaluate(()=>Object.assign(window.ASU.defaults,{
      semanticSelection:"combined",layoutEngine:"semantic",externalImages:false,cacheLayouts:false,baseFontSize:28,
    }) && true);
    return h;
  } catch (e) {await h.browser.close();throw e}
}
async function measure(host, input, density) {
  const out=await host.page.evaluate(matrix,{...input,theme:"signature",density});
  if (host.errors.length || host.requests.length || out.networkRefs || out.blockedStorage ||
      out.decks!==1 || out.audit?.base!==28 || out.pages!==out.audit.patterns.length ||
      !losses.every(k=>Number.isSafeInteger(out[k])&&out[k]>=0)) throw Error("incomplete");
  return out;
}
async function prepare(root, version) {
  stage="compile";
  const engine=await compile(resolve(root,"src"),true);
  stage="sentinel";
  await verify(engine);
  const host=await openHost(engine);
  try {
    const marker="DO_NOT_EMIT_PRIVATE_861";
    const input={file:marker+".md",assets:[],md:[
      "## Findings","Therefore we should approve the pilot.","Evidence: the site saved 27 hours.",
      "The next tasks:","- First phase\n- Second phase",
      "| Field | Count |\n| --- | --- |\n| Track | 54 |",
    ].join("\n\n")};
    const out=await measure(host,input,"adaptive");
    const a=out.audit;
    assert(!JSON.stringify(out).includes(marker));
    assert(a.rows.some(r=>r.role==="table"&&r.seen));
    assert(a.rows.some(r=>r.role==="claim"&&r.size>0&&r.seen));
    assert(a.rows.some(r=>r.role==="evidence"&&r.weight>0&&r.seen));
    emit({version,stage,engineSha:engine.bundleSha,stylesSha:engine.stylesSha,offline:true});
  } finally {await host.browser.close()}
  return {version,engine};
}
function common(before,after) {
  const d=delta();
  for (let i=0;i<before.length;i++) pair(before[i],after[i],d);
  for (const k of ["patterns","witnesses"]) {
    d[k]=Object.fromEntries(Object.entries(d[k]).sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])).slice(0,16));
  }
  return d;
}
async function runEdition({version,engine}, library,records, workers,prior,round) {
  stage="render";
  const start=Date.now();
  const sets={};
  let ok=true;
  await Promise.all(densities.map(async density=>{
    const samples=new Array(records.length), incidents=Object.fromEntries(losses.map(k=>[k,0]));
    let done=0;
    async function chunk(shard) {
      let host;
      try {
        for (let i=shard, count=0;i<records.length;i+=workers/3,count++) {
          if (count%32===0) {
            if (host) await host.browser.close();
            host=await openHost(engine);
          }
          let out;
          try {
            out=await measure(host,library.input(records[i]),density);
          } catch(error) {
            // No paths, page contents, error messages or function arguments.
            const trace=String(error?.stack??"");
            const reason=["exceeds its safe area","final bounds check","Target page, context or browser has been closed",
              "Page crashed","incomplete deck","incomplete","TypeError","RangeError","TimeoutError","Unknown category"]
              .find(code=>trace.includes(code))??"other";
            const at=[...trace.matchAll(/:(\d+):(\d+)\)?\s*(?:\n|$)/gu)].map(m=>[+m[1],+m[2]]).slice(0,6);
            emit({stage,version,density,index:i,reason,at});
            throw error;
          }
          samples[i]=out.audit;
          for (const k of losses) incidents[k]+=out[k];
          if (++done%60===0) emit({version,round,density,completed:done,seconds:Math.round((Date.now()-start)/1000)});
        }
      } finally {if (host) await host.browser.close()}
    }
    await Promise.all(Array.from({length:workers/3},(_,i)=>chunk(i)));
    assert.equal(done,480);
    const integrity=Object.values(incidents).every(n=>n===0);
    ok &&= integrity;
    sets[density]=samples;
    emit({version,round,density,engineSha:engine.bundleSha,documents:done,baseFontSize:28,integrity,incidents,
      observations:report(samples)});
    for (const other of prior) {
      const comparison=common(other.sets[density],samples);
      assert.equal(comparison.paired,480);
      emit({before:other.version,after:version,round,density,comparison});
    }
  }));
  emit({version,round,stage:"edition-complete",integrity:ok,seconds:Math.round((Date.now()-start)/1000)});
  return {version,sets,ok};
}

async function signal(path, previous) {
  if (!path) return "once";
  emit({stage:"waiting-for-candidate",previous});
  for (;;) {
    let next="";
    try {next=readFileSync(path,"utf8").replace(/^\uFEFF/,"").trim()}
    catch (e) {if (e.code!=="ENOENT" && e.code!=="EBUSY") throw e}
    if (next==="done" || next==="once") return next;
    if (/^run [1-9]\d{0,7}$/.test(next) && Number(next.slice(4))>previous) return Number(next.slice(4));
    await wait(1000);
  }
}
async function main(args) {
  const [mode,option,marker]=args;
  if (mode==="--synthetic" && args.length===1) {
    selfTest();await prepare(".","synthetic");emit({synthetic:true});return;
  }
  if (mode!=="--vault" || !(args.length===1 || args.length===3 && option==="--wait-for-candidate" && isAbsolute(marker)) ||
      process.env.ASU_LOCAL_ONLY!=="1" || !process.env.ASU_LOCAL_VAULT || process.env.DEBUG || process.env.PWDEBUG) throw Error("opt in");
  const workers=Number(process.env.ASU_AUDIT_WORKERS??3);
  const roots=JSON.parse(process.env.ASU_BASELINES);
  if (![3,6].includes(workers) || !Array.isArray(roots) || roots.length!==3 || !roots.every(s=>typeof s==="string" && s.length>0) ||
      new Set([...roots.map(p=>resolve(p)),resolve(".")]).size!==4) throw Error("editions");
  selfTest();
  const baselines=[],prior=[];
  for (const [i,name] of ["5.1.0","5.2.1","P-065"].entries()) baselines.push(await prepare(roots[i],name));
  stage="inventory";
  const library=localLibrary();
  const {dev,blind}=library.selected,records=[...dev,...blind];
  assert.equal(dev.length,180);assert.equal(blind.length,300);
  emit({stage:"snapshot",dev:dev.length,blind:blind.length,densities,workers,preset:"signature",titleOrigin:"file"});
  for (const baseline of baselines) prior.push(await runEdition(baseline,library,records,workers,prior,0));
  let previous=0, last;
  for (;;) {
    stage="wait";
    const next=await signal(marker,previous);
    if (next==="done") break;
    previous=next==="once"?previous+1:next;
    const candidate=await prepare(".","P-066");
    last=await runEdition(candidate,library,records,workers,prior,previous);
    if (next==="once") break;
  }
  const complete=!!last && last.ok && prior.every(x=>x.ok);
  emit({stage:"end",candidateRuns:previous,complete});
  if (!complete) process.exitCode=1;
}
if (process.argv[2]!=="--self-test") {
  const failed = () => {emit({incomplete:true,stage});process.exit(1)};
  process.on("uncaughtException",failed);
  process.on("unhandledRejection",failed);
  main(process.argv.slice(2)).catch(failed);
}

