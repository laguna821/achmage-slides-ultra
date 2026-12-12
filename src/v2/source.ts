import MarkdownIt from "markdown-it";
import katex from "katex";
import type { Vault } from "obsidian";
import type { AchmageSettings } from "../settings";

export type Block =
  | { kind: "flow"; html: string }
  | { kind: "list"; items: string[]; start: number | null }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "code"; lang: string; text: string };
export interface Group {
  name: string;
  heading: string;
  blocks: Block[];
  cover?: boolean;
}
export function escape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function readable(value: string): string {
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
export function plain(html: string): string {
  return readable(html).trim();
}

async function imageUri(
  vault: Vault,
  src: string,
  sourcePath: string,
): Promise<string | null> {
  try {
    const path = decodeURIComponent(src).split("#")[0].replaceAll("\\", "/");
    if (
      !path ||
      /[:?]/.test(path) ||
      path.startsWith("/") ||
      path.split("/").some((p) => p.startsWith(".") && p !== "." && p !== "..")
    )
      return null;
    const folder = sourcePath.split("/").slice(0, -1);
    for (const p of path.split("/")) {
      if (p === "..") {
        if (!folder.length) return null;
        folder.pop();
      } else if (p !== ".") folder.push(p);
    }
    const ext = path.split(".").pop()?.toLowerCase();
    if (
      !ext ||
      !["png", "jpg", "jpeg", "webp", "gif", "avif", "svg"].includes(ext)
    )
      return null;
    const files = vault.getFiles();
    const matches = files.filter((f) => f.name === path);
    const file =
      files.find((f) => f.path === folder.join("/")) ??
      files.find((f) => f.path === path) ??
      (matches.length === 1 ? matches[0] : null);
    if (!file) return null;
    const bytes = new Uint8Array(await vault.readBinary(file));
    let data = "";
    for (let i = 0; i < bytes.length; i += 16384)
      data += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return (
      "data:image/" +
      (ext === "svg" ? "svg+xml" : ext === "jpg" ? "jpeg" : ext) +
      ";base64," +
      btoa(data)
    );
  } catch {
    return null;
  }
}

/** Transform inline tokens only. Fences, indented code, and code spans remain opaque. */
export async function parseNote(
  source: string,
  vault: Vault,
  s: AchmageSettings,
  title = "",
  sourcePath = "",
): Promise<Group[]> {
  const md = new MarkdownIt({
    html: false,
    breaks: true,
    linkify: false,
    typographer: false,
  });
  // Permit only a bare break token. Keep HTML disabled, including attributes,
  // and leave escaped text, inline code and fenced code to Markdown-it.
  md.inline.ruler.before("html_inline", "bare-break", (state, silent) => {
    if (state.src[state.pos] !== "<") return false;
    const br = /^<br[ \t]*\/?>/i.exec(state.src.slice(state.pos));
    if (!br) return false;
    if (!silent) state.push("hardbreak", "br", 0);
    state.pos += br[0].length;
    return true;
  });
  md.inline.ruler.before("link", "vault-link", (state, silent) => {
    const match = /^(!?)\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/.exec(
      state.src.slice(state.pos),
    );
    if (!match) return false;
    if (!silent) {
      const token = state.push(
        match[1] ? "image" : "text",
        match[1] ? "img" : "",
        0,
      );
      if (match[1]) token.attrSet("src", match[2]);
      token.content = match[3] || match[2];
    }
    state.pos += match[0].length;
    return true;
  });
  md.inline.ruler.before("escape", "inline-equation", (state, silent) => {
    if (state.src[state.pos] !== "$") return false;
    const match = /^(\${1,2})(?!\s)(.+?)(?<!\s)\1(?!\d)/.exec(
      state.src.slice(state.pos),
    );
    if (!match) return false;
    if (!silent) {
      const t = state.push("equation", "math", 0);
      t.content = match[2];
      t.markup = match[1];
    }
    state.pos += match[0].length;
    return true;
  });
  const math = (expr: string, display: boolean) => {
    try {
      return katex.renderToString(expr, {
        output: "mathml",
        displayMode: display,
        trust: false,
        strict: "error",
        maxExpand: 400,
        maxSize: 10,
      });
    } catch {
      return escape((display ? "$$" : "$") + expr + (display ? "$$" : "$"));
    }
  };
  md.renderer.rules.equation = (ts, i) =>
    math(ts[i].content, ts[i].markup === "$$");
  md.renderer.rules.text = (ts, i) =>
    escape(ts[i].content).replace(/==(.+?)==/g, "<mark>$1</mark>");
  md.renderer.rules.link_open = (ts, i) => {
    const href = ts[i].attrGet("href") ?? "";
    return /^(https?:\/\/|mailto:|#)/i.test(href)
      ? '<a rel="noopener noreferrer" target="_blank" href="' +
          escape(href) +
          '">'
      : "<a>";
  };
  const images = new Map<string, string | null>();
  md.renderer.rules.image = (ts, i) => {
    const src = ts[i].attrGet("src") ?? "",
      label = escape(ts[i].content || src);
    const uri = images.get(src);
    return uri
      ? '<img src="' + uri + '" alt="' + label + '">'
      : '<span class="missing">' + label + "</span>";
  };
  const body = source.replace(
    /^\uFEFF?---[ \t]*\r?\n(?=[\s\S]*?^[\w가-힣-]+\s*:)[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m,
    (m, offset: number) =>
      offset === 0 && /^[\w가-힣-]+\s*:/m.test(m) ? "" : m,
  );
  const tokens = md.parse(body, {});
  for (const t of tokens)
    for (const c of t.children ?? []) {
      if (c.type !== "image") continue;
      const key = c.attrGet("src") ?? "";
      if (!images.has(key))
        images.set(key, await imageUri(vault, key, sourcePath));
    }
  const groups: Group[] = [];
  if (title)
    groups.push({
      name: title,
      heading: "<h1>" + escape(title) + "</h1>",
      cover: true,
      blocks: [],
    });
  let group: Group = { name: "", heading: "", blocks: [] };
  function flush() {
    if (group.heading || group.blocks.length) groups.push(group);
    group = { name: "", heading: "", blocks: [] };
  }
  const render = (start: number, end: number) =>
    md.renderer.render(tokens.slice(start, end), md.options, {}).trim();
  const inline = (index: number) =>
    md.renderer.renderInline(tokens[index].children ?? [], md.options, {});
  for (let i = 0; i < tokens.length; ) {
    const t = tokens[i];
    let end = i + 1;
    if (t.nesting === 1) {
      while (
        end < tokens.length &&
        !(tokens[end].nesting === -1 && tokens[end].level === t.level)
      )
        end++;
      end = Math.min(tokens.length, end + 1);
    }
    if (t.type === "hr") {
      flush();
    } else if (
      t.type === "heading_open" &&
      s.headingDivider.includes(Number(t.tag.slice(1)))
    ) {
      flush();
      group.heading = render(i, end);
      group.name = plain(group.heading);
    } else if (t.type === "fence" || t.type === "code_block") {
      group.blocks.push({
        kind: "code",
        lang: t.info.trim().split(/\s/)[0].toLowerCase(),
        text: t.content,
      });
    } else if (t.type === "table_open") {
      const data: string[][] = [];
      for (let k = i; k < end; k++) {
        if (tokens[k].type === "tr_open") data.push([]);
        if (tokens[k].type === "inline") data[data.length - 1].push(inline(k));
      }
      group.blocks.push({ kind: "table", head: data[0], rows: data.slice(1) });
    } else if (
      t.type === "bullet_list_open" ||
      t.type === "ordered_list_open"
    ) {
      const items: string[] = [];
      let start = i + 1;
      for (let k = i + 1; k < end; k++) {
        if (tokens[k].level !== 1) continue;
        if (tokens[k].type === "list_item_open") start = k + 1;
        if (tokens[k].type === "list_item_close") items.push(render(start, k));
      }
      group.blocks.push({
        kind: "list",
        items,
        start: t.tag === "ol" ? Number(t.attrGet("start") ?? 1) : null,
      });
    } else {
      const block =
        t.type === "paragraph_open" ? tokens[i + 1]?.content.trim() : "";
      const equation = block?.match(/^\$\$([\s\S]+)\$\$$/);
      group.blocks.push({
        kind: "flow",
        html: equation ? math(equation[1], true) : render(i, end),
      });
    }
    i = end;
  }
  flush();
  for (const g of groups)
    if (!g.name)
      g.name = plain(
        g.blocks
          .map((b) =>
            b.kind === "flow"
              ? b.html
              : b.kind === "table"
                ? b.head.join(" ")
                : b.kind === "list"
                  ? (b.items[0] ?? "")
                  : b.lang,
          )
          .join(" "),
      ).slice(0, 80);
  return groups;
}
