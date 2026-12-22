import assert from "node:assert/strict";
import { wizardLinks, checkOwner } from "../src/share/setupLinks.ts";

const defaults = wizardLinks("", "");
const repo = new URL(defaults.repository);
assert.equal(repo.origin + repo.pathname, "https://github.com/new");
assert.equal(repo.searchParams.get("name"), "ultraslide");
assert.equal(repo.searchParams.get("description"), "Achmage Slides Ultra 6 · Personal slides");
assert.equal(repo.searchParams.get("visibility"), "public");
assert.equal(repo.searchParams.has("owner"), false);
assert.equal(new URL(defaults.setup).searchParams.has("target_name"), false);
const other = wizardLinks(" My.deck-2 ", " Demo-Student ");
const target = new URL(other.repository);
assert.equal(target.searchParams.get("owner"), "Demo-Student");
assert.equal(target.searchParams.get("name"), "My.deck-2");
for (const [kind,url] of [["publish",other.publish],["setup",other.setup]]) {
  const page = new URL(url);
  assert.equal(page.origin + page.pathname,"https://github.com/settings/personal-access-tokens/new");
  const {name,target_name,...rights}=Object.fromEntries(page.searchParams);
  assert.ok(name);
  assert.equal(target_name,"Demo-Student");
  assert.deepEqual(rights,kind==="publish"?{contents:"write"}:
    {administration:"write",pages:"write",contents:"write",expires_in:"1"});
}
const long = wizardLinks("a".repeat(100),"student");
for(const link of [long.setup,long.publish])assert.ok(new URL(link).searchParams.get("name").length<=40,"GitHub token name exceeds 40 characters");
assert.equal(new URL(long.repository).searchParams.get("name").length,100);
assert.doesNotThrow(()=>checkOwner("demo-student","Demo-Student"));
assert.doesNotThrow(()=>checkOwner("","Example"));
assert.throws(()=>checkOwner("student","other"),/계정/);
for (const name of ["../a","?name=other","hello/world","a b","..","a".repeat(101)])
  assert.throws(()=>wizardLinks(name,"user"),/저장소/);
for (const login of ["//attacker","a&contents=write","name@site.org","a".repeat(40)])
  assert.throws(()=>wizardLinks("slides",login),/계정/);
console.log("PASS Wizard repository, owner validation and least-privilege token links");
