// Load the three shipped files in isolation. Only Obsidian and desktop
// built-ins are supplied by the harness. All documents are synthetic.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { chromium } from "playwright-core";
import { presentationStyles } from "./build-assets.mjs";
import { studioPackage } from "./build-studio.mjs";

const read = (path) => readFileSync(path, "utf8");
const files = ["main.js", "styles.css", "manifest.json"];
const installation = Object.fromEntries(files.map((name) => {
  const bytes = readFileSync(name);
  return [name, { bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }];
}));
const js = read(files[0]), css = read(files[1]), manifest = JSON.parse(read(files[2]));
assert.ok(files.every(name => installation[name].bytes > 0));
assert.ok(css.replaceAll("\r\n", "\n") === presentationStyles().css, "Rebuild styles.css");
const scenes = ["signature", "hallym", "spectrum", "bloom", "mono", "oxide"];
const fonts = [...(read("src/assets/fonts.generated.ts") + read("src/v2/fonts.ts"))
  .matchAll(/data:font\/woff2;base64,[a-zA-Z0-9+/=]+/g)].map(([url]) => url);
assert.equal(fonts.length, 3);
const names = [...scenes, "mono-dark", "oxide-dark", "signature-dark", "hallym-dark", "spectrum-light", "bloom-dark"];
const images = names.map(name => readFileSync("src/assets/scenes/" + name + ".webp"));
const imageBytes = images.reduce((n, image) => n + image.length, 0);
assert.ok(imageBytes <= 1_050_000, "Offline background budget exceeded");
const urls = [...fonts, ...images.map(image => "data:image/webp;base64," + image.toString("base64"))];
const block = css.replaceAll("\r\n", "\n").split("/* ASU visuals:begin */")[1].split("/* ASU visuals:end */")[0];
const packed = [...block.matchAll(/^\/\* (font\/woff2|image\/webp|ko-prefix) dict91:(\d+):(.+) \*\/$/gm)];
assert.equal(packed.length, urls.length + 1);
const digits = [...Array(94)].map((_, i) => String.fromCharCode(33+i)).filter(c => !['"', "'", "\\"].includes(c)).join("");
function recover(length, encoded) {
  const binary = Buffer.alloc(Number(length));
  assert.equal(encoded.length, Math.ceil(8 * binary.length / 13) * 2);
  for (let j=0; j < encoded.length; j += 2) {
    const bits = digits.indexOf(encoded[j]) + digits.indexOf(encoded[j+1]) * 91;
    assert.ok(bits >= 0 && bits < 8192);
    const offset = j/2 * 13;
    for (let b=0; b<13; b++) {
      const k=offset+b;
      if (k < binary.length * 8) binary[k>>3] |= (bits >> b & 1) << (k%8);
      else assert.equal(bits >> b & 1, 0);
    }
  }
  return binary;
}
const resources = packed.map(([, kind, size, data]) => ({
  kind, bytes: recover(size, data.replaceAll("* /", "*/")),
}));
for (const [i, url] of urls.entries()) {
  const resource = resources[i];
  assert.equal("data:" + resource.kind + ";base64," + resource.bytes.toString("base64"), url);
  assert.ok(!js.includes(url), "Visual payload duplicated in main.js");
}
const prefix = resources[urls.length];
assert.equal(prefix.kind, "ko-prefix");
assert.ok(Buffer.byteLength(js) < 10_000_000, "Editor bundle budget exceeded");
for (const [file, {bytes}] of Object.entries(installation)) if (bytes >= 5_000_000) console.warn(file, "exceeds Sync Standard size");

// Every binary table in the plugin must be a JSON literal from the corresponding
// checked-in module or the lockfile-pinned KaTeX font metrics. Never run input.
const tables = [...js.matchAll(/["']table91:(\d+):([^"']+)["']/g)];
const catalog = [...read("src/v3/selectionIndex.ts").replaceAll("\r\n","\n")
  .matchAll(/^export const (\w+): [^\n]+? = ([\s\S]*?);$/gm)].map(([, key, value]) => [key, JSON.parse(value)]);
catalog.push(["maps", JSON.parse(read("src/v3/geodata.ts").split("export const maps=")[1].trim())]);
catalog.push(["metrics", JSON.parse(read("node_modules/katex/dist/katex.mjs")
  .split("var fontMetricsData = ")[1].split("\n};")[0] + "\n}")]);
const verified = new Set();
const syncTables = tables.map(([, length, encoded]) => {
  const bytes = recover(length, encoded);
  const raw = gunzipSync(bytes);
  const match = catalog.find(([, value]) => JSON.stringify(value) === raw.toString());
  assert.ok(match, "Non-canonical offline table");
  verified.add(match[0]);
  return { encoded: bytes.toString("base64"), unpacked: raw.toString("base64") };
});
for (const name of ["rules", "recipes", "maps", "metrics"]) assert.ok(verified.has(name), name);

// Independently recover every shipped model. The source artifacts are the
// original pinned gzip data and the raw signed role weights.
const source = [...read("src/v4/languageData.ts").matchAll(/(?:wasm|ko|en): "([^"]+)"/g)]
  .map(([, encoded]) => gunzipSync(Buffer.from(encoded, "base64")));
source.push(Buffer.from(read("src/v4/roleData.ts").match(/ROLE_DATA="([^"]+)"/)[1], "base64"));
const payloads = [...js.matchAll(/["']([a-zA-Z0-9+/=]{10000,})["']/g)].map(([, s]) => s);
// Verify the deployment archive byte-for-byte separately from the 4 models.
const { packed: studio } = await studioPackage();
assert.equal(Buffer.from(studio, "base64")[9], 255, "Archive must use a platform-neutral gzip header");
assert.equal(payloads.filter(p=>p===studio).length, 1, "Expected the matching Studio distribution");
payloads.splice(payloads.indexOf(studio),1);
const dictionaries = [...js.matchAll(/["']dict91:(\d+):([^"']+)["']/g)];
assert.equal(dictionaries.length, 2);
for (const [, length, encoded] of dictionaries) {
  const part = recover(length, encoded);
  const ko = Buffer.concat([prefix.bytes, part]);
  payloads.push((ko.equals(source[1]) ? ko : part).toString("base64"));
}
assert.equal(payloads.length, 4);
assert.equal(source.length, 4);
let role;
for (const encoded of payloads) {
  const bytes = Buffer.from(encoded, "base64");
  let decoded = source[1]?.equals(bytes) ? bytes : gunzipSync(bytes);
  if (decoded !== bytes && decoded.length > 1000000) {
    const size = decoded.readUInt32LE();
    assert.equal(size % 16, 0);
    const lex = Buffer.alloc(size);
    for (let j = 0; j < size; j++) lex[j] = decoded[4 + (j%16)*(size/16) + Math.floor(j/16)];
    const m = JSON.parse(decoded.subarray(4+size));
    assert.deepEqual(Object.keys(m.wordNet), ["adjective", "noun", "verb"]);
    for (const k of Object.keys(m.wordNet)) {
      const { default: original } = await import("../node_modules/wink-eng-lite-web-model/dist/wn-" + k + "-exceptions.js");
      assert.deepEqual(m.wordNet[k], { ...original });
    }
    delete m.wordNet;
    assert.equal(m["eng-core-web-model.json"].lexicon, "");
    m["eng-core-web-model.json"].lexicon = lex.toString("base64");
    decoded = Buffer.from(JSON.stringify(m));
  }
  const index = source.findIndex((x) => x?.equals(decoded));
  assert.ok(index >= 0, "Unexpected or altered model");
  if (index === 3) role = { encoded, unpacked: decoded.toString("base64") };
  source[index] = null;
}
assert.ok(source.every((x) => x === null));
const chain=process.argv.includes("--studio7-chain");
const executablePath = [
  process.env.ACHMAGE_BROWSER, process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({ offline: true, serviceWorkers: "block" });
  const network = [], errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    if (route.request().url() === "https://local.invalid/")
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" });
    // Keep the multi-megabyte fixtures off the browser automation JSON pipe.
    // Only these exact local routes are fulfilled. All other requests fail.
    if (route.request().url() === "https://local.invalid/main.js")
      return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: js });
    if (route.request().url() === "https://local.invalid/styles.css")
      return route.fulfill({ contentType: "text/css; charset=utf-8", body: css });
    if (route.request().url() === "https://local.invalid/references.json")
      return route.fulfill({ json: urls });
    if(chain&&route.request().url()==="https://local.invalid/test-phone.asu")
      return route.fulfill({contentType:"application/octet-stream",body:readFileSync("build/studio7/phone.asu")});
    network.push(route.request().url());
    return route.abort();
  });
  await page.goto("https://local.invalid/");
  await page.evaluate(async () => {
    const style=document.createElement("style");
    style.textContent=await (await fetch("/styles.css")).text();
    document.head.append(style);
    window.fixtureCss=style.textContent;
  });
  await page.evaluate(({ role, syncTables }) => {
    window.activeDocument = document;
    Object.defineProperty(Document.prototype, "win", { get() { return this.defaultView; } });
    window.createEl = (tag) => document.createElement(tag);
    window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    window.module = { exports: {} };
    window.cleanups = [];
    window.analyzed = 0;
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", (e) => {
          if (e.data.result?.length) window.analyzed++;
        });
      }
    };
    const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    function encode(bytes) {
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(binary);
    }
    const host = {
      Platform: { isMobile: true }, Plugin: class {
        register(cb) { window.cleanups.push(cb); }
        loadData() { return null; }
        saveData() {}
        addCommand(command) { (this.commands??={})[command.id]=command; }
        registerEvent() {}
        registerView(_,factory) {this.fixtureView=factory}
        addSettingTab() {}
        addRibbonIcon() {}
      },
      ItemView: class {}, PluginSettingTab: class {}, FuzzySuggestModal: class { constructor(app){this.app=app} },
      Notice: class {constructor(msg){window.studioNotice=msg}},TFile: class {}, Modal: class {
        constructor(app) {this.app=app;this.modalEl=document.createElement("div");this.modalEl.innerHTML='<button class="modal-close-button"></button>';this.modalEl.addClass=cls=>this.modalEl.classList.add(cls);this.contentEl=this.modalEl;
          this.contentEl.createDiv=({cls})=>{const e=document.createElement("div");e.className=cls;this.contentEl.append(e);return e};this.contentEl.empty=()=>this.contentEl.replaceChildren()}
        open(){document.body.append(this.modalEl);this.onOpen()}
        close(){this.onClose();this.modalEl.remove()}
      },
      normalizePath: (s) => s,
    };
    window.require = (name) => {
      if (name === "obsidian") return host;
      throw Error("Unexpected import " + name);
    };
  }, { role, syncTables });
  await page.addScriptTag({ url: "/main.js" });
  assert.deepEqual(errors, [], "The installed bundle must load before testing its stylesheet");
  const result = await page.evaluate(async ({ manifest, scenes, names, chain }) => {
    const css=window.fixtureCss;
    const urls=await (await fetch("/references.json")).json();
    const check = (ok, label) => { if (!ok) throw Error(label); };
    const dir = ".test-config/plugins/custom-install";
    const load = async (styles) => {
      const plugin = new window.module.exports.default();
      plugin.manifest = { ...manifest, dir };
      plugin.app = { vault: { on() {}, adapter: { read(path) {
        check(path === dir + "/styles.css", "Unexpected file read");
        return Promise.resolve(styles);
      } } } };
      await plugin.onload();
      return plugin;
    };
    for (const invalid of ["", css.replace("font/woff2", "font/woffX"), css.replace("image/webp", "image/bad!"),
      css.replace("ko-prefix", "ko-damaged")]) {
      const reason = await load(invalid).then(() => "", (e) => e.message);
      check(reason.includes("styles.css"), "Expected styles.css rejection, got " + (reason || "no error"));
    }
    // Instrument only WebP conversion. Do not count fonts or model work.
    let conversions = 0, nativeScenes = 0;
    const isScene = binary => binary.startsWith("RIFF") && binary.slice(8, 12) === "WEBP";
    const native = Uint8Array.prototype.toBase64;
    if (native) Uint8Array.prototype.toBase64 = function(...args) {
      if (isScene(String.fromCharCode(...this.subarray(0, 12)))) {
        conversions++;
        nativeScenes++;
      }
      return native.apply(this, args);
    };
    const encode = window.btoa;
    window.btoa = (binary) => {
      if (isScene(binary)) conversions++;
      return encode.call(window, binary);
    };
    const plugin = await load(css.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"));
    const startupScenes = conversions;
    check(plugin.commands["open-slide-preview"] && plugin.commands["export-html"] && plugin.commands["export-mp4"],"Legacy commands");
    const studio=plugin.commands["studio-7-new"];check(studio,"Studio command");
    await studio.callback();
    const root=document.querySelector(".asu-studio-mount")?.shadowRoot;
    check(root?.querySelector(".plate .parts"),"Mobile plugin editor did not open");
    const action=text=>[...root.querySelectorAll("button")].find(b=>b.textContent===text);
    action("파일").click();check(!action("MP4 저장 · 데스크톱"),"MP4 must not require a desktop module on touch hosts");
    root.querySelector(".panel button").click();action("닫기").click();
    check(!document.querySelector(".asu-studio-window"),"Studio did not close");
    if (chain) {
      const host=window.require("obsidian");
      const files=new Map([["phone.asu",await (await fetch("/test-phone.asu")).arrayBuffer()]]);
      const vault=plugin.app.vault;
      vault.adapter.exists=async name=>files.has(name);
      vault.createBinary=async (name,data)=>{check(!files.has(name),"overwritten project");files.set(name,data.slice(0))};
      vault.readBinary=async file=>files.get(file.name);
      vault.getFiles=()=>Array.from(files.keys(),name=>({name,path:name,extension:"asu"}));
      host.FuzzySuggestModal.prototype.setPlaceholder=()=>{};
      host.FuzzySuggestModal.prototype.open=function(){this.onChooseItem(this.getItems().at(-1))};
      const wait=async(fn,label)=>{
        for(let tries=0;tries<200;tries++){if(fn())return;await new Promise(done=>setTimeout(done,20))}
        throw Error(label+" · "+window.studioNotice+" · "+document.querySelector(".asu-studio-mount")?.shadowRoot?.querySelector(".toast")?.textContent);
      };
      for (const [mobile,before,after] of [[false,"55","63"],[true,"63","72"],[false,"72",null]]) {
        host.Platform.isMobile=mobile;host.Platform.isDesktop=!mobile;
        await studio.callback();
        const ui=document.querySelector(".asu-studio-mount").shadowRoot;
        const press=name=>{
          const b=[...ui.querySelectorAll("button")].find(b=>b.textContent===name);
          check(b,"Missing "+name);b.click();
        };
        press("파일");press("보관함에서 프로젝트 열기");
        await wait(()=>ui.querySelector(".stage .viz"),"Open the previous project");
        ui.querySelector(".inspector .stack .grow").click();press("데이터 편집");
        const cell=ui.querySelectorAll(".matrix tr")[1].querySelectorAll("input")[1];
        check(cell.value===before,"Wrong value "+cell.value+" expected "+before);
        if(after) {
          cell.value=after;cell.dispatchEvent(new Event("input",{bubbles:true}));cell.dispatchEvent(new Event("change",{bubbles:true}));
          press("적용");const size=files.size;press("저장");
          await wait(()=>files.size===size+1&&ui.querySelector(".bottom small")?.textContent==="저장됨","Vault save");
        }else ui.querySelector(".panel button").click();
        press("닫기");check(!document.querySelector(".asu-studio-window"),"Host did not close");
      }
      check(files.size===3,"Project count");
      const file={path:"demo.md",name:"demo.md",extension:"md",basename:"demo",parent:{path:"/"}},original="one source, two slides";
      vault.cachedRead=async()=>original;
      vault.getFileByPath=name=>files.has(name)?{name,path:name}:null;
      vault.modifyBinary=async(target,data)=>{check(files.has(target.path),"wrong update target");files.set(target.path,data.slice(0))};
      const iframe=document.createElement("iframe");document.body.append(iframe);
      const doc=iframe.contentDocument;
      doc.body.innerHTML='<main id="stage">'+["First","Second"].map((v,i)=>'<section class="slide" '+(i?"":"hidden")+'><div data-key="page-'+i+'" data-backdrop="blend" class="sheet body dark"><div class="scene"></div><div class="veil"></div><div class="area"><div class="headline"><h2>'+v+'</h2></div></div></div></section>').join("")+"</main>";
      const state={css:'.sheet{width:1920px;height:1080px;background:#070a1e;--accent:#5cf2ff;color:#f6f7ff}.area{padding:40px}.headline{height:920px}.scene{background-image:var(--preview-plate)}.veil{background-color:rgba(7,10,30,.15)}',background:'url("'+urls[3]+'")',reduce:false,pages:[{},{}],actions:{}};
      const local=new Map();
      plugin.app.loadLocalStorage=k=>local.get(k);
      plugin.app.saveLocalStorage=(k,v)=>local.set(k,v);
      const view=plugin.fixtureView({});
      Object.assign(view,{app:plugin.app,currentFile:file,exportSource:original,editable:true,iframe,mounted:{path:file.path,doc,state}});
      plugin.app.workspace={getActiveFile:()=>file,getLeavesOfType:()=>[{view}]};
      const open=async()=>{
        const launch=plugin.commands["studio-7-note"].checkCallback;
        launch(false);launch(false);
        await wait(()=>document.querySelector(".asu-studio-mount")?.shadowRoot?.querySelector(".stage .plate"),"Studio launch");
        check(document.querySelectorAll(".asu-studio-window").length===1,"duplicate modal");
        check(!document.querySelector(".asu-studio-window .modal-close-button"),"duplicate close icon");
        const root=document.querySelector(".asu-studio-mount").shadowRoot;
        check(root.querySelector(".bottom span").textContent==="2 / 2","retained frame and count");
        const plate=root.querySelector(".stage .plate");
        check(plate.classList.contains("playing")&&plate.querySelector(".backdrop")&&plate.style.getPropertyValue("--paper")==="#070a1e","background and playback");
        check(plate.querySelector(".original").shadowRoot.querySelector(".sheet.dark"),"original layer");
        return root;
      };
      const setText=(ui,value)=>{
        ui.querySelector(".inspector .stack .grow").click();
        const field=ui.querySelector(".inspector textarea");
        field.value=value;field.dispatchEvent(new Event("change",{bubbles:true}));
      };
      const saveClose=async ui=>{
        ui.querySelectorAll(".top button").forEach(b=>{if(["저장","닫기"].includes(b.textContent))b.click()});
        await wait(()=>!document.querySelector(".asu-studio-window"),"close after save");
        const review=document.querySelector(".asu-saved-view")?.shadowRoot;
        check(review&&review.querySelector("output").textContent==="2 / 2","saved review stays on slide");
        return review;
      };
      const first=await open();
      check(first.querySelectorAll(".stage .box.native").length===1,"original text on opening");
      check(first.querySelector(".stage .words").textContent==="Second","hidden frame preserved its label");
      [...first.querySelectorAll(".top button")].find(b=>b.textContent==="발표").click();
      check(first.querySelector(".player > div")?.shadowRoot?.querySelector(".original"),"native presentation");
      first.querySelector(".player > button").click();
      const hit=(ui,text)=>[...ui.querySelectorAll("button")].find(b=>b.textContent===text).click();
      hit(first,"＋ 삽입");const search=first.querySelector(".search");
      search.value="매개효과";search.dispatchEvent(new Event("input"));
      first.querySelector(".choice").click();
      check(first.querySelectorAll(".placement .plate").length===3,"packed cover gives placement previews");
      first.querySelector(".placement button").click();
      check(first.querySelectorAll(".stage .box").length===2,"cover beside diagram");
      check(first.querySelector(".stage .plate").getAnimations({subtree:true}).some(a=>a.id==="studio-node"),"inserted graph plays on original frame");
      first.querySelector('[aria-label="실행 취소"]').click();
      check(first.querySelectorAll(".stage .native").length===1,"cover undo retains original");
      const originalChoose=host.FuzzySuggestModal.prototype.open;
      host.FuzzySuggestModal.prototype.open=function(){this.onChooseItem(this.getItems()[0])};
      hit(first,"파일");hit(first,"이전 사본에서 요소 가져오기");
      await wait(()=>first.querySelector(".panel .warn")?.textContent.includes("직접 선택한 요소"),"older source copy warning");
      check(files.size===3&&first.querySelector(".bottom small").textContent==="Studio 7.0","no write on previous source selection");
      [...first.querySelectorAll(".panel button")].find(b=>b.textContent.includes("차트")).click();
      first.querySelector(".placement button").click();
      check(first.querySelector(".stage .viz")&&first.querySelectorAll(".stage .box").length===2,"import only selected chart");
      first.querySelector('[aria-label="실행 취소"]').click();
      host.FuzzySuggestModal.prototype.open=originalChoose;
      setText(first,"Changed once");
      let review=await saveClose(first);
      check(review.textContent.includes("Changed once"),"instant update");
      view.leaveReview(true);
      vault.read=async()=>original;
      const renderer=plugin.renderer;
      state.pages=[{key:"page-0",group:0,html:"First"},{key:"page-1",group:1,html:"Second"}];
      iframe.contentWindow.achmagePatch=()=>true;
      view.statusEl=document.createElement("div");
      plugin.renderer={renderMeasured:async()=>({preview:state,heldKeys:[],slideCount:2})};
      await view.renderCurrentFile();
      check(document.querySelector(".asu-saved-view")?.shadowRoot?.querySelector(".words")?.textContent==="Changed once","explicit preview refresh · "+view.statusEl.textContent);
      plugin.renderer=renderer;
      const again=await open();
      check(again.querySelector(".stage .words").textContent==="Changed once","read saved file on reopen");
      setText(again,"Changed twice");review=await saveClose(again);
      check(files.size===4&&files.has("demo.studio.asu")&&review.textContent.includes("Changed twice"),"update same project");
      [...review.querySelectorAll("button")].find(b=>b.textContent==="자동 렌더링으로 돌아가기").click();
      check(!document.querySelector(".asu-saved-view")&&!iframe.classList.contains("asu-showing-edit"),"original preview available");
      plugin.renderer={renderMeasured:async()=>({preview:state,heldKeys:[],slideCount:2})};
      await view.renderCurrentFile();
      check(!document.querySelector(".asu-saved-view")&&files.size===4,"auto mode survives refresh without losing edits");
      view.resumeSaved();check(document.querySelector(".asu-saved-view")?.shadowRoot?.textContent.includes("Changed twice"),"switch back to saved edits");
      plugin.renderer=renderer;
      const dirty=await open();
      hit(dirty,"자동본 복원");dirty.querySelector(".placement button").click();
      check(dirty.querySelector(".stage .words").textContent==="Second","restored original frame");
      dirty.querySelector('[aria-label="실행 취소"]').click();
      check(dirty.querySelector(".stage .words").textContent==="Changed twice","undo restore");
      const beforeRestore=files.get("demo.studio.asu");
      hit(dirty,"자동본 복원");dirty.querySelector(".placement button:last-child").click();
      check(dirty.querySelector(".stage .words").textContent==="Changed twice","whole restore needs confirmation");
      hit(dirty,"전체 복원");
      check(dirty.querySelector(".stage .words").textContent==="Second"&&files.get("demo.studio.asu")===beforeRestore,"whole restore does not write until saved");
      dirty.querySelector('[aria-label="실행 취소"]').click();
      check(dirty.querySelector(".stage .words").textContent==="Changed twice","undo whole restore");
      setText(dirty,"unsaved");dirty.querySelector(".close-studio").click();
      check(dirty.querySelector(".panel")?.textContent.includes("저장하지 않은"),"dirty close confirmation");
      dirty.querySelector(".panel .danger").click();view.leaveReview(true);
      const stable=files.get("demo.studio.asu");
      const stale=await open();setText(stale,"local edit");
      files.set("demo.studio.asu",files.get("phone.asu"));
      [...stale.querySelectorAll(".top button")].find(b=>b.textContent==="저장").click();
      await wait(()=>stale.querySelector(".toast")?.textContent?.includes("다른 곳"),"conflict warning");
      check(files.get("demo.studio.asu")===files.get("phone.asu"),"conflicting version preserved");
      stale.querySelector(".close-studio").click();stale.querySelector(".panel .danger").click();
      files.set("demo.studio.asu",stable);
      const upgraded=await open();
      hit(upgraded,"애니메이션");
      const trigger=upgraded.querySelector('[aria-label="시작 방식"]');
      trigger.value="click";trigger.dispatchEvent(new Event("change"));
      hit(upgraded,"순서 적용");hit(upgraded,"내 디자인");hit(upgraded,"개인 디자인 보관함");
      await wait(()=>upgraded.querySelector(".library-grid"),"device library");
      hit(upgraded,"장표 저장");await wait(()=>upgraded.querySelector(".design-card"),"local design write");
      const patterns=local.get("achmage-slides-ultra:device-designs-v1");
      check(patterns.includes("asudesign")&&!patterns.includes("Changed twice")&&!patterns.includes("one source"),"no note in design");
      upgraded.querySelector(".library-panel button").click();
      hit(upgraded,"저장");await wait(()=>upgraded.querySelector(".bottom small")?.textContent==="저장됨","save with version 2");
      const oldName=Array.from(files.keys()).find(k=>k.startsWith("demo.studio.v1-"));
      check(oldName&&files.get(oldName).byteLength===stable.byteLength&&new Uint8Array(stable).every((v,i)=>v===new Uint8Array(files.get(oldName))[i]),"v1 backup preserved");
      const transitioned=files.get("demo.studio.asu");check(transitioned!==stable,"version upgrade");
      upgraded.querySelector(".close-studio").click();await wait(()=>!document.querySelector(".asu-studio-window"),"close upgraded");
      const advanced=document.querySelector(".asu-saved-view").shadowRoot;
      check(advanced.querySelector("output").textContent.includes("단계 0/1")&&advanced.querySelector(".box").inert,"automatic versus manual step");
      advanced.querySelector('[aria-label="다음 장표"]').click();
      check(!advanced.querySelector(".box").inert&&advanced.querySelector("output").textContent.includes("단계 1/1"),"plugin next step");
      host.Platform.isMobile=true;host.Platform.isDesktop=false;
      const phone=await open();hit(phone,"파일");
      check(phone.querySelector(".panel")?.textContent.includes("모바일 앱 베타"),"mobile app beta disclosure");
      phone.querySelector(".panel button").click();
      hit(phone,"내 디자인");hit(phone,"개인 디자인 보관함");
      await wait(()=>phone.querySelector(".design-card"),"mobile local designs on reopen");
      phone.querySelector(".library-panel button").click();phone.querySelector(".close-studio").click();
      check(files.get("demo.studio.asu")===transitioned,"reopen without overwrite");
      console.log("PASS · mock plugin v1 backup, device designs, presentation click steps and mobile reopen");
      view.leaveReview(true);
      file.path="figures.md";view.mounted.path=file.path;
      const region=view.mounted.doc.querySelector(".slide:not([hidden]) .area");
      const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 240" width="640" height="240"><rect x="10" y="12" width="120" height="48" fill="#18558a"/></svg>';
      region.innerHTML=["known","unresolved"].map(key=>'<figure class="chart viz" data-figure="'+key+'" data-viz="ztd:bar"><figcaption>합성 예시</figcaption>'+svg+'</figure>').join("");
      view.mounted.state.entries=[{key:"known",visual:{head:["항목","값"],rows:[["가","12"],["나","23"]],patch:{}}}];
      const figures=await open();
      check(figures.querySelector(".stage .box .viz")&&figures.querySelector(".stage .box img"),"source linked chart and frozen fallback · "+figures.querySelector(".stack")?.textContent+" · "+figures.querySelectorAll(".stage .box img").length);
      const objectList=figures.querySelectorAll(".stack .grow");
      objectList[0].click();check(figures.querySelector(".inspector").textContent.includes("차트 세부 설정"),"automatic chart controls");
      objectList[1].click();check(figures.querySelector(".inspector").textContent.includes("원자료와 일치하는 표"),"unsupported chart reason");
      figures.querySelector(".close-studio").click();
      iframe.remove();
      console.log("PASS · native frames · edit/close/refresh · single linked file · dirty guard");
      host.Platform.isMobile=true;host.Platform.isDesktop=false;
    }
    check(startupScenes === 0, "Startup must not convert an unopened theme");
    const visual = Array.from(document.querySelectorAll("style"), s => s.textContent)
      .find(s => s.includes('data:font/woff2;base64,'));
    check(visual && (visual.match(/@font-face\{/g) ?? []).length === 3, "Host font rules");
    check(!visual.includes("data:image/webp"), "Host must not preload all scenes");
    const used = [...visual.matchAll(/url\("(data:[^"]+)"\)/g)].map(m => m[1]);
    check(used.length === 3 && used.every((url,i) => urls[i] === url), "Reconstructed host fonts");
    const ready = Array.from(document.fonts).filter((f) => f.status === "loaded");
    check(ready.length >= 3, "Host font registration failed");
    const current = plugin.settings.tier3WashMode;
    const thumbnails = new Set();
    for (const mode of ["light", "dark", "auto"]) {
      // Exercise the original binary-string fallback on hosts with both paths.
      if (native && mode === "dark") Uint8Array.prototype.toBase64 = undefined;
      plugin.settings.tier3WashMode = mode;
      for (const key of scenes) {
        const dark = mode === "dark" || (mode === "auto" && ["signature","hallym","spectrum","oxide"].includes(key));
        const name = key === "spectrum" ? (dark ? key : "spectrum-light") : dark ? key + "-dark" : key;
        const url = plugin.sceneThumbnail(key);
        check(url === urls[3 + names.indexOf(name)], mode + " " + key + " thumbnail bytes");
        thumbnails.add(url);
        check(plugin.sceneThumbnail(key) === url && conversions === thumbnails.size, "Lazy scene cache: " + name);
        const image = new Image();
        image.src = url;
        await image.decode();
        check(image.naturalWidth === 1672 && image.naturalHeight === 941, name + " dimensions");
      }
    }
    window.btoa = encode;
    if (native) Uint8Array.prototype.toBase64 = native;
    check(nativeScenes === (native ? scenes.length : 0), "Unexpected native conversion count");
    plugin.settings.tier3WashMode = current;
    check(thumbnails.size === names.length, "Missing or duplicated theme background");
    const input = "# 작은 정원\n\n작년에는 12그루를 심었다. 올해는 18그루를 심었다.\n\nThe team planted 18 trees in 2025.";
    const options = { host: document, title: "Garden", captureVideoArtifact: true };
    const counts = [];
    for (const [index, key] of scenes.entries()) {
      const settings = { ...plugin.settings, semanticSelection: "baseline", defaultTheme: key,
        tier3WashMode: key === "spectrum" ? "dark" : "light", cacheLayouts: false };
      plugin.renderer.updateSettings(settings);
      const photo = urls[index + 3];
      const deck = await plugin.renderer.renderMeasured(input, plugin.app.vault, options);
      const video = deck.videoArtifactDraft;
      check(video.frames.length === deck.slideCount && deck.slideCount > 0, key + " frames");
      const expected = [urls[0], urls[1], photo];
      if (index === 2 || index === 3) expected.push(urls[2]);
      for (const source of [deck.html, video.sharedCss]) {
        for (const url of expected) check(source.includes(url), key + " asset missing");
        check(!source.includes("styles.css"), key + " depends on installed stylesheet");
      }
      const frame = document.createElement("iframe");
      const ready = new Promise((resolve) => { frame.onload = resolve; });
      // Load the actual offline HTML as a file without a multi-MB srcdoc attribute.
      const url = URL.createObjectURL(new Blob([deck.html], {type:"text/html;charset=utf-8"}));
      frame.src = url;
      document.body.appendChild(frame);
      await ready;
      const doc = frame.contentDocument;
      await Promise.all([...doc.fonts].map((face) => face.load()));
      check(doc.fonts.size === expected.length - 1, key + " exported fonts");
      const image = new Image();
      image.src = photo;
      await image.decode();
      check(image.naturalWidth > 0 && doc.querySelector(".sheet"), key + " exported slide");
      counts.push(deck.slideCount);
      frame.remove();
      URL.revokeObjectURL(url);
    }
    plugin.renderer.updateSettings({ ...plugin.settings, defaultTheme:"bloom" });
    const override = urls[4];
    plugin.renderer.setTier3ResolvedOverrides({ bloom: override });
    const custom = await plugin.renderer.renderMeasured(input, plugin.app.vault, options);
    check(custom.html.includes(override) && custom.videoArtifactDraft.sharedCss.includes(override), "Local override");
    for (const cleanup of window.cleanups.reverse()) cleanup();
    check(!Array.from(document.querySelectorAll("style")).some(s => s.textContent === visual),
      "Host styles survived unload");
    return { counts, hostFonts: ready.length, analyzed: window.analyzed, startupScenes, conversions, nativeScenes };
  }, { manifest, scenes, names, chain });
  if(chain)console.log('PASS · offline file chain · web PC 41 → touch 55 → Obsidian desktop mock 63 → mobile mock 72 → desktop mock 72');
  assert.ok(result.analyzed > 0, "No successful analysis in the shipped worker");
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ installation, total: Object.values(installation).reduce((n, item) => n + item.bytes, 0),
    models: 4, fonts: 3, scenes: names.length, imageBytes, network: network.length, ...result }, null, 2));
} finally {
  await browser.close();
}
