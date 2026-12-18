// P-027. The sampler never creates a vault, report, raw manifest or per-note output.
// File paths remain inside this process. Never expand note links or remote aliases.
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, existsSync } from "node:fs";
import {
  join,
  resolve,
  relative,
  basename,
  dirname,
  isAbsolute,
} from "node:path";
import { createHash } from "node:crypto";
import MarkdownIt from "markdown-it";
const md = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: false,
  typographer: false,
});
const digest = (s) => createHash("sha256").update(s).digest("hex");
const picture = /\.(png|webp|jpe?g|bmp|avif|gif|svg)$/i;
const external = /^(https?:)?\/\//i;
const sizeOf = (n) =>
  [300, 1000, 3000, 10000, 30000, Infinity].findIndex((k) => n < k);

// Skip hidden roots, unnamed system locations, link/reparse redirects and
// cloud-only placeholders *before* reading. No hydration, copying, sync or edits.
const inventory = String.raw`
import os,sys,json,re
root=sys.argv[1]
excluded={name.casefold() for name in sys.argv[2:]}
paths=[]
def scan(directory):
    with os.scandir(directory) as it:
        for e in it:
            if e.name.startswith((".","~$")) or e.name.lower() in ("node_modules","__macosx","@eadir"):continue
            st=e.stat(follow_symlinks=False)
            if getattr(st,"st_reparse_tag",0)&0x20000000 or e.is_symlink():continue
            if getattr(st,"st_file_attributes",0)&(0x1000|0x40000|0x400000):continue
            if e.is_dir(follow_symlinks=False):
                if directory==root and e.name.casefold() in excluded:continue
                scan(e.path)
            elif re.search(r"\.(md|webp|png|jpe?g|gif|svg|bmp|avif)$",e.name,re.I):
                rel=os.path.relpath(e.path,root).replace(os.sep,"/")
                paths.append(rel)
scan(root)
sys.stdout.write(json.dumps(paths,ensure_ascii=True))
`;
export function localLibrary({ reserveSurplus } = {}) {
  // An open vault never gives implicit permission to inventory it.
  const vaultPath = process.env.ASU_LOCAL_VAULT;
  if (process.env.ASU_LOCAL_ONLY !== "1" || !vaultPath || !isAbsolute(vaultPath))
    throw Error("An explicit local-only test vault is required");
  const root = realpathSync(vaultPath);
  if (!existsSync(join(root, ".obsidian"))) throw Error("root");
  const excluded = (process.env.ASU_EXCLUDE_FOLDERS || "")
    .split(";").filter(Boolean);
  const python = process.env.ASU_INVENTORY_PYTHON ||
    (process.platform === "win32" ? "python.exe" : "python3");
  const result = spawnSync(python, ["-I", "-B", "-c", inventory, root, ...excluded], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0) throw Error("enumeration");
  const files = JSON.parse(result.stdout).sort();
  const checked = (p) => {
    if (!files.includes(p)) throw Error("outside");
    const file = realpathSync(resolve(root, p)),
      rel = relative(root, file);
    if (
      isAbsolute(rel) ||
      rel.startsWith("..") ||
      rel.replaceAll("\\", "/") !== p
    )
      throw Error("outside");
    return readFileSync(file);
  };
  const byPath = new Set(files.filter((p) => picture.test(p))),
    byName = new Map();
  for (const p of byPath)
    byName.set(basename(p), byName.has(basename(p)) ? null : p);
  const docs = [],
    buffers = new Map();
  for (const file of files.filter((p) => /\.md$/i.test(p))) {
    const text = checked(file).toString("utf8");
    const doc = describe(text);
    if (doc) {
      docs.push({ ...doc, file });
      buffers.set(file, text);
    }
  }
  const blobs = new Map();
  function capture(rec) {
    const src = buffers.get(rec.file);
    if (digest(src) !== rec.raw) throw Error("snapshot");
    const used = new Set();
    for (const original of rec.keys) {
      let k;
      try {
        k = decodeURIComponent(original).split("#")[0].replaceAll("\\", "/");
      } catch {
        continue;
      }
      if (!k || k.startsWith("/") || /[:?\0]/.test(k) || !picture.test(k))
        continue;
      const rel = relative(
        root,
        resolve(root, dirname(rec.file), k),
      ).replaceAll("\\", "/");
      if (rel.startsWith("..") || isAbsolute(rel)) continue;
      const found = byPath.has(rel) ? rel : byPath.has(k) ? k : byName.get(k);
      if (found) used.add(found);
    }
    const assets = [...used].map((path) => {
      if (!blobs.has(path))
        blobs.set(
          path,
          Object.freeze({
            path,
            name: basename(path),
            base64: checked(path).toString("base64"),
          }),
        );
      return blobs.get(path);
    });
    return Object.freeze({
      md: src,
      file: rec.file,
      assets: Object.freeze(assets),
    });
  }
  // Select against the bytes we read, never reopen a path at slide time.
  // Only selected input survives past this point. Images are read once.
  const selected = select(docs,{reserveSurplus});
  const frozen = new Map(
    [...selected.dev, ...selected.blind].map((d) => {
      if(!reserveSurplus)return [d,capture(d)];
      try { return [d,capture(d)]; }
      catch {
        // A selected note cannot be replaced after registration.
        return [d,null];
      }
    }),
  );
  buffers.clear();
  blobs.clear();
  docs.length = 0;
  for (const rec of frozen.keys()) rec.grams = [];
  return {
    selected,
    input(rec) {
      if (!frozen.has(rec)) throw Error("snapshot");
      return frozen.get(rec);
    },
  };
}

function signature(body) {
  const tokens =
    body
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length < 25) return [];
  let h = 0;
  const grams = new Set();
  for (let i = 0; i < tokens.length; i++) {
    let w = 2166136261;
    for (let j = 0; j < tokens[i].length; j++)
      w = Math.imul(w ^ tokens[i].charCodeAt(j), 16777619);
    tokens[i] = w;
    h = (Math.imul(h, 31) + w) | 0;
    if (i >= 5) h = (h - Math.imul(tokens[i - 5], 28629151)) | 0;
    if (i >= 4) grams.add(Math.imul(h, 2654435761) >>> 0);
  }
  return [...grams].sort((a, b) => a - b);
}
export function describe(text) {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const s = clean
    .replace(
      /^---[ \t]*\n(?=[\s\S]*?^[\w가-힣-]+\s*:)[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/m,
      (m, i) => (!i && /^[\w가-힣-]+\s*:/m.test(m) ? "" : m),
    )
    .trim();
  if (!s) return;
  const flags = new Set(),
    keys = [],
    visible = [];
  let count = 0,
    depth = 0,
    quote = 0,
    rows = 0,
    cols = 0,
    heads = 0,
    table = 0,
    images = 0,
    para = 0;
  const add = (s, yes = true) => {
    if (yes) flags.add(s);
  };
  for (const t of md.parse(s, {})) {
    const k = t.type;
    if (k === "heading_open") heads++;
    if (k === "list_item_open") {
      count++;
      depth++;
      add("nested", depth > 1);
    }
    if (k === "list_item_close") depth--;
    if (k === "bullet_list_open") add("L");
    if (k === "ordered_list_open") {
      add("L");
      add("ordered");
    }
    if (k === "bullet_list_open") add("bullet");
    if (k === "blockquote_open") {
      quote++;
      add("Q");
    }
    if (k === "blockquote_close") quote--;
    if (k === "table_open") {
      table++;
      rows = 0;
      add("T");
      add("nestedTable", quote + depth > 0);
    }
    if (k === "tr_open") {
      cols = 0;
      rows++;
    }
    if (k === "td_open" || k === "th_open") {
      cols++;
      add("wide", cols >= 8);
    }
    if (k === "table_close") {
      table--;
      add("longTable", rows > 20);
    }
    if (k === "code_block" || k === "fence") {
      add(/^(mermaid|pele)(\s|$)/i.test((t.info || "").trim()) ? "D" : "C");
      add("nestedCode", quote + depth > 0);
    }
    if (k !== "inline") continue;
    const c = t.content;
    visible.push(c);
    if (!depth && !quote && !table) para = Math.max(para, c.length);
    add("task", depth > 0 && /^\[[^\]]?\]\s+/.test(c));
    add("callout", quote > 0 && /^\[![^\]]+\]/.test(c));
    add("math", /\$\$|\$[^$\n]{1,140}\$/.test(c));
    add("noteref", /\[\^[^\]]+\]/.test(c));
    const links = (t.children ?? [])
      .filter((q) => q.type === "image")
      .map((q) => q.attrGet("src") || "");
    for (const m of c.matchAll(/!\[\[([^\]\n|#]+)(?:[|#][^\]\n]*)?\]\]/g)) {
      if (picture.test(m[1])) links.push(m[1]);
      else add("embed");
    }
    for (const src of links) {
      add("I");
      images++;
      add("nestedImage", !!(table || quote || depth));
      if (external.test(src)) add("remote");
      else if (!/^[a-z]+:/i.test(src)) {
        keys.push(src);
        add("fileImage");
      }
    }
  }
  const has = (t) => flags.has(t),
    bits = [..."LTICQD"].filter(has).join("");
  const type =
    [..."LTICQ"].filter(has).length >= 4
      ? 0
      : has("T")
        ? 1
        : has("D") || has("math")
          ? 2
          : has("C")
            ? 3
            : has("I") || has("embed")
              ? 4
              : has("L")
                ? has("nested") ||
                  has("task") ||
                  (has("ordered") && has("bullet"))
                  ? 5
                  : 6
                : has("Q")
                  ? 7
                  : 8;
  const v = visible
    .join(" ")
    .replace(/https?:\/\/\S+|!\[\[[^\]]+\]\]|\]\([^)]*\)/g, "");
  const ko = (v.match(/\p{Script=Hangul}/gu) || []).length,
    en = (v.match(/\p{Script=Latin}/gu) || []).length;
  const lang =
    ko + en < 20
      ? "tiny"
      : ko >= 20 && en >= 20 && Math.min(ko, en) / (ko + en) >= 0.2
        ? "mixed"
        : ko > en
          ? "ko"
          : "en";
  const normalized = s.replace(/\s+/gu, " "),
    length = Array.from(s).length;
  return {
    id: digest(normalized),
    raw: digest(text),
    grams: signature(s),
    keys,
    bits,
    type,
    lang,
    flags,
    length,
    risk: [
      "wide",
      "longTable",
      "nestedTable",
      "D",
      "math",
      "nestedCode",
      "noteref",
      "fileImage",
    ].some(has),
    cell: type + "-" + sizeOf(length),
    difficulty:
      Math.log2(2 + length) +
      Math.log2(1 + images + count + heads) +
      Math.log2(1 + para) +
      flags.size,
  };
}

function groups(input, familyKeys) {
  // Single link components at 0.88 five-word shingle Jaccard. Prefix
  // filtering uses the same global order. Compare all candidate sizes.
  const data = [...input].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const owner = data.map((_, i) => i),
    lookup = new Map(),
    identical = new Map();
  function root(i) {
    while (i !== owner[i]) {
      owner[i] = owner[owner[i]];
      i = owner[i];
    }
    return i;
  }
  for (const [i, row] of data.entries()) {
    if (identical.has(row.id)) {
      owner[i] = root(identical.get(row.id));
      continue;
    }
    identical.set(row.id, i);
    const a = row.grams;
    if (!a.length) continue;
    const checked = new Set();
    for (const token of a.slice(0, a.length - Math.ceil(a.length * 0.88) + 1)) {
      if (!lookup.has(token)) lookup.set(token, []);
      const others = lookup.get(token);
      for (const j of others) {
        if (checked.has(j)) continue;
        checked.add(j);
        const b = data[j].grams;
        if (Math.min(a.length, b.length) < 0.88 * Math.max(a.length, b.length))
          continue;
        let u = 0,
          v = 0,
          n = 0;
        while (u < a.length && v < b.length) {
          if (a[u] === b[v]) {
            u++;
            v++;
            n++;
          } else if (a[u] < b[v]) u++;
          else v++;
        }
        if (n / (a.length + b.length - n) >= 0.88) owner[root(i)] = root(j);
      }
      others.push(i);
    }
  }
  const families = new Map();
  for (const [i, row] of data.entries()) {
    const k = root(i),
      prev = families.get(k);
    if (
      !prev ||
      Number(row.risk) > Number(prev.risk) ||
      (row.risk === prev.risk && row.difficulty > prev.difficulty)
    )
      families.set(k, row);
  }
  if(familyKeys)for(const [i,row] of data.entries()){
    const representative=families.get(root(i));
    if(!familyKeys.has(representative))familyKeys.set(representative,new Set());
    const ids=familyKeys.get(representative);
    ids.add(row.id);
    ids.add(digest("file\0"+row.file.normalize("NFC")));
  }
  return [...families.values()];
}
const unique = (rows, key) => new Set(rows.map((r) => r[key])).size;
function diversity(rows, n) {
  const ordered = [...rows].sort((a, b) => b.difficulty - a.difficulty);
  const used = new Set(),
    out = [];
  for (const fn of [
    (x) => x.cell,
    (x) => x.bits,
    (x) => x.lang + x.cell,
    (x) => x.id,
  ]) {
    const seen = new Set(out.map(fn));
    for (const item of ordered) {
      if (out.length >= n) break;
      if (!used.has(item) && !seen.has(fn(item))) {
        out.push(item);
        used.add(item);
        seen.add(fn(item));
      }
    }
  }
  return out;
}
export function select(
  docs,
  { hold = 300, target = 180, salt = "P027-2026-12-14-r1", reserveSurplus } = {},
) {
  const familyKeys=reserveSurplus?new Map():undefined;
  const all = groups(docs,familyKeys)
    .map((d) => ({ d, t: digest(salt + d.id) }))
    .sort((a, b) => (a.t < b.t ? -1 : 1))
    .map((x) => x.d);
  if (all.length < hold + target) throw Error("insufficient groups");
  const blind = all.slice(0, hold),
    pool = all.slice(hold),
    selected = new Set(pool.filter((x) => x.risk));
  const count = (key, x) =>
    [...selected].filter((q) => q[key] === x[key]).length;
  for (const x of [...pool].sort((a, b) => b.difficulty - a.difficulty)) {
    if (!selected.has(x) && (count("cell", x) < 2 || !count("bits", x)))
      selected.add(x);
  }
  for (const x of diversity(pool, pool.length)) {
    if (selected.size >= target) break;
    selected.add(x);
  }
  const dev = [...selected],
    included = dev.concat(blind);
  if (
    dev.some((v) => blind.includes(v)) ||
    unique(all, "bits") !== unique(included, "bits") ||
    unique(all, "cell") !== unique(included, "cell")
  )
    throw Error("sampling coverage");
  if(reserveSurplus){
    const used=new Set(included);
    const available=all.filter(row=>!used.has(row));
    const rows=reserveSurplus(available,familyKeys,{families:all.length,excluded:used.size});
    if(new Set(rows).size!==rows.length||!rows.every(row=>available.includes(row)))throw Error("selection");
    return {dev:[],blind:rows};
  }
  const grid = diversity(dev, 24).concat(diversity(blind, 24));
  const semantic = diversity(dev, 30).concat(diversity(blind, 30));
  const lab = diversity(dev, 12).concat(diversity(blind, 12));
  // Exactly one owner for each structure and length. Overlapping features
  // are reported separately, never as a count of distinct documents.
  const hist = (rows, key, n) =>
    Array.from(
      { length: n },
      (_, k) => rows.filter((x) => key(x) === k).length,
    );
  const distribution = {
    structural: hist(included, (d) => d.type, 9),
    length: hist(included, (d) => sizeOf(d.length), 6),
    features: Object.fromEntries(
      [
        "L",
        "T",
        "I",
        "C",
        "Q",
        "D",
        "math",
        "fileImage",
        "remote",
        "ordered",
        "nested",
        "task",
        "callout",
        "wide",
        "longTable",
        "nestedTable",
        "nestedCode",
        "nestedImage",
        "noteref",
        "embed",
      ].map((k) => [k, included.filter((x) => x.flags.has(k)).length]),
    ),
  };
  return {
    dev,
    blind,
    grid,
    semantic,
    lab,
    summary: {
      distribution,
      nonempty: docs.length,
      groups: all.length,
      dev: dev.length,
      blind: blind.length,
      cells: unique(included, "cell"),
      combos: unique(included, "bits"),
      rare: included.filter((x) => x.risk).length,
      grid: grid.length,
      semantic: semantic.length,
      lab: lab.length,
    },
  };
}
