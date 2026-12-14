import { escape, plain } from "../v2/source";
import type { Branch } from "./semantic";
import type { CrossEvidence } from "./representation";
import type { Shape } from "./composition";

export function registers(lanes: Branch[], e: CrossEvidence) {
  const n = lanes.reduce((s, l) => s + l.children.length, 0);
  if (
    n < 7 ||
    n > 40 ||
    lanes.length < 2 ||
    lanes.length > 5 ||
    lanes.some((l) => !l.children.length)
  )
    return [];
  return [3, 4, 5].map((cols) => {
    const tracks = lanes.map((l) => Math.ceil(l.children.length / cols));
    const html =
      '<article class="atlas-board registry" data-grammar="nested" data-frame="lanes" style="grid-template-rows:' +
      tracks.map((n) => "minmax(0," + n + "fr)").join(" ") +
      '">' +
      lanes
        .map((l, i) => {
          const sum = e.subtotals?.[i]?.text;
          const rows = tracks[i],
            per = Math.max(1, Math.floor(l.children.length / rows)),
            extra = l.children.length % rows;
          const units = per * (per + 1);
          return (
            '<div class="cluster"><header>' +
            l.title +
            "<small>" +
            l.children.length +
            '개</small></header><ul style="--tracks:' +
            units +
            '">' +
            l.children
              .map((c, k) => {
                const open =
                  '<li style="grid-column:span ' +
                  (k < extra * (per + 1) ? per : per + 1) +
                  '">';
                // Keep formatted Markdown and source order. Split only plain text labels.
                const m =
                  !c.includes("<") &&
                  /^([\w-]*\d+)(\s+.+?)(\s*[·:：]\s*[\d,]+[^ ]+)\s*$/u.exec(c);
                return m
                  ? open +
                      "<b>" +
                      m[1] +
                      "</b><span>" +
                      m[2] +
                      "</span><em>" +
                      m[3] +
                      "</em></li>"
                  : open + c + "</li>";
              })
              .join("") +
            "</ul>" +
            (sum
              ? '<aside data-evidence="subtotal"><small>편성액</small>' +
                escape(sum) +
                "</aside>"
              : "") +
            "</div>"
          );
        })
        .join("") +
      "</article>";
    return {
      html,
      cols,
      prior: Math.round((110 * n) / (cols * tracks.reduce((a, b) => a + b, 0))),
    };
  });
}
const grammar = {
  chain: "strip",
  merge: "parallel",
  fork: "rail",
  decision: "checkpoint",
  dialogue: "exchange",
};
export function portfolio(
  parts: string[],
  chart: string,
  caption: string,
  pic: string,
  tbl: string,
  shape: Shape | "metric",
  e: CrossEvidence,
  label: string,
  value: string,
) {
  const account = e.budget;
  const head = parts[0],
    end = parts[parts.length - 1];
  const note = parts.slice(1, -1).join("");
  if (!note && !value) return [];
  const ratio = account
    ? parseFloat(account.paid.replaceAll(",", "")) /
      parseFloat(account.total.replaceAll(",", ""))
    : NaN;
  const bar =
    Number.isFinite(ratio) && ratio >= 0 && ratio <= 1
      ? '<i aria-hidden="true" style="--portion:' +
        (ratio * 100).toFixed(4) +
        '%"></i>'
      : "";
  const budget = account
    ? '<aside class="ledger-box" data-evidence="budget"><div><small>연간 예산</small><b>' +
      escape(account.total) +
      "</b></div>" +
      bar +
      "<div><small>" +
      escape(account.label) +
      "</small><b>" +
      escape(account.paid) +
      "</b></div><div><small>잔여액</small><b>" +
      escape(account.balance) +
      "</b></div></aside>"
    : "";
  const variants: Record<Shape | "metric", string[]> = {
    metric: ["evidence", "comparison"],
    chain: ["span", "horizon", "columns", "bands"],
    merge: ["bands", "columns", "horizon", "span"],
    fork: ["tower", "columns", "bands", "horizon"],
    decision: ["tower", "columns", "horizon", "bands"],
    dialogue: ["dialogue", "columns", "tower", "bands"],
  };
  const content =
    '<div class="brief">' +
    head +
    '</div><div class="finding">' +
    (note ||
      '<div data-evidence="actual" class="observed-stat"><small>' +
        escape(label) +
        "</small><b>" +
        escape(value) +
        "</b></div>") +
    '</div><div class="interpret">' +
    (note && value && value.length < 15
      ? '<div data-evidence="actual" class="observed-stat"><small>' +
        escape(label) +
        "</small><b>" +
        escape(value) +
        "</b></div>"
      : "") +
    end +
    "</div>" +
    chart +
    budget +
    (pic
      ? '<div class="route-box"><div class="path-label">' +
        caption +
        "</div>" +
        pic +
        "</div>"
      : "") +
    tbl;
  return variants[shape].map((frame, i) => ({
    frame,
    prior:
      [92, 30, 10, 0][i] +
      (frame === "horizon" && plain(note).length > 115 ? 35 : 0),
    html:
      '<article class="atlas-board dossier' +
      (shape === "metric" ? " metric" : "") +
      (budget ? " funded" : "") +
      '" data-grammar="' +
      (shape === "metric" ? "benchmark" : grammar[shape]) +
      '" data-shape="' +
      shape +
      '" data-frame="' +
      frame +
      '">' +
      content +
      "</article>",
  }));
}

type SourceTable = Extract<import("../v2/source").Block, { kind: "table" }>;
function numericCell(s: string) {
  const value = plain(s);
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) return;
  const n = Number(value.replaceAll(",", ""));
  return n <= Number.MAX_SAFE_INTEGER ? n : undefined;
}
function ratioBar(where: number, total: number) {
  return (
    '<i aria-hidden="true" style="--portion:' +
    ((where * 100) / total).toFixed(4) +
    '%"></i>'
  );
}
// Fields must reconcile row by row before we can draw parts of a whole.
export function balanceStrip(b: SourceTable) {
  const headers = b.head.map((h) => plain(h).replace(/\s/g, ""));
  const columns = [
    /^(?:편성액|연간예산|예산액|budget)$/i,
    /^(?:(?:상반기|누적)?집행액?|지급|paid)$/i,
    /^(?:잔여액|잔액|balance)$/i,
  ].map((rx) => headers.findIndex((s) => rx.test(s)));
  if (columns.some((i) => i < 1) || b.rows.length > 28) return;
  const data = b.rows.map((r) => columns.map((i) => numericCell(r[i] ?? "")));
  if (
    data.some(([a, p, q]) => a == null || p == null || q == null || a !== p + q)
  )
    return;
  const last = b.rows.length - 1;
  const total = b.rows.findIndex((row) =>
    /^(?:합계|소계|총계|total|sum)$/i.test(plain(row[0])),
  );
  if (
    total < 1 ||
    total > last ||
    data.slice(total + 1).some((row) => row.some((n) => n !== 0))
  )
    return;
  if (
    data[total].some(
      (n, k) => !n || n !== data.slice(0, total).reduce((v, r) => v + r[k]!, 0),
    )
  )
    return;
  const headline =
    '<div class="amounts">' +
    columns
      .map(
        (i) =>
          "<div><small>" +
          b.head[i] +
          "</small><b>" +
          b.rows[total][i] +
          "</b></div>",
      )
      .join("") +
    ratioBar(data[total][1]!, data[total][0]!) +
    "</div>";
  const field = headers.findIndex((s) =>
    /^(?:사업명|항목명|과제명|project|name)$/i.test(s),
  );
  const items = b.rows.slice(0, total);
  if (items.length > 24) return;
  const across = total > 15 ? 3 : total > 6 ? 2 : 1;
  const balance = across === 3 && total % 3 === 1;
  const strip = items
    .map((r, j) => {
      const title = field < 0 ? r[0] : r[0] + "　" + r[field];
      const [all, part] = data[j];
      return (
        '<div class="account-line" style="grid-column:span ' +
        (balance ? (j >= total - 4 ? 3 : 2) : 1) +
        '"><b>' +
        title +
        "</b><span>" +
        r[columns[1]] +
        " / " +
        r[columns[0]] +
        "</span>" +
        (all ? ratioBar(part!, all) : "") +
        "</div>"
      );
    })
    .join("");
  return {
    rule: "원표 " + plain(b.rows[total][0]) + "와 각 행의 편성·집행·잔액 검산",
    html:
      '<div data-evidence="balance" class="accounts' +
      (total > 6 ? " compact" : "") +
      '">' +
      headline +
      '<div class="account-list" style="--across:' +
      (balance ? 6 : across) +
      '">' +
      strip +
      "</div></div>",
  };
}
// One mark per source row. Never aggregate unlike units or interpolate gaps.
export function periodMap(b: SourceTable, id: string) {
  const h = b.head.map(plain),
    col = h.findIndex((s) => /^(?:월|년도?|분기|month|quarter|year)$/i.test(s));
  const dim = h.findIndex((s) =>
    /^(?:구역|지점|지역|부서|기관|구분|팀|site|region|team|group)$/i.test(s),
  );
  const val = h.findIndex((s) =>
    /^.{1,14}[(（][가-힣a-zA-Z%℃㎥/]{1,8}[)）]$/.test(s),
  );
  if (
    col < 0 ||
    dim < 0 ||
    val < 0 ||
    b.rows.length < 18 ||
    b.rows.length > 360
  )
    return;
  const keys = (i: number) => [
    ...new Set(b.rows.map((r) => plain(r[i] ?? ""))),
  ];
  const x = keys(col),
    y = keys(dim),
    numbers = b.rows.map((r) => numericCell(r[val] ?? ""));
  if (
    x.length < 2 ||
    x.length > 12 ||
    y.length > 12 ||
    y.length < 2 ||
    [...x, ...y].some((v) => !v || v.length > 12) ||
    !numbers.every((v) => v != null)
  )
    return;
  const max = Math.max(...numbers);
  if (max <= 0) return;
  const cells = x.map(() => y.map(() => [] as number[]));
  b.rows.forEach((row, k) =>
    cells[x.indexOf(plain(row[col]))][y.indexOf(plain(row[dim]))].push(k),
  );
  if (cells.some((c) => c.some((v) => !v.length || v.length > 5))) return;
  const label = h[val];
  const rows = y
    .map(
      (name, j) =>
        "<b>" +
        escape(name) +
        "</b>" +
        x
          .map(
            (month, i) =>
              "<div>" +
              cells[i][j]
                .map((k) => {
                  const v = plain(b.rows[k][val]);
                  return (
                    '<span data-vm="' +
                    k +
                    '" data-vl="' +
                    escape(
                      name +
                        " · " +
                        month +
                        " · " +
                        plain(b.rows[k][0]) +
                        " · " +
                        label +
                        " " +
                        v,
                    ) +
                    '" data-vr="' +
                    id +
                    "-" +
                    k +
                    '" data-vc="' +
                    val +
                    '" style="--tint:' +
                    Math.round((38 * numbers[k]) / max) +
                    '%">' +
                    escape(v) +
                    "</span>"
                  );
                })
                .join("") +
              "</div>",
          )
          .join(""),
    )
    .join("");
  return {
    rule:
      h[dim] +
      " × " +
      h[col] +
      " · " +
      label +
      " 원자료 " +
      numbers.length +
      "행",
    html:
      '<article class="atlas-board observation-map" data-grammar="coverage"><div class="matrix-meta"><b>' +
      escape(label) +
      "</b><span>칸 안은 원표 순서 · 0–" +
      escape(plain(b.rows[numbers.indexOf(max)][val])) +
      '</span></div><div class="sampling" data-viz="observation" style="--months:' +
      x.length +
      '"><b>' +
      escape(h[dim]) +
      "</b>" +
      x.map((v) => "<b>" + escape(v) + "</b>").join("") +
      rows +
      '</div><div class="matrix-fields">' +
      h.map((v) => "<span>" + escape(v) + "</span>").join("") +
      "</div></article>",
  };
}
