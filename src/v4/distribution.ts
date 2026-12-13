import { gridRoles } from "./typography";
// R-045. The order of the templates must not be the ranking function.
// All dimensions are in unscaled CSS px of the presentation plane.
type Viewport = { width: number; height: number };
type Footprint = Viewport & {
  base: number;
  sizes: number[];
  auto?: boolean;
  hero: number[];
  notes: number[];
  graphic: Viewport;
  rows: number;
  columns: number[];
  bonus: boolean;
  required: boolean;
};
type Frame =
  | "rail"
  | "axis"
  | "ledger"
  | "wing"
  | "tower"
  | "strip"
  | "shelf"
  | "side"
  | "offset"
  | "parallel"
  | "portrait"
  | "band"
  | "under";
export type Variant = {
  frame: Frame;
  extra: boolean;
  size: number;
  score: number;
  share: number;
  reason: string;
};
export const separateNotes = (frame: Frame) =>
  frame === "under" ||
  frame === "rail" ||
  frame === "axis" ||
  frame === "ledger" ||
  frame === "wing";
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(n, a));
const ratio = (used: number, available: number) =>
  used / Math.max(1, available);

// Ink above capacity is deliberately more expensive than whitespace.
// A diagram needs both axes. Spending its spare width on height cannot
// make unreadable labels valid. Only the browser can confirm the prediction.
function cost(fill: number, ideal: number) {
  return 70 * Math.abs(fill - ideal) + 500 * Math.max(0, Math.min(2, fill - 1));
}
export function distribute(f: Footprint) {
  const proposals: Variant[] = [];
  const wide = f.graphic.width / f.graphic.height;
  const tail = f.notes.length > 0;
  const table = f.rows > 0;
  const frames: Frame[] = table
    ? ["tower", "strip", "shelf", "side", "offset"]
    : ["parallel", "portrait", "band"];
  if (tail) frames.push("under", "axis", "ledger", "wing", "rail");
  for (const size of f.sizes) {
    const room = f.width - 18,
      height = f.height - 18;
    const reading = f.auto ? gridRoles(f.base, size) : undefined;
    const rawCell = reading?.cell ?? Math.max(16, 0.89 * size);
    const noteSize = reading?.body ?? size;
    const tableH = table ? (f.rows + 1) * rawCell * 2.08 : 0;
    const tableW = f.columns.reduce(
      (sum, w) => sum + rawCell * (w * 0.76 + 1.3),
      0,
    );
    // Keep a useful tolerance for long row names that can wrap.
    const tableShare = clamp(tableW / f.width + 0.075, 0.42, 0.59);
    const lines = (mass: number, width: number, em: number) =>
      Math.max(1, Math.ceil((mass * em) / f.base / Math.max(1, width)));
    function notes(w: number, columns = false) {
      const parts = f.notes.map(
        (m) =>
          lines(
            m,
            columns ? (w + noteSize) / f.notes.length - noteSize : w,
            noteSize,
          ) *
          noteSize *
          1.4,
      );
      return tail
        ? (columns ? Math.max(...parts) : parts.reduce((a, b) => a + b, 0)) +
            size * 0.7
        : 0;
    }
    function intro(w: number, columns = false) {
      const parts = f.hero.map((m, i) => {
        const scale =
          reading && m > f.width * 2
            ? reading.body / size
            : i === 0
              ? m > f.width * 2
                ? 1.08
                : f.hero.length === 1
                  ? m < f.width * 0.81
                    ? 1.78
                    : 1.37
                  : 1.22
              : 1;
        const free = columns
          ? (w - 2 * size) / f.hero.length - size
          : w - 2.6 * size;
        return (
          lines(m, free, scale * size) *
          scale *
          size *
          (scale > 1.2 ? 1.25 : 1.42)
        );
      });
      return columns
        ? Math.max(...parts) + size * 1.28
        : parts.reduce((a, b) => a + b, 0) +
            size * (2 + 0.62 * (f.hero.length - 1));
    }
    for (const frame of frames) {
      const extra = f.bonus && (frame === "side" || frame === "offset");
      for (const bonus of extra ? [true, false] : [false]) {
        if (f.required && !bonus) continue;
        let cw = room * 0.5,
          ch = height * 0.5,
          gw = room * 0.5,
          gh = height * 0.5,
          tw = room * 0.5,
          th = height;
        let nh = 0,
          nw = f.width,
          reason = "";
        const foot = notes(f.width, true);
        switch (frame) {
          case "rail": // left paragraph spans both rows
            cw = room * 0.29;
            ch = f.height;
            gw = room * 0.71;
            gh = height * 0.36;
            tw = room * 0.37;
            th = height * 0.64;
            nw = room * 0.33;
            nh = th;
            reason = "긴 설명과 가로 도식, 세부 근거를 세 열로 구분";
            break;
          case "axis":
            cw = tw = f.width;
            ch = intro(cw, true);
            th = height - ch - foot - 18;
            tw = room * tableShare;
            gw = room - tw;
            gh = th;
            nh = foot;
            reason = "짧은 핵심 문장 아래 원표와 도식 대조";
            break;
          case "wing":
            cw = gw = room * (1 - tableShare);
            tw = room - cw;
            th = height - foot - 18;
            ch = intro(cw);
            gh = th - ch - 18;
            nh = foot;
            reason = "여러 행을 같은 축에 맞추고 주석은 아래로 분리";
            break;
          case "ledger":
            cw = gw = room * 0.5;
            tw = nw = room * 0.5;
            ch = th = height * 0.5;
            gh = nh = height * 0.5;
            reason = "도식과 주석을 각 근거 아래에서 대조";
            break;
          case "under":
            cw = (room * 5) / 12;
            gw = room - cw;
            tw = f.width;
            th = tableH;
            nh = foot;
            gh = ch = height - th - foot - 18;
            reason = "넓은 원표와 서로 다른 주석의 너비 확보";
            break;
          case "strip":
            cw = (room * 5) / 12;
            gw = room - cw;
            tw = f.width;
            th = tableH;
            gh = ch = height - th;
            reason = "원표에 전체 너비 배정";
            break;
          case "tower":
            gh = f.height;
            th = ch = height * 0.5;
            reason = "세로 도식의 깊이 확보";
            break;
          case "offset":
            cw = room * 0.4;
            tw = gw = room * 0.6;
            ch = bonus ? height * 0.5 : f.height;
            th = height * 0.5;
            reason = "설명 옆에서 표와 도식의 너비 통일";
            break;
          case "side":
            cw = gw = (room * 6) / 11;
            tw = room - cw;
            th = bonus ? height * 0.5 : f.height;
            reason = "원표와 본문의 세로축 정렬";
            break;
          case "shelf":
            cw = gw = tw = f.width;
            ch = intro(cw, true);
            th = tableH;
            gh = height - ch - th - 18;
            reason = "넓은 도식과 원표에 각각 한 행 배정";
            break;
          case "band":
            cw = gw = f.width;
            ch = intro(cw, true);
            gh = height - ch;
            reason = "가로 도식의 읽기 순서 유지";
            break;
          case "portrait":
          case "parallel":
            cw = (room * (frame === "portrait" ? 7 : 5)) / 12;
            gw = room - cw;
            gh = ch = f.height;
            reason = "도식 비율에 맞춰 본문과 병치";
            break;
        }
        const separated = separateNotes(frame);
        if (!separated) gh -= notes(gw - 48);
        const plotWidth = gw - 50,
          plotHeight = gh - 38;
        const plotFill = Math.max(
          ratio(f.graphic.width, plotWidth),
          ratio(f.graphic.height, plotHeight),
        );
        const aspect = plotWidth / Math.max(1, plotHeight);
        const spanning =
          frame === "axis" || frame === "band" || frame === "shelf";
        const copyFill = ratio(intro(cw, spanning), ch);
        const noteFill = separated
          ? ratio(notes(nw, frame !== "rail" && frame !== "ledger"), nh)
          : 0;
        const tableFill = Math.max(ratio(tableH, th), ratio(tableW * 0.75, tw));
        const penalties =
          cost(copyFill, 0.75) +
          cost(plotFill, 0.68) +
          (table ? cost(tableFill, 0.87) : 0) +
          (separated ? cost(noteFill, 0.92) : 0) +
          68 * Math.abs(Math.log(Math.max(0.03, aspect) / wide)) +
          (plotHeight < 160 ? 350 : 0) +
          (spanning && f.hero.length > 3 ? 180 : 0);
        const score = Math.round(
          1200 - penalties + (bonus ? 110 : 0) + (size - f.base) * 6,
        );
        proposals.push({
          frame,
          size,
          extra: bonus,
          score,
          reason,
          share: Math.round(tableShare * 100),
        });
      }
    }
  }
  const priority = (a: Variant, b: Variant) =>
    b.score - a.score ||
    b.size - a.size ||
    Number(b.extra) - Number(a.extra) ||
    (a.frame === b.frame ? 0 : a.frame < b.frame ? -1 : 1);
  const ranked = proposals.sort(priority).slice(0, 64);
  const distinct = ranked.filter(
    (v, i) =>
      ranked.findIndex((w) => w.frame === v.frame && w.extra === v.extra) === i,
  );
  const smallest = ranked.filter((v) => v.size === Math.min(...f.sizes));
  // Reserve at least two lower-bound alternatives. Re-sort by a stable
  // upper bound so the DOM loop can stop once there is no possible gain.
  const shortlist = [
    ...new Set([
      ...ranked.slice(0, 3),
      ...distinct.slice(0, 4),
      ...smallest.slice(0, 3),
      ...ranked,
    ]),
  ]
    .slice(0, 8)
    .sort(priority);
  return { shortlist, count: ranked.length };
}
