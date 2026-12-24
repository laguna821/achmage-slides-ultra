import { build } from "esbuild";
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const address = "https://owner.github.io/ultraslide/studio/?deck=1234567890abcdef&page=2";

// Runs against Web Crypto and the browser's real IndexedDB. Every URL is
// intercepted, including the initial secure-context navigation.
export async function runDeviceChecks(browser) {
  const bundle = await build({
    entryPoints: ["src/share/device.ts"], bundle: true, write: false,
    platform: "browser", format: "iife", globalName: "deviceTest", target: "es2022",
  });
  const context = await browser.newContext({ viewport: { width: 390, height: 810 }, hasTouch: true, serviceWorkers: "block" });
  const page = await context.newPage();
  const unexpected = [];
  await context.route("**/*", route => {
    if (route.request().url() === address)
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" });
    unexpected.push(new URL(route.request().url()).origin);
    return route.abort();
  });
  try {
    await page.goto(address);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const cases = await page.evaluate(async () => {
      const { DeviceStore } = window.deviceTest;
      const checks = [];
      function check(value, label) {
        if (!value) throw new Error("Failed device check: " + label);
        checks.push(label);
      }
      async function rejects(task, code, label) {
        try { await task(); }
        catch (error) { check(error.code === code, label); return; }
        throw new Error("Unexpected success: " + label);
      }
      const repo = { owner: "Owner", name: "ultraslide", branch: "main", id: 123, root: "https://owner.github.io/ultraslide/" };
      const token = "github_pat_" + "TESTONLY".repeat(6);
      const replacement = "github_pat_" + "REPLACED".repeat(6);
      const password = "private test phrase 6";
      const next = "unique revised test phrase 6";
      const deck = "1234567890abcdef";
      const other = "ffffffffffffffff";
      const base = "aaaa00001111bbbb";
      const revision = "eeee00001111bbbb";
      const text = "이 기기에만 있는 비공개 초안";
      const draft = { corrections: [{ card: "s-2", text }] };
      let allowed = false;
      let verified = 0;
      async function verify(value) {
        verified++;
        if (!allowed || (value !== token && value !== replacement))
          throw Object.assign(new Error("unavailable"), { code: "auth" });
      }
      const device = await DeviceStore.open(repo, verify);
      check(!(await device.enrolled()), "fresh browser locked");
      await rejects(() => device.authorize("unlock", password), "expired", "unregistered unlock");
      await rejects(() => device.authorize("enroll", "", token), "password", "empty password");
      await rejects(() => device.authorize("enroll", " ".repeat(12), token), "password", "blank password");
      await rejects(() => device.authorize("enroll", password, "ghp_" + "x".repeat(32)), "token", "classic token");
      check(verified === 0, "invalid input stays local");
      await rejects(() => device.authorize("enroll", password, token), "auth", "owner verification");
      check(!(await device.enrolled()), "failed enrollment does not persist");
      allowed = true;
      const first = await device.authorize("enroll", password, token);
      check(await device.enrolled() && first.key.extractable === false, "registered nonextractable draft key");
      await rejects(() => device.authorize("enroll", password, token), "expired", "repeat enrollment");
      const count = verified;
      await rejects(() => device.authorize("unlock", "incorrect test password"), "password", "wrong password");
      check(verified === count, "wrong password never calls GitHub");
      const tag = await device.save(first, deck, base, draft, null);
      check(typeof tag === "string", "draft committed");
      check((await device.load(first, deck, revision)).snapshot === undefined, "other revision isolated");
      check((await device.load(first, other, base)).snapshot === undefined, "other deck isolated");
      await rejects(() => device.load(first, "../etc", base), "draft", "invalid deck");
      await rejects(() => device.load(first, deck, "?secret"), "draft", "invalid revision");
      const raw = await new Promise((resolve, reject) => {
        const request = indexedDB.open(device.scope, 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      function records(update) {
        return new Promise((resolve, reject) => {
          const tx = raw.transaction("protected", update ? "readwrite" : "readonly");
          const table = tx.objectStore("protected");
          const request = table.getAll();
          request.onsuccess = () => { if (update) update(table, request.result); };
          tx.oncomplete = () => resolve(request.result);
          tx.onabort = () => reject(tx.error);
        });
      }
      const all = await records();
      const ciphertext = all.map(row => JSON.stringify(row) + new TextDecoder().decode(row.bytes)).join("");
      check(all.length === 2 && all.every(row => row.iv.length === 12 && row.bytes.byteLength > 16), "AES-GCM envelopes");
      check([password, token, text].every(item => !ciphertext.includes(item)), "no plaintext in registration or draft");
      check(localStorage.length === 0 && sessionStorage.length === 0 && location.href.indexOf(token) < 0, "no secondary plaintext storage");
      await records((table, rows) => table.put(rows.find(row => row.tag), "draft:" + other + ":" + base));
      await rejects(() => device.load(first, other, base), "draft", "cross-deck ciphertext substitution");
      const secondary = await DeviceStore.open({ ...repo, id: 456 }, verify);
      check(!(await secondary.enrolled()), "repository ID isolation");
      await records((table, rows) => table.put(rows.find(row => row.tag), "draft:" + deck + ":" + revision));
      await rejects(() => device.load(first, deck, revision), "draft", "cross-revision ciphertext substitution");
      secondary.close();
      const second = await DeviceStore.open(repo, verify);
      allowed = false;
      await rejects(() => second.authorize("unlock", password), "auth", "revoked authorization");
      allowed = true;
      const fresh = await second.authorize("unlock", password);
      check(verified === count + 2, "each unlock rechecks ownership");
      const loaded = await second.load(fresh, deck, base);
      check(loaded.snapshot.corrections[0].text === text && loaded.tag === tag, "reload restored exact draft");
      const newer = await second.save(fresh, deck, base, { text: "newer" }, tag);
      await rejects(() => device.save(first, deck, base, undefined, tag), "concurrent", "old publish cannot erase newer draft");
      await rejects(() => device.save(first, deck, base, draft, tag), "concurrent", "competing tab cannot overwrite");
      const put = IDBObjectStore.prototype.put;
      try {
        IDBObjectStore.prototype.put = () => { throw new DOMException("synthetic quota", "QuotaExceededError"); };
        await rejects(() => second.save(fresh, deck, base, draft, newer), "storage", "quota failure reported");
      } finally { IDBObjectStore.prototype.put = put; }
      check((await second.load(fresh, deck, base)).snapshot.text === "newer", "previous durable draft intact");
      await second.changePassword(fresh, password, next);
      await rejects(() => device.assertActive(first), "expired", "password rotation invalidates other tabs");
      await rejects(() => second.authorize("unlock", password), "password", "previous password rejected");
      const rotated = await device.authorize("unlock", next, replacement);
      check(rotated.token === replacement && (await device.load(rotated, deck, base)).snapshot.text === "newer", "token/password rotation preserves drafts");
      await device.save(rotated, deck, base, undefined, newer);
      check((await device.load(rotated, deck, base)).snapshot === undefined, "only confirmed draft deleted");
      await second.forget();
      await rejects(() => device.save(rotated, deck, base, draft, null), "expired", "stale session cannot recreate data");
      check(!(await device.enrolled()) && !(await records()).length, "forget clears this repo");
      raw.close();
      second.close();
      device.close();
      return checks;
    });
    assert.deepEqual(unexpected, []);
    return { checks: cases.length, unexpectedRequests: unexpected.length, cases };
  } finally { await context.close(); }
}

// Only the remote and the isolated slide adapter are replaced. The bundle
// includes the production Studio DOM, lifecycle, save queue and device code.
const fixtureGitHub = `
export const browser = () => { throw Error("external request"); };
export const deckUrl = (repo, deck) => repo.root + "d/" + deck + "/";
export class GitHubError extends Error { constructor(code) { super(code); this.code = code; } }
const state = window.fixture = {
  remote: { html: "첫 게시본", revision: "a".repeat(16) },
  writes: 0, reads: 0, verified: 0, live: false, mode: "normal",
};
export class GitHub {
  constructor(token) { if (!token.startsWith("github_pat_")) throw new GitHubError("auth"); }
  async verify() { state.verified++; if (state.revoked) throw new GitHubError("auth"); }
  async read() { state.reads++; return { ...state.remote }; }
  async publish(repo, id, revision, files) {
    state.writes++;
    state.attempt = new TextDecoder().decode(files["d/" + id + "/index.html"]);
    if (state.mode === "hold") await new Promise(resolve => { state.release = resolve; });
    if (revision !== state.remote.revision || state.mode === "conflict") throw new GitHubError("conflict");
    if (state.mode === "network") throw new GitHubError("network");
    state.remote = { html: state.attempt, revision: state.writes.toString(16).padStart(16,"0") };
    if (state.mode === "unknown") throw new GitHubError("unknown");
    return { revision: state.remote.revision };
  }
  async live(repo, deck, revision) { return state.live && revision === state.remote.revision; }
}
`;
const fixtureFrame = `
export function startFrame() { throw Error("Unexpected frame in UI fixture"); }
export function mountEditor(container, html, page, saved, changed) {
  const state = window.fixture;
  const field = document.createElement("input");
  field.id = "fixture-edit";
  const inline = document.createElement("input");
  inline.id = "fixture-inline";
  field.value = saved?.w1?.text ?? html;
  let snapshot = saved ?? {};
  state.page = page;
  state.apply = text => {
    field.value = text;
    snapshot = text === html ? {} : { w1: { text } };
    changed(snapshot);
  };
  field.oninput = () => state.apply(field.value);
  container.replaceChildren(field, inline);
  return {
    destroy: () => container.replaceChildren(), page: () => page, snapshot: () => structuredClone(snapshot),
    async flush() {
      if (state.rejectFlush) throw Error("unfinished edit");
      await new Promise(resolve => setTimeout(resolve, 20));
      if (inline.value) state.apply(inline.value);
    },
  };
}
export async function buildWebUpdate(html, snapshot, id) {
  return { ["d/" + id + "/index.html"]: new TextEncoder().encode(snapshot.w1.text) };
}
`;

export async function runStudioChecks(browser) {
  const bundle = await build({
    entryPoints: ["src/share/studio.ts"], bundle: true, write: false, platform: "browser", target: "es2022",
    plugins: [{
      name: "local-fixtures",
      setup(api) {
        api.onResolve({ filter: /^\.\/(github|frame)$/ }, args => ({ path: args.path, namespace: "fixture" }));
        api.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({
          contents: args.path === "./github" ? fixtureGitHub : fixtureFrame,
        }));
      },
    }],
  });
  const context = await browser.newContext({ viewport: { width: 390, height: 810 }, hasTouch: true, serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const cases = [];
  const errors = [];
  const unknownRequests = [];
  const config = { owner: "Owner", name: "ultraslide", id: 123, branch: "main", root: "https://owner.github.io/ultraslide/" };
  page.on("pageerror", error => {errors.push(error.name);console.error(error.message.slice(0,120),error.stack?.slice(0,240))});
  await context.route("**/*", route => {
    const url = route.request().url();
    if (url === address) return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: '<!doctype html><html lang="ko"><head><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<script id="studio-config" type="application/json">' + JSON.stringify(config) + '</script>' +
        '<script id="studio-code" src="./fixture.js" defer></script></head><body></body></html>',
    });
    if (url === new URL("fixture.js", address).href)
      return route.fulfill({ contentType: "application/javascript; charset=utf-8", body: bundle.outputFiles[0].text });
    unknownRequests.push(new URL(url).origin);
    return route.abort();
  });
  const password = "private test phrase 6";
  const replacement = "replacement test phrase 6";
  const token = "github_pat_" + "FIXTUREONLY".repeat(4);
  const field = name => page.locator("#studio-" + name);
  const edit = page.locator("#fixture-edit");
  const status = text => field("status").filter({ hasText: text }).waitFor();
  const draft = text => field("draft").filter({ hasText: text }).waitFor();
  const click = name => field(name).click();
  const state = data => page.evaluate(data => { Object.assign(window.fixture, data); }, data);
  const unlock = async (value = password) => {
    await field("password").fill(value);
    await field("password").press("Enter");
  };
  function check(value, name) {
    assert.ok(value, name);
    cases.push(name);
  }
  try {
    await page.goto(address);
    await field("token").waitFor().catch(async e=>{
      console.error("Studio state",await page.evaluate(()=>[document.readyState,document.body.innerText.slice(0,120)]),unknownRequests);
      throw e;
    });
    check(await page.evaluate(() => document.body.scrollWidth <= innerWidth), "registration fits a 390px phone");
    await field("token").fill(token);
    await field("password").fill(password);
    await field("confirm").fill(password);
    await click("submit");
    await edit.waitFor();
    check(await page.evaluate(() => window.fixture.page === 2), "returns to same slide");
    check(!(await page.content()).includes(token) && page.url() === address, "no credential in UI or URL");
    await edit.fill("첫 초안");
    await draft("이 기기에 임시 저장됨");
    check(await page.evaluate(() => window.fixture.reads === 1 && window.fixture.writes === 0), "editing makes no GitHub calls");
    await page.reload();
    await unlock("incorrect passphrase");
    await status("비밀번호가 맞지");
    check(await edit.count() === 0, "wrong password has no editor");
    await unlock();
    check(await edit.inputValue() === "첫 초안", "draft restored after encrypted reload");
    await click("discard");
    await click("cancel");
    check(await edit.inputValue() === "첫 초안", "dismiss discard keeps edits");
    await click("discard");
    await click("accept");
    await draft("현재 게시본");
    check(await edit.inputValue() === "첫 게시본" && await field("publish").isDisabled(), "discard restores published version");
    await edit.fill("다시 편집");
    await edit.fill("첫 게시본");
    await draft("현재 게시본");
    check(await field("publish").isDisabled(), "undo to original cannot publish a no-op");
    await page.evaluate(() => {
      window.fixture.put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = () => { throw new DOMException("synthetic quota", "QuotaExceededError"); };
    });
    await edit.fill("공간 부족");
    await field("backup").waitFor();
    check(await edit.inputValue() === "공간 부족" && await field("draft").getAttribute("data-level") === "error", "quota warning with recoverable draft");
    await page.evaluate(() => { IDBObjectStore.prototype.put = window.fixture.put; });
    await edit.fill("저장 재개");
    await draft("이 기기에 임시 저장됨");
    await state({ rejectFlush: true });
    await click("publish");
    await status("초안은 유지");
    check(await page.evaluate(() => window.fixture.writes === 0), "failed frame flush blocks commit");
    await state({ rejectFlush: false, mode: "hold" });
    await page.locator("#fixture-inline").fill("마지막 입력");
    await click("publish");
    await page.waitForFunction(() => !!window.fixture.release);
    await field("publish").evaluate(el => el.click());
    check(await page.evaluate(() => window.fixture.writes === 1 && window.fixture.attempt === "마지막 입력" &&
      document.querySelector("#studio-editor").inert), "flush includes latest text and busy lock ignores double-click");
    await page.evaluate(() => window.fixture.release());
    await status("웹 반영 대기 중");
    check(await edit.inputValue() === "마지막 입력" && await field("publish").isDisabled(), "GitHub save remounts without claiming live");
    await state({ live: true });
    await click("check");
    await status("웹 반영 완료");
    check(await page.evaluate(() => window.fixture.writes === 1), "live check never replays commit");
    await state({ mode: "network" });
    await edit.fill("오프라인 변경");
    await draft("이 기기에 임시 저장됨");
    await click("publish");
    await status("network");
    check(await field("publish").isEnabled() && await edit.inputValue() === "오프라인 변경", "known failure keeps retryable draft");
    await state({ mode: "unknown" });
    await click("publish");
    await status("저장 결과를 확인하지");
    check(await field("publish").isDisabled(), "ambiguous commit blocks resubmit");
    await click("check");
    await status("웹 반영 완료");
    check(await page.evaluate(() => window.fixture.writes === 3), "lost reply recovered by observation only");
    await state({ mode: "conflict" });
    await edit.fill("충돌 직전의 변경");
    await draft("이 기기에 임시 저장됨");
    await click("publish");
    await status("다른 게시본");
    check(await field("backup").isVisible() && await field("publish").isDisabled(), "stale base preserves export and blocks overwrite");
    await click("lock");
    await unlock();
    check(await edit.inputValue() === "충돌 직전의 변경", "conflict retains durable draft");
    await state({ mode: "hold", release: null });
    await click("publish");
    await page.waitForFunction(() => !!window.fixture.release);
    await page.evaluate(() => { window.fixture.apply("게시 중 추가 변경"); window.fixture.release(); });
    await draft("추가 편집");
    check(await edit.inputValue() === "게시 중 추가 변경" && await field("backup").isVisible(), "in-flight edits survive stale commit acknowledgement");
    await page.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 601000;
      document.dispatchEvent(new Event("visibilitychange"));
      Date.now = now;
    });
    await status("10분 동안");
    check(await edit.count() === 0, "idle deadline closes editor");
    await click("change");
    await field("password").fill(password);
    await field("new").fill(replacement);
    await field("confirm").fill(replacement);
    await click("submit");
    await status("비밀번호를 변경했습니다");
    await unlock(password);
    await status("비밀번호가 맞지");
    await unlock(replacement);
    await field("older").waitFor();
    check(await edit.inputValue() === "충돌 직전의 변경", "older revision kept separately across password change");
    await click("lock");
    await state({ revoked: true });
    await unlock(replacement);
    await status("auth");
    check(await edit.count() === 0, "revoked token refuses editor");
    await click("forget");
    await click("accept");
    await field("token").waitFor();
    check(await field("confirm").isVisible(), "forgotten device requires onboarding");
    assert.deepEqual(errors, []);
    assert.deepEqual(unknownRequests, []);
    return { checks: cases.length, unexpectedRequests: unknownRequests.length, cases };
  } finally { await context.close(); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const executablePath = [
    process.env.ACHMAGE_BROWSER, process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(path => path && existsSync(path));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const result = await runDeviceChecks(browser);
    console.log("Device storage checks passed · " + result.checks + " cases · 0 external requests");
    const studio = await runStudioChecks(browser);
    console.log("Studio checks passed · " + studio.checks + " cases · 0 external requests");
  } finally { await browser.close(); }
}
