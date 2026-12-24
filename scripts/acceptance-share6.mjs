import assert from "node:assert/strict";
import { exerciseShared } from "./acceptance-shared7.mjs";
import {readFileSync,existsSync,writeFileSync,mkdirSync} from "node:fs";
import {build} from "esbuild";
import {chromium} from "playwright-core";
import {mockGitHub} from "./mock-github6.mjs";
import {studioPackage} from "./build-studio.mjs";

const {service,setupKey,dailyKey,root,repo}=mockGitHub();
const {service:installer}=mockGitHub();
const revokedSetup="github_pat_UnknownFixture",rawError="RAW_GITHUB_FIXTURE_MESSAGE";
const {packed}=await studioPackage();
const local="https://plugin.example.org/";
const runtime=(await build({
  stdin:{contents:[
    'import {player} from "./src/v2/player";',
    'import {siteFiles,studioFiles} from "./src/share/site";',
    'import * as shared7 from "./src/share/shared7";',
    'import * as project7 from "./src/studio7/project";',
    'import * as model7 from "./src/studio7/model";',
    'Object.assign(window,{studioFiles,shared7,project7,model7});',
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
      'export const normalizePath=x=>x;export const Platform={isMobile:false};export class FuzzySuggestModal{};export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export function createHash(){throw Error("node-only hash")};export async function requestUrl({url}){const r=await fetch(url);return {status:r.status,text:await r.text()}};export class Modal{constructor(app){this.app=app;this.contentEl=document.createElement("section");}setTitle(s){document.title=s}open(){document.body.replaceChildren(this.contentEl);this.onOpen()}}'}));
  }}]
})).outputFiles[0].text;
// This mock serves every URL through Playwright. Chrome 159 can send
// srcdoc subrequests outside that route in a separate renderer process.
// The frame must still have an opaque origin and deny parent access below.
const browser=await chromium.launch({args:["--disable-features=IsolateSandboxedIframes","--host-resolver-rules=MAP * ~NOTFOUND"],executablePath:[process.env.ACHMAGE_BROWSER,process.env.CHROME_PATH,"/usr/bin/chromium","/usr/bin/google-chrome","C:/Program Files/Google/Chrome/Application/chrome.exe","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>p&&existsSync(p)),headless:true});
const dest="build/share6";
mkdirSync(dest,{recursive:true});
const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,reducedMotion:"reduce"});
const errors=[],resources=[];
const password="test-only-password-6.0";
const localRoute=fixture=>async route=>{
  const r=route.request(),url=r.url();
  resources.push(url);
  if (url===local)return route.fulfill({body:'<!doctype html><html lang="ko"><body></body></html>',contentType:"text/html"});
  if(url.includes("favicon.ico"))return route.fulfill({status:204,body:""});
  if(url.startsWith("https://achmage-fonts.laguna821-c08.workers.dev/fonts/9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4.woff2"))
    return route.fulfill({body:readFileSync("src/assets/PretendardVariable-1.3.9.woff2"),headers:{"access-control-allow-origin":"*"},contentType:"font/woff2"});
  if(!url.startsWith(root)&&!url.startsWith("https://api.github.com/")){errors.push("unexpected network origin "+new URL(url).origin);return route.abort();}
  const headers=r.headers(),body=r.postData();
  assert.ok(![url,JSON.stringify(headers),body??""].some(t=>t.includes(password)));
  assert.ok(!url.includes(revokedSetup)&&!body?.includes(revokedSetup));
  if(fixture===installer&&r.method()==="GET"&&url==="https://api.github.com/user"&&headers.authorization==="Bearer "+revokedSetup)
    return route.fulfill({status:401,headers:{"access-control-allow-origin":"*"},json:{message:rawError+" "+revokedSetup}});
  const response=await fixture.response({url,method:r.method(),headers,body});
  return route.fulfill(response);
};
await context.route("**/*",localRoute(service));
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
      [i?text:"시작", "이웃 카드","끝 카드"].map((t,j)=>'<article class="asu-bento-card" data-index="'+j+'"><span class="asu-bento-idx">0'+(j+1)+'</span><div class="asu-bento-copy">'+t+'</div></article>').join("")+'</div></div><span class="missing">PRIVATE_MISSING/none.png</span><span aria-label="PRIVATE_AVIF/file.avif"></span><aside hidden>HIDDEN_DATA</aside></section>'}))});
    window.save=async()=>{window.saved=JSON.stringify(store);};
    window.publish=choice=>library.publishNote(store,gh,item,item.title,makeOffline(note.text),save,async()=>true,choice);
    const result=await publish();
    return {site,id:item.id,url:result.url,stored:window.saved};
  },{setupKey,dailyKey});
  assert.deepEqual(first.site,repo);
  assert.equal(first.url,root+"d/"+first.id+"/");
  const index="d/"+first.id+"/index.html",web=service.read(index);
  const brand=service.bytes("assets/brand/titanium-gold.png");
  assert.equal(brand.readUInt32BE(16),1200);assert.equal(brand.readUInt32BE(20),600);
  writeFileSync(dest+"/brand.png",brand);
  for(const marker of ["private_","secret_key","REDACTED_OLD_HEADING","HIDDEN_DATA","PRIVATE_MISSING","PRIVATE_AVIF","비공개 폴더","개인원고.md",dailyKey,setupKey,password,"id=\"adjustments\"","id=\"original-runs\"","id=\"editor-data\""])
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
  // A valid earlier draft must not be published on its own when the
  // final in-place edit overflows and the user presses Publish directly.
  const other=slide.locator(".asu-bento-copy").nth(1);
  await other.tap();
  if (!await frame.locator(".typing").count()) await frame.locator('[data-op="text"]').tap();
  const rejected="LongRejectedEdit"+"긴 글로 배치 한도를 넘겨 봅니다. ".repeat(35);
  await frame.locator(".typing").fill(rejected);
  await studio.locator("#studio-publish").click();
  await studio.waitForFunction(()=>document.querySelector("#studio-status")?.textContent.includes("게시를 보류"));
  assert.equal(await frame.locator(".typing").textContent(),rejected);
  assert.equal(service.accepted,commits);
  assert.equal(service.read(index),web);
  await frame.locator(".typing").fill("수정 완료");
  await studio.locator("#studio-publish").click();
  await studio.waitForFunction(()=>document.querySelector("#studio-status")?.textContent.includes("웹 반영 완료"));
  assert.equal(service.accepted,commits+1);
  assert.ok(service.read(index).includes("수정 완료"));
  assert.ok(!service.read(index).includes("LongRejectedEdit"));
  assert.equal(await plugin.evaluate(()=>note.text),"볼트 A");
  await viewer.reload();
  assert.ok((await viewer.locator("#stage").textContent()).includes("웹 B"));
  assert.ok(!service.read(index).includes("볼트 A"));
  const protectedWeb=await plugin.evaluate(async()=>{
    note.text="볼트 C";
    await library.refreshStatus(library.site(store).repo,item,gh,save);
    let conflict;
    try{await publish()}catch(e){if(e instanceof library.WebConflict)conflict=e;else throw e}
    if(!conflict?.copy)throw Error("No version protection");
    const {revision}=conflict.copy;
    const copies=new Map();
    const adapter={exists:async p=>copies.has(p),mkdir:async()=>{},writeBinary:async(p,b)=>copies.set(p,b),readBinary:async p=>copies.get(p)};
    const preserve=async copy=>{window.savedPath=await library.preserveWebCopy(adapter,"private",item.id,copy)};
    let blocked=0;
    try{await publish({replace:{revision:"deadbeefdeadbeef",preserve}})}catch(e){if(e instanceof library.WebConflict)blocked++}
    try{await publish({replace:{revision,preserve:async copy=>{
      await library.preserveWebCopy({...adapter,readBinary:async()=>new ArrayBuffer(0)},"bad",item.id,copy);
    }}})}catch(e){if(e.message.includes("보관본"))blocked++}
    const result=await publish({replace:{revision,preserve}});
    return {blocked,url:result.url,bytes:new TextDecoder().decode(copies.get(savedPath)),savedPath};
  });
  assert.equal(protectedWeb.blocked,2);
  assert.equal(protectedWeb.url,first.url);
  assert.ok(protectedWeb.bytes.includes("웹 B"));
  assert.ok(protectedWeb.savedPath.startsWith("private/"+first.id+"-"));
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
  await exerciseShared({plugin,studio,viewer,service,first,index,dest,password,dailyKey});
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
  await plugin.route("**/*",localRoute(installer));
  await plugin.setViewportSize({width:390,height:844});
  await plugin.addStyleTag({content:"*{box-sizing:border-box}body{font:15px system-ui;margin:16px}input,button{font:inherit}"});
  await plugin.addStyleTag({path:"styles.css"});
  await plugin.evaluate(()=>{
    Object.defineProperty(HTMLElement.prototype,"win",{get(){return window}});
    Object.assign(HTMLElement.prototype,{
      empty(){this.replaceChildren()}, addClass(name){this.classList.add(name)},
      createDiv(cls){return this.createEl("div",{cls})},
      createSpan(opts){return this.createEl("span",opts)},
      createEl(tag,opts={}){
        const n=document.createElement(tag);
        if(opts.cls)n.className=opts.cls;
        if(opts.href)n.setAttribute("href",opts.href);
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
    const secretWrites=[];
    window.onlySecretSaved=key=>secretWrites.length===1&&secretWrites[0]===key;
    const secretStorage={getSecret:id=>secrets.get(id),setSecret:(id,val)=>{secretWrites.push(val);secrets.set(id,val)}};
    const store=new Map();
    window.setupMarkers=store;
    const app={vault,secretStorage,loadLocalStorage:k=>store.get(k),saveLocalStorage:(k,v)=>store.set(k,v),workspace:{getActiveFile:()=>note,getLeavesOfType:()=>[]}};
    window.host={app,manifest:{id:"achmage-slides-ultra"},settings:{},persistDisplay:async()=>{},registerEvent(){},addCommand(c){commands.set(c.id,c)},
      renderer:{renderMeasured:async()=>({html:makeOffline("테스트 원고")})}};
    registerSharing(host);
    if(!commands.get("ultra-web-share").checkCallback(true))throw Error("Missing command");
    window.startWizard=()=>commands.get("ultra-web-share").checkCallback(false);
    delete app.secretStorage;
    startWizard();
    if(!document.querySelector("[role=status]")?.textContent.includes("비밀 저장소")||document.querySelector("[data-link=setup]"))throw Error("missing SecretStorage preflight");
    app.secretStorage=secretStorage;
    startWizard();
  });
  const button=name=>plugin.getByRole("button",{name,exact:true});
  const dialog=plugin.locator(".asu-sharing"),choose=plugin.locator('[data-wizard="choose"]');
  const fields=choose.locator("input"),owner=fields.nth(1),token=dialog.locator("input[type=password]");
  const checkNarrow=async()=>{
    const size=await dialog.evaluate(el=>({viewport:innerWidth,page:document.documentElement.scrollWidth,width:el.clientWidth,content:el.scrollWidth}));
    assert.ok(size.viewport===390&&size.page<=size.viewport&&size.content<=size.width+1,"Wizard overflow "+JSON.stringify(size));
  };
  const checkSafe=async()=>{
    const state=await plugin.evaluate(()=>document.querySelector(".asu-sharing").outerHTML+JSON.stringify(host.settings));
    assert.ok(![rawError,revokedSetup,setupKey,dailyKey].some(value=>state.includes(value)),"Raw GitHub response or token in dialog or settings");
  };
  const githubLink=async(kind,path)=>{
    const link=dialog.locator('a[data-link="'+kind+'"]');
    await link.waitFor();
    const url=new URL(await link.getAttribute("href"));
    assert.equal(url.origin+url.pathname,"https://github.com"+path);
    return url.searchParams;
  };
  const checkPermissions=async(kind,target)=>{
    const params=await githubLink(kind,"/settings/personal-access-tokens/new");
    assert.equal(params.get("target_name"),target);
    if(kind==="setup")assert.equal(params.get("expires_in"),"1");
    const grants=[...params].filter(([key])=>!["name","description","expires_in","target_name"].includes(key));
    assert.deepEqual(grants.sort(),kind==="setup"?[["administration","write"],["contents","write"],["pages","write"]]:[["contents","write"]]);
  };
  await choose.waitFor();
  assert.equal(await fields.first().inputValue(),"ultraslide");
  assert.equal(await owner.inputValue(),"");
  assert.ok((await choose.innerText()).includes("빈 저장소는 자동"));
  assert.ok(!(await choose.innerText()).includes("Add README"));
  const create=await githubLink("repository","/new");
  assert.equal(create.get("name"),"ultraslide");
  assert.equal(create.get("visibility"),"public");
  assert.equal(create.get("description"),"Achmage Slides Ultra 6 · Personal slides");
  await checkPermissions("setup",null);
  await checkNarrow();
  await plugin.screenshot({path:dest+"/wizard-390.png",fullPage:true});
  await owner.fill(repo.owner);
  assert.equal((await githubLink("repository","/new")).get("owner"),repo.owner);
  await checkPermissions("setup",repo.owner);
  await button("자동 생성").click();
  await dialog.locator('[data-link="repository"]').waitFor({state:"hidden"});
  await checkPermissions("setup",repo.owner);
  assert.equal(installer.writes,0);
  const rejectedAccount=async(key,status,reason)=>{
    await token.fill(key);
    const [response]=await Promise.all([
      plugin.waitForResponse(r=>r.url()==="https://api.github.com/user"&&r.request().method()==="GET"),
      button("계정과 주소 확인").click()
    ]);
    assert.equal(response.status(),status);
    const notice=plugin.locator('.asu-sharing:not([aria-busy="true"]) [role=status]').filter({hasText:reason});
    await notice.waitFor();
    assert.ok(await choose.isVisible());
    assert.ok(!await button("공개 저장소와 편집기 준비").isVisible());
    assert.equal(installer.writes,0);
    await checkSafe();
    return notice.innerText();
  };
  const revokedNotice=await rejectedAccount(revokedSetup,401,/401|만료|폐기|인증|토큰/);
  await owner.fill("wrong-owner");
  const mismatchNotice=await rejectedAccount(setupKey,200,/소유자|계정/);
  assert.notEqual(mismatchNotice,revokedNotice);
  await owner.fill(repo.owner);
  await token.fill(setupKey);
  await button("계정과 주소 확인").click();
  await plugin.locator('[data-wizard="review"]').waitFor();
  const target=await dialog.innerText();
  assert.ok(target.includes(repo.owner)&&target.includes(repo.name));
  assert.equal(installer.writes,0);
  await checkNarrow();
  await checkSafe();
  const pagesUrl="https://api.github.com/repos/"+repo.owner+"/"+repo.name+"/pages";
  await plugin.route(pagesUrl,route=>route.request().method()==="POST"?
    route.fulfill({status:403,headers:{"access-control-allow-origin":"*"},json:{message:rawError}}):route.fallback());
  await button("공개 저장소와 편집기 준비").click();
  await dialog.locator('[role=status]').filter({hasText:/Pages.*403.*Administration/}).waitFor();
  assert.equal(await dialog.locator('[data-state=error]').count(),1);
  await checkSafe();
  await plugin.unroute(pagesUrl);
  // Reproduce a first attempt that stopped before Pages, then a manually
  // authored README in the same repository. Do not force the owner to edit it.
  installer.put("README.md","Achmage's Ultraslide repository\n");
  const originalReadme=installer.entries()["README.md"];
  await button("다시 입력").click();
  assert.equal(await owner.inputValue(),repo.owner);
  assert.equal(await fields.first().inputValue(),repo.name);
  assert.ok(!await token.inputValue());
  await button("전용 저장소만").click();
  await token.fill(setupKey);
  await button("계정과 주소 확인").click();
  await button("공개 저장소와 편집기 준비").click();
  await plugin.locator('[data-wizard="publish"]').waitFor();
  assert.equal(installer.requests.filter(r=>r.method==="POST"&&r.path==="/user/repos").length,1);
  assert.equal(installer.entries()["README.md"],originalReadme);
  assert.equal(installer.requests.filter(r=>r.method==="PUT").length,0);
  await checkPermissions("publish",repo.owner);
  await checkNarrow();
  await checkSafe();
  assert.ok(!await token.inputValue(),"Setup token carried into publishing credentials");
  assert.equal(await plugin.evaluate(k=>setupMarkers.size>0&&!JSON.stringify([...setupMarkers]).includes(k),setupKey),true);
  await plugin.evaluate(()=>startWizard());
  await plugin.locator('[data-wizard="publish"]').waitFor();
  const n=installer.requests.length;
  await token.fill(setupKey);
  await button("확인하고 저장").click();
  await dialog.locator('[role=status]').filter({hasText:/설치 토큰과 다른/}).waitFor();
  assert.equal(installer.requests.length,n);
  installer.denyWrite=true;
  await token.fill(dailyKey);
  await button("확인하고 저장").click();
  await dialog.locator('[role=status]').filter({hasText:/403.*Contents/}).waitFor();
  assert.equal(await plugin.evaluate(()=>!!host.app.secretStorage.getSecret("achmage-ultra-56789")),false);
  await checkSafe();
  installer.denyWrite=false;
  const head=installer.head,checkpoint=installer.requests.length;
  const blobPath="/repos/"+repo.owner+"/"+repo.name+"/git/blobs";
  await token.fill(dailyKey);
  const [probe]=await Promise.all([
    plugin.waitForRequest(r=>r.method()==="POST"&&r.url()==="https://api.github.com"+blobPath),
    button("확인하고 저장").click()
  ]);
  await button("공개 링크 만들기").waitFor();
  const writes=installer.requests.slice(checkpoint).filter(r=>r.method!=="GET");
  assert.deepEqual(writes.map(r=>[r.method,r.path,r.setup]),[["POST",blobPath,false]]);
  const payload=probe.postDataJSON();
  assert.equal(payload.encoding,"base64");
  assert.ok(installer.bytes(".ultraslide.json").equals(Buffer.from(payload.content,"base64")));
  assert.equal(installer.head,head);
  assert.ok(await plugin.evaluate(key=>onlySecretSaved(key),dailyKey));
  await checkSafe();
  console.log("390px GitHub wizard, scoped links, revoked token and wrong owner recovery, consent and credential checks passed");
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
  assert.deepEqual(await plugin.locator('option[value="edited"]').evaluate(o=>[o.disabled,o.matches(":disabled"),o.textContent]),[true,true,"편집본 · 먼저 Studio에서 저장하세요"]);
  await plugin.evaluate(()=>{
    const deck=model7.blank("편집본 테스트");
    deck.source="테스트 원고";deck.slides[0].items[0].text="EDITED CHOICE";
    const f=project7.saveProject(deck,new Map());
    host.app.vault.getFileByPath=path=>path.endsWith(".studio.asu")?{path}:null;
    host.app.vault.readBinary=async()=>f.buffer;
    host.app.vault.configDir=".obsidian";
    window.copies=new Map();
    host.app.vault.adapter={exists:async p=>copies.has(p),mkdir:async()=>{},readBinary:async p=>copies.get(p),writeBinary:async(p,b)=>{copies.set(p,b)}};
    startWizard();
  });
  const select=plugin.getByLabel("공유할 버전",{exact:true});
  await select.selectOption("edited");
  await button("같은 주소로 다시 공유").click();
  await button("QR 코드").click();
  assert.equal(await plugin.locator(".asu-share-card small").textContent(),shareUrl);
  const path="d/"+shareUrl.split("/").at(-2)+"/index.html";
  const editedHtml=installer.read(path);
  assert.ok(editedHtml.includes("EDITED CHOICE")&&!editedHtml.includes("테스트 원고")&&editedHtml.includes('id="ultra-edit"'));
  const newWeb=editedHtml.replace(/name="ultra-revision" content="[a-f0-9]+"/,'name="ultra-revision" content="c0ffee0000000001"').replaceAll("EDITED CHOICE","ONLINE EDIT");
  installer.put(path,newWeb);
  await button("상태 확인").click();await plugin.getByText(/웹 반영 완료/).waitFor();
  await button("다시 공유").click();await select.selectOption("auto");
  await button("같은 주소로 다시 공유").click();await button("웹 수정본 유지").click();
  assert.equal(installer.read(path),newWeb);
  await button("다시 공유").click();await select.selectOption("auto");
  await button("같은 주소로 다시 공유").click();await button("보관 후 같은 주소에 게시").click();
  await button("QR 코드").click();
  assert.equal(await plugin.locator(".asu-share-card small").textContent(),shareUrl);
  assert.ok(installer.read(path).includes("테스트 원고"));
  assert.equal(await plugin.evaluate(()=>new TextDecoder().decode([...copies.values()][0])),newWeb);
  console.log("PASS automatic/edited selection, online edit observed, keep, verified backup and identical address");
  console.log("Plugin commands, safe setup, token separation, QR and existing URL passed");
  assert.deepEqual(service.problems,[]);
  assert.deepEqual(installer.problems,[]);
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
