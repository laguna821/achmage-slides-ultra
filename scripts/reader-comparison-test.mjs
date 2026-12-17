import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {Script} from "node:vm";
import {readCaptures, createKit} from "./reader-comparison.mjs";

const hash = value => createHash("sha256").update(value).digest("hex");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const folders = ["privateA", "privateB", "privateC"];
const ids = "neutral all last en-all en-last proof conflict en-conflict comparison quote path definition".split(" ");
function capture(i) {
  return {
    sha: hash("revision" + i).slice(0, 40), main: hash("main" + i), errors: [], requests: [],
    results: ids.map(id => ({
      id, input: hash(id), pages: Array.from({length: id === "proof" && i === 2 ? 2 : 1},
        () => ({image: hash(png), text: "DO_NOT_SHARE", review: {status: "DO_NOT_SHARE"}})),
    })),
  };
}
function fixtures(mutate = () => {}, image = png) {
  const docs = folders.map((_, i) => capture(i));
  mutate(docs[2], docs[0]);
  const files = new Map();
  for (const [i, doc] of docs.entries()) {
    files.set(join(folders[i], "comparison.json"), Buffer.from(JSON.stringify(doc)));
    for (const {id, pages} of doc.results) for (const k of pages.keys())
      files.set(join(folders[i], id + "-" + k + ".png"), image);
  }
  return readCaptures(folders, file => files.get(file));
}

assert.throws(() => fixtures(doc => doc.results.pop()), /문항/);
assert.throws(() => fixtures(doc => doc.results.push(doc.results[0])), /문항/);
assert.throws(() => fixtures(doc => doc.results[0].id = "../escape"), /문항/);
assert.throws(() => fixtures(doc => doc.results[0].input = hash("other")), /원고/);
assert.throws(() => fixtures(doc => doc.results[0].pages.length = 0), /화면/);
assert.throws(() => fixtures(doc => doc.results[0].pages[0].image = hash("other")), /PNG/);
assert.throws(() => fixtures(doc => doc.sha = "HEAD"), /sha/);
assert.throws(() => fixtures((doc, first) => doc.main = first.main), /main/);
assert.throws(() => fixtures(doc => doc.requests.push("network")), /오류/);
assert.throws(() => fixtures(doc => doc.errors.push("error")), /오류/);
const invalid = Buffer.from("not an image");
assert.throws(() => fixtures(doc => doc.results[0].pages[0].image = hash(invalid), invalid), /PNG/);

function generate(options = {}) {
  const files = new Map();
  createKit(fixtures(doc => doc.results.reverse()), {seed: "locked", ...options}, (path, data) => {
    assert(!files.has(path));
    files.set(path, data);
  });
  return {files, key: JSON.parse(files.get("admin/key.json")), protocol: JSON.parse(files.get("admin/protocol.json"))};
}
const {files, key, protocol} = generate();
assert.equal(key.assignments.length, 45);
assert.equal(protocol.status, "unconfirmed");
assert.equal(protocol.glimpseMs, 5000);
assert.equal(key.protocolSha256, hash(files.get("admin/protocol.json")));
assert.deepEqual(key, generate().key);
assert.notEqual(key.study, generate({seed: "other"}).key.study);
assert.notEqual(key.study, generate({glimpseMs: 3000}).key.study);
assert.equal(generate({preview: true}).key.assignments.length, 3);
assert.throws(() => generate({glimpseMs: -1}), /노출/);

const counts = new Map(), positions = new Map(), tokens = new Set();
for (const packet of key.assignments) {
  const dir = "participants/" + packet.code + "/";
  const html = files.get(dir + "index.html");
  assert.equal(hash(html), packet.htmlSha256);
  assert(!/DO_NOT_SHARE|private[ABC]|en-conflict|https?:|fetch\(|XMLHttpRequest/.test(html));
  for (const build of key.builds) {
    assert(!html.includes(build.sha) && !html.includes(build.main));
  }
  assert.match(html, /connect-src 'none'/);
  new Script(html.match(/<script>([\s\S]+)<\/script>/)[1]);
  assert.equal(packet.items.length, 6);
  assert.equal(new Set(packet.items.map(row => row.family)).size, 6);
  assert.equal(packet.items.filter(row => ids.slice(0, 5).includes(row.id)).length, 1);
  assert.equal(packet.items.filter(row => ids.slice(5, 8).includes(row.id)).length, 1);
  for (const i of [0, 1, 2]) assert.equal(packet.items.filter(row => row.build === i).length, 2);
  for (const [position, row] of packet.items.entries()) {
    assert(!tokens.has(row.token));
    tokens.add(row.token);
    assert(html.includes(row.token) && !html.includes(row.input));
    assert.equal(row.input, hash(row.id));
    assert.equal(row.pages.length, row.id === "proof" && row.build === 2 ? 2 : 1);
    for (const page of row.pages) {
      assert.match(page.file, /^[a-f0-9]+\.png$/);
      assert.equal(hash(files.get(dir + page.file)), page.image);
      assert(html.includes(page.file));
    }
    const k = row.id + ":" + row.build;
    counts.set(k, (counts.get(k) ?? 0) + 1);
    const p = row.family + ":" + position;
    positions.set(p, (positions.get(p) ?? 0) + 1);
  }
}
assert.equal(positions.size, 36);
for (const count of positions.values()) assert([7, 8].includes(count));
for (const [i, id] of ids.entries()) for (const build of [0, 1, 2])
  assert.equal(counts.get(id + ":" + build), i < 5 ? 3 : i < 8 ? 5 : 15);

async function exercise(packet, automated) {
  const html = files.get("participants/" + packet.code + "/index.html");
  const ui = Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(([, id]) => [id, {
    add() {}, focus() {}, replaceChildren(...children) { this.children = children; },
  }]));
  let clock = 0, timeout, visibility, blob, saved;
  const document = {
    getElementById: id => ui[id], addEventListener: (_, fn) => { visibility = fn; },
    createElement: () => ({click() { saved = true; }}),
  };
  new Script(html.match(/<script>([\s\S]+)<\/script>/)[1]).runInNewContext({
    document, crypto: globalThis.crypto, window: {scrollTo() {}}, navigator: {webdriver: automated},
    innerWidth: 1200, innerHeight: 800, Image: class { async decode() {} }, Option: class {},
    requestAnimationFrame: fn => fn(), performance: {now: () => clock}, Blob,
    URL: {createObjectURL(value) { blob = value; return "blob:local"; }},
    setTimeout(fn, ms) { timeout = () => { clock += ms; fn(); }; },
    clearTimeout() { timeout = null; },
  });
  for (const [i, row] of packet.items.entries()) {
    await ui.start.onclick();
    assert.equal(ui.slide.children[0].src, row.pages[0].file);
    ui.reopen.onclick();
    assert.equal(ui.finding.hidden ?? true, true);
    if (i === 0) {
      document.hidden = true;
      visibility();
      document.hidden = false;
    } else timeout();
    assert.equal(ui.screen.hidden, true);
    assert.equal(ui.slide.children.length, 0);
    assert.equal(ui.memory.hidden, false);
    ui.recall.value = String(i);
    ui.reopen.onclick();
    ui.recall.value = "after reopen";
    assert.equal(ui.navigation.hidden, row.pages.length === 1);
    if (row.pages.length === 2) {
      ui.next.onclick();
      assert.equal(ui.slide.children[0].src, row.pages[1].file);
      ui.prev.onclick();
    }
    clock += 220;
    (i === 1 ? ui.giveup : ui.found).onclick();
    clock += 110;
    ui.burden.value = "2";
    ui.order.value = "4";
    ui.continue.onclick();
  }
  ui.download.onclick();
  assert(saved);
  const result = JSON.parse(await blob.text());
  assert.equal(result.verification, automated ? "exclude-test" : "pending");
  assert.equal(result.trials.length, packet.items.length);
  for (const [i, trial] of result.trials.entries()) {
    assert.equal(trial.token, packet.items[i].token);
    assert.equal(trial.interrupted, i === 0);
    assert.equal(trial.exposureMs, i === 0 ? 0 : 5000);
    assert.equal(trial.recall, String(i));
    assert.equal(trial.searchMs, 220);
    assert.equal(trial.writingMs, 110);
    assert.equal(trial.gaveUp, i === 1);
    assert.deepEqual([trial.burden, trial.order], [2, 4]);
    assert.equal(trial.navigation.length, packet.items[i].pages.length === 2 ? 2 : 0);
  }
}
const multi = key.assignments.find(packet => packet.items.some(row => row.pages.length === 2));
await exercise(multi, true);
await exercise(multi, false);
console.log("Reader comparison OK: 12 inputs × 3 builds, 45 packets, 270 blinded trials. Synthetic checks only.");


{
  const versions=["a","b","c","d"],names=["overview","nested","local","synthesis","separate"];
  const docs=versions.map((_,i)=>({...capture(i),results:names.map(id=>({
    id,input:hash(id),pages:[{image:hash(png)}],
  }))}));
  const mats=readCaptures(versions,file=>file.endsWith("comparison.json")?
    Buffer.from(JSON.stringify(docs[versions.indexOf(file[0])])):png);
  const files=new Map();
  createKit(mats,{seed:"dense-synthetic"},(name,data)=>files.set(name,data));
  const {assignments,builds}=JSON.parse(files.get("admin/key.json"));
  assert.equal(builds.length,4);
  assert.equal(assignments.length,16);
  for(const a of assignments){
    assert.equal(a.items.length,2);
    assert.equal(new Set(a.items.map(i=>i.family)).size,2);
    const document=files.get("participants/"+a.code+"/index.html");
    for(const build of builds)assert(!document.includes(build.sha)&&!document.includes(build.main));
  }
  for(const id of names){
    const rows=assignments.flatMap(a=>a.items.filter(r=>r.id===id));
    for(let i=0;i<4;i++)assert.equal(rows.filter(r=>r.build===i).length,id==="separate"?4:1);
  }
  assert.equal(JSON.parse(files.get("admin/protocol.json")).status,"unconfirmed");
  console.log("Four builds and five high-density tasks assigned anonymously without repeated siblings.");
}
