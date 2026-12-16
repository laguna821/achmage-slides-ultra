import type { Page } from "../v2/layout";

export type Surface = {
  frame: string;
  score: number;
  ink: number;
  spread: number;
  plot: number;
  min: number;
  lines: number;
  axis: number;
  heading: number;
};
export type Sequence = {
  alternatives: Surface[];
  schema: string;
  role: string;
  reason: string;
  selected?: string;
  transition?: number;
};
type Rect = { left: number; right: number; top: number; bottom: number };
const outside = (r: Rect, b: Rect, t = 2) =>
  r.left < b.left - t ||
  r.right > b.right + t ||
  r.top < b.top - t ||
  r.bottom > b.bottom + t;
const overlap = (a: Rect, b: Rect) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;

// Count occupied subcells of the canvas, not the areas of its panels. Text
// contributes individual line boxes. Curves contribute sampled strokes, not
// the entire empty rectangle between their endpoints.
export function measure(
  area: HTMLElement,
  frame: string,
  prior = 0,
): Surface | string {
  const doc = area.ownerDocument,
    win = doc.defaultView!,
    root = area.getBoundingClientRect();
  const body = area.querySelector<HTMLElement>(".atlas-board")!;
  const children = Array.from(body.children) as HTMLElement[];
  const boxes = children.map((c) => c.getBoundingClientRect());
  for (const [i, box] of boxes.entries()) {
    const c = children[i];
    if (
      outside(box, root) ||
      c.scrollHeight > c.clientHeight + 2 ||
      c.scrollWidth > c.clientWidth + 2
    )
      return "구획 초과 " + c.className;
    if (boxes.slice(0, i).some((a) => overlap(a, box))) return "구획 겹침";
  }
  const W = 96,
    H = 54,
    mask = new Uint8Array(W * H),
    zones = new Uint8Array(24 * 12);
  function paint(r: Rect) {
    const x = Math.max(0, Math.floor(((r.left - root.left) * W) / root.width)),
      y = Math.max(0, Math.floor(((r.top - root.top) * H) / root.height));
    const end = Math.min(
        W,
        Math.ceil(((r.right - root.left) * W) / root.width),
      ),
      bottom = Math.min(
        H,
        Math.ceil(((r.bottom - root.top) * H) / root.height),
      );
    for (let v = y; v < bottom; v++)
      for (let u = x; u < end; u++) {
        mask[v * W + u] = 1;
        zones[Math.floor((v * 12) / H) * 24 + Math.floor(u / 4)] = 1;
      }
  }
  let min = Infinity,
    lines = 0,
    plot = 0;
  const text = doc.createTreeWalker(area, 4),
    range = doc.createRange();
  let largest = 0;
  for (let leaf = text.nextNode(); leaf; leaf = text.nextNode()) {
    const el = leaf.parentElement;
    if (!el || !leaf.textContent?.trim() || el.closest("svg,style,script"))
      continue;
    range.selectNodeContents(leaf);
    const font = parseFloat(win.getComputedStyle(el).fontSize);
    const cell = el.closest(
      ".brief,.finding,.interpret,.path-label,.ledger-box,li,th,td",
    );
    const limit = cell?.getBoundingClientRect();
    for (const r of Array.from(range.getClientRects())) {
      if (!r.width || !r.height) continue;
      if (outside(r, root) || (limit && outside(r, limit, 3)))
        return "글줄 경계";
      if (!el.closest(".headline")) {
        min = Math.min(min, font);
        largest = Math.max(largest, font);
      }
      paint(r);
      lines++;
    }
  }
  const head = area.querySelector(".headline");
  const heading = head ? parseFloat(win.getComputedStyle(head).fontSize) : 0;
  if (heading && heading < largest * 0.84) return "제목 위계";
  for (const svg of Array.from(body.querySelectorAll("svg"))) {
    const frameBox = svg.getBoundingClientRect();
    if (frameBox.width < 20 || frameBox.height < 20) return "도식 공간";
    const parts = svg.querySelectorAll<SVGGraphicsElement>(
      "text,path,line,circle,rect,ellipse,polygon,polyline",
    );
    if (parts.length > 1200) return "도식 복잡도";
    const bounds = {
      left: Infinity,
      right: -Infinity,
      top: Infinity,
      bottom: -Infinity,
    };
    for (const el of Array.from(parts)) {
      if (el.closest("defs,marker,clipPath,mask,pattern")) continue;
      const mat = el.getScreenCTM();
      if (!mat) continue;
      const box = el.getBoundingClientRect(),
        style = win.getComputedStyle(el);
      if (
        (!box.width && !box.height) ||
        style.display === "none" ||
        style.visibility === "hidden" ||
        style.opacity === "0"
      )
        continue;
      if (el.localName === "text") {
        if (!el.textContent?.trim()) continue;
        if (outside(box, frameBox, 4)) return "축·도식 글자 경계";
        min = Math.min(
          min,
          parseFloat(style.fontSize) * Math.hypot(mat.c, mat.d),
        );
        paint(box);
      } else {
        if (
          box.width >= frameBox.width * 0.98 &&
          box.height >= frameBox.height * 0.98 &&
          el.localName === "rect"
        )
          continue;
        const line = el as SVGGeometryElement;
        if (typeof line.getTotalLength === "function") {
          const len = line.getTotalLength(),
            steps = Math.min(
              128,
              Math.ceil((len * Math.hypot(mat.a, mat.b)) / 12) + 1,
            );
          for (let k = 0; k <= steps; k++) {
            const p = line
              .getPointAtLength((len * k) / steps)
              .matrixTransform(mat);
            paint({
              left: p.x - 2,
              right: p.x + 2,
              top: p.y - 2,
              bottom: p.y + 2,
            });
          }
        }
      }
      bounds.left = Math.min(bounds.left, box.left);
      bounds.right = Math.max(bounds.right, box.right);
      bounds.top = Math.min(bounds.top, box.top);
      bounds.bottom = Math.max(bounds.bottom, box.bottom);
    }
    if (bounds.left !== Infinity)
      plot += Math.min(
        1,
        ((bounds.right - bounds.left) * (bounds.bottom - bounds.top)) /
          (frameBox.width * frameBox.height),
      );
  }
  if (min < 15.95 || !Number.isFinite(min))
    return "최소 글자 " + min.toFixed(1) + "px";
  const ink = Math.round(
    (mask.reduce((a, b) => a + b, 0) * 1000) / mask.length,
  );
  const spread = Math.round(
    (zones.reduce((a, b) => a + b, 0) * 1000) / zones.length,
  );
  const axis = Math.round(
    (body.querySelector(".viz")?.getBoundingClientRect().left ?? root.left) -
      root.left,
  );
  const score =
    prior + ink + Math.round(spread * 0.58 + plot * 74 + Math.min(25, min) * 6);
  return {
    frame,
    score,
    ink,
    spread,
    plot: Math.round(plot * 100),
    lines,
    axis,
    min: Math.floor(min * 10) / 10,
    heading: Math.round(heading),
  };
}
function transition(a: Sequence, b: Sequence, x: Surface, y: Surface) {
  const same = !!a.schema && a.schema === b.schema;
  const aligned = Math.abs(x.axis - y.axis) < 5;
  if (same)
    return (
      (aligned ? (a.role === b.role ? 48 : 9) : a.role === b.role ? -12 : 0) +
      (a.role === b.role
        ? x.frame === y.frame
          ? 22
          : 0
        : x.frame === y.frame
          ? -72
          : 0)
    );
  return x.frame === y.frame ? -55 : 0;
}
// Exact DP over every contiguous run of interchangeable pages. A split, edit
// lock or divider ends a run. Only measured equal-boundary variants compete.
export function settle(pages: Page[], verify?: (page: Page, html: string, frame: string) => boolean) {
  for (let i = 0; i < pages.length; ) {
    if (!pages[i].plan?.sequence) {
      i++;
      continue;
    }
    const start = i,
      run: Sequence[] = [];
    while (i < pages.length && pages[i].plan?.sequence)
      run.push(pages[i++].plan!.sequence!);
    const dp: { value: number; prev: number; delta: number }[][] = [];
    for (const [k, row] of run.entries()) {
      dp.push(
        row.alternatives.map((y) => {
          if (!k) return { value: y.score, prev: -1, delta: 0 };
          let best = { value: -Infinity, prev: -1, delta: 0 };
          run[k - 1].alternatives.forEach((x, j) => {
            const delta = transition(run[k - 1], row, x, y),
              value = dp[k - 1][j].value + delta + y.score;
            if (value > best.value) best = { value, prev: j, delta };
          });
          return best;
        }),
      );
    }
    let end = dp.length - 1;
    let j = dp[end].reduce(
      (best, cell, n) => (cell.value > dp[end][best].value ? n : best),
      0,
    );
    for (; end >= 0; end--) {
      const p = pages[start + end],
        row = run[end],
        cell = dp[end][j];
      let chosen = row.alternatives[j], delta = cell.delta;
      const changed = p.html.replace(
        /data-frame="[a-z-]+"/,
        'data-frame="' + chosen.frame + '"',
      );
      if (changed !== p.html) {
        if (verify && !verify(p, changed, chosen.frame)) {
          p.plan!.decision.rejected.push(chosen.frame + " · 최종 검증에서 기존 배치 유지");
          const original = row.alternatives.find(a => p.html.includes('data-frame="' + a.frame + '"'));
          if (!original) throw Error("No previously validated frame for this page");
          chosen = original;
          delta = 0;
        } else {
          p.html = changed;
          p.legacyHash = undefined;
        }
      }
      row.selected = chosen.frame;
      row.transition = delta;
      p.plan!.decision.rule =
        row.reason +
        " · " +
        chosen.frame +
        " · 글줄·표식 " +
        (chosen.ink / 10).toFixed(1) +
        "% · 최소 " +
        chosen.min +
        "px" +
        (delta > 0
          ? " · 이전 비교 축 유지"
          : delta < 0
            ? " · 정보량 우선"
            : "");
      j = cell.prev;
    }
  }
}
