// Exercise the exact deployment files against a local, read-only Git snapshot.
// The optional --live check uses a separate empty browser and permits only public GETs.
// Never write presentation bodies to the test report.
import {studioPackage} from "./build-studio.mjs";
import {build} from "esbuild";
import {execFileSync} from "node:child_process";
import {writeFileSync,readFileSync,existsSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
if(!process.argv[2])throw Error("Provide the path to an existing registered Pages checkout");
const repoDir=resolve(process.argv[2]);
const git=(...args)=>execFileSync("git",args,{cwd:repoDir,maxBuffer:125*1024*1024,windowsHide:true});
const config=JSON.parse(git("show","HEAD:.ultraslide.json"));
assert.equal(config.format,"ultraslide-6");
const {owner,name,id,branch,root}=config;
const repo={owner,name,id,branch,root};
assert.equal(new URL(root).protocol,"https:");
const output="build/studio7/pages";
mkdirSync(output+"/studio",{recursive:true});
const bundle=await studioPackage();
await build({entryPoints:["src/share/site.ts"],bundle:true,format:"esm",platform:"browser",target:"es2022",define:{__ULTRA_STUDIO_ARCHIVE__:JSON.stringify(bundle.packed)},outfile:output+"/build.mjs"});
const {studioFiles}=await import(pathToFileURL(resolve(output,"build.mjs")).href);
const files=await studioFiles(repo);
assert.deepEqual(Object.keys(files),["studio/index.html","studio/studio-6.js"]);
for(const [path,bytes] of Object.entries(files))writeFileSync(output+"/"+path,bytes);
const script=files["studio/studio-6.js"],html=Buffer.from(files["studio/index.html"]).toString();
const integrity="sha256-"+createHash("sha256").update(script).digest("base64");
assert.ok(html.includes('integrity="'+integrity+'"')&&html.includes("script-src '"+integrity+"'"));
assert.deepEqual(Buffer.from(script),Buffer.from(bundle.studio));
assert.ok(!/github_pat_[a-z0-9_]{30,}|gh[pousr]_[a-z0-9]{26,}/i.test(Buffer.from(script).toString()));
const head=git("rev-parse","HEAD").toString().trim(),tree=git("rev-parse","HEAD^{tree}").toString().trim();
const entries=git("ls-tree","-r","HEAD").toString().trim().split("\n").map(line=>{
  const [mode,type,sha,path]=line.split(/\s+/);return {mode,type,sha,path};
});
const paths=entries.filter(e=>/^d\/[0-9a-f]{16}\/index\.html$/.test(e.path));
assert.ok(paths.length>0);
const byHash=new Map(),source=new Map();
for(const entry of entries.filter(e=>e.path===".ultraslide.json"||e.path.startsWith("assets/")||paths.includes(e))){
  const bytes=git("cat-file","blob",entry.sha);
  byHash.set(entry.sha,bytes);source.set(entry.path,bytes);
}
const browser=await chromium.launch({args:["--disable-features=IsolateSandboxedIframes","--host-resolver-rules=MAP * ~NOTFOUND"],executablePath:[process.env.ACHMAGE_BROWSER,"C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe","/usr/bin/chromium"].find(p=>p&&existsSync(p))});
const errors=[],denied=[];
try{
  const context=await browser.newContext({viewport:{width:1280,height:820}});
  await context.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());
    const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,OPTIONS","access-control-allow-headers":"authorization,accept,content-type,x-github-api-version,cache-control,pragma"};
    if(req.method()==="OPTIONS")return route.fulfill({headers,status:204});
    if(req.method()!=="GET"){denied.push(req.method());return route.abort()}
    if(u.origin==="https://api.github.com"){
      const json=json=>route.fulfill({headers,json});
      const prefix="/repos/"+owner+"/"+name;
      const rel=u.pathname.slice(prefix.length);
      if(u.pathname==="/user")return json({login:owner});
      if(u.pathname===prefix)return json({owner:{login:owner},name,id,default_branch:branch,private:false,permissions:{push:true},has_pages:true});
      if(rel.startsWith("/git/ref/heads/"))return json({object:{sha:head}});
      if(rel==="/git/commits/"+head)return json({tree:{sha:tree}});
      if(rel==="/git/trees/"+tree)return json({tree:entries,truncated:false});
      if(rel.startsWith("/git/blobs/")){
        const sha=rel.split("/").at(-1);
        if(byHash.has(sha))return json({sha,content:byHash.get(sha).toString("base64"),encoding:"base64"});
      }
    }
    if(u.href.startsWith(root)){
      let key=u.pathname.slice(new URL(root).pathname.length);
      if(key.endsWith("/"))key+="index.html";
      const body=files[key]??source.get(key);
      if(body){
        const type={html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",png:"image/png",webp:"image/webp",jpeg:"image/jpeg",woff2:"font/woff2"}[key.split(".").at(-1)];
        return route.fulfill({headers,body:Buffer.from(body),contentType:type});
      }
    }
    if(u.hostname==="achmage-fonts.laguna821-c08.workers.dev")return route.fulfill({headers,body:readFileSync("src/assets/PretendardVariable-1.3.9.woff2"),contentType:"font/woff2"});
    denied.push(u.hostname);return route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(14000);
  page.on("pageerror",e=>{errors.push(e.name);console.error(e.message.slice(0,180),e.stack?.slice(0,460))});
  page.on("console",m=>{if(m.type()==="error")console.error("Browser diagnostic",m.text().slice(0,115).replace(/[a-f0-9]{16,}/g,"…"))});
  const reports=[];
  for(const entry of paths){
    const raw=source.get(entry.path).toString(),deck=entry.path.split("/")[1];
    const count=raw.match(/class="slide"/g)?.length??0;
    assert.ok(count>0&&raw.includes('id="ultra-edit"'));
    await page.goto(root+"studio/?deck="+deck+"&page=1");
    await page.locator("#studio-password").waitFor();
    if(await page.locator("#studio-token").isVisible()){
      await page.locator("#studio-token").fill("github_pat_"+"FIXTURE".repeat(6));
      await page.locator("#studio-confirm").fill("test device password");
    }
    await page.locator("#studio-password").fill("test device password");
    await page.locator("#studio-submit").click();
    await page.frameLocator("#studio-editor iframe").locator("#web-count").waitFor();
    assert.equal(await page.locator("#studio-editor iframe").getAttribute("sandbox"),"allow-scripts");
    await page.locator("#studio-full").click();
    await page.locator("#studio7 .stage .box").first().waitFor().catch(async e=>{console.log("Status",await page.locator("#studio-status").textContent(),errors,denied);throw e});
    const visible=await page.locator("#studio7").evaluate(el=>{
      const root=el.shadowRoot;
      return {counter:root.querySelector(".bottom").textContent.match(/\d+ \/ \d+/)?.[0],boxes:root.querySelectorAll(".stage .box").length,
        backdrop:!!root.querySelector(".stage .backdrop"),width:root.querySelector(".stage .plate").clientWidth};
    });
    assert.equal(visible.counter,"1 / "+count);
    const stats=await page.locator("#studio7 .thumb").evaluateAll(thumbs=>thumbs.map(t=>({
      boxes:t.querySelectorAll(".box").length,backdrop:!!t.querySelector(".backdrop"),images:t.querySelectorAll(".box img").length
    })));
    assert.equal(stats.length,count);
    if(count<24){
      assert.ok(stats.every(t=>t.boxes>0));
      console.log("Pages with background, images, objects",stats.filter(t=>t.backdrop).length,stats.reduce((n,t)=>n+t.images,0),stats.reduce((n,t)=>n+t.boxes,0));
    }
    if(raw.includes("data-backdrop"))assert.ok(visible.backdrop);
    assert.ok(visible.width>300);
    assert.ok(await page.locator("#studio-publish").isDisabled());
    reports.push({count,...visible});
  }
  console.log("Replica capture",reports);
  assert.deepEqual(errors,[]);assert.deepEqual(denied,[]);
  console.log("PASS local Pages replica",JSON.stringify({head,reports,integrity,bytes:script.length}));
  if(process.argv.includes("--live")){
    const live=await chromium.launch({executablePath:[process.env.ACHMAGE_BROWSER,"C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe","/usr/bin/chromium"].find(p=>p&&existsSync(p))});
    try{
      const context=await live.newContext({viewport:{width:390,height:844},hasTouch:true});
      const blocked=[];
      await context.route("**/*",async route=>{
        const request=route.request();
        if(request.method()!=="GET"||request.headers().authorization){blocked.push(request.method());return route.abort()}
        if(request.url().startsWith(root)||request.url().startsWith("https://achmage-fonts.laguna821-c08.workers.dev/"))return route.continue();
        return route.abort();
      });
      const viewer=await context.newPage();
      for(const entry of paths){
        const deck=entry.path.split("/")[1];
        const response=await viewer.goto(root+"d/"+deck+"/",{waitUntil:"domcontentloaded"});
        assert.equal(response.status(),200);
        assert.ok((await response.body()).equals(source.get(entry.path)));
        const dock=viewer.locator("#dock");
        if(!await viewer.locator("#ultra-edit").isVisible()||!await viewer.locator("#dock.open,#dock.pinned").count()){
          await dock.tap({position:{x:10,y:2},timeout:5000});
        }
        console.log("Viewer controls",await dock.getAttribute("class"),await viewer.locator("#ultra-edit").isVisible());
        const [studio]=await Promise.all([context.waitForEvent("page",{timeout:12000}),viewer.locator("#ultra-edit").tap({timeout:9000})]);
        await studio.locator("#studio-token").waitFor({timeout:15000});
        assert.equal(studio.url(),root+"studio/?deck="+deck+"&page=1");
        assert.equal(await studio.locator('meta[name="ultra-studio"]').getAttribute("content"),"7");
        assert.equal(await studio.locator("#studio-code").getAttribute("integrity"),integrity);
        assert.equal(await studio.locator("#studio-token").inputValue(),"");
        assert.equal(await studio.locator("#studio-submit").innerText(),"등록하고 편집하기");
        await studio.close();
      }
      assert.deepEqual(blocked,[]);
      console.log("PASS live mobile public viewer to Studio 7 device registration, original HTML bytes, SRI and page number, no token or write");
    }finally{await live.close()}
  }
}finally{await browser.close()}
