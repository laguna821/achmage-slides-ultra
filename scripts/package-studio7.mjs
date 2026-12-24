// Package only the staged plugin and the current, integrity-checked static site.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import assert from "node:assert/strict";
import { zipSync, unzipSync } from "fflate";

const dir = "build/studio7";
const target = join(dir, "delivery");
const read = (path) => readFileSync(path);
const sha = data => createHash("sha256").update(data).digest("hex");
const meta = JSON.parse(read("manifest.json"));
assert.ok(/^7\.\d+\.\d+$/.test(meta.version));
const notes = read("docs/release/" + meta.version + ".md");
const plugin = {};
for (const name of ["main.js", "styles.css", "manifest.json"]) {
  const data = read("build/v7/review/" + name);
  assert.equal(data.toString("utf8"), read(name).toString("utf8").replaceAll("\r\n","\n"));
  assert.ok(notes.includes(sha(data)), "Release digest mismatch for " + name);
  plugin[name] = data;
}
assert.ok(plugin["main.js"].length < 10_000_000);
const web = Object.fromEntries(["index.html","sw.js"].map(f => [f, read(join(dir, "web", f))]));
const match = /integrity="sha256-([^"]+)" src="\.\/(studio-[a-f0-9]{16}\.js)"/.exec(web["index.html"].toString());
assert.ok(match);
const [,integrity,asset] = match;
const code = read(join(dir, "web", asset));
assert.equal(Buffer.from(sha(code), "hex").toString("base64"), integrity);
assert.equal(asset,"studio-" + sha(code).slice(0,16) + ".js");
assert.ok(web["sw.js"].includes(asset));
web[asset] = code;
const single = read(join(dir,"Slides-Studio-7.html"));
assert.ok(single.includes(code.toString().replaceAll(/<\/script/gi,"<\\/script")));
assert.ok(!single.includes("<script src="));
function pack(files) {
  const archive = zipSync(files, {level:6, mtime:new Date(2000,0,1)});
  const decoded = unzipSync(archive);
  assert.deepEqual(Object.keys(decoded).sort(), Object.keys(files).sort());
  for (const [key,data] of Object.entries(files)) assert.ok(Buffer.from(decoded[key]).equals(data),key);
  return archive;
}
const files = {
  ["Achmage-Slides-Ultra-" + meta.version + ".zip"]:pack(plugin),
  "Studio-7-web.zip":pack(web),
  "Slides-Studio-7.html":single,
  "Studio-example.asudesign":read(join(dir,"Studio-example.asudesign")),
  "README.md":notes,
};
mkdirSync(target,{recursive:true});
const hashes=[];
for (const [name,data] of Object.entries(files)) {
  const path=join(target,name);
  writeFileSync(path,data);
  assert.equal(sha(read(path)),sha(data));
  hashes.push(sha(data)+"  "+name);
  console.log(name, data.length);
}
writeFileSync(join(target,"SHA256SUMS.txt"),hashes.join("\n")+"\n");
console.log("PASS · staged plugin, current web assets, standalone code and ZIP contents verified");

if (process.argv.includes("--browser")) {
  const {createServer} = await import("node:http");
  const {existsSync} = await import("node:fs");
  const {chromium} = await import("playwright-core");
  const executablePath = [
    process.env.CHROME_PATH,process.env.ACHMAGE_BROWSER,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/chromium","/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(p=>p&&existsSync(p));
  const site = unzipSync(read(join(target,"Studio-7-web.zip")));
  const requests=[];
  const server=createServer((req,res)=>{
    const path=req.url==="/studio/"?"index.html":req.url.slice("/studio/".length);
    if(!req.url.startsWith("/studio/")||!Object.hasOwn(site,path)){
      res.writeHead(404);res.end();return;
    }
    requests.push(path);
    res.writeHead(200,{"Content-Type":path.endsWith(".js")?"application/javascript":"text/html; charset=UTF-8","Cache-Control":"no-store"});
    res.end(site[path]);
  });
  const browser=await chromium.launch({executablePath,headless:true,args:["--disable-background-networking","--disable-gpu","--renderer-process-limit=2"]});
  try{
    await new Promise((ok,fail)=>server.once("error",fail).listen(0,"127.0.0.1",ok));
    const base="http://127.0.0.1:"+server.address().port+"/studio/";
    const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base);
    await page.locator(".stage .parts").waitFor();
    // In production the HTTPS shell registers this worker automatically.
    // The local HTTP harness exercises the very same installed worker.
    await page.evaluate(async()=>{
      await navigator.serviceWorker.register("./sw.js",{scope:"./"});
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    const served=requests.length;
    await context.setOffline(true);
    await page.reload();
    await page.locator(".stage .parts").waitFor();
    await page.getByRole("button",{name:"＋ 삽입",exact:true}).tap();
    await page.locator(".search").fill("막대");
    await page.locator(".choice .viz").first().waitFor();
    assert.equal(requests.length,served);
    assert.deepEqual(errors,[]);
    assert.ok(requests.includes(asset)&&requests.includes("sw.js")&&requests.includes("index.html"));
    console.log("PASS · unpacked site on loopback, service worker, offline touch reload and chart search");
  } finally {
    await browser.close();
    server.closeAllConnections();server.close();
  }
}
