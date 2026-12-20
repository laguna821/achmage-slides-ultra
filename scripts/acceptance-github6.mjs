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
await rejected(installer.setup("ultraslide", common), "unsafe");
assert.equal(foreign.writes, 0);
const interrupted = mockGitHub().service;
interrupted.create({ name: "ultraslide", description: service.meta.description });
const resumed = await new GitHub(setupKey, interrupted.api).setup("ultraslide", common);
assert.deepEqual(resumed, repo);
assert.equal(interrupted.accepted, 1);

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
} finally {
  if (savedSelf) globalThis.self = savedSelf;
  else delete globalThis.self;
}
assert.deepEqual([...service.problems, ...foreign.problems, ...interrupted.problems], []);
console.log("PASS GitHub 6 · in-memory setup, owner, scopes, independent decks, large HTML, replay, races, Pages, stop and consecutive restores");
