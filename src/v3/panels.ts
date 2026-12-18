import { chooseVisuals, pairedComposition, type SelectionMode, type Option } from "./selection";
import { place } from "./geography";
import { seriesNames } from "./domain";
import type { DiagramSpec } from "../v2/atlas";
import { typedChannel } from "../../studies/reading/channels";
import { authorize, gridIntent } from "../../studies/reading/rights";
import type { License } from "../../studies/reading/claim";
import {
  analyzeTable,
  chartNames,
  summaryRow,
  roles,
  profile,
  type ChartKind,
  type DataProfile,
} from "./profile";
import { paintChart } from "./visual";
import { type FigureBook } from "../v2/edits";
import { chart, type ChartSource } from "../v2/figures";
import { plain, escape } from "../v2/source";
import type { Block } from "../v2/source";
import type { Density } from "./semantic";

type Table = Extract<Block, { kind: "table" }>;

export function comparisonFigure(
  spec: DiagramSpec,
  id: string,
  metric = "비교",
  marks?: readonly import("../../studies/reading/marks").MeasuredPoint[] | null,
  source?: ChartSource,
) {
  if (spec.family !== "bar" || !spec.values) return "";
  if (!spec.values.length)
    return (
      '<figure class="relation-figure v4-values">' +
      spec.labels
        .map((t) => "<div><strong>" + escape(t) + "</strong></div>")
        .join("") +
      "</figure>"
    );
  if (spec.values.length !== spec.labels.length) return "";
  const raw = spec.values;
  const rows = spec.labels.map((s, i) => [s, raw[i]]);
  const graph = summaryRow(rows)
    ? ""
    : chart(
        ["항목", metric],
        rows.map((r) => r.map(escape)),
        id, undefined, spec.domain, marks, source,
      );
  if (graph) return graph;
  // Identical dimensions are required by the detector. For unsupported
  // measures use a labelled pair, without inventing a numeric scale.
  return (
    '<figure class="relation-figure v4-values"><figcaption>' + escape(metric) + '</figcaption>' +
    spec.labels
      .map(
        (s, i) =>
          "<div><span>" +
          escape(s) +
          "</span><strong>" +
          escape(raw[i]) +
          "</strong></div>",
      )
      .join("") +
    "</figure>"
  );
}

function readable(p: DataProfile, k: ChartKind) {
  const n = p.rows.length,
    groups = (i: number | undefined) =>
      i == null ? 1 : new Set(p.rows.map((r) => r[i])).size,
    c = p.cols;
  if (["scatter", "histogram"].includes(k)) return n <= 1500;
  if (
    [
      "line",
      "stream",
      "area",
      "horizon",
      "calendar",
      "sparkline",
      "sparkTable",
      "bump",
      "candlestick",
      "cohort",
      "skyline",
    ].includes(k)
  )
    return (
      n <= 450 &&
      groups(c.label ?? c.group) <= 14 &&
      (p.observations?.times.length ?? groups(c.time)) <= (k === "calendar" ? 370 : 80)
    );
  if (["box", "ridgeline", "beeswarm"].includes(k))
    return n <= 800 && groups(c.group ?? c.label) <= 12;
  if (k === "barRace") return groups(c.label ?? c.group) <= 14 && n <= 300;
  if (["heatmap", "marimekko"].includes(k))
    return groups(c.label) <= 13 && groups(c.group) <= 12;
  if (["network", "chord", "sankey"].includes(k))
    return groups(c.from) + groups(c.to) <= 20 && n <= 64;
  if (k === "tileMap") return n <= 48;
  if (k === "choropleth") return n <= 180;
  if (k === "bubble" || k === "symbolMap" || k === "parallel") return n <= 140;
  if (k === "radar") return groups(c.axis) <= 12 && n <= 48;
  if (
    k === "pie" ||
    k === "donut" ||
    k === "waffle" ||
    k === "segmented" ||
    k === "sunburst"
  )
    return n <= 8;
  if (k === "tree" || k === "treemap") return n <= 14;
  return n <= 14;
}
function pairedColumns(p:DataProfile,claims:License[]){
  const {cols:c,rows}=p;
  const name=c.label??c.group;
  if(name==null||claims.length!==2||claims[0].sourceOccurrenceId===claims[1].sourceOccurrenceId)return false;
  return [c.before,c.value].every(column=>column!=null&&claims.some(proof=>
    proof.ok&&proof.scope==="body"&&!proof.conditions?.some(Boolean)&&
    proof.coordinates?.length===rows.length&&proof.marks?.length===rows.length&&proof.labels.length===rows.length&&
    proof.coordinates.every((cell,i)=>cell.row===i+1&&cell.column===column&&proof.labels[i]===rows[i][name]&&
      proof.marks![i].n===p.numbers[column][i]&&proof.marks![i].unit===p.unit[column])));
}

export async function prepareCharts(
  b: Table,
  id: string,
  book: FigureBook,
  context: string,
  page: number,
  density: Density,
  legacy = false,
  mode: SelectionMode = "baseline",
  question?:string,
) {
  const head = b.head.map(plain),
    rawRows = b.rows.map((r) => r.map(plain));
  // Detect aggregate/summary rows (e.g. "합계", "평균", "Total"). In combined mode,
  // exclude the summary row from chart plotting so peer data rows still produce
  // an accurate lossless chart beside the full original table!
  const rawSummary = !legacy ? summaryRow(rawRows) : undefined;
  const rows =
    rawSummary && mode === "combined" && rawRows.length >= 3
      ? rawRows.filter((_, idx) => idx !== rawSummary.row)
      : rawRows;
  const chartB =
    rows !== rawRows
      ? { ...b, rows: b.rows.filter((_, idx) => idx !== rawSummary!.row) }
      : b;
  const json = JSON.stringify({ kind: b.kind, head: b.head, rows: b.rows });
  const licensed = legacy ? undefined : b.tableProtected ? [] :
    b.verifiedSeries ?? (b.tablePolicy ? [] : undefined);
  const analysis = legacy ? undefined : analyzeTable(head, rows, undefined, place, b.tablePolicy);
  const initial = analysis?.current;
  const originalBar = chart(chartB.head, chartB.rows, id);
  if (
    !licensed?.length &&
    !initial &&
    analysis?.originalColumn == null &&
    !originalBar &&
    (!head.length ||
      !rows.length ||
      rows.length > 500 ||
      !rows.some((r) => r.some((s) => /\d/.test(s))))
  )
    return;
  if (legacy && !originalBar) return;
  const label =
    initial?.cols.label ??
    initial?.cols.region ??
    initial?.cols.group ??
    initial?.cols.time ??
    0;
  // A duration used to be parsed as a date. A prior save may therefore
  // contain the first column as a fallback instead of the current label.
  const duration = initial?.sourceRoles.some((role, i) => role === "time" && initial.types[i] === "metric");
  const originalColumn = (duration ? analyzeTable(head, rows, undefined, place) : analysis)?.originalColumn ?? 0;
  const entry = await book.add(
    { family: "bar", labels: rows.map((r) => r[originalColumn]), assertion: b.tableAssertion },
    context,
    json,
    page,
  );
  const patch = book.options(entry.key);
  const p = patch.channels
    ? profile(head, rows, patch.channels, place, b.tablePolicy)
    : initial;
  let chartLabels = entry.current.labels;
  if (p && (patch.channels || label !== originalColumn)) {
    // Rebind unedited names to the chosen channel. Explicit row edits take
    // precedence, including when the user changes both in the same action.
    const c = p.cols;
    const column = c.label ?? c.region ?? c.group ?? c.time ?? 0;
    const edited = patch.labels;
    chartLabels = rows.map((row, i) =>
      edited?.length === rows.length && edited[i] !== entry.original.labels[i]
        ? edited[i]
        : row[column],
    );
    // Until the user selects channels, keep the editor's stored defaults
    // stable across saves. A newly available chart uses its own source names.
    if (patch.channels) entry.current.labels = chartLabels;
  }
  const valid = p?.candidates.filter((c) => readable(p, c.kind)) ?? [];
  if (!legacy)
    entry.visual = {
      head,
      rows,
      patch,
      names: chartNames,
      options: valid.map((x) => x.kind),
      roleNames: roles,
      sourceMeasurement: b.tablePolicy,
      defaults: p?.types ?? head.map(() => "ignore"),
    };
  const links = patch.links?.length
    ? ' data-vlinks="' + escape(JSON.stringify(patch.links)) + '"'
    : "";
  const tag = ' data-figure="' + entry.key + '"' + links;
  const candidates: string[] = [],
    why: string[] = [],
    tasks = new Set<string>();
  let board: { primary: "bullet"; candidates: string[]; why: string[] } | undefined;
  const count = density === "dense" ? 3 : density === "sparse" ? 1 : 2;
  const standard = () =>
    chart(chartB.head, chartB.rows, id, chartLabels).replace(
      "<figure ",
      "<figure" + tag + " ",
    );
  // This gate covers ranked charts and the original two-column fallback.
  // Keep the editor's choices, unmodified table and persisted chart overrides.
  // Mapping a display label does not erase the original identifier column.
  // Some ledgers mark subtotals in the key, others in the dimension name.
  const summary =
    !legacy && (summaryRow(rows) ?? (label ? summaryRow(rows, label) : undefined));
  if (summary && !entry.hidden && !patch.kind && !patch.channels)
    why.push("집계와 개별 관측을 분리해 원표 유지");
  const sourceMode=gridIntent(licensed,patch,count);
  const pairDecision=mode==="combined"&&p&&licensed?.length===2&&!entry.hidden&&!summary&&!b.tableProtected&&
    !Object.keys(patch).length&&pairedColumns(p,licensed)&&typedChannel(p,"dumbbell",chartLabels)
    ?chooseVisuals(p,valid,question??plain(context),mode):undefined;
  const pairedClaims=pairDecision?.ordered[0]?.pair?licensed:undefined;
  const intent=pairedClaims?"native":sourceMode;
  const specialist = intent === "source" && !licensed?.length && !b.tableProtected;
  const selection = !legacy && mode !== "baseline" && p && !b.tableProtected && !entry.hidden &&
    !summary && !Object.keys(patch).length && (intent==="native" || specialist)
    ? pairedClaims?pairDecision:chooseVisuals(p,valid,question??plain(context),mode) : undefined;
  const ordered: Option[] = pairedClaims?selection!.ordered.slice(0,1):selection?.ordered ?? valid;
  const rejected = (option:Option, reason:string) => {
    if(selection)selection.rejected.push({kind:option.kind,reason,instead:[]});
  };
  const alternates: {html:string;reason:string}[] = [];
  const certified: License[] = [];
  if (!entry.hidden && !summary && licensed && intent === "verified") {
    // Commit the complete set or none of it. Every panel shares one editor
    // but keeps its own source cells, units and visible measurement proof.
    for (const [index, base] of licensed.entries()) {
      const proof = authorize(base, patch.labels, entry.original.labels);
      if (!proof?.coordinates || proof.coordinates.length !== proof.values.length ||
          proof.coordinates.some(({ row, column }) =>
            !Number.isInteger(row) || row < 1 || row > rows.length ||
            !Number.isInteger(column) || column < 0 || column >= head.length)) break;
      const html = comparisonFigure(
        { family: "bar", labels: proof.labels, values: proof.values },
        id + "-series-" + index, proof.metric, proof.marks ?? null,
        { owner: id, coordinates: proof.coordinates, focus: patch.focus },
      );
      if (!html) break;
      const visible = proof.corner ? html.replace("</figcaption>", () =>
        '</figcaption><span data-grid-context>' + escape(proof.corner!) + '</span>') : html;
      const seriesTag = ' data-grid-owner="' + escape(id) + '" data-grid-series="' + index + '"';
      candidates.push(visible.replace("<figure ", () => "<figure" + tag + seriesTag + " "));
      certified.push(proof);
    }
    if (certified.length === licensed.length) why.push("원표의 행·열 좌표와 단위 대조");
    else {
      certified.length = 0;
      candidates.length = 0;
    }
  }
  if ((intent === "native" || specialist) && !entry.hidden && (!summary || patch.kind || patch.channels)) {
    if (
      !legacy &&
      p &&
      (!p.observations || seriesNames(p.observations, chartLabels)) &&
      (!patch.kind || valid.some((z) => z.kind === patch.kind))
    ) {
      let primaryTask: string | undefined;
      for (const option of ordered.slice(0, 64)) {
        const alternate = !!selection && primaryTask===option.task && !board && alternates.length<2;
        if (!alternate && (board?.candidates ?? candidates).length>=count) continue;
        if (
          (patch.kind && option.kind !== patch.kind) ||
          (tasks.has(option.task) && !alternate) ||
          (specialist && !typedChannel(p, option.kind, chartLabels, board?.primary) &&
            !(selection?.question==="direction" && (mode==="rules"||mode==="combined") &&
              option.kind==="slope" && p.cols.before!=null && p.cols.value!=null &&
              p.unit[p.cols.before]===p.unit[p.cols.value] && rows.length<=6 &&
              typedChannel(p,"dumbbell",chartLabels)))
        ) { rejected(option,"channel-or-owner"); continue; }
        if (!alternate && !patch.kind && candidates.length && option.score < 86) { rejected(option,"secondary-evidence"); continue; }
        const simple =
          option.kind === "bar" &&
          originalBar &&
          !patch.kind &&
          patch.focus == null &&
          !patch.channels;
        let html = simple
          ? standard()
          : paintChart(p, option.kind, id, patch, chartLabels, specialist, board?.primary, option.facets, selection?.focus, option.pair).replace(
              "<figure ",
              "<figure" + tag + " ",
            );
        if (!html || /(?:NaN|Infinity)(?:[, "])/.test(html) || html.length > 1700000) { rejected(option,"encoding-failed"); continue; }
        const reason = chartNames[option.kind] + " · " + option.reason;
        if (selection) {
          html = html.replace("<figure ", '<figure data-selection="'+mode+'" data-channel="'+option.kind+'" ');
          if (alternate) {
            alternates.push({html,reason});
            continue;
          }
          if(option.pair&&!primaryTask){
            const check=pairedComposition();
            selection.recipeCheck=check;
            if(check.status==="complete")selection.recipe=check.id;
          }
          primaryTask ??= option.task;
          if (option.facets) {
            const line = paintChart(p, option.kind, id, patch, chartLabels, specialist, board?.primary);
            if (line && line.length<=1700000 && !/(?:NaN|Infinity)(?:[, "])/.test(line))
              alternates.push({html:line.replace("<figure ", "<figure"+tag+' data-selection="'+mode+'" data-channel="line" '),reason:"공통 시간축 · 선형 대안"});
          }
        }
        const views = board ?? { candidates, why };
        views.candidates.push(html);
        views.why.push(reason);
        tasks.add(option.task);
        if (views.candidates.length === count && (!selection || board)) break;
        // The measured board takes a prefix alongside the original table.
        // Keep its extra views out of every standalone and split-page path.
        if (p.observations && !patch.kind && !patch.channels &&
            candidates.length === 1 && count>1 && option.kind === "bullet")
          board = { primary: option.kind, candidates: [...candidates], why: [...why] };
      }
    }
    if (!pairedClaims && !specialist && !candidates.length && originalBar && !patch.kind && !patch.channels && (!selection || ordered.some(o=>o.kind==="bar"))) {
      candidates.push(standard());
      why.push("2열 수치 표 · 원표와 막대");
    }
  }
  if (licensed && !candidates.length && !entry.hidden && !summary && !Object.keys(patch).length)
    why.push("원표에 조건과 값을 함께 보존");
  if (selection?.rejected.length) why.push("제외 · " + selection.rejected.map(x=>x.kind+" ("+x.reason+")").join(", "));
  const witness = p && candidates.length && selection
    ? {id,profile:p,pair:selection.ordered[0]?.pair,facts:selection.facts} : undefined;
  return { selection, witness, pairedClaims, alternates, certified, entry, tag, candidates, why, board, summary, considered: p?.candidates.length ?? 0 };
}
export function panelHtml(charts: string[]) {
  return charts.length === 1
    ? charts[0]
    : '<div class="viz-grid" data-count="' +
        charts.length +
        '">' +
        charts.join("") +
        "</div>";
}
export const atlasCss = `
.sheet .viz{padding:14px 20px 12px;min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:center;border-radius:18px;background:color-mix(in srgb,var(--card) 89%,transparent);border:1px solid var(--border)}
.sheet .viz figcaption{font-size:max(16px,.92em);margin:0;font-weight:680;line-height:1.2}
.sheet .viz svg{width:100%;height:auto;max-height:670px;min-height:0;display:block;overflow:visible;letter-spacing:0}
.sheet .viz-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;min-width:0;align-items:stretch}
.sheet .viz-grid[data-count="3"]{grid-template-columns:minmax(0,1.23fr) minmax(0,1fr)}
.sheet .viz-grid[data-count="3"]>.viz:first-child{grid-row:span 2}
.sheet .viz-grid[data-count="3"] svg{max-height:304px}
.sheet .viz-grid[data-count="3"]>.viz:first-child svg{max-height:624px}
.sheet .area:has(>.atlas-board){left:36px;top:64px;width:1848px;height:960px!important;gap:15px;justify-content:flex-start}
.sheet:has(.atlas-board) .running{top:12px;left:36px;right:36px}
.sheet:has(.atlas-board) .folio{bottom:11px;right:36px}
.sheet .area:has(.atlas-board)>.headline{font-size:1.63em;line-height:1.12;padding-bottom:11px}
.sheet .area:has(.atlas-board)>.headline:before{display:none}
.sheet .atlas-board{display:grid;grid-template-columns:var(--cols,1fr 1.2fr);gap:15px;flex:1 1 auto;min-height:0;align-items:stretch}
.sheet .atlas-board>*{min-width:0;min-height:0;align-self:stretch}
.sheet .atlas-board .viz{padding:9px 14px 6px;flex-basis:0}
.sheet .atlas-board .viz[data-viz="ztd:slope"] text[font-size="16"]{font-size:18px}
.sheet .atlas-board .viz figcaption{font-size:max(16px,.78em)}
.sheet .atlas-board .viz svg{flex:1 1 0;height:0;max-height:none}
.sheet .atlas-board .diagram{flex:1 1 0;min-height:0}
.sheet .atlas-stack:has(.diagram)>.diagram{height:0!important}
.sheet .atlas-board .diagram{height:100%!important}
.sheet .atlas-stack{display:flex;flex-direction:column;justify-content:center;gap:12px}
.sheet .atlas-stack:has(>.viz)>.viz{flex:1}
.sheet .atlas-cards{display:grid;grid-template-columns:repeat(var(--ac,2),minmax(0,1fr));gap:10px}
.sheet .atlas-cards .item{padding:.48em .64em;background:var(--card);border-top:4px solid var(--accent);border-radius:10px;line-height:1.28;font-size:.93em;min-height:0}
.sheet .atlas-stack>.atlas-cards{flex:1 1 auto;grid-auto-rows:minmax(min-content,1fr)}
.sheet .atlas-cards .item:before{display:none}
.sheet .atlas-cards .item{gap:.3em}
.sheet .atlas-cards .item strong{font-size:1.14em}
.sheet .atlas-board .diagram>svg{background-color:transparent!important}
.sheet .atlas-report{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto}
.sheet .atlas-report .report-copy{display:grid;gap:12px;grid-template-rows:auto minmax(min-content,1fr) auto}
.sheet .atlas-report .report-copy>div{display:flex;align-items:center;padding:.52em .8em;line-height:1.4;border-radius:15px;border:1px solid var(--border);background:var(--card)}
.sheet .atlas-report .report-copy>div:first-child{color:var(--paper);background:var(--key);font-weight:690;font-size:1.09em}
.sheet .atlas-report .report-copy>div:last-child{border-left:8px solid var(--accent)}
.sheet .atlas-report .source-band{grid-column:1/-1}
.sheet .atlas-report .report-figure{display:flex;flex-direction:column;gap:10px;min-height:0}
.sheet .atlas-report .report-figure .viz{flex:1 1 39%;min-height:188px}
.sheet .atlas-report .report-figure .diagram{flex:1 1 51%;min-height:170px;height:0!important}
.sheet .atlas-report .report-figure>.path-label{font-size:.94em;font-weight:680;line-height:1.3;text-align:center;align-self:center;color:var(--key)}
.sheet .atlas-report[data-shape="chain"]{grid-template-columns:1fr 1fr;grid-template-rows:auto minmax(0,1fr) auto}
.sheet .atlas-report[data-shape="chain"] .report-copy{grid-template-columns:1fr 1.34fr 1fr;grid-template-rows:auto;grid-column:1/-1}
.sheet .atlas-report[data-shape="chain"] .report-figure{display:grid;grid-template-columns:1fr .46fr 1.07fr;grid-column:1/-1;align-items:center}
.sheet .atlas-report[data-shape="chain"] .report-figure .diagram,.sheet .atlas-report[data-shape="chain"] .report-figure .viz{height:100%!important}
.sheet .atlas-report[data-shape="merge"]{grid-template-columns:1fr 1fr;grid-template-rows:minmax(0,1fr) auto}
.sheet .atlas-report[data-shape="merge"] .report-copy{grid-column:1;grid-row:1/3}
.sheet .atlas-report[data-shape="merge"] .source-band{grid-column:2;grid-row:2}
.sheet .atlas-report[data-shape="merge"] .report-figure{flex-direction:column-reverse}
.sheet .atlas-report[data-shape="decision"]{grid-template-columns:1.2fr 1fr}
.sheet .atlas-report[data-shape="decision"] .report-copy{grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr}
.sheet .atlas-report[data-shape="decision"] .report-copy>div:first-child{grid-column:1/-1}
.sheet .atlas-report[data-shape="decision"] .report-figure .diagram{flex-basis:65%}
.sheet .atlas-report[data-passages="2"] .report-copy{grid-template-columns:1fr;grid-template-rows:1fr 1fr}
.sheet .atlas-report[data-passages="2"][data-shape="chain"] .report-copy{grid-template-columns:1fr 1fr;grid-template-rows:auto}
.sheet .atlas-report[data-passages="4"] .report-copy{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}
.sheet .atlas-report[data-passages="4"] .report-copy>div:first-child{grid-column:auto}
.sheet .atlas-report[data-passages="4"][data-shape="chain"] .report-copy{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:auto}
#stage.reading .sheet .atlas-report :is(.report-figure,.report-copy){display:flex;flex-direction:column}
#stage.reading .sheet .atlas-report .report-figure .diagram{height:380px!important;flex:auto}
.sheet .atlas-board :is(td,th){padding:.29em .45em;line-height:1.26}
.sheet .atlas-board table{font-size:.88em}
.sheet .atlas-board.full-register [data-quantity]{text-align:right}
.sheet .atlas-board.full-register{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:20px;font-variant-numeric:tabular-nums}
.sheet .full-register .atlas-stack+ .atlas-stack{display:grid;grid-template-columns:repeat(var(--series-count),minmax(0,1fr));gap:20px}
.sheet .atlas-board.full-register table{font-size:clamp(16px,calc(1em * var(--register-scale)),43px)}
.sheet .atlas-board.full-register :is(td,th){padding:.55em .78em;line-height:1.2}
.sheet .full-register .atlas-stack>.chart{display:flex;flex-direction:column;min-width:0;gap:.28em;justify-content:center;padding:.74em 1em;background:var(--card);border-block-start:5px solid var(--accent);font-size:clamp(16px,calc(1em * var(--register-scale)),39px);line-height:1.23}
.sheet .full-register .chart figcaption{font-size:1.24em;line-height:1.13;letter-spacing:-.02em;margin:0}
.sheet .full-register .chart [data-grid-context]{font-size:max(16px,.72em);line-height:1.24;color:var(--ink)}
.sheet .area .full-register .chart .bar+.bar{border-block-start:1px solid var(--border)}
.sheet .area .full-register .chart .bar{flex:1 0 auto;font-size:1em;padding:.36em 0;gap:.58em;grid-template-columns:minmax(0,1.16fr) minmax(0,2.7fr) minmax(0,1fr);align-items:center}
.sheet .area .full-register .chart .bar strong{font-size:1.1em;font-weight:740}
.sheet .area .full-register .chart .bar .track{height:.61em}
.sheet .area>.viz-grid.complete-grid[data-count="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
@media screen and (max-width:1024px){
#stage.reading .sheet .area:has(>.full-register){height:auto!important}
#stage.reading .sheet :is(.full-register,.complete-grid){display:flex;flex-direction:column}
#stage.reading .sheet .full-register .atlas-stack+ .atlas-stack{display:flex;flex-direction:column}
#stage.reading .sheet .full-register .atlas-stack>.chart,#stage.reading .sheet .full-register table{font-size:1em}
#stage.reading .sheet .full-register .chart .bar{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) minmax(0,1fr);overflow-wrap:anywhere}
}

.sheet.hallym :is(.viz,.atlas-cards .item){border-radius:3px}
.sheet.spectrum .viz{border-radius:28px 8px 28px 8px}
.sheet.bloom .viz{border-radius:35px}
#stage.reading .sheet .area:has(.atlas-board:not(.full-register)){position:relative;inset:auto;width:100%;height:auto!important}
#stage.reading .sheet :is(.viz-grid:not(.complete-grid),.atlas-board:not(.full-register),.atlas-cards){display:flex;flex-direction:column}
#stage.reading .sheet .viz svg,#picture .viz svg{height:auto;min-width:590px;max-height:none}
#stage.reading .sheet .viz{overflow:auto}
#picture .viz{width:100%;height:100%;padding:1em}
#picture .viz svg{flex:1;min-height:0}
.sheet .atlas-board:is(.fiscal,.observation-map){display:flex;flex-direction:column;gap:12px;flex:1}
.sheet .area:has(.fiscal,.observation-map){gap:12px}
.sheet .area:has(.fiscal,.observation-map)>p{line-height:1.26}
.sheet .accounts{display:grid;grid-template-columns:.8fr 1.25fr;gap:16px;flex:1;min-height:0}
.sheet .accounts .amounts{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;align-content:center;background:var(--key);color:var(--paper);padding:.5em 1em;border-radius:14px;line-height:1.12}
.sheet .amounts div{display:flex;flex-direction:column;gap:.15em}
.sheet .amounts div:first-child{grid-column:1/-1}
.sheet .amounts div:first-child b{font-size:1.45em}
.sheet .amounts small{font-size:max(16px,.77em)}
.sheet .accounts i{display:block;border-radius:8px;background:linear-gradient(90deg,var(--key) var(--portion),var(--border) var(--portion));height:8px;grid-column:1/-1}
.sheet .amounts i{grid-row:2;background:linear-gradient(90deg,var(--paper) var(--portion),color-mix(in srgb,var(--paper) 28%,transparent) var(--portion));margin:.15em 0}
.sheet .account-list{display:grid;grid-template-columns:repeat(var(--across),minmax(0,1fr));gap:8px;min-height:0}
.sheet .account-line{display:grid;grid-template-columns:1fr auto;align-items:center;align-content:center;gap:5px 12px;padding:.32em .7em;line-height:1.15;background:var(--card);border-radius:10px;font-size:max(17px,.9em)}
.sheet .account-line span{font-size:max(16px,.9em);color:var(--key);font-variant-numeric:tabular-nums}
.sheet .fiscal table{box-shadow:none!important}
.sheet .accounts.compact{grid-template-columns:1fr;grid-template-rows:auto 1fr}
.sheet .compact .amounts{grid-template-columns:repeat(3,1fr);gap:8px}
.sheet .compact .amounts>div{display:flex;flex-direction:row;align-items:baseline;justify-content:space-between;grid-column:auto;padding:0 .45em}
.sheet .compact .amounts>div:first-child b{font-size:1.06em}
.sheet .compact .account-line{font-size:max(17px,.8em)}
.sheet .compact .account-line i{height:5px}
.sheet .observation-map .matrix-meta,.sheet .matrix-fields{display:flex;align-items:center;gap:10px;justify-content:space-between}
.sheet .matrix-meta b{font-size:1.12em;color:var(--key)}
.sheet .matrix-meta span,.sheet .matrix-fields{font-size:max(17px,.81em)}
.sheet .matrix-fields span{padding:.28em .5em;background:var(--card);flex:1;text-align:center;font-weight:620}
.sheet .sampling{display:grid;flex:1;min-height:0;grid-template-columns:1fr repeat(var(--months),minmax(0,1.75fr));gap:5px;grid-auto-rows:minmax(min-content,1fr);font-size:max(18px,.84em);font-variant-numeric:tabular-nums}
.sheet .sampling b,.sheet .sampling span{display:flex;align-items:center;justify-content:center;border-radius:5px;line-height:1.12}
.sheet .sampling b{color:var(--paper);background:var(--key)}
.sheet .sampling div{display:flex;gap:2px}
.sheet .sampling span{flex:1;min-width:0;background:color-mix(in srgb,var(--key) var(--tint),var(--card));font-weight:620}
.sheet .sampling span[data-vstate]{outline:3px solid var(--accent)}
#stage.reading .sheet :is(.accounts,.account-list,.amounts,.matrix-fields,.matrix-meta){display:flex;flex-direction:column}
#stage.reading .sheet .observation-map{overflow:auto}
#stage.reading .sheet .sampling{min-width:1100px;min-height:520px}
.sheet .accounts:not(.compact) .amounts{gap:22px;font-size:1.21em;line-height:1.25}
.sheet .accounts:not(.compact) .amounts div:first-child b{font-size:1.54em}
.sheet .accounts:not(.compact) .account-line{font-size:1.09em;gap:14px}
.sheet .accounts:not(.compact) i{height:16px}
.sheet .dossier .observed-stat{display:flex;gap:.45em;align-items:baseline;margin-bottom:.29em;line-height:1.04;color:var(--key)}
.sheet .observed-stat b{font-size:1.38em;font-weight:780;letter-spacing:-.03em}
.sheet .observed-stat small{font-size:max(16px,.76em)}
.sheet .dossier.metric[data-frame="evidence"]{grid-template-areas:"a a" "b g" "c g" "t t";grid-template-columns:1.14fr 1fr;grid-template-rows:auto minmax(0,1fr) minmax(0,1fr) auto}
.sheet .dossier.metric[data-frame="comparison"]{grid-template-areas:"a b" "c g" "t t";grid-template-rows:minmax(0,1fr) minmax(0,1fr) auto}
.sheet .dossier.metric.funded[data-frame="evidence"]{grid-template-areas:"a a" "b g" "c l" "t t"}
.sheet .dossier.metric.funded[data-frame="comparison"]{grid-template-areas:"a b" "c g" "c l" "t t";grid-template-rows:minmax(0,1fr) minmax(0,1fr) auto auto}
.sheet .dossier.metric .observed-stat{font-size:1.1em}
.sheet .dossier .finding>.observed-stat{justify-content:center;color:var(--key);line-height:1.2}
.sheet .dossier .finding>.observed-stat b{font-size:1.52em}
.sheet .registry{grid-template-columns:minmax(0,1fr);gap:14px}
.sheet .registry .cluster{display:grid;grid-template-columns:16% minmax(0,1fr);gap:12px;padding:0;border:none;background:none}
.sheet .registry .cluster:has(aside){grid-template-columns:15% minmax(0,1fr) 12%}
.sheet .registry .cluster header,.sheet .registry aside{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:.25em;padding:.5em .72em;border:none;color:var(--paper);background:var(--key);border-radius:14px;font-weight:750;line-height:1.25;word-break:keep-all}
.sheet .registry .cluster:nth-child(even) header{background:color-mix(in srgb,var(--key) 72%,var(--ink))}
.sheet .registry aside{background:var(--card);color:var(--key);font-size:max(19px,.93em);border-right:.26em solid var(--accent);font-variant-numeric:tabular-nums}
.sheet .registry small{opacity:.88;font-size:max(17px,.72em);font-weight:560}
.sheet .registry .cluster ul{display:grid;gap:8px;list-style:none;grid-template-columns:repeat(var(--tracks),minmax(0,1fr));grid-auto-rows:1fr;padding:0;min-height:0;font-size:max(18px,.92em);line-height:1.24}
.sheet .registry li{display:flex;align-items:center;flex-wrap:wrap;align-content:center;gap:3px .4em;padding:.28em .58em;background:var(--card);border-radius:10px;border:1px solid var(--border);font-weight:610;word-break:keep-all}
.sheet .registry li b{color:var(--key);font-size:.88em;font-weight:800}
.sheet .registry li em{font-style:normal;font-size:max(16px,.86em);font-weight:530;color:var(--muted);font-variant-numeric:tabular-nums}
.sheet .dossier{gap:12px;line-height:1.36;grid-template-columns:1.13fr 1fr;grid-template-rows:auto minmax(0,1fr) minmax(0,1fr) auto;grid-template-areas:"a a" "b f" "c g" "t t"}
.sheet .dossier[data-frame="columns"]{grid-template-areas:"a f" "b f" "b g" "c g" "t t";grid-template-rows:auto minmax(0,1fr) minmax(0,1fr) auto auto}
.sheet .dossier[data-frame="bands"]{grid-template-areas:"a f" "b f" "b g" "c g" "t t";grid-template-columns:1fr 1.3fr;grid-template-rows:auto minmax(0,1.1fr) minmax(0,1fr) auto auto}
.sheet .dossier[data-frame="span"]{grid-template-areas:"a b" "c g" "f f" "t t";grid-template-rows:auto minmax(0,1fr) minmax(0,1fr) auto}
.sheet .dossier[data-frame="tower"]{grid-template-areas:"a a f" "b c f" "g g f" "t t t";grid-template-columns:1.18fr .92fr 1fr;grid-template-rows:auto minmax(0,1.5fr) minmax(0,1fr) auto}
.sheet .dossier.funded{grid-template-areas:"a a" "b f" "c f" "g l" "t t";grid-template-rows:auto minmax(0,1.2fr) auto minmax(0,1fr) auto}
.sheet .dossier.funded[data-frame="columns"]{grid-template-areas:"a f" "b f" "b l" "c g" "t t";grid-template-columns:1.13fr 1fr;grid-template-rows:auto minmax(0,1fr) auto minmax(0,1.05fr) auto}
.sheet .dossier.funded[data-frame="bands"]{grid-template-areas:"a f" "b f" "b l" "c g" "t t";grid-template-columns:1fr 1.3fr;grid-template-rows:auto minmax(0,1fr) auto minmax(0,1.18fr) auto}
.sheet .dossier.funded[data-frame="span"]{grid-template-areas:"a a" "b f" "b l" "c g" "t t";grid-template-columns:1.13fr 1fr;grid-template-rows:auto minmax(0,1fr) auto minmax(0,1fr) auto}
.sheet .dossier.funded[data-frame="tower"]{grid-template-areas:"a a f" "b c f" "g l f" "t t t";grid-template-columns:1.18fr 1.06fr .93fr;grid-template-rows:auto minmax(0,1.28fr) minmax(0,1fr) auto}
.sheet .dossier :is(.brief,.finding,.interpret,.route-box,.ledger-box){display:flex;flex-direction:column;justify-content:center;padding:.55em .86em;background:var(--card);border-radius:15px;word-break:keep-all;overflow-wrap:anywhere}
.sheet .dossier[data-frame="dialogue"]{grid-template-areas:"a a" "f b" "f c" "g g" "t t";grid-template-rows:auto minmax(0,1fr) auto minmax(0,1fr) auto}
.sheet .dossier.funded[data-frame="dialogue"]{grid-template-areas:"a a" "f b" "f c" "g l" "t t";grid-template-columns:1.13fr 1fr;grid-template-rows:auto minmax(0,1fr) auto minmax(0,1fr) auto}
.sheet .dossier .brief{grid-area:a;background:var(--key);color:var(--paper);font-size:1.11em;font-weight:710;line-height:1.32;letter-spacing:-.025em}
.sheet .dossier .brief :is(a,strong){color:inherit}
.sheet .dossier .finding{grid-area:b;font-size:1.07em;border-top:5px solid var(--key);gap:.35em}
.sheet .dossier .interpret{grid-area:c;border-left:8px solid var(--accent);font-size:1.02em;font-weight:570;background:color-mix(in srgb,var(--card) 88%,var(--accent))}
.sheet .dossier .interpret strong{font-size:1.16em;color:var(--key)}
.sheet .dossier .viz{grid-area:g;box-shadow:none!important}
.sheet .dossier .route-box{grid-area:f;align-items:stretch;padding:.33em .6em;gap:4px}
.sheet .dossier .path-label{text-align:center;font-size:max(16px,.9em);line-height:1.2;font-weight:720;color:var(--key)}
.sheet .dossier .diagram{height:0!important;min-height:0;flex:1 1 0;background:none;border:0;padding:0;min-width:0}
.sheet .dossier .source-band{grid-area:t;font-size:max(16px,.85em);box-shadow:none!important}
.sheet .dossier .ledger-box{grid-area:l;display:grid;grid-template-columns:repeat(3,1fr);align-content:center;align-items:center;gap:.38em .5em;font-variant-numeric:tabular-nums;padding:.44em .65em;background:color-mix(in srgb,var(--key) 9%,var(--card))}
.sheet .ledger-box div{display:flex;flex-direction:column;gap:.12em;line-height:1.16}
.sheet .ledger-box small{font-size:max(17px,.78em);font-weight:550;color:var(--muted)}
.sheet .ledger-box b{font-size:max(20px,1.12em);letter-spacing:-.03em}
.sheet .ledger-box div:nth-of-type(2) b{color:var(--key)}
.sheet .ledger-box i{grid-column:1/-1;grid-row:2;display:block;height:.56em;border-radius:1em;background:linear-gradient(90deg,var(--key) var(--portion),var(--border) var(--portion))}
.sheet.hallym :is(.dossier,.registry) :is(.brief,.finding,.interpret,.route-box,.ledger-box,li,header,aside){border-radius:3px}
.sheet.spectrum .dossier :is(.brief,.interpret){border-radius:28px 8px}
.sheet.bloom .dossier :is(.brief,.finding,.interpret,.route-box){border-radius:30px}
#stage.reading .sheet .registry :is(.cluster,ul),#stage.reading .sheet .dossier .ledger-box{display:flex;flex-direction:column;align-items:stretch}
#stage.reading .sheet .dossier .diagram{height:340px!important;flex:auto}
#stage.reading .sheet .dossier .viz svg{flex:auto;height:auto}
#stage.reading .sheet .dossier .ledger-box i{display:none}

`;
