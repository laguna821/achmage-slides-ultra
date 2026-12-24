import { makeElement } from "./dom";
import { escape } from "./htmlEscape";
/** Half-open UTF-16 offsets in a single original text run. No HTML or CSS crosses the frame boundary. */
interface InlineStyle {
  flags: number; // bold 1, italic 2, underline 4, line-through 8
  size: number; // percent of the original semantic size
  shade: number;
  href: string;
}
interface Mark extends InlineStyle { from: number; to: number }
export interface Change {
  x?: number;
  y?: number;
  scale?: number;
  /** Omitted for proportional transforms, including all earlier edits. */
  scaleY?: number;
  accent?: boolean;
  text?: Record<string, string>;
  formats?: Record<string, Mark[]>;
  align?: "left" | "center" | "right";
  /** Boundaries and inline tags within the text authenticated by the page key. */
  runMap?: string;
  /** A child card keeps its own address without shifting any 5.3 block. */
  card?: string;
  shape?: "rectangle" | "rounded" | "stripe" | "numbered";
  layout?: "horizontal" | "vertical" | "comparison" | "sequence";
  chart?: "bars" | "table" | "dots";
  locked?: boolean;
  /** Native dimensions keep the grid slot without publishing hidden content. */
  hide?: [number, number];
  /** Clones are independent display objects, never new source addresses. */
  copy?: { of: number; left: number; top: number; width: number; height: number };
}
export type Adjustment = Record<string, Change>;
export type Adjustments = Record<string, Adjustment>;

/** Validate the message before anything from the iframe is persisted. */
export function safeAdjustment(raw: unknown): Adjustment {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || JSON.stringify(raw).length > 120000)
    throw Error("수정 범위를 확인하세요.");
  const out: Adjustment = {};
  if (Object.keys(raw).length > 512) throw Error("한 장의 수정 범위를 나눠주세요.");
  for (const [i, c] of Object.entries(raw as Adjustment)) {
    if (!/^(0|[1-9]\d{0,4})$/.test(i) || typeof c !== "object" || !c || Array.isArray(c))
      throw Error("대상을 찾지 못했습니다.");
    const { x = 0, y = 0, scale = 1, scaleY = scale, accent = false, text = {}, runMap, card,
      shape, layout, chart, locked, hide, copy } = c;
    const field = ["x","y","scale","scaleY","accent","text","runMap","card","align","formats",
      "shape","layout","chart","locked","hide","copy"];
    if (Object.keys(c).some(k => !field.includes(k)) ||
        (shape !== undefined && !["rectangle","rounded","stripe","numbered"].includes(shape)) ||
        (layout !== undefined && !["horizontal","vertical","comparison","sequence"].includes(layout)) ||
        (chart !== undefined && !["bars","table","dots"].includes(chart)) ||
        (locked !== undefined && typeof locked !== "boolean") ||
        (hide !== undefined && (!Array.isArray(hide) || hide.length !== 2 ||
          !hide.every((v,j) => Number.isInteger(v) && v > 0 && v <= (j ? 1080 : 1920)))) ||
        (copy !== undefined && (!copy || typeof copy !== "object" || Array.isArray(copy) ||
          Object.keys(copy).some(k=>!["of","left","top","width","height"].includes(k)) ||
          ![copy.of, copy.left, copy.top, copy.width, copy.height].every(Number.isInteger) ||
          copy.of < 0 || copy.of >= Number(i) || Math.abs(copy.left)>1920 || Math.abs(copy.top)>1080 ||
          copy.width<1 || copy.width>1920 || copy.height<1 || copy.height>1080)))
      throw Error("지원하지 않는 편집 명령입니다.");
    if (
      ![x, y, scale, scaleY].every(Number.isFinite) ||
      Math.abs(x) > 1920 ||
      Math.abs(y) > 1080 ||
      scale < 0.5 ||
      scale > 2 || scaleY < 0.5 || scaleY > 2 ||
      (runMap !== undefined && typeof runMap !== "string") ||
      (card !== undefined && typeof card !== "string") ||
      !text || typeof text !== "object" || Array.isArray(text) ||
      typeof accent !== "boolean"
    )
      throw Error("편집 범위를 벗어났습니다.");
    for (const [k, t] of Object.entries(text))
      if (!/^(0|[1-9]\d{0,5})$/.test(k) || typeof t !== "string" ||
        (!t.trim() && !runMap))
        throw Error("표시 문구를 확인하세요.");
    const { align, formats } = c;
    if (align !== undefined && !["left","center","right"].includes(align))
      throw Error("정렬을 확인하세요.");
    const clean: Record<string, Mark[]> = {};
    if (formats !== undefined) {
      if (!formats || typeof formats !== "object" || Array.isArray(formats))
        throw Error("서식을 확인하세요.");
      for (const [k, spans] of Object.entries(formats)) {
        if (!/^(0|[1-9]\d{0,5})$/.test(k) || !Array.isArray(spans))
          throw Error("서식 위치를 확인하세요.");
        let last = 0;
        clean[k] = spans.map(({ from, to, flags, size, shade, href }) => {
          if (![from,to,flags,size,shade].every(Number.isInteger) ||
              from < last || from >= to || to > 120000 ||
              flags < 0 || flags > 15 || size < 60 || size > 200 ||
              shade < 0 || shade > 3 || typeof href !== "string" ||
              (href && (!/^(?:https?:\/\/|mailto:)\S+$/i.test(href) ||
                href.length > 2048 || !URL.canParse(href))))
            throw Error("서식 또는 링크를 확인하세요.");
          last = to;
          return {from,to,flags,size,shade,href};
        });
      }
    }
    out[i] = { x, y, scale, ...(scaleY !== scale ? {scaleY} : {}), accent, text, runMap, card,
      ...(shape ? {shape} : {}), ...(layout ? {layout} : {}), ...(chart ? {chart} : {}),
      ...(locked ? {locked} : {}), ...(hide ? {hide} : {}), ...(copy ? {copy} : {}),
      ...(align ? {align} : {}), ...(formats ? {formats:clean} : {}) };
  }
  return out;
}

// Pure browser functions below are also serialized into the preview. They never
// evaluate user strings. Annotated runs are addressed by their original DOM order.
export function surface(sheet: HTMLElement) {
  const area = sheet.querySelector<HTMLElement>(".area")!;
  const blocks = Array.from(area.children).flatMap((c) => {
    if (
      c.matches(
        ".tiles,.pair,.prose,.illustrated,.study,.flow-set,.clusters,.schema-map,.branch-list",
      )
    )
      return Array.from(c.children);
    return [c];
  }) as HTMLElement[];
  const roots = blocks.length;
  const parents = blocks.map(() => -1);
  const keys = blocks.map((): string | undefined => undefined);
  const cards = ".asu-bento-card,.asu-case-card,.asu-code-card,.asu-step,.asu-kpi,.asu-versus-col,.asu-ledger-row,.asu-callout-anchor,.asu-callout-main,.asu-code-copy,.asu-code-frame";
  for (let i = 0; i < roots; i++) {
    const group = blocks[i];
    const children = Array.from(group.querySelectorAll<HTMLElement>(cards))
      .filter(c => !c.closest("[data-evidence]") && !c.parentElement?.closest(cards));
    if (children.length < 2) continue;
    let offset = 0;
    for (const child of children) {
      blocks.push(child);
      parents.push(i);
      const length = child.textContent?.length ?? 0;
      keys.push(JSON.stringify([i,child.classList[0],child.dataset.index,offset,length,children.length]));
      offset += length;
    }
  }
  // Append media parts after the legacy card addresses. Keep the old
  // group available for saved edits and the explicit group command.
  for (let i=0;i<roots;i++) {
    const group=blocks[i];
    if (!group.matches(".v4-screen,.v4-media-text")) continue;
    for (const child of Array.from(group.querySelectorAll<HTMLElement>(":scope > .v4-shot,:scope > .v4-caption"))) {
      blocks.push(child);
      parents.push(i);
      keys.push(JSON.stringify([i,child.matches(".v4-shot")?"shot":"caption",child.textContent?.length??0]));
    }
  }
  const doc = sheet.ownerDocument;
  type Run = {node:Text; view:Text|HTMLElement; start:number; value:string; locked:boolean; marks:Mark[]};
  const runs: Run[][] = [];
  const locked = "[data-evidence],[aria-hidden='true'],a,button,.asu-bento-idx,.asu-case-idx,.asu-step-badge,.asu-kpi-num,.asu-kpi-val,.asu-kpi-value,.asu-kpi-unit,.asu-kpi-delta,.asu-ledger-idx,.asu-versus-idx,.asu-code-idx";
  blocks.forEach((b,i) => {
    // Both addresses must keep pointing at the same node after editing or undo.
    if (i >= roots) {
      runs.push(runs[parents[i]].filter(r=>b.contains(r.node)));
      return;
    }
    const walker = doc.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    const texts: Run[] = [];
    let offset = 0;
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const start = offset;
      if (!n.parentElement?.closest("[data-evidence]"))
        offset += n.nodeValue?.length ?? 0;
      if (!n.nodeValue?.trim() || n.parentElement?.closest("svg,math,.chart:not(.sheet),.diagram:not(.sheet)"))
        continue;
      const node=n as Text;
      texts.push({node,view:node,value:node.data,start,locked:!!node.parentElement?.closest(locked),marks:[]});
    }
    runs.push(texts);
  });
  // The existing semantic hash covers the concatenated unit text. Record
  // exact UTF-16 spans and enclosing inline tags as well, so redistributing
  // emphasis cannot change which text is replaced. No extra source text is
  // retained in settings.
  const maps = runs.map((_,index) => {
    return JSON.stringify(
      runs[index].map(({ node, value, start }) => {
        const tags: string[] = [];
        for (
          let el = node.parentElement;
          el && el !== blocks[index];
          el = el.parentElement
        )
          tags.push(el.tagName);
        return [start, value.length, tags];
      }),
    );
  });
  const runMap = (index: number) => maps[index];
  const originals = blocks.length;
  const childrenOf = (index: number) => parents.flatMap((p,j) =>
    j < originals && p === index ? [j] : []);
  // Only allow conversions for a known, complete representation. Never infer
  // terms, order, or numeric values by parsing arbitrary paragraph text.
  function chartOf(b: HTMLElement) {
    const figure = b.matches("figure.chart") ? b :
      b.querySelectorAll("figure.chart").length === 1 ?
        b.querySelector<HTMLElement>("figure.chart") : null;
    if (!figure || figure.querySelector("svg,canvas,table") ||
        !figure.querySelector(":scope > figcaption")?.textContent?.trim()) return;
    const rows = Array.from(figure.querySelectorAll<HTMLElement>(":scope > .bar[data-row]"));
    if (rows.length < 2 || rows.length > 14 || rows.length+1 !== figure.childElementCount) return;
    const labels = new Set<string>(), ids = new Set<string>();
    let unit: string | undefined, zero: number | undefined, scale: number | undefined;
    for (const row of rows) {
      const label = row.querySelector(":scope > span:first-child")?.textContent?.trim();
      const value = row.querySelector(":scope > strong:last-child")?.textContent?.trim();
      const match = value?.match(/^([+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*([^\d\s]*)$/u);
      const track = row.querySelector(":scope > .track");
      const mark = track?.querySelector<HTMLElement>(":scope > i");
      const axis = track?.querySelector<HTMLElement>(":scope > b");
      if (!label || labels.has(label) || !row.dataset.row || ids.has(row.dataset.row) ||
          !match || (unit !== undefined && unit !== match[2]) || !mark || !axis ||
          ![mark.style.left,mark.style.width,axis.style.left].every(v =>
            /^\d+(?:\.\d+)?%$/.test(v) && parseFloat(v) <= 100)) return;
      const origin = parseFloat(axis.style.left), left = parseFloat(mark.style.left);
      const width = parseFloat(mark.style.width);
      const n = Number(match[1].replaceAll(",","").replace("−","-"));
      if (!Number.isFinite(n) || (zero !== undefined && zero !== origin) ||
          Math.abs((n < 0 ? left+width : left)-origin) > .001 ||
          left+width > 100.001 || (n === 0) !== (width === 0)) return;
      if (n) {
        scale ??= width/Math.abs(n);
        if (!Number.isFinite(scale) || Math.abs(width-scale*Math.abs(n))>.002) return;
      }
      unit = match[2];
      zero = origin;
      labels.add(label);
      ids.add(row.dataset.row);
    }
    if (scale) return {figure,rows};
  }
  const traits = blocks.map((b,i) => {
    const children = childrenOf(i);
    const group = children.length ? blocks[children[0]].parentElement! : null;
    const grid = group && children.length <= 8 && children.length === group.childElementCount &&
      children.every(j=>blocks[j].parentElement===group) &&
      group.matches(".asu-bento,.asu-versus,.asu-timeline,.asu-case-grid,.asu-kpi-strip,.asu-code-grid");
    const layouts: NonNullable<Change["layout"]>[] = grid ? ["horizontal","vertical"] : [];
    if (grid && group.matches(".asu-versus") && children.length===2) layouts.push("comparison");
    if (grid && group.matches(".asu-timeline")) layouts.push("sequence");
    const decoration = "img,video,svg,math,iframe,canvas,figure,table,[data-evidence],[data-figure],button,input,[id],.asu-video,.diagram";
    const card = !b.matches(decoration) && !b.querySelector(decoration) &&
      runs[i].some(r=>!r.locked) && (i >= roots || !children.length || !!grid);
    const template = card && children.length === 0 && b.childElementCount <= 64 &&
      !b.matches("[data-row],[data-vm]") && !b.querySelector("[data-row],[data-vm]") &&
      (b.textContent?.length ?? 0) <= 12000 ? b.cloneNode(true) as HTMLElement : undefined;
    return {card,children,group,layouts,template,chart:chartOf(b)};
  });
  function accepts(patch: Adjustment, legacy = false) {
    let count = originals;
    for (const [key,delta] of Object.entries(patch)) {
      const i = Number(key), source = delta.copy?.of ?? i;
      if (!Number.isInteger(i) || !Number.isInteger(source) || source < 0 || source >= originals ||
          (delta.copy && (i !== count++ || count-originals>12 || !traits[source].template)) ||
          delta.card !== keys[source] || (delta.shape && !traits[source].card) ||
          (delta.layout && !traits[source].layouts.includes(delta.layout)) ||
          (delta.chart && !traits[source].chart) ||
          ((delta.copy || delta.formats || delta.align || delta.layout || delta.shape || delta.chart ||
            (Object.keys(delta.text ?? {}).length && (!legacy || delta.runMap !== undefined))) &&
            delta.runMap !== maps[source])) return false;
      const parent = parents[source];
      const rows = runs[source];
      for (const key of new Set([...Object.keys(delta.text ?? {}),...Object.keys(delta.formats ?? {})])) {
        const target = rows[Number(key)];
        if (!target || (target.locked && (!legacy || delta.card || delta.formats || delta.align)) ||
            target.node.parentElement?.closest("[data-evidence]")) return false;
        const inherited = parent<0 ? undefined : patch[parent]?.text?.[runs[parent].indexOf(target)];
        const text = delta.text?.[key] ?? inherited ?? target.value;
        if (delta.formats?.[key]?.some(({from,to}) => to>text.length ||
            /[\uDC00-\uDFFF]/.test(text.charAt(from)) ||
            /[\uDC00-\uDFFF]/.test(text.charAt(to)))) return false;
      }
      if (Object.keys(delta.text ?? {}).length &&
          !rows.some((r,j)=>!r.locked && (delta.text?.[j] ?? r.value).trim())) return false;
    }
    return true;
  }
  function variants(i: number) {
    const t = traits[drawn[i]?.copy?.of ?? i];
    return { shape:!!t?.card, layout:t?.layouts ?? [], chart:!!t?.chart, copy:!!t?.template };
  }
  // Always build trusted DOM. The plain export uses the same renderer without
  // the editor, its draft history or the source address table.
  const shrunk=new WeakSet<Element>();
  let needsSizeCheck=false;
  function render(host: HTMLElement, text: string, marks: Mark[], draft=false) {
    host.replaceChildren();
    let cursor = 0;
    for (const {from,to,flags,size,shade,href} of marks) {
      if (from > cursor) host.append(text.slice(cursor,from));
      const node = doc.createElementNS("http://www.w3.org/1999/xhtml",
        href && !draft ? "a" : (flags & 1) ? "strong" : (flags & 2) ? "em" : "span");
      if (href && !draft) {
        node.setAttribute("href",href);
        node.setAttribute("rel","noopener noreferrer");
        node.setAttribute("target","_blank");
      }
      const style: Record<string,string> = {};
      if (flags & 1) style["font-weight"]="800";
      if (flags & 2) style["font-style"]="italic";
      if (flags & 12 || href) style["text-decoration-line"]=
        [(flags & 4 || href) ? "underline" : "",(flags & 8) ? "line-through" : ""].join(" ").trim();
      if (size !== 100) style["font-size"]=size+"%";
      if (!draft && size<100) {shrunk.add(node);needsSizeCheck=true}
      if (shade) {
        style["background-color"]=["","#ffe685","#abf6dc","#ffc5e5"][shade];
        style.color="#172036";
      }
      for (const [name,value] of Object.entries(style)) node.style.setProperty(name,value);
      node.textContent=text.slice(from,to);
      host.append(node);
      cursor=to;
    }
    if (cursor<text.length) host.append(text.slice(cursor));
  }
  const win = doc.defaultView!;
  // Measure the slide's native typography independently of preview zoom.
  // Only an explicit shrink can introduce a new violation.
  function vector(el: Element): el is SVGGraphicsElement {
    return el.namespaceURI === "http://www.w3.org/2000/svg" && "getScreenCTM" in el && typeof el.getScreenCTM === "function";
  }
  function readable(block: HTMLElement, scale: number) {
    if (scale >= 1 && !needsSizeCheck) return true;
    const floor = parseFloat(
      win.getComputedStyle(sheet).getPropertyValue("--direct-body-floor"),
    );
    if (!floor) return true;
    const walker = sheet.ownerDocument.createTreeWalker(
      block,
      NodeFilter.SHOW_TEXT,
    );
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el || !n.nodeValue?.trim() || !el.getClientRects().length) continue;
      if (scale >= 1 && !shrunk.has(el)) continue;
      const small = el.closest(
        "table,.chart:not(.sheet),figcaption,.table-note,.time-ref,small,svg,math,code,pre,[data-evidence]",
      );
      const minimum = small ? 16 : floor;
      let factor = scale;
      if (vector(el)) {
        const ctm = el.getScreenCTM();
        const zoom = sheet.getBoundingClientRect().width / 1920;
        if (ctm && zoom) factor = Math.hypot(ctm.c, ctm.d) / zoom;
      }
      if (
        parseFloat(win.getComputedStyle(el).fontSize) * factor + 0.01 <
        minimum
      )
        return false;
    }
    return true;
  }
  const alignment = blocks.map(b => b.style.textAlign);
  // In Studio an earlier published transform is already part of the slide.
  // A fresh batch must leave that baseline intact on siblings and on reset.
  const basePose = blocks.map(b=>({transform:b.style.transform,accent:b.classList.contains("accented")}));
  let drawn: Adjustment = {};
  function copies(items: Adjustment) {
    for (let i = originals; i < blocks.length; i++) {
      if (items[i]?.copy && JSON.stringify(items[i].copy) === JSON.stringify(drawn[i]?.copy)) continue;
      while (blocks.length > i) {
        blocks.pop()!.remove();
        parents.pop(); keys.pop(); maps.pop(); runs.pop(); alignment.pop(); basePose.pop();
      }
      break;
    }
    while (items[blocks.length]?.copy) {
      const {of,left,top,width,height} = items[blocks.length].copy!;
      const b = traits[of].template!.cloneNode(true) as HTMLElement;
      b.classList.remove("chosen","conflict");
      style(b,{position:"absolute",left:left+"px",top:top+"px",
        width:width+"px",height:height+"px",margin:"0"},false);
      blocks[of].parentElement!.append(b);
      const walker = doc.createTreeWalker(b,NodeFilter.SHOW_TEXT);
      const texts: Run[] = [];
      let n: Node|null;
      while ((n=walker.nextNode())) {
        if (!n.nodeValue?.trim()) continue;
        const node = n as Text;
        texts.push({...runs[of][texts.length],node,view:node,marks:[]});
      }
      blocks.push(b); runs.push(texts); parents.push(parents[of]);
      keys.push(keys[of]); maps.push(maps[of]); alignment.push(alignment[of]); basePose.push(basePose[of]);
    }
  }
  // Revert only properties this preview owns. No user HTML, style value or
  // selector crosses the edit boundary, including when replaying saved edits.
  const revert: Array<()=>void> = [];
  function style(node: HTMLElement, props: Record<string,string>, temporary=true) {
    for (const [name,value] of Object.entries(props)) {
      if (temporary) {
        const before = node.style.getPropertyValue(name);
        const priority = node.style.getPropertyPriority(name);
        revert.push(()=>node.style.setProperty(name,before,priority));
      }
      node.style.setProperty(name,value);
    }
  }
  function appearance(i: number, p: Change) {
    const source = p.copy?.of ?? i;
    const {children,group,chart} = traits[source];
    const b = blocks[i];
    if (p.hide) style(b,{visibility:"hidden","pointer-events":"none"});
    if (p.layout && group) {
      const cols = p.layout === "vertical" ? 1 : children.length;
      style(group,{display:"grid","grid-template-columns":"repeat("+cols+",minmax(0,1fr))",
        "grid-template-rows":"auto","grid-auto-flow":"row","align-items":"stretch"});
      children.forEach((j,index)=>{
        const child=blocks[j];
        style(child,{"grid-column":"auto","grid-row":"auto"});
        if (p.layout==="comparison")
          style(child,{"border-top":"7px solid var(--"+(index ? "accent" : "key")+")"});
        if (child.matches(".asu-step")) {
          style(child,{"flex-direction":cols===1 ? "row" : "column",
            "align-items":cols===1 ? "center" : "stretch"});
          const rail=child.querySelector<HTMLElement>(".asu-step-rail");
          if (rail) style(rail,{opacity:p.layout==="sequence" && index<children.length-1 ? "1" : "0"});
          if (p.layout==="sequence") style(child,{"border-inline-start":"6px solid var(--accent)"});
        }
      });
    }
    if (p.shape) for (const j of children.length ? children : [i]) {
      const el = blocks[j];
      style(el,{"border-radius":p.shape==="rounded" ? "32px" : "0px",
        "box-shadow":p.shape==="stripe" ? "inset 10px 0 var(--accent)" :
          "inset 0 0 0 2px var(--border,currentColor)"});
      const badge = el.querySelector<HTMLElement>(
        ".asu-bento-idx,.asu-case-idx,.asu-step-badge,.asu-versus-idx,.asu-code-idx,.asu-ledger-idx,.asu-ordinal");
      if (p.shape==="numbered") {
        const id = badge ?? doc.createElementNS("http://www.w3.org/1999/xhtml","span");
        if (!badge) {
          id.className="asu-ordinal";
          id.setAttribute("aria-hidden","true");
          id.textContent=String(Array.from(el.parentElement!.children).indexOf(el)+1).padStart(2,"0");
          el.prepend(id);
          revert.push(()=>id.remove());
        }
        style(id,{display:"inline-flex","align-self":"start","align-items":"center",
          "justify-content":"center",background:"var(--key,#204ea6)",color:"var(--key-ink,white)",
          "border-radius":"999px","min-width":"1.8em","min-height":"1.8em",padding:"0 .35em"});
      } else if (badge?.classList.contains("asu-ordinal")) style(badge,{display:"none"});
    }
    if (p.chart && chart) {
      for (const row of chart.rows) {
        const track = row.querySelector<HTMLElement>(".track")!;
        const mark = track.querySelector("i")!;
        // A published slide can itself be the next editing base. Remove
        // all previous endpoints, including duplicates from older players.
        for (const point of Array.from(track.querySelectorAll<HTMLElement>(":scope > .asu-endpoint"))) {
          const sibling = point.nextSibling;
          point.remove();
          revert.push(()=>track.insertBefore(point,sibling));
        }
        const table = p.chart==="table";
        style(row,{"grid-template-columns":table ? "minmax(0,1fr) auto" : "1fr 2fr 1fr",
          "border-bottom":table ? "1px solid var(--border)" : "none"});
        style(track,{display:table ? "none" : "block"});
        style(mark,{opacity:p.chart==="dots" ? "0" : "1"});
        if (p.chart!=="dots") continue;
        const left = parseFloat(mark.style.left), zero = parseFloat(track.querySelector("b")!.style.left);
        const end = left < zero ? left : left+parseFloat(mark.style.width);
        const point = doc.createElementNS("http://www.w3.org/1999/xhtml","span");
        point.className="asu-endpoint";
        point.setAttribute("aria-hidden","true");
        style(point,{position:"absolute",left:end+"%",top:"50%",width:".7em",height:".7em",
          "border-radius":"50%",background:mark.style.background || "var(--accent)",
          transform:"translate(-50%,-50%)"});
        track.append(point);
        revert.push(()=>point.remove());
      }
    }
  }
  function finalize() {
    blocks.forEach((b,i)=>{
      b.classList.remove("chosen","conflict");
      const hide=drawn[i]?.hide;
      if (!hide) return;
      const slot = doc.createElementNS("http://www.w3.org/1999/xhtml","div");
      slot.className=b.className;
      slot.setAttribute("aria-hidden","true");
      slot.setAttribute("inert","");
      style(slot,{visibility:"hidden",width:hide[0]+"px",height:hide[1]+"px",
        ...(drawn[i].copy ? {position:"absolute"} : {})},false);
      b.replaceWith(slot);
    });
  }
  function pose(i: number, p?: Change) {
    const b = blocks[i];
    const base = basePose[i];
    const align = p?.align ?? alignment[i];
    if (b.style.textAlign !== align) b.style.setProperty("text-align",align);
    if (p) {
      const sx=p.scale??1, sy=p.scaleY??sx;
      if (!p.x && !p.y && sx===1 && sy===1) b.style.transform=base.transform;
      else {
        // Fold only the editor's translate(...) ... scale(...) wrapper.
        // Custom author transforms remain inside it, in their original order.
        let x=p.x??0, y=p.y??0, w=sx, h=sy;
        let body=base.transform==="none" ? "" : base.transform;
        while (body) {
          const wrapped=/^translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*(.*?)scale\(([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(body);
          if (!wrapped) break;
          x+=Number(wrapped[1]);y+=Number(wrapped[2]);
          w*=Number(wrapped[4]);h*=Number(wrapped[5]??wrapped[4]);
          body=wrapped[3].trim();
        }
        b.style.transform="translate("+x+"px,"+y+"px) "+(body ? body+" " : "")+
          "scale("+w+(w===h ? "" : ","+h)+")";
      }
      b.classList.toggle("accented", base.accent !== !!p.accent);
    } else {
      b.style.transform=base.transform;
      b.classList.toggle("accented",base.accent);
    }
  }
  function draw(items: Adjustment) {
    while (revert.length) revert.pop()!();
    copies(items);
    drawn = items;
    needsSizeCheck=false;
    blocks.forEach((_, i) => {
      const p = items[i];
      pose(i,p);
      if (p) appearance(i,p);
      runs[i].forEach((r, j) => {
        const child = i >= roots && i < originals;
        if (child && p?.text?.[j] === undefined && !p?.formats?.[j]) return;
        const text = p?.text?.[j] ?? (child ? r.view.textContent ?? r.value : r.value);
        r.marks = p?.formats?.[j] ?? [];
        const multiline=text!==r.value && text.includes("\n");
        if (!r.marks.length && !multiline) {
          if (r.node.data !== text) r.node.data=text;
          if (r.view !== r.node) r.view.replaceWith(r.node);
          r.view=r.node;
        } else {
          const span=doc.createElementNS("http://www.w3.org/1999/xhtml","span");
          span.style.setProperty("white-space",multiline ? "pre-wrap" : "");
          render(span,text,r.marks);
          r.view.replaceWith(span);
          r.view=span;
        }
      });
    });
  }
  // A heading may occupy a full grid row with just a few visible words.
  // Only transparent text blocks can use their text runs as the x boundary.
  function stroke(i:number) {
    const b=blocks[i];
    if (!b.matches(".hero,.headline,.v4-sub,h1,h2,h3,.v4-poster > p") ||
      b.querySelector("img,svg,video,canvas,table,figure") || !b.textContent?.trim()) return;
    const css=win.getComputedStyle(b);
    if (css.backgroundImage!=="none" || !["rgba(0, 0, 0, 0)","transparent"].includes(css.backgroundColor) ||
        css.boxShadow!=="none" || parseFloat(css.borderLeftWidth) || parseFloat(css.borderRightWidth)) return;
    // A Range around the outer .hero would include the full-width h1.
    // Union the rendered text fragments, including wrapped and styled runs.
    const range=doc.createRange(), walker=doc.createTreeWalker(b,NodeFilter.SHOW_TEXT);
    let left=Infinity,right=-Infinity,node:Node|null;
    while ((node=walker.nextNode())) {
      if (!node.nodeValue?.trim()) continue;
      range.selectNodeContents(node);
      for (const rect of Array.from(range.getClientRects())) {
        if (!rect.width) continue;
        left=Math.min(left,rect.left);
        right=Math.max(right,rect.right);
      }
    }
    return right>left ? {left,right,width:right-left} : undefined;
  }
  function valid() {
    const box = area.getBoundingClientRect();
    const sheetBox=sheet.getBoundingClientRect();
    const ink=blocks.map((_,i)=>drawn[i] ? stroke(i) : undefined);
    const children = parents.map((parent,i) => parent >= 0 && !!drawn[i]);
    const active = new Set(parents.filter((_,i) => children[i]));
    blocks.forEach((_,i)=>{ if (traits[i]?.children.length && (drawn[i]?.layout || drawn[i]?.shape)) active.add(i); });
    const rects = blocks.map((b,i) => {
      if (drawn[i]?.hide || drawn[parents[i]]?.hide ||
        (parents[i] >= 0 && !active.has(parents[i]))) return undefined;
      const full = b.getBoundingClientRect(), words=ink[i];
      const rect = words ? {left:words.left,right:words.right,width:words.width,
        top:full.top,bottom:full.bottom} : full;
      if (b.scrollHeight <= b.clientHeight + 1 || (active.has(i) && win.getComputedStyle(b).overflowY === "visible")) return rect;
      // Font ascenders and descenders can extend beyond a CSS line box.
      // Count their real height against the next block and the safe area.
      if (
        !(words || b.matches(".v4-poster > p") || (!drawn[i] && stroke(i))) ||
        win.getComputedStyle(b).overflowY !== "visible"
      )
        return undefined;
      const bottom =
        rect.bottom +
        (b.scrollHeight - b.clientHeight) *
          (full.height / Math.max(1, b.offsetHeight));
      if (bottom > b.parentElement!.getBoundingClientRect().bottom)
        return undefined;
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        width: rect.width,
        bottom,
      };
    });
    if (!box.width || !box.height) return false;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (drawn[i]?.hide || drawn[parents[i]]?.hide ||
        (parents[i] >= 0 && !active.has(parents[i]))) continue;
      if (
        !r?.width ||
        !readable(blocks[i], (drawn[i]?.scaleY ?? drawn[i]?.scale ?? 1) * (drawn[parents[i]]?.scaleY ?? drawn[parents[i]]?.scale ?? 1)) ||
        r.left < (ink[i] ? sheetBox : box).left - 0.75 ||
        r.right > (ink[i] ? sheetBox : box).right + 0.75 ||
        r.top < box.top - 0.75 ||
        r.bottom > box.bottom + 0.75 ||
        (blocks[i].scrollWidth > blocks[i].clientWidth + 1 &&
          !(active.has(i) && win.getComputedStyle(blocks[i]).overflowX === "visible"))
      )
        return false;
      for (let j = 0; j < i; j++) {
        const q = rects[j];
        if (!q || j === parents[i]) continue;
        if (
          Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 &&
          Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1
        )
          return false;
      }
    }
    return true;
  }
  return { area, blocks, roots, parents, keys, runs, runMap, draw, valid, pose, render, stroke,
    accepts, finalize, variants, originals };
}

function attach(doc: Document, create: typeof surface, createNode: typeof makeElement, sanitize: typeof safeAdjustment) {
  const stage = doc.getElementById("stage")!;
  const tool = doc.getElementById("tweak")!;
  const grips=Array.from(doc.querySelectorAll<HTMLButtonElement>(".direct-grip[data-resize]"));
  function hideGrips() {for (const g of grips) g.hidden=true}
  const toast = doc.getElementById("toast")!;
  let saved = JSON.parse(
    doc.getElementById("adjustments")!.textContent || "{}",
  ) as Adjustments;
  const position = doc.getElementById("direct-position")!;
  const xInput = doc.getElementById("direct-x") as HTMLInputElement;
  const yInput = doc.getElementById("direct-y") as HTMLInputElement;
  const grouping = doc.getElementById("direct-group")!;
  const textList = doc.getElementById("direct-text-list")!;
  const more = doc.getElementById("direct-more")!;
  const choices = doc.getElementById("direct-choices")!;
  const review = doc.getElementById("direct-review")!;
  const reveal = doc.getElementById("direct-reveal")!;
  const count = doc.getElementById("direct-count")!;
  const op = (name:string) => tool.querySelector<HTMLButtonElement>('[data-op="'+name+'"]')!;
  const picked = new Set<number>();
  let multi = false, zoom = 1;
  let preview: Adjustment | undefined;
  let anchor: {x:number;y:number} | undefined;
  const histories = new WeakMap<HTMLElement,{undo:Adjustment[];redo:Adjustment[]}>();
  let cancelDrag: (() => void) | undefined;
  let toastTimer = 0;
  function status(text: string) {
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 2200);
  }
  const surfaces = new WeakMap<HTMLElement, ReturnType<typeof surface>>();
  let sheet: HTMLElement | null = null,
    selected: HTMLElement | null = null;
  let state: ReturnType<typeof surface>,
    items: Adjustment = {},
    item = -1;
  let undo: Adjustment[] = [],
    redo: Adjustment[] = [];
  let typing: HTMLElement | null = null;
  let lastTarget:Element|null=null;
  let closeEditor: ((cancel:boolean)=>boolean) | undefined;
  const clone = (a: Adjustment) => JSON.parse(JSON.stringify(a)) as Adjustment;
  function editState() {doc.dispatchEvent(new CustomEvent("asu-edit-state",{detail:pending()}))}
  function pending() {return !!(typing || preview || stage.classList.contains("dragging"))}
  function flush() {
    if (preview || stage.classList.contains("dragging")) return false;
    return closeEditor ? closeEditor(false) : !typing;
  }
  function dismiss() {
    const wasPending=!!preview;
    textList.hidden=true;
    tool.classList.remove("picking");
    op("text").setAttribute("aria-expanded","false");
    if (preview) state.draw(items);
    preview = undefined;
    anchor = undefined;
    choices.hidden = review.hidden = more.hidden = true;
    op("more").setAttribute("aria-expanded","false");
    if (wasPending) editState();
  }
  function locked(i:number) {
    return !!(items[i]?.locked || items[state.parents[i]]?.locked ||
      state.parents.some((p,j)=>p===i && items[j]?.locked));
  }
  function hidden(i:number) {return !!(items[i]?.hide || items[state.parents[i]]?.hide)}
  function frozen() {return Array.from(picked).some(i=>locked(i)||hidden(i))}
  function highlight(ids:number[]) {
    for (const i of picked) state.blocks[i]?.classList.remove("chosen");
    picked.clear();
    for (const i of ids) {
      if (!state.blocks[i]) continue;
      picked.add(i);
      state.blocks[i].classList.add("chosen");
    }
    item = Array.from(picked).at(-1) ?? -1;
    selected = state?.blocks[item] ?? null;
  }
  function clear() {
    if (closeEditor && !closeEditor(false)) return;
    lastTarget=null;
    cancelDrag?.();
    position.hidden = true;
    dismiss();
    highlight([]);
    multi=false;
    tool.hidden=true;
    hideGrips();
  }
  function bounds(ids = Array.from(picked)) {
    const rects = ids.map(i=>state.blocks[i].getBoundingClientRect());
    const left = Math.min(...rects.map(r=>r.left)), top = Math.min(...rects.map(r=>r.top));
    const right = Math.max(...rects.map(r=>r.right)), bottom = Math.max(...rects.map(r=>r.bottom));
    return {left,top,right,bottom,width:right-left,height:bottom-top};
  }
  function refreshReveal() {
    const active = stage.querySelector<HTMLElement>(".slide:not([hidden]) > .sheet[data-key],:scope > .sheet[data-key]");
    const key = active?.dataset.key;
    reveal.hidden = !key || !!doc.documentElement.dataset.preview || stage.classList.contains("reading") ||
      !Object.values(saved[key] ?? {}).some(p=>p.hide);
  }
  function place() {
    if (!selected || !selected.getBoundingClientRect().width) {
      if (typing) {hideGrips();return}
      clear();
      return;
    }
    const r = bounds();
    const many=picked.size>1, fixed=frozen();
    count.textContent=String(picked.size)+"개 선택";
    count.hidden=!many;
    op("multi").setAttribute("aria-pressed",String(multi));
    op("lock").textContent=items[item]?.locked ? "잠금 해제" : "잠금";
    op("hide").textContent=items[item]?.hide ? "다시 표시" : "숨기기";
    op("zoom").textContent=Math.round(zoom*100)+"%";
    for (const name of ["accent","smaller","larger","position","variants","duplicate","text","reset"])
      op(name).disabled=fixed || (many && ["duplicate","text"].includes(name));
    op("duplicate").disabled ||= !state.variants(item).copy || state.blocks.length-state.originals>=12;
    op("hide").disabled=Array.from(picked).some(i=>locked(i));
    op("lock").disabled=Array.from(picked).some(i=>!items[i]?.locked && locked(i));
    op("undo").disabled=!undo.length;
    op("redo").disabled=!redo.length;
    for (const button of Array.from(position.querySelectorAll<HTMLButtonElement>('[data-op="distribute"]')))
      button.disabled=picked.size<3;
    grouping.hidden = state.parents[item] < 0;
    tool.hidden = false;
    const hideHandles = !!typing || many || fixed || !!preview;
    const mobile=window.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
    tool.classList.toggle("bottom",mobile);
    tool.style.setProperty("--direct-view",Math.max(1,(window.visualViewport?.height ?? window.innerHeight)-12)+"px");
    const left = Math.max(
      4,
      Math.min(mobile ? (window.innerWidth-tool.offsetWidth)/2 : anchor?.x ?? r.left, window.innerWidth - tool.offsetWidth - 4),
    );
    const viewport=window.visualViewport;
    const top = mobile ? (viewport?.height ?? window.innerHeight)+(viewport?.offsetTop ?? 0)-tool.offsetHeight-6 :
      anchor ? Math.min(anchor.y,window.innerHeight-tool.offsetHeight-4) :
      r.top > tool.offsetHeight + 30
        ? r.top - tool.offsetHeight - 26
        : Math.min(window.innerHeight - tool.offsetHeight - 4, r.bottom + 26);
    tool.style.transform = "translate(" + left + "px," + Math.max(4,top) + "px)";
    for (const g of grips) {
      g.hidden=hideHandles;
      if (g.hidden) continue;
      const edge=g.dataset.resize!;
      // Keep the entire hit area outside the text. A newly shown handle
      // must not take the pointerup intended for the first or last glyph.
      const pad=mobile ? 14 : 11;
      const x=edge.includes("w") ? r.left-pad : edge.includes("e") ? r.right+pad : (r.left+r.right)/2;
      const y=edge.includes("n") ? r.top-pad : edge.includes("s") ? r.bottom+pad : (r.top+r.bottom)/2;
      g.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-50%)";
    }
  }
  function choose(target: Element, extend=false, exact=false) {
    const found = target.closest<HTMLElement>(".sheet");
    if (
      !found ||
      !found.dataset.key ||
      found.hasAttribute("data-edit-held") ||
      doc.documentElement.dataset.preview ||
      found.closest(".reading") ||
      found.dataset.key?.startsWith("ambiguous-")
    ) {
      clear();
      return;
    }
    if (sheet !== found) {
      clear();
      sheet = found;
      state = surfaces.get(found) ?? create(found);
      surfaces.set(found, state);
      items = clone(saved[found.dataset.key] ?? {});
      const history=histories.get(found) ?? {undo:[],redo:[]};
      histories.set(found,history);
      ({undo,redo}=history);
    }
    let index = state.blocks.findIndex((b) => b.contains(target));
    if (index >= 0 && (exact || extend || target.closest(".v4-shot,.v4-caption") || (selected && (item === index || state.parents[item] === index)))) {
      const child = state.blocks.findIndex((b,j) => state.parents[j] === index && b.contains(target));
      if (child >= 0) index = child;
    }
    if (index < 0) {
      clear();
      return;
    }
    cancelDrag?.();
    dismiss();
    position.hidden=true;
    if (extend && selected && picked.size===1 && state.parents[index]===item) {
      const first=state.blocks.findIndex((b,i)=>state.parents[i]===item && b.contains(lastTarget));
      if (first>=0 && first!==index) highlight([first]);
    }
    if (extend && selected && state.parents[item]===state.parents[index]) {
      const next=Array.from(picked).filter(i=>i!==index);
      if (!picked.has(index)) next.push(index);
      highlight(next);
    } else if (!picked.has(index) || picked.size===1) highlight([index]);
    lastTarget=target;
    place();
  }
  function apply(next: Adjustment, remember = true) {
    if (!sheet || sheet.hasAttribute("data-edit-held")) return false;
    try {
      sanitize(next);
      if (!state.accepts(next,true)) throw Error("편집 대상을 다시 확인하세요.");
    } catch {
      state.draw(items);
      status("수정 범위 또는 편집 대상을 확인하세요.");
      place();
      return false;
    }
    state.draw(next);
    if (!state.valid()) {
      state.draw(items);
      status("겹침, 여백 또는 최소 글자 크기를 확인하세요.");
      place();
      return false;
    }
    if (remember) {
      undo.push(items);
      if (undo.length > 50) undo.shift();
      redo.length=0;
    }
    const fallback=items[item]?.copy?.of;
    items = next;
    saved[sheet.dataset.key!] = next;
    refreshReveal();
    sheet.dataset.directDirty = "true";
    const { path, generation } = doc.body.dataset;
    if (path)
      doc.body.dataset.adjusting = String(
        Number(doc.body.dataset.adjusting ?? 0) + 1,
      );
    parent.postMessage(
      { __achmage: "adjust", path, generation, key: sheet.dataset.key, items },
      "*",
    );
    highlight(Array.from(picked).filter(i=>state.blocks[i]));
    if (!selected && fallback!==undefined) highlight([fallback]);
    place();
    return true;
  }
  function update(copy:Adjustment,i:number,delta:Change) {
    copy[i] = { ...copy[i], ...delta, card:state.keys[i] };
    if (delta.text || delta.formats || delta.align || delta.shape || delta.layout || delta.chart)
      copy[i].runMap = state.runMap(i);
  }
  function batch(delta: (i:number)=>Change, allowFixed=false) {
    if (!allowFixed && frozen()) return false;
    const copy=clone(items);
    for (const i of picked) update(copy,i,delta(i));
    return apply(copy);
  }
  function change(delta: Change) {
    return batch(()=>delta);
  }
  function back(forward: boolean) {
    const stack = forward ? redo : undo,
      other = forward ? undo : redo;
    dismiss();
    const prior = stack.at(-1);
    if (!prior) return;
    const old = items;
    if (apply(prior, false)) {stack.pop();other.push(old);place()}
  }
  let suppress = false;
  function pixelRatio(vertical=false) {
    const parent=state.blocks[state.parents[item]];
    if (parent?.offsetWidth && parent.offsetHeight) {
      const r=parent.getBoundingClientRect();
      return vertical ? r.height/parent.offsetHeight : r.width/parent.offsetWidth;
    }
    return sheet!.getBoundingClientRect().width / 1920;
  }
  function down(e: PointerEvent) {
    if (
      e.button !== 0 ||
      !e.isPrimary ||
      typing ||
      (e.pointerType === "touch" && stage.classList.contains("reading"))
    )
      return;
    const target = e.target as Element;
    if(e.pointerType==="touch"&&stage.dataset.lensPointer===String(e.pointerId))return;
    const resize=target.closest<HTMLElement>(".direct-grip")?.dataset.resize;
    if (!resize) {
      if (target.closest("a,button,dialog,.atlas-control")) return;
      if (!e.altKey && target.closest(
        "[data-vm], .atlas-board tr[data-row], table[data-figure] tr[data-row], .bar[data-row]",
      )) {
        clear();
        return;
      }
      const extend = e.shiftKey || multi;
      choose(target,extend);
      if (extend) return;
    }
    if (!selected || !sheet || cancelDrag || frozen()) return;
    const obj = selected;
    const fx=pixelRatio(), fy=pixelRatio(true);
    if (!fx || !fy) return;
    const r = bounds();
    const moving=Array.from(picked,i=>({i,start:items[i]??{},rect:state.blocks[i].getBoundingClientRect(),ink:state.stroke(i)}));
    const start=items[item]??{}, sx=start.scale??1, sy=start.scaleY??sx;
    const area=state.area.getBoundingClientRect(), poster=sheet.getBoundingClientRect();
    // Measure once at pickup. Only clamp against the page edges, never
    // quantize the pointer position to a grid, neighbours or the origin.
    const left=Math.min(...moving.map(({rect,ink})=>(ink??rect).left-(ink?poster:area).left));
    const right=Math.min(...moving.map(({rect,ink})=>(ink?poster:area).right-(ink??rect).right));
    const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(n,max));
    const ox=resize ? parseFloat(getComputedStyle(obj).transformOrigin)/Math.max(1,obj.offsetWidth) : 0;
    const oy=resize ? parseFloat(getComputedStyle(obj).transformOrigin.split(" ")[1])/Math.max(1,obj.offsetHeight) : 0;
    let next: Adjustment | undefined, frame=0, latest=e, moved=false;
    function paint() {
      frame=0;
      const dx=latest.clientX-e.clientX, dy=latest.clientY-e.clientY;
      next={...items};
      if (resize) {
        const hx=resize.includes("w") ? -1 : resize.includes("e") ? 1 : 0;
        const hy=resize.includes("n") ? -1 : resize.includes("s") ? 1 : 0;
        let w=sx, h=sy;
        if (hx && hy) {
          const ratio=clamp(1+(hx*dx*r.width+hy*dy*r.height)/(r.width*r.width+r.height*r.height),
            .5/Math.min(sx,sy),2/Math.max(sx,sy));
          w*=ratio; h*=ratio;
        } else if (hx) w=clamp(sx*(1+hx*dx/r.width),.5,2);
        else h=clamp(sy*(1+hy*dy/r.height),.5,2);
        // Translate the scaled box about the edge opposite the active handle.
        const x=(start.x??0)+(w/sx-1)*r.width*(ox-(hx<0?1:0))/fx;
        const y=(start.y??0)+(h/sy-1)*r.height*(oy-(hy<0?1:0))/fy;
        update(next,item,{scale:w,scaleY:w===h?undefined:h,x,y});
      } else {
        const x=clamp(dx,Math.min(0,-left),Math.max(0,right))/fx;
        const y=clamp(dy,Math.min(0,area.top-r.top),Math.max(0,area.bottom-r.bottom))/fy;
        for (const {i,start} of moving)
          update(next,i,{x:(start.x??0)+x,y:(start.y??0)+y});
      }
      for (const {i} of moving) state.pose(i,next[i]);
      tool.hidden=true;
      hideGrips();
    }
    function move(m: PointerEvent) {
      if (m.pointerId !== e.pointerId || selected !== obj) return;
      if (!moved && Math.hypot(m.clientX-e.clientX,m.clientY-e.clientY) < 5) return;
      if (!moved) {
        moved = true;
        if (obj.hasPointerCapture(e.pointerId) || m.buttons) obj.setPointerCapture(e.pointerId);
        stage.classList.add("dragging");
        editState();
        doc.getSelection()?.removeAllRanges();
      }
      m.preventDefault();
      latest=m;
      if (!frame) frame=window.requestAnimationFrame(paint);
    }
    function stop(m?: PointerEvent) {
      if (m && m.pointerId !== e.pointerId) return;
      cancelDrag = undefined;
      doc.removeEventListener("pointermove",move);
      doc.removeEventListener("pointerup",stop,true);
      doc.removeEventListener("pointercancel",stop,true);
      window.removeEventListener("blur",cancel);
      window.removeEventListener("resize",cancel);
      if (frame) window.cancelAnimationFrame(frame);
      if (moved && m?.type === "pointerup") {
        if (latest.clientX!==m.clientX || latest.clientY!==m.clientY) latest=m;
        paint();
      }
      stage.classList.remove("dragging");
      if (!moved) return;
      m?.stopPropagation();
      if (m?.type !== "pointerup" || !next) {
        state.draw(items);
        place();
      } else apply(next);
      editState();
      suppress = true;
      window.setTimeout(() => { suppress=false; },0);
    }
    function cancel(){stop()}
    cancelDrag = cancel;
    doc.addEventListener("pointermove",move);
    doc.addEventListener("pointerup",stop,true);
    doc.addEventListener("pointercancel",stop,true);
    window.addEventListener("blur",cancel);
    window.addEventListener("resize",cancel);
  }
  let pointerKind="";
  stage.addEventListener("pointerdown",e=>{if (e.isPrimary) pointerKind=e.pointerType},true);
  function pickText() {
    dismiss();
    if (!selected || picked.size!==1 || frozen()) return;
    if (pointerKind!=="touch" && !tool.classList.contains("bottom")) {type();return}
    // A first tap can address a card through its group. Offer only that card's
    // visible, editable runs. Never expose a locked number as a text choice.
    const card=state.blocks.find((b,i)=>state.parents[i]===item && b.contains(lastTarget));
    const candidates=state.runs[item].flatMap((r,i)=>{
      if (r.locked || (card && !card.contains(r.view))) return [];
      const label=r.view.textContent?.replace(/\s+/g," ").trim();
      const host=r.view.nodeType===Node.TEXT_NODE ? r.view.parentElement : r.view as HTMLElement;
      if (!label || !host || host.closest("[hidden],[aria-hidden=true]") ||
          window.getComputedStyle(host).visibility!=="visible") return [];
      const range=doc.createRange();
      range.selectNodeContents(r.view);
      return Array.from(range.getClientRects()).some(rect=>rect.width && rect.height) ? [{i,label}] : [];
    });
    if (!candidates.length) {status("이 개체에는 편집할 문구가 없습니다.");return}
    if (candidates.length===1) {type(candidates[0].i);return}
    const list=textList.querySelector("div")!;
    list.replaceChildren();
    candidates.forEach(({i,label},order)=>{
      const button=createNode(doc,"button");
      button.dataset.run=String(i);
      button.textContent=(order+1)+". "+label;
      list.appendChild(button);
    });
    position.hidden=true;
    textList.hidden=false;
    tool.classList.add("picking");
    op("text").setAttribute("aria-expanded","true");
    place();
    tool.scrollTop=0;
    list.querySelector("button")?.focus({preventScroll:true});
  }
  function closeTextList() {
    dismiss();
    place();
    op("text").focus({preventScroll:true});
  }
  textList.onclick=e=>{
    const button=(e.target as Element).closest("button");
    if (!button || textList.hidden) return;
    e.stopPropagation();
    if (button.dataset.run===undefined) {closeTextList();return}
    const index=Number(button.dataset.run);
    dismiss();
    type(index);
  };
  textList.onkeydown=e=>{
    e.stopPropagation();
    if (e.key==="Escape") {e.preventDefault();closeTextList();return}
    if (!["ArrowDown","ArrowUp","Home","End"].includes(e.key)) return;
    e.preventDefault();
    const buttons=Array.from(textList.querySelectorAll<HTMLButtonElement>("[data-run]"));
    const current=buttons.indexOf(e.target as HTMLButtonElement);
    const next=e.key==="Home" ? 0 : e.key==="End" ? buttons.length-1 : current+(e.key==="ArrowUp" ? -1 : 1);
    buttons[Math.max(0,Math.min(next,buttons.length-1))]?.focus();
  };
  function type(index=-1,caret?:number) {
    if (typing || !selected || picked.size!==1 || frozen()) return;
    // Direct clicks and the touch list address one original run. F2 can join
    // adjacent runs for cross-run formatting without changing their addresses.
    const exactRun=index>=0;
    if (index<0) {
      const card=state.blocks.find((b,i)=>state.parents[i]===item && b.contains(lastTarget));
      const candidates=state.runs[item];
      if (lastTarget) index=candidates.findIndex(r=>!r.locked && lastTarget?.contains(r.view));
      if (index<0) index=candidates.findIndex(r=>!r.locked && (!card || card.contains(r.view)));
    }
    const run = state.runs[item][index];
    if (!run || run.locked) {
      status(run ? "연결된 값과 장식 번호는 원자료에서 수정하세요." : "편집할 문구를 선택하세요.");
      return;
    }
    // F2 on a group should address the chosen card, never its decorative index.
    const child = state.blocks.findIndex((b,i) => state.parents[i] === item && b.contains(run.view));
    if (child >= 0) {
      highlight([child]);
      index = state.runs[item].indexOf(run);
    }
    const box=state.blocks[item], rows=state.runs[item], input=createNode(doc,"span");
    // Edit a contiguous inline paragraph as one selection. Keep a per-code-unit
    // address back to each original run instead of serializing editable HTML.
    // Links, images, breaks and evidence remain hard selection boundaries.
    let scope=run.view.parentElement;
    while (scope && scope!==box && scope.matches("strong,b,em,i,span,s,u,mark,del,small"))
      scope=scope.parentElement;
    const within = scope && box.contains(scope) ? scope : null;
    const adjacent=rows.flatMap((r,i)=>within?.contains(r.view) ? [i] : []);
    const joined = !exactRun && within && adjacent.length>1 && adjacent.every(i=>!rows[i].locked) &&
      !within.querySelector("a,button,code,pre,br,img,svg,math,[data-evidence],[aria-hidden=true]") &&
      Array.from(within.querySelectorAll("*")).every(el=>el.matches("strong,b,em,i,span,s,u,mark,del,small")) &&
      adjacent.map(i=>rows[i].view.textContent).join("")===within.textContent ? within : null;
    const region=joined ? adjacent : [index];
    let originalNodes:ChildNode[]=[];
    const segments = region.map(i=>({i,value:rows[i].view.textContent ?? rows[i].value}));
    const text=segments.map(s=>s.value).join("");
    if (text.length>60000) {status("편집할 문구를 더 작은 단위로 나눠주세요.");return}
    const owners=segments.flatMap(({i,value})=>Array<number>(value.length).fill(i));
    let offset=0;
    const combined=segments.flatMap(({i,value})=>{
      const marks=rows[i].marks.map(m=>({...m,from:m.from+offset,to:m.to+offset}));
      offset+=value.length;
      return marks;
    });
    index=region[0];
    const panel=doc.getElementById("direct-format")!;
    const size=doc.getElementById("format-size") as HTMLSelectElement;
    const customSize=doc.getElementById("format-custom") as HTMLOptionElement;
    const pixels=doc.getElementById("format-px") as HTMLInputElement;
    // Compute in native slide pixels, independent of viewport zoom. The saved
    // representation stays an integer percentage of each original run.
    const bases=rows.map(r=>parseFloat(window.getComputedStyle(r.view.parentElement ?? box).fontSize) || 16);
    const url=doc.getElementById("format-url") as HTMLInputElement;
    const baseAlign=box.style.textAlign;
    const empty: InlineStyle={flags:0,size:100,shade:0,href:""};
    type Draft = {text:string; owners:number[]; formats:Record<string,Mark[]>; align?:Change["align"]; selection?:[number,number]};
    let draft:Draft={text,owners,formats:{[index]:combined},align:items[item]?.align};
    const history: Draft[]=[], future: Draft[]=[];
    const mirrors = new Map<number,HTMLElement>();
    let from=caret ?? 0, to=caret ?? text.length, whole=false, composing=false;
    const cells = (value:string,marks:Mark[]) => {
      const chars=Array<InlineStyle>(value.length).fill(empty);
      for (const m of marks) chars.fill(m,m.from,m.to);
      return chars;
    };
    function pack(chars:InlineStyle[]) {
      const out:Mark[]=[];
      chars.forEach(({flags,size,shade,href},i)=>{
        if (!flags && size===100 && !shade && !href) return;
        const last=out[out.length-1];
        if (last && last.to===i && last.flags===flags && last.size===size &&
          last.shade===shade && last.href===href) last.to++;
        else out.push({from:i,to:i+1,flags,size,shade,href});
      });
      return out;
    }
    function push(next:Draft) {
      history.push({...draft,selection:[from,to]});
      if (history.length>50) history.shift();
      future.length=0;
      draft=next;
    }
    function rewrite(start:number,end:number,length:number) {
      const source=draft.owners[start] ?? draft.owners[start-1] ?? index;
      return draft.owners.slice(0,start).concat(Array<number>(length).fill(source),draft.owners.slice(end));
    }
    function remember() {
      const sel=doc.getSelection();
      if (!sel?.rangeCount || !input.contains(sel.anchorNode) || !input.contains(sel.focusNode)) return;
      const range=sel.getRangeAt(0), prefix=doc.createRange();
      prefix.selectNodeContents(input);
      prefix.setEnd(range.startContainer,range.startOffset);
      from=prefix.toString().length;
      to=from+range.toString().length;
    }
    function select() {
      input.focus({preventScroll:true});
      const walker=doc.createTreeWalker(input,NodeFilter.SHOW_TEXT);
      const range=doc.createRange();
      let n:Node|null, offset=0;
      range.selectNodeContents(input);
      while ((n=walker.nextNode())) {
        const end=offset+(n.nodeValue?.length??0);
        if (from>=offset && from<=end) range.setStart(n,from-offset);
        if (to>=offset && to<=end) {range.setEnd(n,to-offset);break}
        offset=end;
      }
      const sel=doc.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    function currentStyle() {
      const at=Math.max(0,Math.min(from,draft.text.length-1)),owner=draft.owners[at] ?? index;
      const mark=draft.formats[index].find(m=>m.from<=at && m.to>at) ?? empty;
      return {mark,owner,px:Math.round(bases[owner]*mark.size/100)};
    }
    function controls(keepNumber=false) {
      const {mark,owner,px}=currentStyle();
      size.value=String(mark.size);
      if (!size.value) {
        customSize.value=String(mark.size);
        customSize.textContent=mark.size+"%";
        size.value=customSize.value;
      }
      pixels.min=String(Math.max(1,Math.round(bases[owner]*.6)));
      pixels.max=String(Math.round(bases[owner]*2));
      if (!keepNumber) pixels.value=String(px);
      pixels.setAttribute("aria-invalid",String(!pixels.validity.valid));
      panel.querySelector<HTMLButtonElement>('[data-format="size-down"]')!.disabled=mark.size<=60;
      panel.querySelector<HTMLButtonElement>('[data-format="size-up"]')!.disabled=mark.size>=200;
      if (doc.activeElement!==url) url.value=mark.href;
      for (const button of Array.from(panel.querySelectorAll("button"))) {
        const op=button.dataset.format!;
        const flag=Number(op);
        if (flag || ["whole","shade","left","center","right"].includes(op))
          button.setAttribute("aria-pressed",String(flag ? !!(mark.flags & flag) :
            op==="whole" ? whole : op==="shade" ? !!mark.shade : draft.align===op));
      }
    }
    function paint(keepNumber=false) {
      from=Math.min(from,draft.text.length);
      to=Math.min(to,draft.text.length);
      state.render(input,draft.text,draft.formats[index],true);
      box.style.setProperty("text-align",draft.align ?? baseAlign);
      rows.forEach((r,i)=>{
        if (region.includes(i) || r.locked) return;
        const marks=draft.formats[i];
        let preview=mirrors.get(i);
        if (marks) {
          if (!preview) {
            preview=createNode(doc,"span");
            mirrors.set(i,preview);
            r.view.replaceWith(preview);
          }
          state.render(preview,r.view.textContent ?? r.value,marks,true);
        } else if (preview) {
          preview.replaceWith(r.view);
          mirrors.delete(i);
        }
      });
      controls(keepNumber);
      place();
      if (!keepNumber) select();
    }
    // Browser composition owns the DOM until compositionend. Preserve marks
    // on the untouched prefix and suffix while normalizing plain-text input.
    function sync() {
      const next=input.textContent ?? "";
      const old=draft.text;
      if (next===old) return true;
      if (next.length>60000) {status("표시 문구가 너무 깁니다.");return false}
      const chars=cells(old,draft.formats[index]);
      let a=0,b=0;
      while (a<old.length && a<next.length && old[a]===next[a]) a++;
      while (b<old.length-a && b<next.length-a && old[old.length-b-1]===next[next.length-b-1]) b++;
      const fill=chars[a] ?? chars[a-1] ?? empty;
      const spans=pack(chars.slice(0,a).concat(Array<InlineStyle>(next.length-a-b).fill(fill),chars.slice(old.length-b)));
      push({...draft,text:next,owners:rewrite(a,old.length-b,next.length-a-b),formats:{...draft.formats,[index]:spans}});
      remember();
      return true;
    }
    function insert(value:string) {
      if (!sync()) return;
      remember();
      if (draft.text.length+value.length-(to-from)>60000) {status("표시 문구가 너무 깁니다.");return}
      const chars=cells(draft.text,draft.formats[index]);
      const spans=pack(chars.slice(0,from).concat(Array<InlineStyle>(value.length).fill(chars[from]??chars[from-1]??empty),chars.slice(to)));
      push({...draft,text:draft.text.slice(0,from)+value+draft.text.slice(to),owners:rewrite(from,to,value.length),
        formats:{...draft.formats,[index]:spans}});
      from=to=from+value.length;
      paint();
    }
    function markdown() {
      if (draft.text===text || !/[*~]/.test(draft.text) || input.closest("pre,code")) return;
      const chars=cells(draft.text,draft.formats[index]);
      const out:InlineStyle[]=[];
      const original:number[]=[];
      let result="", last=0;
      const re=/(\*{1,3}|~~)([^\s*~](?:[^\n*~]*?[^\s*~])?)\1/g;
      for (const m of draft.text.matchAll(re)) {
        const at=m.index, key=m[1], content=m[2];
        result+=draft.text.slice(last,at)+content;
        for (let i=last;i<at;i++) {out.push(chars[i]);original.push(draft.owners[i])}
        const flag=key==="~~" ? 8 : key.length===3 ? 3 : key.length===2 ? 1 : 2;
        for(let i=0;i<content.length;i++) {
          const style=chars[at+key.length+i];
          original.push(draft.owners[at+key.length+i]);
          out.push({...style,flags:style.flags|flag});
        }
        last=at+m[0].length;
      }
      if (!last) return;
      draft={...draft,text:result+draft.text.slice(last),owners:original.concat(draft.owners.slice(last)),
        formats:{...draft.formats,[index]:pack(out.concat(chars.slice(last)))}};
    }
    function mount() {
      // draw() may have replaced formatted spans during a rejected attempt.
      // Capture the newly restored nodes before putting the same editor back.
      if (joined) {
        originalNodes=Array.from(joined.childNodes);
        joined.replaceChildren(input);
      } else run.view.replaceWith(input);
    }
    function validSize() {
      if (pixels.validity.valid) return true;
      status("글자 크기는 "+pixels.min+"~"+pixels.max+"px 사이의 정수로 입력하세요.");
      pixels.focus({preventScroll:true});
      return false;
    }
    let validating=false;
    function finish(cancel=false):boolean {
      if (typing!==input || validating) return false;
      if (!cancel) {
        if (composing) {status("한글 조합을 마친 뒤 다시 적용하세요.");return false}
        if (!sync() || !validSize()) return false;
        if (doc.activeElement===input) remember();
        if (!draft.text.trim()) {
          status("표시 문구를 입력하거나 취소하세요.");
          select();
          return false;
        }
      }
      const raw=draft;
      if (!cancel) markdown();
      // Validation must see the real slide, without editable or preview DOM.
      // Keep ownership, listeners and history until apply() has succeeded.
      validating=true;
      if (joined) joined.replaceChildren(...originalNodes);
      else input.replaceWith(run.view);
      for (const [i,preview] of mirrors) preview.replaceWith(rows[i].view);
      mirrors.clear();
      box.style.setProperty("text-align",baseAlign);
      if (!cancel) {
        const formats={...draft.formats}, values={...items[item]?.text};
        const styled=cells(draft.text,formats[index]);
        let at=0;
        for (const {i,value} of segments) {
          const start=at;
          while (at<draft.owners.length && draft.owners[at]===i) at++;
          const after=draft.text.slice(start,at);
          if (after!==value) values[i]=after;
          formats[i]=pack(styled.slice(start,at));
        }
        const changed=draft.text!==text || draft.align!==items[item]?.align ||
          Object.entries(formats).some(([k,m])=>JSON.stringify(rows[Number(k)].marks)!==JSON.stringify(m));
        if (changed && !change({formats:{...items[item]?.formats,...formats},align:draft.align,text:values})) {
          draft=raw;
          mount();
          validating=false;
          paint();
          return false;
        }
      }
      closeEditor=undefined;
      typing=null;
      doc.removeEventListener("pointerdown",outside,true);
      doc.removeEventListener("click",guardClick,true);
      doc.removeEventListener("selectionchange",track);
      panel.onclick=panel.onkeydown=size.onchange=pixels.oninput=null;
      tool.classList.remove("formatting");
      panel.hidden=true;
      editState();
      place();
      return true;
    }
    function action(op:string) {
      if (op==="cancel" || op==="save") {finish(op==="cancel");return}
      if (composing || validating || !sync()) return;
      if (op==="undo" || op==="redo") {
        const previous=(op==="undo" ? history : future).pop();
        if (previous) {
          (op==="undo" ? future : history).push({...draft,selection:[from,to]});
          draft=previous;
          [from,to]=draft.selection ?? [0,draft.text.length];
          paint();
        }
        return;
      }
      if (op==="whole") {whole=!whole;controls();select();return}
      if (op==="left" || op==="center" || op==="right") {
        push({...draft,align:op});
        paint();
        return;
      }
      const href=url.value.trim();
      if (op==="link" && href && (!/^(?:https?:\/\/|mailto:)\S+$/i.test(href) || href.length>2048 || !URL.canParse(href))) {
        status("http, https 또는 mailto 링크를 입력하세요.");
        return;
      }
      const flag=Number(op), formats={...draft.formats};
      const {mark,owner,px}=currentStyle();
      const step=op==="size-down" ? -1 : op==="size-up" ? 1 : 0;
      const target=step ? px+step : op==="pixels" ? pixels.valueAsNumber : undefined;
      rows.forEach((r,i)=>{
        if (r.locked || (i!==index && (!whole || region.includes(i)))) return;
        const chars=cells(i===index ? draft.text : r.view.textContent ?? r.value, formats[i] ?? r.marks);
        const [start,end]=whole || from===to ? [0,chars.length] : [from,to];
        for(let n=start;n<end;n++) {
          const m=chars[n];
          const source=i===index ? draft.owners[n] : i;
          if (!whole && from===to && (target!==undefined || op==="size") && source!==owner) continue;
          if (flag) chars[n]={...m,flags:(mark.flags&flag)?m.flags&~flag:m.flags|flag};
          else if (op==="size") chars[n]={...m,size:Number(size.value)};
          else if (target!==undefined) {
            let percent=Math.round(target*100/bases[source]);
            if (step && source===owner && percent===mark.size) percent+=step;
            chars[n]={...m,size:Math.max(60,Math.min(200,percent))};
          }
          else if (op==="shade") chars[n]={...m,shade:(mark.shade+1)%4};
          else if (op==="link") chars[n]={...m,href};
          else if (op==="clear") chars[n]=empty;
        }
        formats[i]=pack(chars);
      });
      push({...draft,formats,align:op==="clear" && whole ? undefined : draft.align});
      paint(op==="pixels");
    }
    function track() {
      if (doc.activeElement===input && !composing) {remember();controls()}
    }
    function outside(e:PointerEvent) {
      const node=e.target as Node;
      if (!panel.contains(node) && !input.contains(node) && !finish(false)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
    function guardClick(e:MouseEvent) {
      // Canceling pointerdown alone does not prevent the subsequent click.
      const node=e.target as Node;
      if (!panel.contains(node) && !input.contains(node)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
    panel.onclick=e=>{
      const op=(e.target as Element).closest("button")?.dataset.format;
      if (op) action(op);
    };
    size.onchange=()=>action("size");
    pixels.oninput=()=>{
      pixels.setAttribute("aria-invalid",String(!pixels.validity.valid));
      if (pixels.validity.valid) action("pixels");
    };
    panel.onkeydown=e=>{
      e.stopPropagation();
      if (composing || e.isComposing) return;
      if (e.key==="Escape") {e.preventDefault();finish(true)}
      else if (e.key==="Enter" && e.target===url) {e.preventDefault();action("link")}
      else if (e.key==="Enter" && e.target===pixels) {
        e.preventDefault();
        if (validSize()) {controls();select()}
      }
    };
    input.contentEditable="plaintext-only";
    input.className="typing";
    input.setAttribute("role","textbox");
    input.setAttribute("aria-label","표시 문구 편집");
    input.setAttribute("aria-multiline","true");
    input.addEventListener("compositionstart",()=>{composing=true});
    input.addEventListener("compositionend",()=>{composing=false;sync()});
    input.oninput=e=>{if (!composing && !("isComposing" in e && e.isComposing)) sync()};
    input.ondrop=e=>e.preventDefault();
    input.onpaste=e=>{
      e.preventDefault();
      const value=e.clipboardData?.getData("text/plain");
      if (!composing && value) insert(value);
    };
    input.onkeydown=e=>{
      e.stopPropagation();
      if (composing || e.isComposing) return;
      if (e.key==="Escape") {e.preventDefault();finish(true)}
      else if (e.key==="Enter") {
        e.preventDefault();
        if (e.shiftKey) insert("\n");
        else finish(false);
      } else if (e.ctrlKey || e.metaKey) {
        const keys:Record<string,string>={b:"1",i:"2",u:"4",z:e.shiftKey?"redo":"undo",y:"redo"};
        const op=keys[e.key.toLowerCase()];
        if (op) {e.preventDefault();remember();action(op)}
      }
    };
    doc.addEventListener("pointerdown",outside,true);
    doc.addEventListener("click",guardClick,true);
    doc.addEventListener("selectionchange",track);
    mount();
    typing=input;
    closeEditor=finish;
    tool.classList.add("formatting");
    position.hidden=true;
    panel.hidden=false;
    tool.scrollTop=panel.scrollTop=0;
    editState();
    paint();
  }
  // A short tap selects an evidence block for the next edit. A held touch
  // belongs to the lens, so it cannot move the block or turn the page.
  stage.addEventListener("asu-evidence-tap",e=>{
    if(typing||stage.classList.contains("reading"))return;
    const target=e.target as Element;
    if(!target.closest("[data-vm],.atlas-board tr[data-row],table[data-figure] tr[data-row],.bar[data-row]"))choose(target);
  });
  stage.addEventListener("pointerdown", down);
  stage.addEventListener("contextmenu",e=>{
    const target=e.target as Element;
    if (typing || target.closest("a,button,input,[contenteditable],[data-evidence]") ||
        !target.closest(".sheet .area") || doc.getSelection()?.toString()) return;
    choose(target,false,true);
    if (!selected) return;
    e.preventDefault();
    anchor={x:e.clientX,y:e.clientY};
    showMore();
  });
  for (const g of grips) g.addEventListener("pointerdown", down);
  stage.addEventListener("dragstart", (e) => e.preventDefault());
  function clickText(e:MouseEvent) {
    const el=e.target as Element;
    if (typing || !selected || picked.size!==1 || frozen() || multi || !selected.contains(el) ||
        e.defaultPrevented || e.button!==0 || !e.detail || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey ||
        ((e as PointerEvent).pointerType || pointerKind)!=="mouse" ||
        el.closest("a,button,input,select,textarea,[contenteditable],[data-evidence],svg,math")) return;
    const x=e.clientX,y=e.clientY;
    const pos=doc.caretPositionFromPoint?.(x,y);
    const legacy=pos ? undefined : doc.caretRangeFromPoint?.(x,y);
    const node=pos?.offsetNode ?? legacy?.startContainer;
    const at=pos?.offset ?? legacy?.startOffset;
    if (!node || node.nodeType!==Node.TEXT_NODE || at===undefined) return;
    const index=state.runs[item].findIndex(r=>!r.locked && r.view.contains(node));
    if (index<0) return;
    // Caret hit testing snaps even a distant click in empty space to the end
    // of a line. Require the point to fall on an adjacent non-space character.
    const range=doc.createRange(), text=node.nodeValue ?? "";
    const hit=[at-1,at].some(i=>{
      if (i<0 || i>=text.length || /\s/.test(text[i])) return false;
      range.setStart(node,i);
      range.setEnd(node,i+1);
      return Array.from(range.getClientRects()).some(r=>x>=r.left && x<r.right && y>=r.top && y<r.bottom);
    });
    if (!hit) return;
    range.selectNodeContents(state.runs[item][index].view);
    range.setEnd(node,at);
    const caret=range.toString().length;
    e.preventDefault();
    e.stopImmediatePropagation();
    type(index,caret);
  }
  stage.addEventListener(
    "click",
    (e) => {
      if (suppress) {
        e.preventDefault();
        e.stopImmediatePropagation();
      } else clickText(e);
    },
    true,
  );
  stage.addEventListener("dblclick",e=>{if (!suppress) clickText(e)});
  tool.onpointerdown = (e) => {
    if ((e.target as Element).closest("button")) e.preventDefault();
  };
  tool.addEventListener("keydown", e => {
    if (!(e.target as Element).closest("#direct-position input")) return;
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      tool.querySelector<HTMLButtonElement>('[data-op="move"]')?.click();
    }
  });
  function locate() {
    xInput.value=String(items[item]?.x ?? 0);
    yInput.value=String(items[item]?.y ?? 0);
    place();
  }
  function showMore() {
    position.hidden=true;
    more.hidden=false;
    op("more").setAttribute("aria-expanded","true");
    place();
  }
  function variants() {
    const options=Array.from(picked,i=>state.variants(i));
    let total=0;
    for (const button of Array.from(choices.querySelectorAll<HTMLButtonElement>("[data-kind]"))) {
      const {kind,value}=button.dataset;
      const allowed=options.every(v=>kind==="shape" ? v.shape :
        kind==="chart" ? v.chart : v.layout.some(x=>x===value));
      button.hidden=!allowed;
      button.disabled=false;
      button.removeAttribute("title");
      button.setAttribute("aria-pressed","false");
      if (allowed) total++;
    }
    doc.getElementById("direct-no-choice")!.hidden=total>0;
    choices.hidden=false;
    place();
  }
  function tryVariant(button: HTMLButtonElement) {
    const {kind,value}=button.dataset;
    if (!kind || !["shape","layout","chart"].includes(kind) || !value || frozen()) return;
    const next=clone(items);
    for (const i of picked) update(next,i,{[kind]:value});
    preview=undefined;
    review.hidden=true;
    for (const el of Array.from(choices.querySelectorAll("button"))) el.setAttribute("aria-pressed","false");
    try {
      sanitize(next);
      if (!state.accepts(next,true)) throw Error("대상 불일치");
      state.draw(next);
      if (!state.valid()) throw Error("영역 초과");
      preview=next;
      button.setAttribute("aria-pressed","true");
      review.hidden=false;
      op("before").textContent="변경 전";
    } catch {
      state.draw(items);
      button.disabled=true;
      button.title="겹침, 넘침 또는 근거 불일치";
      status("내용이 넘치거나 겹쳐 이 모양을 적용할 수 없습니다.");
    }
    editState();
    place();
  }
  function duplicate() {
    if (picked.size!==1 || frozen() || !state.variants(item).copy ||
        state.blocks.length-state.originals>=12) return;
    const source=state.blocks[item], i=state.blocks.length;
    const of=items[item]?.copy?.of ?? item;
    const base=items[item] ?? {}, next=clone(items);
    const width=source.offsetWidth, height=source.offsetHeight;
    const text={...base.text}, formats={...base.formats};
    state.runs[item].forEach((r,j)=>{
      if (r.locked) return;
      const value=r.view.textContent ?? r.value;
      if (value!==r.value) text[j]=value;
      if (r.marks.length) formats[j]=r.marks;
    });
    const copy={of,top:source.offsetTop,left:source.offsetLeft,width,height};
    const candidate:Change={...base,copy,card:state.keys[of],runMap:state.runMap(of),text,formats};
    const dx=Math.ceil(width*(base.scale??1))+18, dy=Math.ceil(height*(base.scaleY??base.scale??1))+18;
    for (const [x,y] of [[dx,0],[0,dy],[-dx,0],[0,-dy],[dx,dy],[-dx,dy],[dx,-dy],[-dx,-dy]]) {
      next[i]={...candidate,x:(base.x??0)+x,y:(base.y??0)+y};
      if (Math.abs(next[i].x!)>1920 || Math.abs(next[i].y!)>1080) continue;
      if (!state.accepts(next,true)) break;
      state.draw(next);
      if (!state.valid()) continue;
      if (apply(next)) {
        highlight([i]);
        lastTarget=state.blocks[i];
        place();
      }
      return;
    }
    state.draw(items);
    status("복제할 빈 공간이 부족합니다. 크기나 위치를 조정하세요.");
    place();
  }
  function arrange(edge:string, distribute:boolean) {
    const vertical=["top","bottom","middle","vertical"].includes(edge);
    const f=pixelRatio(vertical);
    if (!f || frozen() || (distribute && picked.size<3)) return;
    const a=picked.size>1 ? bounds() : state.area.getBoundingClientRect();
    const low=vertical ? "top" : "left", high=vertical ? "bottom" : "right";
    const axis=vertical ? "y" : "x";
    const list=Array.from(picked,i=>({i,r:state.blocks[i].getBoundingClientRect()}))
      .sort((p,q)=>p.r[low]-q.r[low]);
    const next=clone(items);
    const gap=(a[high]-a[low]-list.reduce((sum,{r})=>sum+r[high]-r[low],0))/(list.length-1);
    if (distribute && gap<0) {status("균등하게 놓을 공간이 부족합니다.");return}
    let cursor=a[low];
    for (const {i,r} of list) {
      const d = distribute ? cursor-r[low] : edge===low ? a[low]-r[low] :
        edge===high ? a[high]-r[high] : (a[low]+a[high]-r[low]-r[high])/2;
      update(next,i,{[axis]:Math.round((items[i]?.[axis]??0)+d/f)});
      cursor+=r[high]-r[low]+gap;
    }
    apply(next);
    locate();
  }
  function magnify(value:number) {
    zoom=value;
    stage.classList.toggle("direct-zoom",zoom!==1);
    stage.style.setProperty("--direct-zoom",String(zoom));
    if (selected && zoom!==1) {
      const box=bounds(), viewport=stage.getBoundingClientRect();
      stage.scrollBy((box.left+box.right-viewport.left-viewport.right)/2,
        (box.top+box.bottom-viewport.top-viewport.bottom)/2);
    }
    if (selected) place();
  }
  reveal.onclick=()=>{
    const el=stage.querySelector<HTMLElement>(".slide:not([hidden]) > .sheet[data-key],:scope > .sheet[data-key]");
    if (!el) return;
    const target=el.querySelector(".area > *");
    if (!target) return;
    choose(target);
    if (sheet!==el || !sheet.dataset.key || sheet.hasAttribute("data-edit-held")) return;
    const copy=clone(items), ids:number[]=[];
    for (const [key,p] of Object.entries(copy)) if (p.hide) {delete p.hide;ids.push(Number(key))}
    if (ids.length && apply(copy)) {highlight([ids[0]]);place()}
  };
  tool.onclick = (e) => {
    if (!selected || typing) return;
    const button=(e.target as Element).closest("button");
    if (!button || button.disabled) return;
    const name=button.dataset.op;
    if (preview && !["preview","before","commit","cancel"].includes(name??"")) dismiss();
    switch (name) {
      case "group": {
        const parent=state.parents[item];
        if (parent >= 0) {
          clear();
          highlight([parent]);
          place();
        }
        break;
      }
      case "more":
        if (more.hidden) showMore();
        else {dismiss();place()}
        break;
      case "multi":
        multi=!multi;
        dismiss();
        place();
        break;
      case "zoom":
        magnify(zoom===1 ? 1.5 : zoom===1.5 ? 2 : zoom===2 ? 3 : 1);
        break;
      case "variants":
        if (choices.hidden) variants();
        else {choices.hidden=true;place()}
        break;
      case "preview": tryVariant(button); break;
      case "before":
        if (preview) {
          const old=button.textContent==="변경 전";
          state.draw(old ? items : preview);
          button.textContent=old ? "변경 후" : "변경 전";
          place();
        }
        break;
      case "commit": {
        const patch=preview;
        dismiss();
        if (patch) apply(patch);
        break;
      }
      case "cancel": dismiss();place();break;
      case "duplicate": dismiss();duplicate();break;
      case "lock": {
        const lock=!items[item]?.locked;
        batch(()=>({locked:lock}),true);
        break;
      }
      case "hide": {
        const show=!!items[item]?.hide;
        batch(i=>({hide:show ? undefined : [state.blocks[i].offsetWidth,state.blocks[i].offsetHeight]}),true);
        break;
      }
      case "position":
        dismiss();
        position.hidden=!position.hidden;
        locate();
        break;
      case "move": {
        const x=xInput.valueAsNumber, y=yInput.valueAsNumber;
        if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x)<=1920 && Math.abs(y)<=1080)
          batch(i=>({x:Math.round(x)+(items[i]?.x??0)-(items[item]?.x??0),
            y:Math.round(y)+(items[i]?.y??0)-(items[item]?.y??0)}));
        else status("위치 입력값을 확인하세요.");
        locate();
        break;
      }
      case "align":
      case "distribute": arrange(button.dataset.edge!,name==="distribute"); break;
      case "text": pickText();break;
      case "accent": change({accent:!items[item]?.accent});break;
      case "smaller":
      case "larger": {
        const add=name==="larger" ? .05 : -.05;
        batch(i=>{
          const sx=items[i]?.scale??1, sy=items[i]?.scaleY??sx;
          const ratio=Math.max(.5/Math.min(sx,sy),Math.min(2/Math.max(sx,sy),(sx+add)/sx));
          return {scale:sx*ratio,scaleY:sx===sy?undefined:sy*ratio};
        });
        break;
      }
      case "undo": back(false);break;
      case "redo": back(true);break;
      case "reset": {
        const c=clone(items);
        for (const i of picked) {
          const p=c[i];
          if (p?.copy) c[i]={copy:p.copy,runMap:p.runMap,card:p.card,x:p.x,y:p.y};
          else delete c[i];
        }
        apply(c);
        break;
      }
      case "done":
        if (zoom!==1) magnify(1);
        clear();
        break;
    }
  };
  doc.addEventListener(
    "keydown",
    (e) => {
      if (
        !selected ||
        e.isComposing ||
        typing ||
        doc.querySelector("dialog[open]")
      )
        return;
      if ((e.target as Element)?.closest?.("#tweak input") && e.key !== "Escape") return;
      if (preview && (e.key==="F2" || e.key.startsWith("Arrow") || e.metaKey || e.ctrlKey)) {
        dismiss();
        place();
      }
      if ((e.target as Element)?.closest?.("#direct-text-list")) return;
      if (e.key === "Escape") {
        if (!more.hidden) {dismiss();place()}
        else {magnify(1);clear()}
      }
      else if (e.key === "F2") type();
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z")
        back(e.shiftKey);
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==="y") back(true);
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==="d") duplicate();
      else if (e.key==="ContextMenu" || (e.shiftKey && e.key==="F10")) showMore();
      else if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)) {
        const step=e.shiftKey ? 10 : 1;
        const x=e.key==="ArrowRight" ? step : e.key==="ArrowLeft" ? -step : 0;
        const y=e.key==="ArrowDown" ? step : e.key==="ArrowUp" ? -step : 0;
        batch(i=>({x:(items[i]?.x??0)+x,y:(items[i]?.y??0)+y}));
      }
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener("message", (e) => {
    const msg = e.data as {
      __achmage?: string;
      path?: string;
      generation?: string;
      message?: string;
    } | null;
    const data = doc.body.dataset;
    if (
      e.source !== parent ||
      msg?.__achmage !== "adjust-result" ||
      msg.path !== data.path ||
      msg.generation !== data.generation
    )
      return;
    const pending = Number(data.adjusting ?? 0) - 1;
    if (pending > 0) data.adjusting = String(pending);
    else delete data.adjusting;
    status(msg.message ?? "저장했습니다.");
  });
  stage.addEventListener("scroll", () => { cancelDrag?.(); if (selected) place(); });
  window.addEventListener("resize", place);
  window.visualViewport?.addEventListener("resize",()=>{if (selected) place()});
  doc.addEventListener("pagechange", () => {
    if (typing && !flush()) return;
    clear();
    sheet = null;
    magnify(1);
    window.requestAnimationFrame(refreshReveal);
  });
  doc.addEventListener("previewpending", clear);
  doc.addEventListener("pointerdown", (e) => {
    if (!(e.target as Element).closest("#stage,.direct-grip,#tweak,#direct-reveal")) clear();
  });
  // The initial preview already contains validated display copies. Recover the
  // base text for Reset without keeping a second copy of every page.
  function recover() {
    const bases = JSON.parse(
      doc.getElementById("original-runs")?.textContent || "{}",
    ) as Record<string, string>;
    for (const el of Array.from(
      stage.querySelectorAll<HTMLElement>(".sheet[data-key]"),
    )) {
      const key = el.dataset.key!;
      if ((!bases[key] && !saved[key]) || surfaces.has(el)) continue;
      if (bases[key]) {
        const node = new DOMParser().parseFromString(bases[key], "text/html").body.firstElementChild!;
        el.replaceChildren(...Array.from(node.childNodes));
      }
      const state = create(el);
      surfaces.set(el, state);
      try {
        const patch=sanitize(saved[key] ?? {});
        if (!state.accepts(patch,!!bases[key])) throw Error("대상 불일치");
        state.draw(patch);
        saved[key]=patch;
      } catch {
        el.dataset.editHeld="true";
        status("편집 대상이 변경되어 이 장의 복원을 보류합니다.");
      }
    }
    refreshReveal();
  }
  recover();
  doc.addEventListener("previewpatch", () => {
    saved = JSON.parse(
      doc.getElementById("adjustments")!.textContent || "{}",
    ) as Adjustments;
    recover();
  });
  return {flush,pending};
}

export function directMarkup(
  edits: Adjustments,
  bases: Record<string, string>,
) {
  return `<div hidden id="adjustments">${escape(JSON.stringify(edits))}</div><div hidden id="original-runs">${escape(JSON.stringify(bases))}</div>
<div id="tweak" hidden role="toolbar" aria-label="슬라이드 요소">
<div id="direct-text-list" role="group" aria-label="편집할 문구 선택" hidden>
<header><strong>편집할 문구 선택</strong><button aria-label="문구 목록 닫기">닫기</button></header><div></div></div>
<div id="direct-format" hidden>
<div><span id="direct-size"><button data-format="size-down" aria-label="글자 크기 줄이기">−</button>
<label><input id="format-px" type="number" inputmode="numeric" required step="1" aria-label="글자 크기 (px)"> px</label>
<button data-format="size-up" aria-label="글자 크기 키우기">+</button></span>
<button data-format="cancel">취소</button><button data-format="save">적용</button></div>
<div><button data-format="whole" title="선택 구간 또는 박스의 모든 문구" aria-pressed="false">박스 전체</button>
<button data-format="1" title="굵게 (Ctrl+B)" aria-label="굵게">B</button><button data-format="2" title="기울임 (Ctrl+I)" aria-label="기울임">I</button><button data-format="4" title="밑줄 (Ctrl+U)" aria-label="밑줄">U</button><button data-format="8" title="취소선" aria-label="취소선">S</button>
<select id="format-size" aria-label="글자 크기 비율"><option value="60">60%</option><option value="75">75%</option><option value="85">85%</option><option value="90">90%</option><option value="100">100%</option><option value="110">110%</option><option value="120">120%</option><option value="125">125%</option><option value="140">140%</option><option value="150">150%</option><option value="175">175%</option><option value="200">200%</option><option id="format-custom" hidden></option></select>
<button data-format="shade" title="노랑, 민트, 분홍, 강조 없음">강조색</button><button data-format="clear">서식 지우기</button></div>
<div><button data-format="left">왼쪽</button><button data-format="center">가운데</button><button data-format="right">오른쪽</button>
<input type="url" id="format-url" placeholder="https://" aria-label="링크 주소"><button data-format="link" title="빈 주소는 링크를 지웁니다">링크</button></div>
<div><button data-format="undo" aria-label="편집 취소" title="편집 취소">↶</button><button data-format="redo" aria-label="다시 실행">↷</button></div></div>
<output id="direct-count" aria-live="polite" hidden></output>
<button id="direct-group" data-op="group" hidden>묶음</button><button data-op="text" aria-expanded="false" aria-controls="direct-text-list" title="표시 문구 (F2)" aria-label="문구 편집">Aa</button><button data-op="accent">강조</button><button data-op="smaller" aria-label="개체 축소">−</button><button data-op="larger" aria-label="개체 확대">+</button><button data-op="position" title="정렬 및 위치 조절">위치</button><button data-op="multi" aria-pressed="false" title="다시 눌러 다중 선택 종료">다중 선택</button><button data-op="zoom" title="확대 편집" aria-label="편집 화면 확대">100%</button><button data-op="undo" title="되돌리기" aria-label="되돌리기">↶</button><button data-op="redo" title="다시 실행" aria-label="다시 실행">↷</button><button data-op="reset">복원</button><button data-op="more" aria-expanded="false" aria-controls="direct-more" aria-label="개체 더보기">⋯</button><button data-op="done" title="선택 해제" aria-label="선택 해제">✓</button>
<div id="direct-more" hidden>
<button data-op="variants">모양 바꾸기</button><button data-op="duplicate" title="복제 (Ctrl+D)">복제</button><button data-op="hide">숨기기</button><button data-op="lock">잠금</button>
<div id="direct-choices" hidden>
<span id="direct-no-choice" hidden>값과 단위 또는 구조를 확인할 수 없어 모양을 바꿀 수 없습니다.</span>
<button data-op="preview" data-kind="shape" data-value="rectangle">일반 카드</button><button data-op="preview" data-kind="shape" data-value="rounded">둥근 카드</button><button data-op="preview" data-kind="shape" data-value="stripe">강조 띠</button><button data-op="preview" data-kind="shape" data-value="numbered">번호 카드</button>
<button data-op="preview" data-kind="layout" data-value="horizontal">가로형</button><button data-op="preview" data-kind="layout" data-value="vertical">세로형</button><button data-op="preview" data-kind="layout" data-value="comparison">비교형</button><button data-op="preview" data-kind="layout" data-value="sequence">흐름형</button>
<button data-op="preview" data-kind="chart" data-value="bars">막대</button><button data-op="preview" data-kind="chart" data-value="table">표</button><button data-op="preview" data-kind="chart" data-value="dots">점 그래프</button>
</div>
<div id="direct-review" hidden><button data-op="before">변경 전</button><button data-op="cancel">취소</button><button data-op="commit">적용</button></div></div>
<div id="direct-position" hidden>
<div><button data-op="align" data-edge="left">왼쪽</button><button data-op="align" data-edge="center">가운데</button><button data-op="align" data-edge="right">오른쪽</button>
<button data-op="align" data-edge="top">위</button><button data-op="align" data-edge="middle">중간</button><button data-op="align" data-edge="bottom">아래</button></div>
<div><button data-op="distribute" data-edge="horizontal">가로 간격 동일하게</button><button data-op="distribute" data-edge="vertical">세로 간격 동일하게</button></div>
<label>X <input id="direct-x" type="number" min="-1920" max="1920" aria-label="가로 이동량"></label>
<label>Y <input id="direct-y" type="number" min="-1080" max="1080" aria-label="세로 이동량"></label>
<button data-op="move">적용</button></div></div>
<button id="direct-reveal" hidden>숨긴 개체 다시 표시</button>
${Object.entries({nw:"왼쪽 위",n:"위",ne:"오른쪽 위",e:"오른쪽",se:"오른쪽 아래",s:"아래",sw:"왼쪽 아래",w:"왼쪽"}).map(([dir,label])=>
  '<button class="direct-grip" '+(dir==="se"?'id="grip" ':'')+'data-resize="'+dir+'" hidden aria-label="'+label+' 크기 조절" style="cursor:'+dir+'-resize"></button>').join("")}<output hidden id="toast" role="status"></output>`;
}
export const directStyle = `
#tweak,.direct-grip{position:fixed;top:0;left:0;z-index:5;touch-action:none}
#tweak{max-width:min(710px,calc(100vw - 8px));box-sizing:border-box;font:14px/1.3 'Pretendard Variable',sans-serif;background:#111c30;color:white;border-radius:15px;padding:4px;box-shadow:0 4px 16px #00163644;touch-action:pan-y;max-height:calc(100dvh - 8px);overflow:auto}
#tweak button{padding:7px 9px;background:transparent;color:inherit;font:inherit;cursor:pointer;border:none;border-radius:9px}
#tweak button:hover:not(:disabled){background:#314661}
#tweak button:disabled{opacity:.48;cursor:default}
#tweak button[aria-pressed=true],#tweak [data-op=commit],#tweak [aria-expanded=true]{background:#255fc6}
#tweak button:focus-visible{outline:2px solid #94d8ff;outline-offset:-2px}
#tweak [hidden],#tweak[hidden],.direct-grip[hidden],#direct-reveal[hidden]{display:none!important}
#tweak.bottom{width:min(560px,calc(100vw - 8px));text-align:center;max-height:min(51dvh,420px);overscroll-behavior:contain;padding-bottom:max(5px,env(safe-area-inset-bottom))}
#tweak.bottom button{min-height:42px;min-width:40px;padding:7px 9px}
#tweak.bottom input,#tweak.bottom select{font-size:16px}
#direct-more,#direct-choices,#direct-review{padding:5px 2px 0;margin-top:3px;border-top:1px solid #415471;text-align:center}
#direct-count,#direct-no-choice{padding:5px 8px;color:#b2e3ff}
#direct-reveal{position:fixed;left:8px;bottom:34px;z-index:5;font-size:14px;border:1px solid #617393;border-radius:12px;color:white;background:#111c30;padding:10px}
#stage.direct-zoom:not(.reading)>.slide{flex:none;width:calc(var(--w) * var(--direct-zoom));height:calc(var(--h) * var(--direct-zoom))}
#stage.direct-zoom:not(.reading)>.slide>.sheet{transform:scale(calc(var(--scale) * var(--direct-zoom)))}
#stage.direct-zoom:not(.reading)>.sheet{scale:var(--direct-zoom);transform-origin:0 0}
#tweak.formatting>:not(#direct-format),#tweak.picking>:not(#direct-text-list){display:none}
#tweak.picking{width:min(430px,calc(100vw - 8px))}
#tweak.bottom.picking,#tweak.bottom.formatting{max-height:min(51dvh,420px,var(--direct-view,100dvh))}
#direct-text-list header,#direct-format>div:first-child{position:sticky;top:0;z-index:1;background:#111c30}
#direct-text-list header{display:flex;align-items:center;justify-content:space-between;padding-left:10px}
#direct-text-list button[data-run]{display:block;width:100%;text-align:left;white-space:normal;overflow-wrap:anywhere;line-height:1.4;border-top:1px solid #415471;border-radius:0;font-size:16px;padding:10px}
#direct-format{max-width:min(465px,calc(100vw - 20px));max-height:calc(100dvh - 20px);overflow:auto;touch-action:pan-y}
#tweak.bottom #direct-format{max-height:none;overflow:visible;margin:auto}
#direct-format>div{display:flex;flex-wrap:wrap;align-items:center;gap:2px}
#direct-format>div+div{border-top:1px solid #415471}
#direct-format>div:last-child{justify-content:flex-end}
#direct-format input,#direct-format select{font:inherit;background:#20324c;color:white;padding:5px;border:1px solid #546e94;border-radius:6px}
#direct-format input{width:120px;min-width:60px;flex:1}
#direct-size{display:inline-flex;align-items:center;gap:2px;margin-right:auto;white-space:nowrap}
#direct-size button{font-size:18px;min-width:34px}
#direct-size #format-px{box-sizing:border-box;width:56px;min-width:0;text-align:center;appearance:textfield;font-variant-numeric:tabular-nums}
#format-px::-webkit-inner-spin-button,#format-px::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
#direct-size #format-px[aria-invalid=true]{border-color:#ff8796}
#tweak.bottom #direct-format input,#tweak.bottom #direct-format select{min-height:40px;box-sizing:border-box}
#direct-format button{color:white;border-radius:6px;min-height:32px}
#direct-format [aria-pressed=true],#direct-format [data-format=save]{background:#255fc6}
#direct-format [data-format="1"]{font-weight:900}
#direct-format [data-format="2"]{font-style:italic}
#direct-format [data-format="4"]{text-decoration:underline}
#direct-format [data-format="8"]{text-decoration:line-through}
#stage .sheet .typing{user-select:text;-webkit-user-select:text;touch-action:auto;white-space:pre-wrap;caret-color:currentColor}
#stage .sheet .typing:empty{display:inline-block;min-width:.6em;min-height:1em}
#direct-position{padding:4px;text-align:center;border-top:1px solid #456}
#direct-position input{width:66px;background:#20324c;color:white;padding:5px 8px;border-radius:6px}
#stage .sheet .chosen{transition:none;touch-action:none}
#stage.dragging .chosen{will-change:transform}
.direct-grip{width:22px;height:22px;padding:0;border:none;background:transparent;touch-action:none;z-index:6}
.direct-grip::after{content:"";display:block;margin:auto;width:10px;height:10px;border-radius:3px;border:2px solid white;background:#2365fa;box-shadow:0 0 0 1px #164db7}
.sheet .chosen{outline:3px solid #347afb;outline-offset:4px;cursor:move}
.sheet .conflict{outline-color:#ed315c}
.sheet .typing{background:var(--paper);color:var(--ink);outline:2px solid #3572f8;cursor:text}
.dragging{user-select:none}
#toast{position:fixed;bottom:104px;left:50%;transform:translateX(-50%);z-index:7;color:white;background:#11223e;border-radius:18px;padding:10px 20px;pointer-events:none}
@media (max-width:720px),(pointer:coarse){#toast{bottom:auto;top:8px;width:max-content;max-width:90vw;box-sizing:border-box}.direct-grip{width:28px;height:28px}}
`;
export function startDirectEditor(doc:Document) {
  return attach(doc,surface,makeElement,safeAdjustment);
}
export function directScript() {
  return "(" + attach.toString() + ")(document," + surface.toString() + "," + makeElement.toString() + "," + safeAdjustment.toString() + ");";
}
