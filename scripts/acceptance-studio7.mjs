import {mockGitHub} from "./mock-github6.mjs";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {readFileSync,mkdirSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {charts,peleCases} from "./atlas-fixtures.mjs";
import {zipSync,unzipSync} from "fflate";
mkdirSync("build/studio7",{recursive:true});
await build({stdin:{contents:['model','project','design','render','publish','panels','editing','links','geometry','advanced','sequence','library','cells','charts'].map(n=>'export * from "./src/studio7/'+n+'";').join("")+'export {GitHub} from "./src/share/github";export {grids} from "./src/studio7/catalog.generated";export {paintChart} from "./src/v3/visual";',resolveDir:process.cwd()},bundle:true,format:"esm",target:"es2022",platform:"browser",outfile:"build/studio7/contracts.mjs"});
const api=await import(pathToFileURL(process.cwd()+"/build/studio7/contracts.mjs"));
const {blank,History,saveProject,openProject,merge,putAsset,fromMarkdown,createElement,insert,search,updateDataset,compatible,paintChart,saveTemplate,applyTemplate,copySlide,catalog,tables,clone}=api;
assert.equal(catalog.length,476);
assert.match(api.videoLink("https://www.youtube.com/shorts/abcdefghijk?t=1m8s").embed,/abcdefghijk\?.*start=68/);
assert.match(api.videoLink("https://vimeo.com/123456").embed,/player\.vimeo\.com\/video\/123456\?/);
assert.equal(api.videoLink("https://example.org/m.mp4?v=2").direct,"https://example.org/m.mp4?v=2");
assert.equal(api.videoLink("https://youtube.com.example.org/watch?v=abcdefghijk").embed,undefined);
for(const bad of ["javascript:alert(1)","http://example.org/test.png","https://localhost/test","https://127.0.0.1/test","https://a:b@example.org/q"])assert.equal(api.publicLink(bad),undefined);
assert.equal(Object.keys(tables).length,28);
for(const [kind,expected] of [["chart",47],["table",30],["mermaid",32]]) {
 const seen=new Set();
 for(const c of search("","insert",undefined,kind)){
   if(seen.has(c.id)) continue;
   seen.add(c.id);
   const e=insert(c);
   assert.equal(e.motion,"auto");
   if(kind==="chart"||kind==="table"){
      const {rule,columns}=api.guideFor(kind,c.id);
      assert.ok(rule.length>8&&columns.length&&!rule.startsWith("맨 위는 열 이름"),c.id);
   }
   if(kind==="chart")assert.equal(api.feedbackFor(e).ok,true,c.id);
   if(kind==="table")assert.ok(e.rows.length>1&&e.rows.every(r=>r.length===e.rows[0].length));
   if(kind==="mermaid")assert.ok(e.text.length>0);
   if(kind==="chart"){
      const p=compatible(e,c.id);
      if(!p||!paintChart(p,c.id,"test",{kind:c.id}).includes("<svg"))console.error("not drawable",c.id,e.rows[0]);
      assert.ok(p&&paintChart(p,c.id,"test",{kind:c.id}).includes("<svg"),c.id);
   }
 }
 assert.equal(seen.size,expected);
}
assert.equal(charts.length,47);assert.equal(peleCases.length,32);
const t=createElement("table");
updateDataset(t,[["집단","응답률"],["가","50%"],["나","30%"],["다","20%"]]);
assert.ok(!compatible(t,"pie"));assert.ok(compatible(t,"bar"));t.whole=true;assert.ok(compatible(t,"pie"));
updateDataset(t,[["집단","구성비"],["가","33.3%"],["나","33.3%"],["다","33.3%"]]);
assert.ok(compatible(t,"donut"));assert.equal(t.whole,undefined);assert.ok(!compatible(t,"waffle"));
t.rows[2][1]="";assert.ok(!compatible(t,"donut"));
const doc=fromMarkdown("# 제목\n\n- 하나\n- 둘\n\n|항목|값|\n|---|---|\n|A|5명|\n|B|6명|\n\n---\n\n## 끝\n본문");
assert.equal(doc.slides.length,2);assert.deepEqual(doc.slides[0].items[2].rows[1],["A","5명"]);
const history=new History(doc);
history.run(d=>d.slides.push(copySlide(d.slides[0])));
assert.equal(history.deck.slides.length,3);history.undo();assert.equal(history.deck.slides.length,2);history.redo();
const assets=new Map();
const image=await putAsset(assets,"image/png",new Uint8Array([137,80,78,71]));
assert.equal(await putAsset(assets,"image/png",new Uint8Array([137,80,78,71])),image);
history.deck.slides[0].items.push({...createElement("image"),asset:image});
const packed=saveProject(history.deck,assets);
const again=await openProject(packed);
assert.deepEqual(again.deck,history.deck);assert.equal(again.assets.size,1);
const bad=unzipSync(packed);bad["assets/"+image][0]=0;
await assert.rejects(openProject(zipSync(bad)));
await assert.rejects(openProject(zipSync({"../secret":new Uint8Array()})));
const a=clone(doc),b=clone(doc);
a.slides[0].items[0].text="한글";b.slides[1].items[0].text="끝!";
assert.equal(merge(doc,a,b).conflicts.length,0);b.slides[0].items[0].text="다름";assert.equal(merge(doc,a,b).conflicts.length,1);
const tpl=saveTemplate(a.slides[0],"검사");assert.ok(!JSON.stringify(tpl).includes("한글"));
applyTemplate(b.slides[0],tpl);assert.equal(b.slides[0].items[0].text,"다름");
const haeon=fromMarkdown(readFileSync("examples/haeon-2032.md","utf8"));
const count=haeon.slides.flatMap(s=>s.items).filter(e=>e.kind==="table").length;
assert.equal(count,29);
const common=[
  ["표","table:base-numeric"],["기본 표","table:base-numeric"],["비교표","table:feature-check"],
  ["원형 차트","chart:pie"],["파이","chart:pie"],["막대 그래프","chart:bar"],
  ["선 그래프","chart:line"],["꺾은선","chart:line"],["도넛 차트","chart:donut"],
  ["트리맵","chart:treemap"],["와플","chart:waffle"],["생키","chart:sankey"],
  ["퍼널","chart:funnel"],["상자 그림","chart:box"],["히트맵","chart:heatmap"],
  ["레이더 차트","chart:radar"],["시간표","table:timetable"],["히스토그램","chart:histogram"],
  ["전후 비교표","table:before-after"],["텍스트 표","table:booktabs-text"]
];
const inputs=haeon.slides.map(s=>s.items.find(e=>e.kind==="table")).filter(Boolean).slice(0,common.length);
assert.equal(inputs.length,20);
const beforeSearch=clone(inputs),elapsed=[];
for(const [i,[word,want]] of common.entries()){
  for(const mode of ["insert","convert"]){
    const start=performance.now();
    const [first]=search(word,mode,inputs[i]);
    elapsed.push(performance.now()-start);
    assert.equal(first?.kind+":"+first?.id,want,word+" "+mode);
    assert.ok(!first.hint,"prefer a native component for "+word);
  }
}
assert.deepEqual(inputs,beforeSearch,"search must not change the source or claim a denominator");
assert.equal(search("원형 차트","insert",undefined,"table").some(c=>c.kind==="chart"),false);
assert.equal(search("유튜브","insert")[0].id,"url");
assert.equal(search("간트 차트","insert")[0].id,"gantt");
console.log("PASS · 20 slides × insert/convert · search only, median ms",elapsed.sort((a,b)=>a-b)[20].toFixed(2));
const large=blank();large.slides=Array.from({length:100},()=>copySlide(large.slides[0]));
assert.deepEqual((await openProject(saveProject(large,new Map()))).deck,large);
console.log("PASS · chart 47, table 28 + 2, diagram 32, catalog 476, Haeon",count,"tables, undo/redo, meaning, project/media, conflict, 100 slides");

const {service,setupKey,dailyKey}=mockGitHub();
const admin=new api.GitHub(setupKey,service.api,service.public),client=new api.GitHub(dailyKey,service.api,service.public);
const file=new TextEncoder().encode("placeholder");
const repo=await admin.setup("",{"studio/index.html":file,"studio/studio-6.js":file,"assets/brand/titanium-gold.png":file});
assert.deepEqual(await client.existingSite(repo.name),repo);
const privateDeck=fromMarkdown("---\nsecret: never-frontmatter\n---\n# 공개 제목\n\n보이는 문구\n\n<!--private-note-->\n\n%%private-comment%%");
privateDeck.slides[0].items.push({...createElement("text","never-public"),hidden:true});
const html=await api.exportPresentation(privateDeck,new Map());
const link=await api.publishDeck({repo,client},html);
const remote=(await client.read(repo,link.publication.id)).html;
assert.match(remote,/보이는 문구/);
for(const s of ["never-frontmatter","never-public","private-note","private-comment",dailyKey,setupKey])assert.ok(!remote.includes(s));
const newer=await api.publishDeck({repo,client},html,link.publication);
assert.equal(newer.url,link.url);
await assert.rejects(api.publishDeck({repo,client},html,link.publication));
const spec=api.graph("flow"),text=api.flowSource(spec);
assert.equal(api.parseFlow(text).edges.length,2);assert.equal(api.parseFlow(text+"\nclassDef x fill:red"),undefined);
assert.equal(Object.keys(api.grids).length,35);
for(const tracks of Object.values(api.grids))for(const [name,x,y,w,h] of tracks)assert.ok(x>=0&&y>=0&&x+w<100.01&&y+h<100.01&&w>=0&&h>=0,name);
const sheet=blank().slides[0];api.applyRecipe(sheet,"hero-left-note-right");
assert.ok(sheet.items[1].w<65&&sheet.items[1].w>57);
assert.ok(fromMarkdown("# 사진\n![[example.webp]]").slides[0].items[1].localImage==="example.webp");
console.log("PASS · 35 grid bounds, local image, Mermaid subset, public/private, mock Pages publish, conflict");


const manual=api.slide(),moved=createElement("text","배치 유지"),pinned=createElement("shape","잠금");
Object.assign(moved,{x:12,y:10,w:24,h:24});
Object.assign(pinned,{x:40,y:15,w:24,h:22,locked:true});
manual.layout="manual";manual.items.push(moved,pinned);
const savedOrder=clone(manual.items);
api.placeItem(manual,createElement("shape"),{x:70,y:75});
assert.deepEqual(manual.items.slice(0,2),savedOrder);
assert.equal(api.validateSlide(manual).overlap.length,0);
assert.equal(manual.items[2].x+manual.items[2].w/2,70);
const noRoom=api.slide();noRoom.items=[{...moved,x:0,y:0,w:100,h:100,locked:true}];
assert.throws(()=>api.placeItem(noRoom,createElement("table")));assert.equal(noRoom.items.length,1);
const focusDeck=fromMarkdown("# 공통\n\n첫 번째 항목\n\n---\n\n# 공통\n\n두 번째 항목");
assert.equal(api.previewLocation(focusDeck,{selected:"공통",visible:"공통"}),undefined);
assert.equal(api.previewLocation(focusDeck,{selected:"두 번째 항목",visible:"공통두 번째 항목"}).item,focusDeck.slides[1].items[1].id);
const orig=createElement("list","연구 설계\n조사 실시\n결과 분석");
for(const kind of api.listDiagrams) {
 const graph=clone(orig);api.diagramFromList(graph,kind);
 assert.deepEqual(graph.nodes.map(n=>n.label),orig.text.split("\n"));
 assert.equal(graph.edges.length,kind==="cycle"?3:2);assert.equal(graph.id,orig.id);
}
assert.throws(()=>api.diagramFromList({...orig,locked:true},"flow"));
console.log("PASS · current slide matching, manual layout, locked items, five list-to-diagram conversions");
