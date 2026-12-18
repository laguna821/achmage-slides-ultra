import { phrases, type Unit } from "../v2/prose";
import { type Design } from "../v2/presets";
import { type Density } from "../v3/semantic";
import {
  type TypographyPlan,
  bodyMinimum,
  keepUnits,
  focalMarkup,
  focalPlans,
  focalRole,
} from "./typography";
import type { AchmageSettings } from "../settings";

/** Edges in an acyclic graph of sentence boundaries. The cost of a break
 * depends on both sides, so pages are never chosen by filling until overflow.
 * Candidate labels describe reading order. They never depend on page parity. */
type Form =
  | "focus"
  | "opening"
  | "columns"
  | "three"
  | "strata"
  | "inquiry"
  | "pivot"
  | "verdict"
  | "poster"
  | "ledger";
type Edge = {
  at: number;
  end: number;
  cuts: number[];
  form: Form;
  size: number;
  cost: number;
  total: number;
  reason: string;
};
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
function join(units: Unit[], from: number, to: number) {
  let html = "";
  for (let i = from; i < to; i++) {
    if (i === from || units[i - 1].para !== units[i].para) html += "<p>";
    html += keepUnits(units[i].html);
    if (i + 1 === to || units[i + 1].para !== units[i].para) html += "</p>";
  }
  return html;
}
type GeometryFamily = "two-col" | "single-flow" | "stacked-hier" | "triptych" | "vertical-rows";
function geomOf(form: Form): GeometryFamily {
  if (form === "focus" || form === "poster") return "single-flow";
  if (form === "strata") return "stacked-hier";
  if (form === "three") return "triptych";
  if (form === "ledger") return "vertical-rows";
  return "two-col";
}
function splitIntoThree(part: Unit[], at: number, cuts: number[], total: number): number[] | undefined {
  if (cuts.length >= 2) return cuts.slice(0, 2);
  if (part.length < 3) return undefined;
  // Find two balanced sentence boundaries inside a multi-sentence run
  const target1 = total / 3;
  const target2 = (total * 2) / 3;
  let acc = 0;
  let b1 = at + 1, best1 = Infinity;
  let b2 = at + 2, best2 = Infinity;
  for (let i = 0; i < part.length - 1; i++) {
    acc += part[i].width;
    const pos = at + i + 1;
    if (i < part.length - 2 && Math.abs(acc - target1) < best1) {
      best1 = Math.abs(acc - target1);
      b1 = pos;
    }
    if (pos > b1 && Math.abs(acc - target2) < best2) {
      best2 = Math.abs(acc - target2);
      b2 = pos;
    }
  }
  if (b2 <= b1 || b2 >= at + part.length) return undefined;
  return [b1, b2];
}
function formFor(
  part: Unit[],
  cuts: number[],
  total: number,
  weights: number[],
  dense: boolean,
): Form[] {
  const first = part[0],
    last = part[part.length - 1];
  if (part.length === 1) {
    const role = focalRole(first.text);
    const independent =
      !!role &&
      (first.question || first.conclusion || role === "number" || first.text.length <= 72) &&
      !/^(?:그렇|이에|따라서|그러|이것|그것|그럼|이 경우|앞서|이런|이러한|그런|하지만|반면|또한|즉[ ,]|결국 이|그리고)/.test(
        first.text,
      );
    return independent && !dense ? ["poster", "focus"] : ["focus"];
  }
  const kinds: Form[] = [];
  if (first.question) kinds.push("inquiry");
  if (last.conclusion || last.question) kinds.push("verdict");
  if (part.slice(1).some((x) => x.transition)) kinds.push("pivot");
  if (part.length >= 3) {
    if (cuts.length >= 2 || first.width < total * 0.44) kinds.push("strata");
    if (Math.max(...weights) < total * 0.62 || part.length >= 3) kinds.push("three");
  }
  if (
    part.length >= 3 &&
    (cuts.length >= 2 ||
      part.filter((x) => /\d+(?:[.,]\d+)?\s*(?:%|명|개|건|원|분|년|배|시간|초)/.test(x.text)).length >= 2)
  ) {
    kinds.push("ledger");
  }
  if (first.width < total * 0.38 && first.width < 1650) kinds.push("opening");
  kinds.push("focus", "columns");
  // Return all distinct structural families (not truncated to 3!) so anti-repetition
  // cadence can cleanly rotate away from consecutive 2-column horizontal pairs.
  return [...new Set(kinds)];
}
const reasons: Record<Form, string> = {
  focus: "한 문맥에 집중",
  opening: "독립 도입문과 설명",
  columns: "문장과 문단 경계의 균형",
  three: "세 문단의 공통 기준선",
  strata: "도입과 두 근거의 위계",
  inquiry: "질문과 이어지는 설명",
  pivot: "관점이 달라지는 문장",
  verdict: "마지막 결론 강조",
  poster: "자립하는 한 문장",
  ledger: "수치가 있는 문단별 정렬",
};
const priority = (a: Edge, b: Edge) =>
  a.total - b.total ||
  a.cost - b.cost ||
  b.end - a.end ||
  (a.form < b.form ? -1 : a.form > b.form ? 1 : b.size - a.size);
function rank(
  units: Unit[],
  d: Design,
  policy: Density,
  startsWithTitle: boolean,
) {
  const dense = policy === "dense",
    sparse = policy === "sparse";
  // Projected ink and the fragment a listener can follow are separate
  // limits. Reducing the base font cannot turn a speech into a wall of copy.
  const goal = dense
    ? d.width * 6.9
    : Math.min(d.width * (sparse ? 1.42 : 3.35), d.base * (sparse ? 57 : 122));
  const paths: Edge[][] = Array.from({ length: units.length + 1 }, () => []);
  const n = units.length;
  const min = bodyMinimum(d.base);
  for (let at = n - 1; at >= 0; at--) {
    const states: Edge[] = [];
    let width = 0;
    const cuts: number[] = [],
      weights: number[] = [];
    for (let end = at + 1; end <= Math.min(n, at + 24); end++) {
      const u = units[end - 1];
      if (end === at + 1 || u.para !== units[end - 2].para) {
        if (end > at + 1) cuts.push(end - 1);
        weights.push(0);
      }
      weights[weights.length - 1] += u.width;
      width += u.width;
      if (end > at + 1 && (width > goal * 1.62 || cuts.length > 4)) break;
      const part = units.slice(at, end);
      const available = d.height - (startsWithTitle && at === 0 ? 132 : 0);
      const sizeIdeal = clamp(
        Math.floor(
          Math.sqrt((available * d.width * d.base * 0.44) / Math.max(1, width)),
        ),
        min,
        Math.round(d.base * (sparse ? 2.52 : dense ? 1.44 : 1.85)),
      );
      const forms = formFor(part, cuts, width, weights, dense);
      // Include the lower bound on every long run so that a small type
      // difference can win over a poor break. No candidate may shrink below it.
      for (const [k, form] of forms.entries()) {
        let boundaries: number[] = [];
        let wide = 1;
        if (form === "columns" || form === "pivot") {
          const possible = part.slice(1).map((unit, i) => ({
            cut: at + i + 1,
            score:
              Math.abs(
                2 * part.slice(0, i + 1).reduce((s, u) => s + u.width, 0) -
                  width,
              ) -
              (cuts.includes(at + i + 1) ? width * 0.19 : 0) -
              (unit.transition && form === "pivot" ? width * 0.65 : 0),
          }));
          boundaries = [
            possible.sort((a, b) => a.score - b.score || a.cut - b.cut)[0].cut,
          ];
          wide = 1.16;
        } else if (form === "opening" || form === "inquiry") {
          boundaries = [at + 1];
          wide = 1.35;
        } else if (form === "verdict") {
          boundaries = [end - 1];
          wide = 1.33;
        } else if (form === "three" || form === "strata" || form === "ledger") {
          const tri = splitIntoThree(part, at, cuts, width);
          if (!tri) continue;
          boundaries = tri;
          wide = form === "strata" ? 1.24 : 1.32;
        }
        const firstSize = clamp(
          Math.round(sizeIdeal / Math.sqrt(wide)),
          min,
          Math.round(d.base * 2.4),
        );
        const sizes = new Set([
          firstSize,
          Math.max(min, Math.min(d.base, Math.floor(firstSize * 0.9))),
        ]);
        for (const size of sizes) {
          const mass = width / goal;
          const projected =
            ((((width * size) / d.base) * wide) / d.width) * size * 1.47;
          const next = units[end];
          const orphan =
            next?.end && next.para === u.para && next.width < goal * 0.19;
          const dependent =
            !u.end && !u.question && !next?.transition && !next?.conclusion;
          let cost = Math.round(
            210 +
              260 * (mass - 0.96) ** 2 +
              95 * (projected / available - 0.64) ** 2 +
              440 * Math.max(0, projected / available - 0.93) +
              Math.min(k, 2) * 14 +
              Math.abs(firstSize - size) * 2 +
              (orphan ? 160 : 0) +
              (dependent ? 95 : 0) +
              (size < d.base ? (d.base - size) * 7 : 0),
          );
          if (next?.conclusion || next?.transition) cost -= 36;
          if (form === "poster") cost -= sparse ? 245 : 88;
          if (
            (form === "inquiry" || form === "verdict" || form === "pivot") &&
            mass < 1.4
          )
            cost -= 35;
          if (form === "strata" || form === "three") cost -= 28;
          if (form === "focus" && width <= d.width * 2.45) cost -= 18;
          if (form === "focus" && width > d.width * 2.85) cost += 75;
          if (form === "opening" && part[0].width < width * 0.1) cost += 40;
          const nextPath = paths[end];
          const myGeom = geomOf(form);
          const suffix = nextPath.length
            ? Math.min(
                ...nextPath
                  .slice(0, 8)
                  .map(
                    (e) =>
                      e.total +
                      (form === e.form && form !== "poster" ? 160 : 0) +
                      (myGeom === geomOf(e.form) && form !== "poster" ? 110 : 0),
                  ),
              )
            : 0;
          states.push({
            at,
            end,
            cuts: boundaries,
            form,
            size,
            cost,
            total: cost + suffix,
            reason: reasons[form],
          });
        }
      }
    }
    paths[at] = states.sort(priority).slice(0, 64);
  }
  return paths;
}

export function narrative(
  paragraphs: string[],
  measure: (html: string) => number,
  d: Design,
  density: Density,
  s: AchmageSettings,
  header: string,
  trial: (html: string) => boolean,
) {
  const units = paragraphs.flatMap((html, i) =>
    phrases(html, i, measure, d.width * 2.75),
  );
  if (!units.length) return;
  const paths = rank(units, d, density, !!header);
  const output: {
    html: string;
    type: TypographyPlan;
    first: number;
    last: number;
    considered: number;
    measured: number;
    rejected: string[];
    reason: string;
  }[] = [];
  let at = 0,
    previous = "",
    prevGeom: GeometryFamily | "" = "",
    prevPrevGeom: GeometryFamily | "" = "";
  while (at < units.length) {
    const rejected: string[] = [];
    const cost = (e: Edge) => {
      const g = geomOf(e.form);
      return (
        e.total +
        (previous === e.form ? 220 : 0) +
        (prevGeom === g ? 140 : 0) +
        (prevGeom === g && prevPrevGeom === g ? 260 : 0)
      );
    };
    const list = paths[at]
      .slice()
      .sort((a, b) => cost(a) - cost(b) || priority(a, b));
    let advanced = false;
    const tried = new Set<string>();
    let measured = 0;
    for (const v of list) {
      if (measured >= 8) break;
      const key = [v.form, v.end, v.size].join("/");
      if (tried.has(key)) continue;
      tried.add(key);
      const parts = [at, ...v.cuts, v.end];
      let type: TypographyPlan = {
        role: "body",
        weight: 430,
        width: d.width,
        lines: 0,
        lineHeight: 1.46,
        fontSize: v.size,
      };
      let node = "";
      if (v.form === "poster") {
        const role = focalRole(units[at].text);
        if (!role) continue;
        const raw = "<p>" + units[at].html + "</p>";
        type = focalPlans(raw, role, d, s)[0];
        node = focalMarkup(raw, type);
      } else {
        const panels = parts
          .slice(1)
          .map((to, i) => "<div>" + join(units, parts[i], to) + "</div>");
        node =
          '<article class="v4-story ' +
          v.form +
          ' prose" data-grammar="story-' +
          v.form +
          '" style="--copy:' +
          v.size +
          'px">' +
          panels.join("") +
          "</article>";
      }
      const markup = (at === 0 ? header : "") + node;
      measured++;
      if (!trial(markup)) {
        rejected.push(v.form + " " + v.size + "px · 읽기 영역 초과");
        continue;
      }
      output.push({
        html: markup,
        type,
        first: units[at].para,
        last: units[v.end - 1].para,
        considered: list.length,
        measured,
        rejected,
        reason:
          v.reason + " · " + type.fontSize + "px · " + (v.end - at) + "개 구간",
      });
      prevPrevGeom = prevGeom;
      prevGeom = geomOf(v.form);
      previous = v.form;
      at = v.end;
      advanced = true;
      break;
    }
    // Abandon before committing any part. The original source remains whole
    // for the conservative grapheme-aware paginator.
    if (!advanced) return;
  }
  return output;
}
