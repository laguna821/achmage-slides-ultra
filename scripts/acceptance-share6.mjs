import assert from "node:assert/strict";
import {readFileSync,existsSync,writeFileSync,mkdirSync} from "node:fs";
import {build} from "esbuild";
import {chromium} from "playwright-core";
import {mockGitHub} from "./mock-github6.mjs";
import {studioPackage} from "./build-studio.mjs";

const {service,setupKey,dailyKey,root,repo}=mockGitHub();
const {packed}=await studioPackage();
const local="https://plugin.example.org/";
const runtime=(await build({
  stdin:{contents:[
    'import {player} from "./src/v2/player";',
    'import {siteFiles} from "./src/share/site";',
    'import {GitHub} from "./src/share/github";',
    'import {ShareDialog,registerSharing} from "./src/share/plugin";',
    'import {TFile} from "obsidian";',
    'Object.assign(window,{ShareDialog,registerSharing,TFile});',
    'import * as library from "./src/share/library";',
    'import {NoteRenderer} from "./src/v2/render";',
    'import {DEFAULT_SETTINGS} from "./src/settingsDefaults";',
    'Object.assign(window,{player,siteFiles,GitHub,library,NoteRenderer,DEFAULT_SETTINGS});'
  ].join("\n"),resolveDir:process.cwd()},
  define:{__ULTRA_STUDIO_ARCHIVE__:JSON.stringify(packed)},
  bundle:true,write:false,target:"es2022",charset:"utf8",minify:true,loader:{".webp":"dataurl"},
  plugins:[{name:"host",setup(b){
    b.onResolve({filter:/^(?:obsidian|node:crypto)$/},a=>({path:a.path,namespace:"diagnostic"}));
    b.onLoad({filter:/.*/,namespace:"diagnostic"},()=>({contents:
      'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export function createHash(){throw Error("node-only hash")};export async function requestUrl({url}){const r=await fetch(url);return {status:r.status,text:await r.text()}};export class Modal{constructor(app){this.app=app;this.contentEl=document.createElement("section");}setTitle(s){document.title=s}open(){document.body.replaceChildren(this.contentEl);this.onOpen()}}'}));
  }}]
})).outputFiles[0].text;
const browser=await chromium.launch({executablePath:[process.env.ACHMAGE_BROWSER,process.env.CHROME_PATH,"/usr/bin/chromium"].find(p=>p&&existsSync(p)),headless:true});
const dest="build/share6";
mkdirSync(dest,{recursive:true});
const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,reducedMotion:"reduce"});
const errors=[],resources=[];
const password="test-only-password-6.0";
await context.route("**/*",async route=>{
  const r=route.request(),url=r.url();
  resources.push(url);
  if (url===local)return route.fulfill({body:'<!doctype html><html lang="ko"><body></body></html>',contentType:"text/html"});
  if(url.includes("favicon.ico"))return route.fulfill({status:204,body:""});
  if(url.startsWith("https://achmage-fonts.laguna821-c08.workers.dev/fonts/9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4.woff2"))
    return route.fulfill({body:readFileSync("src/assets/PretendardVariable-1.3.9.woff2"),headers:{"access-control-allow-origin":"*"},contentType:"font/woff2"});
  if(!url.startsWith(root)&&!url.startsWith("https://api.github.com/")){errors.push("unexpected network origin "+new URL(url).origin);return route.abort();}
  const headers=r.headers(),body=r.postData();
  assert.ok(![url,JSON.stringify(headers),body??""].some(t=>t.includes(password)));
  const response=await service.response({url,method:r.method(),headers,body});
  return route.fulfill(response);
});
context.on("page",p=>{
  p.setDefaultTimeout(7500);
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message.slice(0,360));});
  p.on("console",m=>{if(m.type()==="error" && !m.text().includes("404 (Not Found)"))console.error(m.text().slice(0,300));});
});
try {
  const plugin=await context.newPage();
  await plugin.goto(local);
  await plugin.addScriptTag({content:runtime});
  const first=await plugin.evaluate(async({setupKey,dailyKey})=>{
    window.activeDocument=document;
    window.store={sites:{}};
    window.note={path:"비공개 폴더/개인원고.md",text:"볼트 A"};
    window.gh=new GitHub(dailyKey);
    const site=await new GitHub(setupKey).setup("",r=>siteFiles(r,document));
    library.register(store,site);
    window.item=library.identify(library.site(store).items,note.path,"노트 & <제목>");
    window.makeOffline=text=>player({live:false,actions:{},bases:{},energy:false,reduce:true,hideControls:false,
      css:".sheet{width:1920px;height:1080px;position:relative;background:#fff;color:#101525;font:38px/1.3 sans-serif;--paper:white;--ink:black;box-sizing:border-box}.area{position:absolute;inset:90px}.asu-bento{position:absolute;inset:80px 60px;display:flex;gap:100px;align-items:start}.asu-bento-card{background:#eee;width:420px;height:240px;padding:12px;box-sizing:border-box}.asu-bento-copy{display:block}.asu-bento-idx{font-size:20px}",
      pages:[1,2].map((n,i)=>({key:"private_"+n,group:i,title:"REDACTED_OLD_HEADING",html:'<section class="sheet" data-section="'+i+'" data-key="secret_key_'+n+'" data-topic="REDACTED_OLD_HEADING"><div class="area"><div class="asu-bento">'+
      [i?text:"시작", "이웃 카드","끝 카드"].map((t,j)=>'<article class="asu-bento-card" data-index="'+j+'"><span class="asu-bento-idx">0'+(j+1)+'</span><div class="asu-bento-copy">'+t+'</div></article>').join("")+'</div></div><aside hidden>HIDDEN_DATA</aside></section>'}))});
    window.save=async()=>{window.saved=JSON.stringify(store);};
    window.publish=()=>library.publishNote(store,gh,item,item.title,makeOffline(note.text),save,async()=>true);
    const result=await publish();
    return {site,id:item.id,url:result.url,stored:window.saved};
  },{setupKey,dailyKey});
  assert.deepEqual(first.site,repo);
  assert.equal(first.url,root+"d/"+first.id+"/");
  const index="d/"+first.id+"/index.html",web=service.read(index);
  const brand=service.bytes("assets/brand/titanium-gold.png");
  assert.equal(brand.readUInt32BE(16),1200);assert.equal(brand.readUInt32BE(20),600);
  writeFileSync(dest+"/brand.png",brand);
  for(const marker of ["private_","secret_key","REDACTED_OLD_HEADING","HIDDEN_DATA","비공개 폴더","개인원고.md",dailyKey,setupKey,password,"id=\"adjustments\"","id=\"original-runs\"","id=\"editor-data\""])
    assert.ok(!web.includes(marker),"private field in web: "+marker.slice(0,10));
  assert.ok(!first.stored.includes(dailyKey));
  const viewer=await context.newPage();
  const before=resources.length;
  await viewer.goto(first.url);
  assert.equal(await viewer.title(),"노트 & <제목>");
  for(const [key,expected] of Object.entries({title:"노트 & <제목>",image:root+"assets/brand/titanium-gold.png",url:first.url}))
    assert.equal(await viewer.locator('meta[property="og:'+key+'"]').getAttribute("content"),expected);
  assert.equal(await viewer.locator(".slide").count(),2);
  await viewer.keyboard.press("ArrowRight");
  await viewer.waitForFunction(()=>window.achmageSlideNumber===2);
  await viewer.keyboard.press("d");
  assert.equal(await viewer.locator("#stage .sheet").count(),2);
  assert.ok(!resources.slice(before).some(u=>u.includes("/studio/")||u.includes("api.github.com")));
  console.log("Public link, custom root, metadata, lazy viewer and brand passed");
  await viewer.setViewportSize({width:390,height:844});
  const opened=context.waitForEvent("page",{timeout:5000});
  await viewer.locator("#ultra-edit").tap();
  const studio=await opened;
  await studio.waitForLoadState();
  assert.equal(studio.url(),root+"studio/?deck="+first.id+"&page=2");
  await studio.setViewportSize({width:390,height:844});
  await studio.locator("#studio-token").waitFor();
  await studio.screenshot({path:dest+"/enroll.png"});
  await studio.locator("#studio-token").fill(dailyKey);
  await studio.locator("#studio-password").fill(password);
  await studio.locator("#studio-confirm").fill(password);
  await studio.locator("#studio-submit").click();
  const frame=studio.frameLocator("#studio-editor iframe");
  await frame.locator("#web-count").waitFor();
  assert.equal(await frame.locator("#web-count").textContent(),"2 / 2");
  assert.equal(await studio.locator("#studio-editor iframe").getAttribute("sandbox"),"allow-scripts");
  assert.equal(await frame.locator("body").evaluate(()=>{try{return !!parent.document}catch{return false}}),false);
  console.log("Registered device opened requested page in isolated frame");
  const slide=frame.locator(".slide:not([hidden])");
  const originalTone=await frame.locator("#tone").getAttribute("aria-pressed");
  await frame.locator("#tone").tap();
  assert.notEqual(await frame.locator("#tone").getAttribute("aria-pressed"),originalTone);
  await frame.locator("#tone-auto").tap();
  assert.equal(await frame.locator("#tone").getAttribute("aria-pressed"),originalTone);
  const box=slide.locator(".asu-bento-copy").first();
  const apiCount=()=>resources.filter(u=>u.startsWith("https://api.github.com/")).length;
  const count=apiCount();
  await box.tap();
  await frame.locator(".chosen").waitFor();
  await box.tap();
  if(!await frame.locator(".typing").count())await frame.locator('[data-op="text"]').click();
  await frame.locator(".typing").fill("웹 B");
  await frame.locator('[data-format="save"]').click();
  await studio.waitForFunction(()=>document.querySelector("#studio-draft")?.textContent.includes("임시 저장됨"));
  await studio.screenshot({path:dest+"/mobile.png"});
  assert.equal(apiCount(),count);
  assert.equal(service.read(index),web);
  await studio.reload();
  await studio.locator("#studio-password").fill(password);
  await studio.locator("#studio-submit").click();
  await frame.locator("#web-count").waitFor();
  assert.equal(await box.textContent(),"웹 B");
  const commits=service.accepted;
  await studio.locator("#studio-publish").click();
  await studio.waitForFunction(()=>document.querySelector("#studio-status")?.textContent.includes("웹 반영 완료"));
  assert.equal(service.accepted,commits+1);
  assert.equal(await plugin.evaluate(()=>note.text),"볼트 A");
  await viewer.reload();
  assert.ok((await viewer.locator("#stage").textContent()).includes("웹 B"));
  assert.ok(!service.read(index).includes("볼트 A"));
  assert.equal(await plugin.evaluate(async()=>{note.text="볼트 C";return (await publish()).url}),first.url);
  await viewer.reload();
  assert.ok((await viewer.locator("#stage").textContent()).includes("볼트 C"));
  assert.ok(!service.read(index).includes("웹 B"));
  console.log("Same URL A → web B → vault C, encrypted reload, zero per-keystroke calls, one commit passed");
  const paths=await plugin.evaluate(async()=>{
    const current=library.site(store);
    library.moveNote(store,"비공개 폴더","변경 폴더");
    const renamed=library.identify(current.items,"변경 폴더/개인원고.md","이름 변경").id;
    const copied=library.identify(current.items,"다른 폴더/개인원고.md","복사").id;
    await library.changePublication(current.repo,item,gh,"restore",save);
    return {renamed,copied};
  });
  assert.equal(paths.renamed,first.id);assert.notEqual(paths.copied,first.id);
  assert.ok(service.read(index).includes("웹 B"));
  await plugin.evaluate(()=>library.changePublication(library.site(store).repo,item,gh,"stop",save));
  assert.equal(service.read(index),undefined);
  await plugin.evaluate(()=>library.changePublication(library.site(store).repo,item,gh,"restore",save));
  assert.ok(service.read(index).includes("웹 B"));
  const measured=await plugin.evaluate(async()=>{
    const markdown="---\nsecret: PRIVATE-ORIGINAL-ONLY\n---\n\n# 숲의 변화\n\n작년에는 12그루를 심었다. 올해는 18그루를 심었다.\n\n## 현장 관찰\n\n생태 관찰은 봄부터 시작한다.";
    const vault={getName:()=>"private-fixture",getAbstractFileByPath:()=>null};
    const engine=new NoteRenderer({...DEFAULT_SETTINGS,cacheLayouts:false,semanticSelection:"baseline",defaultTheme:"spectrum",motion:"reduce"});
    const report=await engine.renderMeasured(markdown,vault,{host:document,title:"숲의 변화",sourcePath:"비밀 폴더/숲의 변화.md",titleOrigin:"file"});
    const note=library.identify(library.site(store).items,"비밀 폴더/숲의 변화.md","숲의 변화");
    const publication=await library.publishNote(store,gh,note,note.title,report.html,save,async()=>true);
    return {id:note.id,count:report.slideCount,size:report.html.length,embedded:report.html.includes("data:font/woff2"),url:publication.url};
  });
  const real=service.read("d/"+measured.id+"/index.html");
  assert.ok(measured.embedded && measured.count>=2 && real.length<measured.size);
  assert.ok(!/PRIVATE-ORIGINAL-ONLY|비밀 폴더|private-fixture|data:font\/woff2/.test(real));
  await viewer.goto(measured.url);
  await viewer.evaluate(()=>document.fonts.ready);
  await viewer.screenshot({path:dest+"/presentation.png"});
  assert.equal(await viewer.locator("#stage .slide").count(),measured.count);
  assert.equal(await viewer.locator('meta[property="og:image"]').getAttribute("content"),root+"assets/brand/titanium-gold.png");
  assert.ok((await viewer.locator("#stage").textContent()).includes("18그루"));
  await viewer.keyboard.press("d");
  await viewer.keyboard.press("ArrowRight");
  await viewer.waitForFunction(()=>window.achmageSlideNumber===2);
  assert.ok(resources.some(url=>url.includes("achmage-fonts.laguna821-c08.workers.dev/fonts/9599f12")));
  console.log("Rendered Markdown passed, slides "+measured.count+", offline "+measured.size+" chars, web index "+real.length+" chars");
  // Invoke the production Obsidian command and dialogs. Only the host API is
  // simulated. There is deliberately no vault write or frontmatter method.
  await plugin.evaluate(()=>{
    Object.defineProperty(HTMLElement.prototype,"win",{get(){return window}});
    Object.assign(HTMLElement.prototype,{
      empty(){this.replaceChildren()}, addClass(name){this.classList.add(name)},
      createDiv(cls){return this.createEl("div",{cls})},
      createEl(tag,opts={}){
        const n=document.createElement(tag);
        if(opts.cls)n.className=opts.cls;
        if(opts.type)n.type=opts.type;
        if(opts.text)n.textContent=opts.text;
        for(const [k,v] of Object.entries(opts.attr??{}))n.setAttribute(k,v);
        this.append(n);return n;
      }
    });
    const note=Object.assign(new TFile(),{path:"함께/사용 안내.md",basename:"사용 안내",extension:"md"});
    const vault={read:async()=>"테스트 원고",getAbstractFileByPath:path=>note.path===path?note:null,on:()=>({})};
    const secrets=new Map();
    const commands=new Map();
    const secretStorage={getSecret:id=>secrets.get(id),setSecret:(id,val)=>secrets.set(id,val)};
    const app={vault,secretStorage,workspace:{getActiveFile:()=>note,getLeavesOfType:()=>[]}};
    window.host={app,settings:{},persistDisplay:async()=>{},registerEvent(){},addCommand(c){commands.set(c.id,c)},
      renderer:{renderMeasured:async()=>({html:makeOffline("테스트 원고")})}};
    registerSharing(host);
    if(!commands.get("ultra-web-share").checkCallback(true))throw Error("Missing command");
    commands.get("ultra-web-share").checkCallback(false);
  });
  const button=name=>plugin.getByRole("button",{name,exact:true});
  assert.equal(await plugin.locator("input").first().inputValue(),"ultraslide");
  await plugin.locator("input[type=password]").fill(setupKey);
  await button("계정과 주소 확인").click();
  await button("공개 저장소와 편집기 준비").click();
  await button("확인하고 저장").waitFor();
  await plugin.locator("input[type=password]").fill(dailyKey);
  await button("확인하고 저장").click();
  await button("공개 링크 만들기").click();
  await button("QR 코드").click();
  await plugin.locator(".asu-share-card img").evaluate(img=>img.decode());
  const managed=await plugin.evaluate(()=>JSON.stringify(host.settings));
  assert.ok(!managed.includes(dailyKey)&&!managed.includes(setupKey));
  await button("상태 확인").click();
  await plugin.getByText(/웹 반영 완료/).waitFor();
  const shareUrl=await plugin.locator(".asu-share-card small").textContent();
  await button("다시 공유").click();
  assert.ok((await plugin.locator("body").textContent()).includes(shareUrl));
  console.log("Plugin commands, safe setup, token separation, QR and existing URL passed");
  assert.deepEqual(service.problems,[]);
  assert.deepEqual(errors,[]);
  console.log("Rename, clone, stop and restore passed with zero outbound requests");
} catch(error) {
  for(const f of context.pages().flatMap(p=>p.frames().slice(1))){
    console.log("Frame state",await f.evaluate(()=>[document.querySelector(".typing")?.textContent,document.querySelector(".chosen")?.className,document.getElementById("toast")?.textContent,document.getElementById("tweak")?.hidden,document.querySelector("#web-count")?.textContent]));
  }
  for(const p of context.pages()){
    console.log(p.url().slice(0,80),await p.locator("#studio-status").first().textContent({timeout:200}).catch(()=>""));
  }
  throw error;
} finally {await browser.close();}
