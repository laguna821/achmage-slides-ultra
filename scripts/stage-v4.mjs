// P-023. Stage a review build outside the production version and release path.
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
for (const name of ["build", "v4", "p028", "alpha"]) {
  dir = join(dir, name);
  if (!existsSync(dir)) mkdirSync(dir);
  assert.ok(
    lstatSync(dir).isDirectory(),
    "Review output must be a real directory",
  );
}
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
assert.equal(manifest.id, "achmage-slides-ultra");
assert.equal(manifest.version, "4.0.0");
// Only the isolated reviewer fixtures require the alpha suffix.
manifest.version += "-alpha";
let total = 0;
for (const name of ["main.js", "styles.css", "manifest.json"]) {
  const data =
    name === "manifest.json"
      ? Buffer.from(JSON.stringify(manifest, null, 2) + "\n")
      : readFileSync(join(root, name));
  if(name==="main.js")assert.ok(data.length<5_600_000,"Review build reaches the production cap");
  total += data.length;
  const target = join(dir, name);
  if (existsSync(target))
    assert.ok(lstatSync(target).isFile() && lstatSync(target).nlink === 1);
  writeFileSync(target, data);
  assert.ok(data.equals(readFileSync(target)));
  console.log(createHash("sha256").update(data).digest("hex"), name, data.length);
}
console.log("Total installed bytes",total);
