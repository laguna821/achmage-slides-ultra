/** The public schema contains only the final presentation. No source or edit history. */
export const playerVersion = "6";
export const deckId = /^[a-f0-9]{16}$/;
export const encoder = new TextEncoder();

export function freshId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2,"0")).join("");
}

export function checkDeck(doc: Document) {
  const stage = doc.getElementById("stage");
  if (!stage || !stage.querySelector(":scope > .slide > .sheet") ||
      doc.querySelector("#editor-data,#adjustments,#original-runs,#decisions,#editbox,#layout-panel,body[data-path],body[data-generation]"))
    throw Error("공개용 발표 파일을 다시 만들어 주세요.");
  return stage;
}

export function passThrough(doc: Document) {
  return "<!doctype html>" + doc.documentElement.outerHTML;
}

// paintChart emits normalized calendar positions as JavaScript numbers. Keep
// only those exact values on their rendered marks, never arbitrary trace data.
function publicTiming(node: Element, name: string, value: string) {
  if (!node.parentElement?.matches('figure[data-viz="ztd:line"][data-variant="small-multiples"] > svg > g[data-series-panel]'))
    return false;
  function offset(raw: string | null) {
    const n = Number(raw);
    return n >= 0 && n <= 1 && String(n) === raw ? n : NaN;
  }
  if (name === "data-trace-time") return node.matches("g[data-vm]") && Number.isFinite(offset(value));
  return (name === "data-trace-start" || name === "data-trace-end") && node.matches("path") &&
    offset(node.getAttribute("data-trace-start")) < offset(node.getAttribute("data-trace-end"));
}

// Only final, visible labels may be used as search and navigation titles.
// A heading removed by the local editor must not survive in data-title.
export function cleanSlides(doc: Document) {
  const stage = checkDeck(doc);
  stage.querySelectorAll("script,iframe,object,embed,base,link,meta,template,style,form,foreignObject,animate,set,animateMotion,animateTransform,annotation,annotation-xml,.sheet [hidden],[data-private],[data-speaker-notes]").forEach(n=>n.remove());
  stage.querySelectorAll("span.missing").forEach(n=>{ n.textContent="…"; });
  for (const node of Array.from(stage.querySelectorAll("*"))) {
    for (const {name,value} of Array.from(node.attributes)) {
      if (name === "data-section-label" && value === "" && node.matches(".sheet > .area > div")) continue;
      if (name.startsWith("data-trace-") && publicTiming(node, name, value)) continue;
      if (/^(?:on|srcdoc|srcset|formaction|ping|download|data-(?:path|file|source|notes|original|trace|generation|direct-dirty|topic|edit-held|section-label))/i.test(name) ||
          (/^(?:href|xlink:href)$/i.test(name) && !/^(?:https?:\/\/|mailto:|#)/i.test(value)) ||
          (/^src$/i.test(name) && !/^(?:https:\/\/|data:image\/(?:png|gif|jpeg|webp|svg\+xml|avif)[;,])/i.test(value)) ||
          (/^(?:title|alt|aria-label)$/i.test(name) && /(?:obsidian:|file:|[a-z]:\\|^\/(?:home|Users)\/|\.md(?:#|$)|\.(?:png|jpe?g|svg|gif|webp|avif)(?:[?#].*)?$)/i.test(value)))
        node.removeAttribute(name);
    }
    if (node.tagName.toLowerCase()==="a") {
      node.setAttribute("rel","noopener noreferrer");
      node.setAttribute("target","_blank");
    }
  }
  const rows=stage.querySelectorAll<HTMLElement>(":scope > .slide");
  rows.forEach((row,i)=>{
    const sheet=row.querySelector<HTMLElement>(":scope > .sheet");
    if (!sheet) throw Error("슬라이드 데이터가 올바르지 않습니다.");
    sheet.dataset.key="w"+i;
    const heading=sheet.querySelector("h1,h2,h3,.headline,.headline-text,.kicker");
    row.dataset.title=(heading?.textContent||sheet.querySelector(".area")?.textContent||"").trim().slice(0,100)||String(i+1);
    row.hidden=i!==0;
  });
  return stage;
}
