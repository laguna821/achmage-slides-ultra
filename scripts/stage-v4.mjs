// Preserve the legacy alpha reviewer and stage exact release files for current validation.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
let dir = root;
const v7=process.argv.includes("--v7");
const v6=process.argv.includes("--v6");
const v5=process.argv.includes("--v5");
for (const name of v7?["build","v7","review"]:v6?["build","v6","review"]:v5?["build","v5","review"]:["build", "v4", "p028", "alpha"]) {
  dir = join(dir, name);
  if (!existsSync(dir)) mkdirSync(dir);
  assert.ok(
    lstatSync(dir).isDirectory(),
    "Review output must be a real directory",
  );
}
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
assert.equal(manifest.id, "achmage-slides-ultra");
if(v7)assert.match(manifest.version,/^7\.\d+\.\d+$/);
else if(v6)assert.match(manifest.version,/^6\.\d+\.\d+$/);
else if(v5)assert.match(manifest.version,/^5\.\d+\.\d+$/);
else assert.equal(manifest.version, "4.0.0");
// Only the isolated reviewer fixtures require the alpha suffix.
if(!v5&&!v6&&!v7)manifest.version += "-alpha";
let total = 0;
for (const name of ["main.js", "styles.css", "manifest.json"]) {
  const data =
    !v5 && !v6 && !v7 && name === "manifest.json"
      ? Buffer.from(JSON.stringify(manifest, null, 2) + "\n")
      : Buffer.from(readFileSync(join(root, name),"utf8").replaceAll("\r\n","\n"));
  assert.ok(data.length > 0);
  total += data.length;
  const target = join(dir, name);
  if (existsSync(target))
    assert.ok(lstatSync(target).isFile() && lstatSync(target).nlink === 1);
  writeFileSync(target, data);
  assert.ok(data.equals(readFileSync(target)));
  console.log(createHash("sha256").update(data).digest("hex"), name, data.length);
}
console.log("Total installed bytes",total);
