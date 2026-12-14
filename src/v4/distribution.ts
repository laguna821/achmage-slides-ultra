import {displaySize} from "../v5/hierarchy";
import {
  measureComponents,
  type Footprint,
  type Geometry,
  type Track,
} from "./measurement";

// R-045 / R-051. The order of templates is independent of their ranking.
// All dimensions are unscaled CSS px of the presentation plane.
const reasons = {
  rail: "긴 설명과 가로 도식, 세부 근거를 세 열로 구분",
  axis: "짧은 핵심 문장 아래 원표와 도식 대조",
  wing: "여러 행을 같은 축에 맞추고 주석은 아래로 분리",
  ledger: "도식과 주석을 각 근거 아래에서 대조",
  under: "넓은 원표와 서로 다른 주석의 너비 확보",
  strip: "원표에 전체 너비 배정",
  tower: "세로 도식의 깊이 확보",
  offset: "설명 옆에서 표와 도식의 너비 통일",
  side: "원표와 본문의 세로축 정렬",
  shelf: "넓은 도식과 원표에 각각 한 행 배정",
  band: "가로 도식의 읽기 순서 유지",
  portrait: "도식 비율에 맞춰 본문과 병치",
  parallel: "도식 비율에 맞춰 본문과 병치",
};
export type Frame = keyof typeof reasons;
export type Variant = {
  display?:number;
  cell?:number;
  frame: Frame;
  extra: boolean;
  size: number;
  score: number;
  share: number;
  reason: string;
  columns: number[];
  geometry: Geometry;
};
export const separateNotes = (frame: Frame) =>
  frame === "under" ||
  frame === "rail" ||
  frame === "axis" ||
  frame === "ledger" ||
  frame === "wing";
const tableShare = (n: number) => Math.round(Math.min(59, Math.max(42, n)));
const ratio = (used: number, available: number) =>
  used / Math.max(1, available);
const vertical = (t: Track) => ratio(t.requiredHeight, t.height);
const horizontal = (t: Track) => ratio(t.requiredWidth, t.width);
const pressure = (t: Track) => Math.max(vertical(t), horizontal(t));
const gap = 18;
type Components = ReturnType<ReturnType<typeof measureComponents>>;

// Resolve the inline axis first. For auto rows, the tallest wrapped child
// contributes its full block size to the grid before taking fractional space.
function arrange(
  f: Footprint,
  m: Components,
  size: number,
  frame: Frame,
  share: number,
  bonus: boolean,
) {
  const w = f.width,
    h = f.height;
  const room = w - gap,
    height = h - gap;
  const half = room / 2;
  const rail = w - 2 * gap;
  const split = (room * share) / 100;
  // Copy, table, media and detached note tracks match the board's CSS grid.
  const widths: Record<Frame, number[]> = {
    rail: [rail * 0.29, rail * 0.37, rail * 0.71 + gap, rail * 0.34],
    axis: [w, split, room - split, w],
    wing: [room - split, split, room - split, w],
    ledger: [half, half, half, half],
    under: [(room * 5) / 12, w, (room * 7) / 12, w],
    strip: [(room * 5) / 12, w, (room * 7) / 12],
    tower: [half, half, half],
    offset: bonus
      ? [room * 0.4, room * 0.6, room * 0.6]
      : [room - split, split, split],
    side: [(room * 6) / 11, (room * 5) / 11, (room * 6) / 11],
    shelf: [w, w, w],
    band: [w, 0, w],
    portrait: [(room * 7) / 12, 0, (room * 5) / 12],
    parallel: [(room * 5) / 12, 0, (room * 7) / 12],
  };
  const [cw, tw, gw, nw = gw - 50] = widths[frame];
  const copy = m.copy(frame, cw);
  const notes = m.notes(frame, nw);
  const display=displaySize(f.hierarchy,f.base,size,cw);
  // Minimum space for the next track is reserved before negotiating evidence type.
  const reserve=Math.max(216,Math.min(h*.41,copy.requiredHeight));
  const target=frame==="axis"?height-gap-copy.requiredHeight-notes.requiredHeight
    :frame==="wing"?height-notes.requiredHeight
    :frame==="side"&&!bonus?h:frame==="rail"?height*.64
    :frame==="shelf"?height-gap-copy.requiredHeight-212
    :frame==="strip"||frame==="under"?height-reserve-(frame==="under"?notes.requiredHeight+gap:0)
    :frame==="offset"&&!bonus?height-212:height/2;
  const fit=f.auto&&f.rows&&f.content?.table&&f.hierarchy&&target>0?m.evidence(tw,target):undefined;
  const table = fit?.probe??m.table.at(tw);
  let ch = height / 2,
    gh = height / 2,
    th = height / 2;
  let nh = notes.requiredHeight;
  switch (frame) {
    case "rail":
      ch = h;
      gh = height * 0.36;
      th = nh = height * 0.64;
      break;
    case "axis":
      ch = copy.requiredHeight;
      th = gh = height - gap - ch - nh;
      break;
    case "wing":
      th = height - nh; // the table spans the copy, the gap and the plot
      ch = copy.requiredHeight;
      gh = th - ch - gap;
      break;
    case "ledger":
      nh = height / 2;
      break;
    case "under":
    case "strip":
      th = table.requiredHeight;
      gh = ch = height - th - (frame === "under" ? gap + nh : 0);
      break;
    case "tower":
      gh = h;
      break;
    case "offset":
      if (!bonus) {
        // The table sets the first row. The figure takes the remaining
        // height, including any space released by wrapping fewer lines.
        ch = h;
        th = table.requiredHeight;
        gh = height - th;
      }
      break;
    case "side":
      if (!bonus) th = h;
      break;
    case "shelf":
      ch = copy.requiredHeight;
      th = table.requiredHeight;
      gh = height - gap - ch - th;
      break;
    case "band":
      ch = copy.requiredHeight;
      gh = height - ch;
      break;
    case "portrait":
    case "parallel":
      gh = ch = h;
      break;
  }
  // Attached notes and the chart share the padded content box, including
  // a flex gap only when both children exist.
  const pw = Math.max(0, gw - 50);
  const ph = Math.max(
    0,
    gh - 38 - (separateNotes(frame) || !nh ? 0 : nh + 0.48 * size),
  );
  const geometry: Geometry = {
    copy: { ...copy, width: cw, height: Math.max(0, ch) },
    notes: { ...notes, width: nh ? nw : 0, height: nh },
    table: {
      width: tw,
      height: tw ? Math.max(0, th) : 0,
      requiredWidth: table.requiredWidth,
      requiredHeight: table.requiredHeight,
      rowHeights: table.rowHeights,
    },
    plot: { ...m.plot(pw, ph), width: pw, height: ph },
  };
  if (bonus) {
    const width = frame === "side" ? tw : cw;
    geometry.extra = {
      ...m.extra(width, height / 2),
      width,
      height: height / 2,
    };
  }
  return { geometry, columns: table.columns, cell:fit?.px,display };
}

// Both axes have to fit. A wide SVG can leave substantial whitespace but
// still be too short for the smallest edge label to be readable.
function cost(fill: number, ideal: number) {
  return 70 * Math.abs(fill - ideal) + 500 * Math.max(0, Math.min(2, fill - 1));
}
const overflow = (fill: number) => cost(Math.max(1, fill), 1);

function proposal(
  f: Footprint,
  m: Components,
  size: number,
  frame: Frame,
  share: number,
  extra: boolean,
): Variant {
  const { geometry, columns, cell,display } = arrange(f, m, size, frame, share, extra);
  const { copy, notes, table, plot } = geometry;
  const aspect = ratio(plot.width, plot.height);
  const wide = Math.max(0.03, ratio(f.graphic.width, f.graphic.height));
  const spanning = frame === "axis" || frame === "band" || frame === "shelf";
  const penalties =
    cost(vertical(copy), 0.75) +
    overflow(horizontal(copy)) +
    cost(pressure(plot), 0.68) +
    (f.rows ? cost(vertical(table), 1) + overflow(horizontal(table)) : 0) +
    (separateNotes(frame) ? cost(vertical(notes), 0.92) : 0) +
    overflow(horizontal(notes)) +
    (geometry.extra ? overflow(pressure(geometry.extra)) : 0) +
    68 * Math.abs(Math.log(Math.max(0.03, aspect) / wide)) +
    (plot.height < 164 ? 350 : 0) +
    (spanning && f.hero.length > 3 ? 180 : 0);
  const score = Math.round(
    1200 + Math.min(100,display) - (cell?Math.max(0,f.base*.8-cell)*6:0) - penalties + (extra ? 110 : 0) + (size - f.base) * 6,
  );
  return {
    frame,
    size,
    extra,
    score,
    cell,display,reason: reasons[frame],
    share,
    columns,
    geometry,
  };
}

function priority(a: Variant, b: Variant) {
  return (
    b.score - a.score ||
    b.size - a.size ||
    Number(b.extra) - Number(a.extra) ||
    (a.frame === b.frame ? a.share - b.share : a.frame < b.frame ? -1 : 1)
  );
}

export function distribute(
  f: Footprint,
  limit = 64,
  reuse?: Parameters<typeof measureComponents>[1],
) {
  limit = Number.isNaN(limit)
    ? 64
    : Math.max(1, Math.min(64, Math.floor(limit)));
  const measure = measureComponents(f, reuse);
  const proposals: Variant[] = [];
  const frames: Frame[] = f.rows
    ? ["tower", "strip", "shelf", "side", "offset"]
    : ["parallel", "portrait", "band"];
  if (f.notes.length) frames.unshift("axis", "wing", "under", "ledger", "rail");
  // Reserve an alternative for short and wide tables, tall tables and
  // variable-width tracks even when eight interpretations share 64 slots.
  // Extra-chart variants must not crowd out the last spatial family.
  if (limit < frames.length+2 && f.rows && f.notes.length) {
    const order: Frame[] = f.rows*2.1*f.base < f.height*.55
      ? ["under","offset","axis","side","strip","wing","shelf","rail","tower","ledger"]
      : ["wing","side","offset","rail","axis","ledger","under","tower","strip","shelf"];
    frames.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  }
  const modes = frames.flatMap((frame) => {
    const bonus = f.bonus && (frame === "side" || frame === "offset");
    return (bonus ? [true, false] : [false])
      .filter((extra) => !f.required || extra)
      .map((extra) => ({ frame, extra }));
  });
  if (modes.length>limit) modes.sort((a,b)=>Number(a.extra)-Number(b.extra));
  const sizes = [...new Set(f.sizes)].sort((a, b) => a - b);
  const smallest = sizes[0];
  // Visit different frames and sizes together. Even a small budget shared
  // with other source windows gets both a floor and another reading size.
  for (
    let round = 0;
    round < sizes.length && proposals.length < limit;
    round++
  ) {
    const probes: { frame: Frame; size: number; share: number }[] = [];
    for (const [index, { frame, extra }] of modes.entries()) {
      if (proposals.length >= limit) break;
      const size = sizes[(index + round) % sizes.length];
      const m = measure(size);
      const share = tableShare(
        100 * ratio(m.table.preferred, f.width - gap) + 7.5,
      );
      const initial = proposal(f, m, size, frame, share, extra);
      proposals.push(initial);
      const stacked = frame === "offset" && !extra;
      if (frame !== "axis" && frame !== "wing" && !stacked) continue;
      // Variable tracks send the observed
      // cross-axis demands back to the parent, then lay out the children
      // again at the revised width and its midpoint (wraps are discrete).
      const { table, plot, copy } = initial.geometry;
      // Siblings on one track negotiate as a unit. A natural-height
      // table is full by construction, so only its width binds here.
      const left =
        share *
        (stacked
          ? Math.max(horizontal(table), pressure(plot))
          : pressure(table));
      const right =
        (100 - share) *
        (stacked
          ? pressure(copy)
          : Math.max(pressure(plot), frame === "wing" ? pressure(copy) : 0));
      const next = tableShare((100 * left) / Math.max(1, left + right));
      for (const revised of new Set([next, tableShare((share + next) / 2)])) {
        if (revised !== share) probes.push({ frame, size, share: revised });
      }
    }
    for (const { frame, size, share } of probes) {
      if (proposals.length >= limit) break;
      proposals.push(proposal(f, measure(size), size, frame, share, false));
    }
  }
  const ranked = proposals.sort(priority);
  const distinct = ranked.filter(
    (v, i) =>
      ranked.findIndex((w) => w.frame === v.frame && w.extra === v.extra) === i,
  );
  const floor = ranked.filter((v) => v.size === smallest);
  // Put the responsive and minimum alternatives back into upper-bound
  // order, so a validated DOM result can safely terminate the trials.
  const shortlist = [
    ...new Set([
      ...ranked.slice(0, 3),
      ...distinct.slice(0, 4),
      ...floor.slice(0, 3),
      ...ranked,
    ]),
  ]
    .slice(0, 8)
    .sort(priority);
  return { shortlist, count: ranked.length };
}
