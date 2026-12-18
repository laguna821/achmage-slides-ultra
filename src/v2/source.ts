import {authoredContrasts} from "../../studies/reading/excerpt";
import {arm as variant,cjk} from "../../studies/document/ownership";
import {videoImage,videoLinks,type Clip} from "../v5/videoLinks";
import { prepareCallouts } from "../v5/callouts";
import { coalesceGroups } from "../v5/coalesce";
import { loadResources,medium,type Medium } from "../v4/media";
import { mediaAsset, type MediaAsset } from "../v6/media";
import { meaningArm, controlReading } from "../v6/experiment";
import { checkAxes } from "../v6/resolve";
import { bindFootprints, reconcileDocument } from "../v6/triangulation";
import { analyzeDocument } from "../v6/document";
import { analyzeGroups,structure,type DocumentGraph } from "../v4/graph";
import { calloutFrame } from "../v4/contextFrame";
import {
  inspectable, protectedScope, relations,
  tableRelation,
  spans as sourceUnits,
  type RelationEvidence,
  type SemanticSpan,
} from "../v4/evidence";
import MarkdownIt from "markdown-it";
import katex from "katex";
import type { Vault } from "obsidian";
import type { AchmageSettings } from "../settings";
import { externalImagePolicy } from "../settingsDefaults";

import {
  classify,
  connect,
  preserveCells,
  sourceMap,
  type SemanticGroup,
  type SemanticNode,
  type Branch,
  type SourceNode,
} from "../v3/semantic";
export type Block = {
  readWithNext?:number;
  restricted?:boolean;
  superseded?:boolean;
  node?: SemanticNode;
  clips?: Clip[];
  onlyClip?: boolean;
  media?:Medium[];
  semantics?: { triangulation?:import("../v6/evidenceGraph").ResolutionTrace[]; frames?:import("../v6/clauses").ClauseFrame[]; graph?:DocumentGraph; spans: SemanticSpan[]; relations: RelationEvidence[] };
} & (
  | { kind: "flow"; html: string }
  | { kind: "list"; items: string[]; start: number | null; branches?: Branch[] }
  | { kind: "table"; head: string[]; rows: string[][]; tablePolicy?:boolean; tableProtected?:boolean; tableAssertion?:string; verifiedSeries?:import("../../studies/reading/claim").License[] }
  | { kind: "code"; lang: string; text: string }
);
export interface Group {
  lineage?:string; localSource?:string;
  document?:import('../v6/document').DocumentSection;
  name: string;
  heading: string;
  blocks: Block[];
  cover?: boolean;
  hardBreak?: boolean;
  headingLevel?: number;
  kicker?: string;
  semantic?: SemanticGroup;
  headingSource?: SourceNode;
  headingMedia?: Medium[];
  headingClips?: Clip[];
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

/** Transform inline tokens only. Fences, indented code, and code spans remain opaque. */
export async function parseNote(
  source: string,
  vault: Vault,
  s: AchmageSettings,
  title = "",
  sourcePath = "",
  titleOrigin?: "file" | "explicit",
  signal?:AbortSignal,
  defer?: (rest:Promise<void>)=>void,
  media?: MediaAsset[],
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
  const body = source.replace(
    /^\uFEFF?---[ \t]*\r?\n(?=[\s\S]*?^[\w가-힣-]+\s*:)[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m,
    (m, offset: number) =>
      offset === 0 && /^[\w가-힣-]+\s*:/m.test(m) ? "" : m,
  );
  const modern = s.layoutEngine !== "v2";
  if (modern) preserveCells(md); if(modern&&variant(s)!=="A"&&variant(s)!=="B")cjk(md);
  if(s.layoutEngine==="semantic"&&s.semanticSelection==="combined"&&s.typographyMode!=="fixed"){
    // Consume only an entire comment line. Fence/code rules run first, and
    // the original map retains its line offsets. No general HTML is enabled.
    md.block.ruler.before("html_block","nonprinting-comment",(state,start,_end,silent)=>{
      if(state.sCount[start]-state.blkIndent>=4)return false;
      const line=state.src.slice(state.bMarks[start]+state.tShift[start],state.eMarks[start]).trim();
      if(!/^<!--(?:(?!-->).)*-->$/u.test(line))return false;
      if(!silent)state.line=start+1;
      return true;
    },{alt:["paragraph"]});
  }
  const tokens = md.parse(body, {});
  const spans = modern ? sourceMap(source, body, tokens) : undefined;
  const videos=new Map<number,ReturnType<typeof videoLinks>>();
  const posters=new Set<string>();
  const videoImages=new Set<typeof tokens[number]>();
  for(const [index,token] of tokens.entries()){
    if(token.type!=="inline"||!token.children?.some(t=>t.type==="link_open"||t.type==="image"||t.content.includes("://")))continue;
    const found=videoLinks(token);
    if(found.clips.length){
      videos.set(index,found);
      for(const item of found.clips)posters.add(videoImage(item.id));
      for(const kid of found.images)videoImages.add(kid);
    }
  }
  const allImages=tokens.flatMap(t=>t.children?.filter(c=>c.type==="image"&&!videoImages.has(c))??[]);
  const imageKeys = new Set(allImages.map(t=>t.attrGet("src")??""));
  const keys = new Set([...imageKeys, ...posters]);
  const dispositions = new Map<string, "cached" | "blocked">();
  const images=await loadResources(vault,sourcePath,[...keys],signal,externalImagePolicy(s).allowed,dispositions);
  if (media) {
    for (const [sources, poster] of [[imageKeys, false], [posters, true]] as const)
      for (const key of sources)
        media.push(mediaAsset(key, poster, images.get(key)?.uri, dispositions.get(key)));
  }
  for(const found of videos.values())for(const c of found.clips)c.poster=images.get(videoImage(c.id))?.uri;
  const descriptor=(t:typeof tokens[number])=>{
   const key=t.attrGet("src")??"",value=images.get(key);
   const spec=medium(key,t.content===key?"":t.content);
   return {...spec,actualWidth:value?.width,actualHeight:value?.height,revision:value?.revision,unavailable:!value};
  };
  md.renderer.rules.image = (ts,i)=>{
    if(videoImages.has(ts[i]))return escape(ts[i].content||"YouTube");
    const m=descriptor(ts[i]),uri=images.get(m.src)?.uri;
    const label=escape(m.label||m.src);
    const size=(m.width?' width="'+m.width+'" style="--embed-width:'+m.width+'px"':'')+
      (m.height?' height="'+m.height+'"':'');
    const native = modern && m.actualWidth && m.actualHeight
      ? ' data-native-width="'+m.actualWidth+'" data-native-height="'+m.actualHeight+'"' : "";
    return uri ? '<img class="asu-media" tabindex="0" role="button" src="'+uri+'" alt="'+label+'"'+size+native+'>' : '<span class="missing">'+label+'</span>';
  };
  const imageTokens = allImages.length ? tokens.map(t=>t.children?.filter(x=>x.type==="image"&&!videoImages.has(x))??[]) : [];
  const callouts = prepareCallouts(md, tokens);
  const groups: Group[] = [];
  // A host file name is a fallback, not a second authored title. Decide
  // from top-level Markdown tokens so front matter, fences and quotes do
  // not accidentally promote a later heading. Keep legacy covers intact.
  const leadingTitle =
    modern &&
    tokens[0]?.type === "heading_open" &&
    tokens[0].tag === "h1" &&
    tokens[1]?.type === "inline" &&
    tokens[1].content.trim().length > 0 &&
    (s.headingDivider.includes(1) || variant(s)==="E" && s.semanticSelection!=="baseline") &&
    (titleOrigin==="file" || titleOrigin==="explicit" &&
      plain(md.renderer.renderInline(tokens[1].children??[],md.options,{})).trim()===title.trim());
  if (title.trim() && !leadingTitle)
    groups.push({
      name: title,
      heading: "<h1>" + escape(title) + "</h1>",
      cover: true,
      blocks: [],
    });
  let group: Group = { name: "", heading: "", blocks: [] };
  function flush(hard = false) {
    if (group.heading || group.blocks.length) groups.push(group);
    group = { name: "", heading: "", blocks: [], ...(hard ? { hardBreak: true } : {}) };
  }
  const render = (start: number, end: number) =>
    md.renderer.render(tokens.slice(start, end), md.options, {}).trim();
  const inline = (index: number) =>
    md.renderer.renderInline(tokens[index].children ?? [], md.options, {});
  function endOf(i: number) {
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

    return end;
  }
  function nested(i: number, end: number) {
    const branches: Branch[] = [];
    const first = tokens[i].tag === "ol" ? Number(tokens[i].attrGet("start") ?? 1) : null;
    for (let j = i + 1; j < end - 1; ) {
      if (tokens[j].type !== "list_item_open") return;
      const close = endOf(j) - 1;
      let child = j + 1;
      while (
        child < close &&
        !/^(?:bullet|ordered)_list_open$/.test(tokens[child].type)
      )
        child = endOf(child);
      if (child === close || endOf(child) !== close) return;
      const title = render(j + 1, child);
      if (!title) return;
      const children: string[] = [];
      for (let at = child + 1; at < close - 1; ) {
        const next = endOf(at);
        const copy = render(at + 1, next - 1);
        const num =
          tokens[child].tag === "ol"
            ? Number(tokens[child].attrGet("start") ?? 1) +
              children.length +
              ". "
            : "";
        children.push(num + copy);
        at = next;
      }
      branches.push({
        title, children,
        ...(first === null ? {} : { ordinal: first + branches.length }),
      });
      j = close + 1;
    }
    return branches.length ? branches : undefined;
  }
  const mediaFor = (from: number, to: number) => allImages.length
    ? imageTokens.slice(from,to).flatMap(list=>list.map(descriptor))
    : [];
  function visit(from: number, stop: number, quote: boolean | string = false, bullet = "", blocked = false, owner?: number) {
    for (let i = from; i < stop; ) {
      const t = tokens[i],
        end = endOf(i);
      const span = spans?.get(i);
      const add = (b: Block) => {
        if(videos.size){
          const clips:Clip[]=[];
          for(let index=i;index<end;index++)clips.push(...(videos.get(index)?.clips??[]));
          if(clips.length){
            b.clips=clips;
            b.onlyClip=t.type==="paragraph_open"&&!quote&&!bullet&&videos.get(i+1)?.only===true;
            if(b.kind==="flow"&&b.onlyClip)b.html='<div class="asu-link">'+b.html+'</div>';
          }
        }
        const attachments = mediaFor(i, end);
        if (attachments.length) b.media = attachments;
        if (span) {
          const raw = source.slice(span.start, span.end);
          const callout = !quote && !blocked && b.kind === "flow" ? calloutFrame(raw,span) : undefined;
          if (b.kind === "flow" && !quote && (callout || /^<p[ >]/.test(b.html))) {
            const input = callout?.text ?? raw;
            const units = sourceUnits(input,!!callout || owner !== undefined);
            b.semantics = { spans: units, relations: blocked || (callout && protectedScope(callout.title) === "negative") ? [] : relations(input, units) };
          } else if(b.kind==="list"){
            const units=sourceUnits(raw,true);
            b.semantics={spans:units,relations:[]};
          } else if (b.kind === "table") {
            const units = sourceUnits(raw);
            b.semantics = {
              spans: units,
              relations: quote || blocked ? [] : relations(raw, units),
            };
          }
          if (quote || blocked) b.restricted=true;
          b.node = classify(b, span, raw, plain);
          if(b.media?.length&&b.kind==="flow"&&!tokens.slice(i,end).some(t=>t.children?.some(c=>c.type!=="image"&&c.content.trim())))b.node.role="figure";
          if (b.semantics && b.kind !== "table")
            b.semantics.graph = structure({
              raw, units:b.semantics.spans, block:b, owner, callout:callout?.type,
              blocked:blocked || !!quote || (!!callout && protectedScope(callout.title) === "negative"),
            },group.blocks.length,protectedScope);
        }
        group.blocks.push(b);
      };
      const container =
        t.type === "blockquote_open" || /_list_open$/.test(t.type);
      if (
        modern &&
        container &&
        tokens
          .slice(i + 1, end)
          .some((tok) => /^(?:table_open|fence|code_block)$/.test(tok.type))
      ) {
        if (t.type === "blockquote_open") visit(i + 1, end - 1, callouts.get(i) ?? true, bullet, blocked, owner);
        else {
          let ordinal = Number(t.attrGet("start") ?? 1);
          for (let item = i + 1; item < end - 1; ) {
            const next = endOf(item);
            const itemScope = spans?.get(item);
            const unchecked = itemScope && /^\s*(?:[-+*]|\d+[.)])\s+\[ \](?:\s|$)/u.test(
              source.slice(itemScope.start, itemScope.end),
            );
            visit(
              item + 1,
              next - 1,
              quote,
              t.tag === "ol" ? String(ordinal++) + ". " : "• ",
              blocked || !!unchecked,
              itemScope?.start,
            );
            item = next;
          }
        }
      } else if (t.type === "hr" && !from) {
        flush(true);
      } else if (
        t.type === "heading_open" &&
        !from &&
        ((i===0&&leadingTitle)||s.headingDivider.includes(Number(t.tag.slice(1))))
      ) {
        flush();
        group.heading = render(i, end);
        group.headingLevel = Number(t.tag.slice(1));
        const attachments = mediaFor(i, end);
        if (attachments.length) group.headingMedia = attachments;
        group.name = plain(group.heading);
        if (span) group.headingSource = span;
        const mention=videos.get(i+1);
        if(mention)group.headingClips=mention.clips;
      } else if (t.type === "fence" || t.type === "code_block") {
        add({
          kind: "code",
          lang: t.info.trim().split(/\s/)[0].toLowerCase(),
          text: t.content,
        });
      } else if (t.type === "table_open") {
        const data: string[][] = [];
        for (let k = i; k < end; k++) {
          if (tokens[k].type === "tr_open") data.push([]);
          if (tokens[k].type === "inline")
            data[data.length - 1].push(inline(k));
        }
        if (modern) {
          const cols = data.reduce((n, row) => Math.max(n, row.length), 0);
          while (data[0].length < cols) data[0].push("");
        }
        add({ kind: "table", head: data[0], rows: data.slice(1) });
      } else if (typeof quote==="string" && /^(?:bullet|ordered)_list_open$/.test(t.type)) {
        add({kind:"flow",html:quote+render(i,end)+"</blockquote>"});
      } else if (
        t.type === "bullet_list_open" ||
        t.type === "ordered_list_open"
      ) {
        const items: string[] = [];
        let start = i + 1;
        for (let k = i + 1; k < end; k++) {
          if (tokens[k].level !== t.level + 1) continue;
          if (tokens[k].type === "list_item_open") start = k + 1;
          if (tokens[k].type === "list_item_close")
            items.push(render(start, k));
        }
        add({
          kind: "list",
          items: modern
            ? items.map((x) =>
                x.replace(/^<p>(?![\s\S]*<p>)([\s\S]*?)<\/p>$/, "$1"),
              )
            : items,
          branches: modern ? nested(i, end) : undefined,
          start: t.tag === "ol" ? Number(t.attrGet("start") ?? 1) : null,
        });
      } else {
        const block =
          t.type === "paragraph_open" ? tokens[i + 1]?.content.trim() : "";
        const equation = block?.match(/^\$\$([\s\S]+)\$\$$/);
        add({
          kind: "flow",
          html:
            (typeof quote === "string" ? quote : quote ? "<blockquote>" : "") +
            bullet +
            (equation ? math(equation[1], true) : render(i, end)) +
            (quote ? "</blockquote>" : ""),
        });
      }
      bullet = "";
      i = end;
    }
  }
  visit(0, tokens.length);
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
  if (modern && s.semanticSelection === "combined") {
    const merged = coalesceGroups(groups, s);
    groups.splice(0, groups.length, ...merged);
  }
  if (modern) {
    // Use reciprocal evidence before density and representation choices.
    // A paragraph between two tables cannot pick one by distance.
    for (const g of groups)
      for (const [index, b] of g.blocks.entries()) {
        const semantic = b.semantics;
        if (
          b.kind !== "flow" ||
          !semantic ||
          semantic.graph?.callout ||
          !/\d/.test(b.html)
        )
          continue;
        const neighbors = [g.blocks[index - 1], g.blocks[index + 1]].filter(
          (x) => x?.kind === "table",
        );
        if (neighbors.length !== 1) continue;
        const t = neighbors[0];
        if (
          t.kind !== "table" ||
          !t.node ||
          t.rows.length > 7 ||
          t.head.length > 16
        )
          continue;
        const head = t.head.map(plain),
          rows = t.rows.map((r) => r.map(plain));
        for (const span of semantic.spans) {
          if (semantic.relations.some(r => r.kind==="comparison" && r.start < span.end && r.end > span.start)) continue;
          const link = tableRelation(span, head, rows, t.node.source.hash);
          if (link) semantic.relations.push(link);
        }
      }
    // A heading-only opening has no relation dependency. The rest of the
    // document can be classified while the renderer measures that page.
    // All other consumers, including parseNote callers, see a joined graph.
    const complete = async (target: Group[]) => {
      const joins=await analyzeGroups(groups,signal,source,meaningArm(s));
      if(!controlReading(s))checkAxes(groups,source);
      signal?.throwIfAborted();
      for(const g of groups)for(const b of g.blocks)
        b.semantics?.relations.forEach(inspectable);
      // A deferred title has no claims but still owns document index 0.
      // References and destinations must use the same coordinates on both paths.
      analyzeDocument(groups,plain,meaningArm(s)==="D");
      if(joins)reconcileDocument(groups,joins);
      await connect(target,source);
      if(variant(s)==="E"&&!controlReading(s))authoredContrasts(target,source);
      if(meaningArm(s)==="D")bindFootprints(target);

    };
    if(defer && groups.length>1 && groups[0].blocks.length===0){
      // The opening has no nodes, but its duplicate flag is needed before
      // painting. A detached copy avoids racing the final document join.
      const opening = { ...groups[0] };
      await connect([opening],source);
      opening.semantic!.duplicate = groups.slice(1).some(g =>
        (g.cover ?? false) === (opening.cover ?? false) &&
        (g.heading || g.name) === (opening.heading || opening.name));
      groups[0].semantic = opening.semantic;
      // Keep the opening's duplicate state stable even while connect()
      // computes the remaining identifiers one by one.
      const done=complete([opening,...groups.slice(1)]);
      void done.catch(()=>{}); // joined by the caller, even on early abort
      defer(done);
    }else{
      await complete(groups);
    }
  }
  return groups;
}
