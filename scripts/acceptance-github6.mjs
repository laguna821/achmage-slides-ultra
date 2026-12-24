import assert from "node:assert/strict";
import { mockGitHub } from "./mock-github6.mjs";
import { GitHub, GitHubError, browser, deckUrl } from "../src/share/github.ts";

// Every request, including the default browser transport test, stays in memory.
const { service, setupKey, dailyKey, root, owner, branch } = mockGitHub();
const a = "a0a0a0a0a0a0a0a0";
const b = "b0b0b0b0b0b0b0b0";
const rev = (i) => i.toString(16).padStart(16, "0");
const index = (id) => `d/${id}/index.html`;
const html = (i, body = "") =>
  `<!doctype html><head><meta name="ultra-revision" content="${rev(i)}"></head><body>${body}</body>`;
const encode = (text) => new TextEncoder().encode(text);
const deck = (id, i, body) => ({ [index(id)]: encode(html(i, body)) });
const brand = "assets/brand/titanium-gold.png";
const js = "assets/player/v6-9a8b7c6d.js";
const css = "assets/player/v6-8a7b6c5d.css";
const common = {
  [brand]: Uint8Array.of(0x89, 80, 78, 71, 0x0d, 0x0a),
  [js]: encode("// shared player"),
  [css]: encode("body{margin:0}"),
  "studio/index.html": encode("<title>Studio</title>"),
  "studio/studio-6.js": encode("// shared editor"),
};
const rejected = (promise, code) => assert.rejects(promise, (error) =>
  error instanceof GitHubError && error.code === code &&
  ![setupKey, dailyKey].some((token) => JSON.stringify(error).includes(token) || error.message.includes(token)));
const admin = new GitHub(setupKey, service.api, service.public);
const git = new GitHub(dailyKey, service.api, service.public);
assert.equal(JSON.stringify(git).includes(dailyKey), false);
assert.equal(await git.user(), owner);
service.loseCreation = true;
const repo = await admin.setup("", async (actual) => {
  assert.equal(actual.root, root);
  return common;
});
assert.deepEqual(repo, { owner, name: "ultraslide", id: 56789, branch, root });
assert.equal(service.accepted, 1);
assert.equal(service.read(".nojekyll"), "");
assert.equal(service.read("studio/index.html"), "<title>Studio</title>");
assert.equal(service.read(js), "// shared player");
assert.equal(service.pages.source.path, "/");
assert.equal(service.pages.source.branch, branch);
const writes = service.writes;
assert.deepEqual(await admin.setup(repo.name, common, repo), repo);
assert.deepEqual(await admin.setup(repo.name, common), repo);
await git.verify(repo);
assert.equal(await git.read(repo, a), null);
assert.equal(service.writes, writes, "checking a token and repeat setup must be read-only");
assert.equal(deckUrl(repo, a), root + "d/" + a + "/");
for (const key of ["id", "owner", "branch", "root"]) {
  const bad = { ...repo, [key]: { id: 99, owner: "other", branch: "other", root: root + "other/" }[key] };
  await rejected(admin.setup(repo.name, common, bad), "unsafe");
  await rejected(git.verify(bad), key === "owner" ? "auth" : "unsafe");
}
service.meta.private = true;
await rejected(git.verify(repo), "unsafe");
service.meta.private = false;
service.meta.permissions.push = false;
await rejected(git.verify(repo), "auth");
service.meta.permissions.push = true;
service.owner = "other";
await rejected(git.verify(repo), "auth");
service.owner = owner;
service.truncated = true;
await rejected(git.verify(repo), "unsafe");
service.truncated = false;
service.pages.source.path = "/docs";
await rejected(admin.setup(repo.name, common), "unsafe");
service.pages.source.path = "/";
service.pages.build_type = "workflow";
await rejected(admin.setup(repo.name, common), "unsafe");
delete service.pages.build_type;
assert.deepEqual(await admin.setup(repo.name, common), repo);
assert.equal(service.writes, writes);

const foreign = mockGitHub().service;
foreign.create({ name: "ultraslide", description: "Unrelated" });
const installer = new GitHub(setupKey, foreign.api);
await rejected(installer.setup("ultraslide", common), "unsafe");
assert.equal(foreign.writes, 0);
assert.equal(foreign.read("README.md"), "# ultraslide\nUnrelated\n");
foreign.meta.description = service.meta.description;
foreign.put("index.html","Existing website");
await rejected(installer.setup("ultraslide", common), "unsafe");
assert.equal(foreign.writes, 0);
const interrupted = mockGitHub().service;
interrupted.create({ name: "ultraslide", description: service.meta.description });
const resumed = await new GitHub(setupKey, interrupted.api).setup("ultraslide", common);
assert.deepEqual(resumed, repo);
assert.equal(interrupted.accepted, 1);

const stages = ["account", "repository", "pages", "studio"];
const options = (log, create = true) => ({ owner: owner.toUpperCase(), create, onStage: step => log.push(step) });
const diagnostic = (promise, code, status, match) => assert.rejects(promise, (error) => {
  assert.ok(error instanceof GitHubError);
  assert.equal(error.code, code);
  assert.equal(error.status, status);
  assert.match(error.message, match);
  for (const secret of [setupKey, dailyKey, "secret-response"]) {
    assert.ok(![error.message, JSON.stringify(error)].some(text => text.includes(secret)));
  }
  return true;
});
const denied = (status, hint = "") => ({ status, text: JSON.stringify({ message: hint + " secret-response " + setupKey }) });
const target = "/repos/" + owner + "/" + repo.name;
for (const [method, endpoint, status, step, match, hint] of [
  ["GET", "/user", 401, "account", /401.*토큰/],
  ["GET", "/user", 403, "account", /403.*계정|계정.*403/],
  ["GET", "/user", 403, "account", /요청 제한/, "API rate limit exceeded"],
  ["GET", "/user", 429, "account", /요청 제한/],
  ["POST", "/user/repos", 403, "repository", /저장소 생성.*Administration/],
  ["POST", "/user/repos", 422, "repository", /저장소.*이름/],
  ["GET", target + "/git/ref/heads/" + branch, 409, "repository", /브랜치/],
  ["GET", target + "/git/ref/heads/" + branch, 404, "repository", /브랜치/],
  ["POST", target + "/pages", 403, "pages", /Pages.*Administration/],
  ["POST", target + "/pages", 422, "pages", /Pages.*브랜치/],
  ["POST", target + "/git/blobs", 403, "studio", /Contents/],
  ["POST", target + "/git/blobs", 404, "studio", /Contents/],
]) {
  const fake = mockGitHub().service;
  const log = [];
  let attempts = 0;
  const install = new GitHub(setupKey, request => {
    if (request.method !== method || new URL(request.url).pathname !== endpoint) return fake.api(request);
    attempts++;
    return denied(status, hint);
  });
  await diagnostic(install.setup("", common, undefined, options(log)),
    [401, 403].includes(status) ? "auth" : "api", status, match);
  assert.deepEqual(log, stages.slice(0, stages.indexOf(step) + 1));
  assert.equal(attempts, 1, endpoint);
  assert.equal(fake.accepted, 0);
  assert.deepEqual(fake.problems, []);
}
await diagnostic(new GitHub(setupKey, async () => { throw new Error(dailyKey); }).user(),
  "network", undefined, /계정.*연결/);
for (const endpoint of ["/user/repos", target + "/pages"]) {
  const fake = mockGitHub().service;
  let attempts = 0;
  const offline = new GitHub(setupKey, request => {
    if (request.method === "POST" && new URL(request.url).pathname === endpoint) {
      attempts++;
      throw new Error(setupKey);
    }
    return fake.api(request);
  });
  await diagnostic(offline.setup("", common), "unknown", undefined, /저장소 생성|Pages 설정/);
  assert.equal(attempts, 1);
  assert.equal(fake.patches, 0);
}
// Closing a setup dialog while a read or the local archive is pending stops
// every subsequent mutation, including a PATCH after uploading files.
for(const stop of ["/user/repos",target+"/pages",target+"/git/blobs",target+"/git/refs/heads/"+branch]){
  const temp=mockGitHub().service;
  let closed=false;
  const guarded=new GitHub(setupKey,async request=>{
    const path=new URL(request.url).pathname;
    if (request.method!=="GET") assert.equal(closed,false,"mutation after close: "+path);
    const result=await temp.api(request);
    if((stop==="/user/repos"&&path===target&&request.method==="GET")||
       (stop.endsWith("/pages")&&path===stop&&request.method==="GET")||
       (stop.includes("/refs/")&&path.endsWith("/git/commits")&&request.method==="POST"))closed=true;
    return result;
  },temp.public,()=>{if(closed)throw Error("closed-dialog");});
  await assert.rejects(guarded.setup("",async()=>{
    if(stop.endsWith("/git/blobs"))closed=true;
    return common;
  }),/closed-dialog/);
  assert.equal(temp.patches,0);
}
// The initial README belongs to the owner. No particular content is required.
for (const text of ["Achmage's Ultraslide repository\n","","# ultraslide\r\n","내 발표 자료\n\n원본 보존"]) {
  const targetRepo=mockGitHub().service;
  targetRepo.create({name:repo.name,description:service.meta.description});
  targetRepo.put("README.md",text);
  const old=targetRepo.entries()["README.md"];
  const gh=new GitHub(setupKey,targetRepo.api);
  assert.deepEqual(await gh.setup(repo.name,common,undefined,options([],false)),repo);
  assert.equal(targetRepo.entries()["README.md"],old);
  assert.ok(!targetRepo.requests.some(r=>r.method==="PUT"||r.path.endsWith("/git/blobs/"+old)));
}
for (const status of [409,404]) {
  const blank=mockGitHub().service;
  blank.create({name:repo.name,auto_init:false,description:null});
  blank.emptyStatus=status;
  blank.loseBootstrap=status===409;
  const gh=new GitHub(setupKey,blank.api);
  assert.deepEqual(await gh.setup(repo.name,common,undefined,options([],false)),repo);
  assert.equal(blank.read("README.md").split("\n")[0],"# "+repo.name);
  const before=blank.writes;
  await gh.setup(repo.name,common,repo,options([],false));
  assert.equal(blank.writes,before);
  assert.deepEqual(blank.requests.filter(r=>r.method==="PUT").map(r=>r.path),[target+"/contents/README.md"]);
  assert.equal(blank.requests.filter(r=>r.path==="/user/repos").length,0);
  assert.deepEqual(blank.problems,[]);
}
for(const fault of ["denied","unknown","otherBranch","race","registered","wrongProject"]){
  const blank=mockGitHub().service;
  blank.create({name:repo.name,auto_init:false,description:fault==="wrongProject"?"other project":service.meta.description});
  const gh=new GitHub(setupKey,async request=>{
    if(fault==="otherBranch"&&request.url.includes("/branches?"))return {status:200,text:'[{"name":"other"}]'};
    if(request.method==="PUT"){
      if(fault==="denied")return denied(403);
      if(fault==="unknown")throw Error("lost before write");
      if(fault==="race")blank.put("unrelated.txt","keep");
    }
    return blank.api(request);
  });
  const run=gh.setup("",common,fault==="registered"?repo:undefined,options([],false));
  if(fault==="denied")await diagnostic(run,"auth",403,/Contents/);
  else if(fault==="unknown")await rejected(run,"unknown");
  else await assert.rejects(run,GitHubError);
  assert.equal(blank.requests.filter(r=>r.method==="PUT").length,fault==="race"?1:0);
  assert.ok(!blank.pages&&!blank.patches);
  if(fault==="race")assert.equal(blank.read("unrelated.txt"),"keep");
}
const single = mockGitHub().service;
const wizard = new GitHub(setupKey, single.api);
const progress = [];
await diagnostic(wizard.setup("", common, undefined, { ...options(progress), owner: "other" }), "auth", undefined, /소유자/);
assert.deepEqual(progress, ["account"]);
await diagnostic(wizard.setup("", common, undefined, options([], false)), "api", 404, /Only select repositories/);
assert.equal(single.writes, 0);
single.create({ name: repo.name, description: service.meta.description });
single.lost = "before";
const retry = [];
await rejected(wizard.setup("", common, undefined, options([], false)), "unknown");
assert.equal(single.patches, 1);
assert.deepEqual(await wizard.setup("", common, undefined, options(retry, false)), repo);
assert.deepEqual(retry, stages);
assert.equal(single.requests.filter(r => r.method === "POST" && r.path.endsWith("/pages")).length, 1);
assert.equal(single.requests.filter(r => r.path === "/user/repos").length, 0);
single.pages.build_type = "workflow";
await diagnostic(wizard.setup("", common, repo, options([], false)), "unsafe", undefined, /Pages.*브랜치/);

const daily = new GitHub(dailyKey, single.api);
const state = () => [single.head, single.patches, single.commits.size, single.trees.size, single.blobs.size, single.entries()];
const beforeProbe = state();
const probeStart = single.requests.length;
await daily.verifyPublishing(repo);
assert.deepEqual(single.requests.slice(probeStart).filter(r => r.method !== "GET").map(r => r.path), [target + "/git/blobs"]);
assert.deepEqual(state(), beforeProbe);
single.denyWrite = true;
await diagnostic(daily.verifyPublishing(repo), "auth", 403, /Contents/);
single.denyWrite = false;
const wrongSha = new GitHub(dailyKey, request => request.method === "POST"
  ? { status: 201, text: JSON.stringify({ sha: "0".repeat(40) }) } : single.api(request));
await rejected(wrongSha.verifyPublishing(repo), "api");
const beforeInvalid = single.writes;
const inconsistent = new GitHub(dailyKey, async request => {
  const result = await single.api(request);
  if (request.method !== "GET" || !request.url.includes("/git/blobs/")) return result;
  const body = JSON.parse(result.text);
  body.content = Buffer.from(single.read(".ultraslide.json") + "\n").toString("base64");
  return { ...result, text: JSON.stringify(body) };
});
await rejected(inconsistent.verifyPublishing(repo), "unsafe");
await rejected(daily.verifyPublishing({ ...repo, id: 5 }), "unsafe");
await diagnostic(daily.verifyPublishing({ ...repo, owner: "other" }), "auth", undefined, /소유자/);
single.put(".ultraslide.json", "{}");
await rejected(daily.verifyPublishing(repo), "unsafe");
assert.equal(single.writes, beforeInvalid);
assert.deepEqual(single.problems, []);

for (const invalid of ["../other", "test?q", "https://not.example", ".", ".."]) {
  await rejected(admin.setup(invalid, common), "unsafe");
  await rejected(git.publish(repo, invalid, null, deck(a, 1)), "unsafe");
}
for (const badRoot of ["https://x@untrusted.example", "http://talks.example", "https://127.0.0.1/", root + "?pat", root + "../"]) {
  assert.throws(() => deckUrl({ ...repo, root: badRoot }, a), GitHubError);
}
for (const key of [".github/workflows/evil.yml", "studio/index.html", "d/../index.html", index(b)]) {
  await rejected(git.publish(repo, a, null, { ...deck(a, 1), [key]: encode("bad") }), "unsafe");
}
await rejected(git.publish(repo, a, null, deck(a, 1, dailyKey)), "unsafe");
await rejected(git.publish(repo, a, null, { ...deck(a, 1), [js]: encode("mutation") }), "unsafe");
await rejected(git.publish(repo, a, null, { ...deck(a, 1), [brand]: encode("mutation") }), "unsafe");
assert.equal(service.writes, writes);
service.revoked = true;
await rejected(git.verify(repo), "auth");
await rejected(git.publish(repo, a, null, deck(a, 1)), "auth");
service.revoked = false;
service.denyWrite = true;
await rejected(git.publish(repo, a, null, deck(a, 1)), "auth");
service.denyWrite = false;
assert.equal(service.accepted, 1);

service.put("notes/keep.txt", "unrelated");
const start = service.accepted;
const large = "본".repeat(380000);
const first = { ...deck(a, 1, large), [js]: common[js], [brand]: common[brand] };
const url = deckUrl(repo, a);
const one = await git.publish(repo, a, null, first);
assert.deepEqual(one, { url, revision: rev(1), commit: service.head });
assert.equal(service.accepted, start + 1);
assert.equal((await git.read(repo, a)).html, html(1, large));
assert.equal(service.requests.filter((r) => r.method === "POST" && r.path.endsWith("/git/blobs") && !r.setup).length, 2,
  "daily work only sends one denied and one new blob, skips installed assets");
const saved = service.writes;
assert.deepEqual(await git.publish(repo, a, null, first), one);
await rejected(git.publish(repo, a, rev(1), deck(a, 1, "changed without new revision")), "conflict");
await rejected(git.publish(repo, a, null, deck(a, 2)), "conflict");
assert.equal(service.writes, saved);

service.lost = "after";
const two = await git.publish(repo, a, rev(1), deck(a, 2, "web"));
assert.equal(two.url, url);
assert.equal(service.accepted, start + 2);
assert.equal((await git.read(repo, a)).revision, rev(2));
assert.deepEqual(await git.publish(repo, a, rev(1), deck(a, 2, "web")), two);
const beforeUnknown = service.patches;
service.lost = "before";
await rejected(git.publish(repo, a, rev(2), deck(a, 3)), "unknown");
assert.equal(service.patches, beforeUnknown + 1, "an unknown ref update cannot be retried automatically");
assert.equal((await git.read(repo, a)).revision, rev(2));

service.race = () => git.publish(repo, b, null, deck(b, 1, "second deck"));
const three = await git.publish(repo, a, rev(2), deck(a, 3, "vault"));
assert.equal(three.url, url);
assert.equal(service.accepted, start + 4);
assert.equal(service.read(index(a)), html(3, "vault"));
assert.equal(service.read(index(b)), html(1, "second deck"));
service.race = () => git.publish(repo, b, rev(1), deck(b, 2, "winner"));
await rejected(git.publish(repo, b, rev(1), deck(b, 3, "stale")), "conflict");
assert.equal(service.read(index(b)), html(2, "winner"));
await rejected(git.stop(repo, a, rev(2)), "conflict");

assert.equal(await git.live(repo, a, rev(3)), false);
service.published.set(url, { status: 200, text: html(2) });
assert.equal(await git.live(repo, a, rev(3)), false);
service.published.set(url, { status: 200, text: html(3) });
assert.equal(await git.live(repo, a, rev(3), [brand, js]), false);
for (const asset of [brand, js]) service.published.set(root + asset, { status: 200, text: "asset" });
assert.equal(await git.live(repo, a, rev(3), [brand, js]), true);
assert.equal(await git.live(repo, a, null), false);
service.offline = true;
assert.equal(await git.live(repo, a, rev(3)), false);
service.offline = false;

const prior = await git.restore(repo, a, rev(3));
assert.equal(prior.revision, rev(2));
assert.equal(service.read(index(a)), html(2, "web"));
const afterRestore = service.accepted;
assert.deepEqual(await git.restore(repo, a, rev(3)), prior);
assert.equal(service.accepted, afterRestore);
assert.equal((await git.restore(repo, a, rev(2))).revision, rev(1));
assert.equal(service.read(index(a)), html(1, large));
await rejected(git.restore(repo, a, rev(1)), "history");
service.lost = "after";
const stopped = await git.stop(repo, a, rev(1));
assert.equal(stopped.revision, null);
assert.equal(await git.read(repo, a), null);
assert.deepEqual(await git.stop(repo, a, rev(1)), stopped);
service.published.delete(url);
assert.equal(await git.live(repo, a, null), true);
const back = await git.restore(repo, a, null);
assert.equal(back.url, url);
assert.equal(back.revision, rev(1));
assert.equal(service.read(index(a)), html(1, large));
assert.equal(service.read(index(b)), html(2, "winner"));
assert.equal(service.read("notes/keep.txt"), "unrelated");
assert.equal(service.read(js), "// shared player");

const api = "https://api.github.com/user";
const preflight = await service.response({ url: api, method: "OPTIONS", headers: {} });
assert.equal(preflight.status, 204);
const identity = await service.response({ url: api, method: "GET", headers: { authorization: "Bearer " + dailyKey } });
assert.deepEqual(JSON.parse(identity.body), { login: owner });
const live = await service.response({ url: url + "?ultra=123", method: "GET", headers: {} });
assert.equal(live.status, 200);
assert.deepEqual(live.body, service.bytes(index(a)));
assert.equal(live.headers["content-type"], "text/html; charset=utf-8");
const image = await service.response({ url: root + brand, method: "GET", headers: {} });
assert.equal(image.headers["content-type"], "image/png");
assert.deepEqual(image.body, Buffer.from(common[brand]));

const unchangedDeck=service.read(index(a));
const beforeStudio=service.accepted;
const newStudio={"studio/index.html":encode("<title>Studio 7</title>"),"studio/studio-6.js":encode("// full studio 7")};
await rejected(git.upgradeStudio(repo,{...newStudio,...deck(a,233)}),"unsafe");
await rejected(git.upgradeStudio(repo,{"studio/index.html":encode("only")} ),"unsafe");
assert.equal(service.accepted,beforeStudio);
assert.equal((await git.upgradeStudio(repo,newStudio)).changed,true);
assert.equal((await git.upgradeStudio(repo,newStudio)).changed,false);
assert.equal(service.accepted,beforeStudio+1);
assert.equal(service.read(index(a)),unchangedDeck);
assert.equal(service.read("studio/studio-6.js"),"// full studio 7");
const calls = [];
const savedSelf = globalThis.self;
try {
  globalThis.self = { fetch: async (url, options) => {
    calls.push({ url, options });
    return { status: 200, text: async () => "ok" };
  } };
  await browser({ url: root, headers: {}, method: "GET" });
  await rejected(browser({ url: root, headers: { authorization: "Bearer " + dailyKey }, method: "GET" }), "unsafe");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.referrerPolicy, "no-referrer");
  assert.equal(calls[0].options.cache, "no-store");
  globalThis.self.fetch = async () => ({
    status: 403, headers: new Headers({ "retry-after": "60", "x-private": dailyKey }), text: async () => "secret-response",
  });
  await diagnostic(new GitHub(setupKey).user(), "auth", 403, /요청 제한/);
} finally {
  if (savedSelf) globalThis.self = savedSelf;
  else delete globalThis.self;
}
assert.deepEqual([...service.problems, ...foreign.problems, ...interrupted.problems], []);
console.log("PASS GitHub 6 · in-memory setup, owner, scopes, independent decks, large HTML, replay, races, Pages, stop and consecutive restores");
