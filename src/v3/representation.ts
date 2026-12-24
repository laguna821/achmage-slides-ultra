import { boundaryMatches } from "../textBoundary";
import { readingPlan, type ReadingPlan } from "../v4/reading";
import { expressions, type Expression } from "../v4/representation";
import { plain, type Block, type Group } from "../v2/source";
import { inferDiagram, type DiagramSpec } from "../v2/atlas";
import type { Preference } from "./semantic";
import type { Observation } from "./composition";
type Money = { n: number; u: string };
type Member = {
  name: string;
  owner: string;
  total: Money;
  ref: string;
  year: string;
};
type Account = {
  name: string;
  total: Money;
  paid: Money;
  balance: Money;
  label: string;
  ref: string;
  year: string;
};
export type Budget = {
  id: string;
  total: string;
  paid: string;
  label: string;
  balance: string;
  refs: string[];
};
export interface CrossEvidence {
  budget?: Budget;
  subtotals?: { text: string; ref: string }[];
  peers?: string;
  conflict?: boolean;
}
export interface Representation {
  proposals?: import("../v4/proposals").Proposal[];
  options?: Expression[];
  reading?: ReadingPlan;
  mode: "text" | "visual" | "paired";
  reason: string;
  spec?: DiagramSpec;
  evidence?: import("../v4/evidence").RelationEvidence;
}
const compact = (s: string) => plain(s).trim().replace(/\s+/g, " ");
const field = (s: string) => compact(s).replace(/\s/g, "").toLowerCase();
const identifier = /^(?=[\w-]*\d)[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/;
function money(s: string, unit = ""): Money | undefined {
  const m =
    /^(\d{1,3}(?:,\d{3})+|\d+)\s*(억원|백만원|천원|만원|원|USD|KRW)?$/.exec(s);
  if (!m || (!m[2] && !unit) || (m[2] && unit && unit !== m[2])) return;
  const n = Number(m[1].replaceAll(",", ""));
  if (Number.isSafeInteger(n)) return { n, u: m[2] || unit };
}
const display = (x: Money) =>
  String(x.n).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + x.u;
const eq = (a: Money, b: Money) => a.u === b.u && a.n === b.n;
const uncertain =
  /(?:[?？]|일까|인가요|가설|예시|추정치|불확실|미확정|가능할|잠정치|가정하면|하지\s*않|수\s*없|보류|예를\s*들|금지|\b(?:maybe|might|not|hypothesis|example)\b)/iu;
function period(g: Group) {
  const context = [
    g.name,
    ...g.blocks.flatMap((b) =>
      b.kind === "flow"
        ? [plain(b.html)]
        : b.kind === "table"
          ? b.head.map(plain)
          : [],
    ),
  ].join(" ");
  return [...new Set(context.match(/(?:19|20|21)\d{2}(?=년)/g) ?? [])]
    .sort()
    .join(",");
}
const agrees = (...periods: string[]) =>
  !periods.some((p) => p.includes(",")) &&
  new Set(periods.filter(Boolean)).size <= 1;
// Only join an annual ledger, named hierarchy and measurement card after
// checking their roles independently. Repeated IDs never use first-wins.
export function documentEvidence(groups: Group[]): CrossEvidence[][] {
  const links = groups.map((g) => g.blocks.map((): CrossEvidence => ({})));
  const members = new Map<string, Member | null>(),
    accounts = new Map<string, Account | null>();
  const cells = new Map<string, number>(),
    count = new Map<string, number>();
  const totals = new Map<
    string,
    { amount: Money; ref: string; year: string } | null
  >();
  const details: {
    i: number;
    j: number;
    id: string;
    owner: string;
    balance?: Money;
    schema: string;
    year: string;
  }[] = [];
  function put<T>(map: Map<string, T | null>, id: string, value: T) {
    map.set(id, map.has(id) ? null : value);
  }
  const lanes: { i: number; j: number; members: string[][] }[] = [];
  groups.forEach((g, i) => {
    if (!g.semantic || g.semantic.provisional) return;
    const year = period(g);
    g.blocks.forEach((b, j) => {
      if (!b.node) return;
      // Keep dependencies scoped to the matched record, not every sibling row.
      const ref = g.semantic!.id + "/" + j;
      if (b.kind === "list" && b.branches) {
        const grouped = b.branches.map((branch) =>
          branch.children.map((raw) => {
            const item =
              /^([\w-]+)\s+(.+?)\s*[·|–—:：]\s*([\d,]+\s*\S+)$/u.exec(
                compact(raw),
              );
            if (!item || !identifier.test(item[1])) return "";
            const total = money(item[3]);
            if (!total) return "";
            const [, id, name] = item;
            put(members, id, {
              name,
              owner: compact(branch.title),
              total,
              ref: ref + "/member/" + id,
              year,
            });
            return id;
          }),
        );
        lanes.push({ i, j, members: grouped });
      }
      if (b.kind !== "table") return;
      const headers = b.head.map(field),
        prev = g.blocks[j - 1];
      const unit =
        prev?.kind === "flow"
          ? plain(prev.html).match(
              /(?:단위(?:는|가)?\s*[:：]?\s*|금액은\s*)(백만원|천원|억원|만원|원|USD|KRW)(?:이다|입니다|[.。\s)]|$)/,
            )?.[1]
          : "";
      for (const row of b.rows) {
        function get(rx: RegExp) {
          const matches = headers.flatMap((s, k) => (rx.test(s) ? [k] : []));
          return matches.length === 1 ? compact(row[matches[0]] ?? "") : "";
        }
        const owner = get(/^(?:주관기관|실증기관|주관|담당기관|기관|owner)$/);
        const amount = money(
          get(/^(?:연간편성액|편성액|연간예산|예산액|budget)$/),
          unit,
        );
        if (owner && amount)
          put(totals, owner, { amount, ref: ref + "/total/" + owner, year });
        const id = get(
          /^(?:관리번호|사업번호|사업코드|번호|id|projectid|code)$/,
        );
        if (!identifier.test(id)) continue;
        const name = get(/^(?:사업명|과제명|항목명|project|name)$/),
          balance = money(get(/^(?:잔여예산|잔여액|잔액|balance)$/), unit);
        const paidField = /^(?:(?:상반기|하반기|누적|연간)?집행(?:액)?|paid)$/;
        if (name && headers.some((s) => paidField.test(s))) {
          const paid = money(get(paidField), unit);
          if (
            !amount ||
            !paid ||
            !balance ||
            amount.u !== paid.u ||
            amount.u !== balance.u ||
            amount.n !== paid.n + balance.n
          )
            accounts.set(id, null);
          else
            put(accounts, id, {
              name,
              total: amount,
              paid,
              balance,
              label: compact(
                b.head[headers.findIndex((s) => paidField.test(s))],
              ),
              ref: ref + "/account/" + id,
              year,
            });
        }
        if (owner && b.rows.length === 1 && b.node?.observation?.axis) {
          const schema = headers.join("/");
          count.set(schema, (count.get(schema) ?? 0) + 1);
          cells.set(id, (cells.get(id) ?? 0) + 1);
          details.push({ i, j, id, owner, balance, schema, year });
        }
      }
    });
  });
  for (const { i, j, members: ids } of lanes) {
    const sums = ids.map((keys) => {
      const rows = keys.map((id) => members.get(id)),
        first = rows[0];
      if (!first) return;
      if (
        !rows.every(
          (r) => r && r.owner === first.owner && r.total.u === first.total.u,
        )
      )
        return;
      const n = rows.reduce((sum, r) => sum + r!.total.n, 0);
      const proof = totals.get(first.owner);
      if (
        proof &&
        agrees(first.year, proof.year) &&
        eq(proof.amount, { n, u: first.total.u })
      )
        return { text: display(proof.amount), ref: proof.ref };
    });
    if (sums.length && sums.every((s) => !!s)) links[i][j].subtotals = sums;
  }
  for (const { i, j, id, owner, balance, schema, year } of details) {
    const p = members.get(id),
      a = accounts.get(id),
      out = links[i][j];
    if ((count.get(schema) ?? 0) > 1) out.peers = schema;
    if (!members.has(id) && !accounts.has(id)) continue;
    const name = compact(groups[i].name).replace(
      /^(?:\d+(?:[.-]\d+)*[.)]?\s+|[A-Za-z]+\d+\s+)/,
      "",
    );
    if (
      !a ||
      !p ||
      cells.get(id) !== 1 ||
      name !== p.name ||
      owner !== p.owner ||
      p.name !== a.name ||
      !balance ||
      !eq(p.total, a.total) ||
      !eq(balance, a.balance) ||
      !agrees(year, p.year, a.year)
    ) {
      out.conflict = true;
      continue;
    }
    out.budget = {
      id,
      total: display(a.total),
      paid: display(a.paid),
      balance: display(a.balance),
      label: a.label,
      refs: [p.ref, a.ref],
    };
  }
  return links;
}
/** A caption and an explicit diagram must describe the same ordered path.
 * Unknown syntax is kept independent. Never equate unordered sets of words. */
export function depicts(labels: string[], code: string) {
  if (labels.length < 2) return false;
  const body = code.trim();
  const has = (str: string, label: string) =>
    str === label || str.startsWith(label + " ");
  if (/^sequenceDiagram\b/.test(body)) {
    const aliases = new Map<string, string>();
    const messages: string[] = [];
    for (const row of body.split("\n")) {
      const alias = /^\s*(?:participant|actor)\s+(\w+)\s+as\s+(.+?)\s*$/.exec(
        row,
      );
      if (alias) aliases.set(alias[1], alias[2]);
      const event = /^\s*([\w.]+)-+>>?\s*[\w.-]+\s*:\s*(.+?)\s*$/.exec(row);
      if (!event) continue;
      if (!messages.length) {
        // The sender can be the beginning of the caption. Its name
        // alone is insufficient, every later event must occur in order.
        const sender = aliases.get(event[1]) ?? event[1];
        if (
          labels.length >= 3 &&
          labels[0].length >= 2 &&
          sender.startsWith(labels[0])
        )
          messages.push(labels[0]);
      }
      messages.push(event[2]);
    }
    let cursor = 0;
    for (const label of labels) {
      while (cursor < messages.length && !has(messages[cursor], label))
        cursor++;
      if (cursor++ >= messages.length) return false;
    }
    return true;
  }
  if (!/^(graph|flowchart)\s+(?:LR|RL|TB|TD|BT)\b/i.test(body)) return false;
  const names = new Map<string, string>();
  const links = new Map<string, Set<string>>();
  for (const row of body.split(/[\n;]/)) {
    const parts = row.trim().split(/\s*-->(?:\|[^|]*\|)?\s*/);
    let prev = "";
    for (const token of parts) {
      const match = /^([A-Za-z0-9_-]+)(?:[[({]+"?([^\]})"]+)"?[\]})]+)?$/.exec(
        token,
      );
      if (!match) break;
      const id = match[1];
      if (match[2]) names.set(id, match[2].trim());
      if (prev) {
        if (!links.has(prev)) links.set(prev, new Set());
        links.get(prev)!.add(id);
      }
      prev = id;
    }
  }
  let from = [...names.keys()].filter((k) => has(names.get(k)!, labels[0]));
  for (const label of labels.slice(1)) {
    const next = new Set<string>();
    for (const key of from)
      for (const dest of links.get(key) ?? [])
        if (has(names.get(dest) ?? dest, label)) next.add(dest);
    from = [...next];
    if (!from.length) return false;
  }
  return from.length > 0;
}
function explicit(b?: Block) {
  return b?.kind === "code" && /^(?:mermaid|pele)$/.test(b.lang);
}
export function representation(
  b: Block,
  next: Block | undefined,
  pref: Preference,
  diagrams: boolean,
  charts: boolean,
  table: Extract<Block, { kind: "table" }> | null =
    next?.kind === "table" ? next : null,
): Representation {
  const text = (reason: string): Representation => ({ mode: "text", reason });
  if (explicit(b)) return { mode: "visual", reason: "원문에서 지정한 도식" };
  if (b.kind === "list" && b.branches && !pref.alternate)
    return { mode: "visual", reason: "상위 항목과 하위 목록의 소속 관계" };
  if (b.superseded&&!pref.approved?.length) return text("원문 보존 · 뒤에서 정정 또는 철회");
  if (pref.hideAuto) return text("자동 시각화 숨김");
  if(b.kind==="list" && diagrams && b.node?.proposals?.length && !pref.pinned && !pref.alternate)
    return {...text("원문 목록 · 직접 선택 대기"),
      proposals:b.node.proposals.filter(({fact})=>charts ||
        !["bar","pie"].includes(fact.option!.spec.family)).map(o=>o.view)};
  if (b.kind === "table") {
    if (b.restricted || !charts || !b.rows.length) return text("원표 유지");
    if (b.head.some((x) => uncertain.test(plain(x))))
      return text("불확실한 머리행 · 원표 유지");
    if (!b.rows.some((row) => row.some((s) => /\d/.test(plain(s)))))
      return text("수치 근거 없음");
    return {
      mode: "paired",
      reason: b.node?.observation?.axis
        ? "공통 단위와 비교 필드"
        : "원표 보존 · 열 역할 검증",
    };
  }
  if (
    b.kind !== "flow" ||
    !diagrams ||
    /<(?:img|math)\b/.test(b.html) ||
    (/<blockquote\b/.test(b.html) && !b.semantics?.graph?.callout)
  )
    return text("원문 유지");
  const value = plain(b.html);
  const facts = b.semantics?.relations;
  const offered = b.node?.proposals?.filter(({ fact }) =>
    charts || !["bar", "pie"].includes(fact.option!.spec.family),
  );
  const proposals = offered?.map((p) => p.view);
  const reading = readingPlan(
    offered
      ? [...(facts ?? []).filter((f) => !f.option?.key), ...offered.map((p) => p.fact)]
      : facts ?? [],
    table ?? undefined,
    pref.approved,
  );
  const options = expressions(reading, charts).filter(({ spec, approved }) => {
    if (approved) return true;
    if (reading.units.some((u) => u.approved)) return false;
    if (
      next?.kind === "code" &&
      explicit(next) &&
      spec.family === "flowchart" &&
      depicts(spec.labels, next.text)
    )
      return false;
    const axis = table?.node?.observation?.axis;
    if (spec.family !== "bar" || !table || !axis) return true;
    return !(
      echoed(axis, [value]) ||
      (!!spec.values?.length &&
        spec.values.every((raw, j) => {
          const i = axis.indices[j];
          return (
            i !== undefined &&
            compact(table.head[i]) === compact(spec.labels[j]) &&
            plain(table.rows[0][i]).replace(/\s+/g, "") ===
              raw.replace(/\s+/g, "")
          );
        }))
    );
  });
  if (options.length) {
    const best = options[0];
    return {
      mode: "paired",
      spec: best.spec,
      reason: best.reason,
      evidence: best.fact,
      proposals,
      options,
      reading,
    };
  }
  if (reading.units.length)
    return {
      ...text("다음 원표 또는 원본 도식의 설명 · 중복 생성 생략"),
      proposals,
      reading,
    };
  const spec =
    facts === undefined &&
    !uncertain.test(value) &&
    !/<(?:a|code)\b/.test(b.html)
      ? inferDiagram(value)
      : undefined;
  if (!spec || (spec.family === "bar" && !charts)) {
    return {
      ...text(facts?.length || uncertain.test(value)
        ? "조건·추정·질문은 문장 유지"
        : "명시적 관계 없음"),
      proposals,
    };
  }
  if (
    next?.kind === "code" &&
    explicit(next) &&
    spec.family === "flowchart" &&
    depicts(spec.labels, next.text)
  )
    return text("다음 원본 도식의 설명 · 중복 생성 생략");
  return { mode: "paired", reason: "명시된 관계와 원문 병치", spec };
}
export function echoed(
  axis: NonNullable<Observation["axis"]>,
  parts: string[],
) {
  if (
    axis.purpose !== "benchmark" ||
    axis.values.length < 2 ||
    axis.values[0] === axis.values[1]
  )
    return false;
  const quoted = axis.unit.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
  const rx = new RegExp(
    "([+\\-]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?)\\s*" +
      quoted +
      "(?=$|[^a-zA-Z0-9%/가-힣]|이고|이다|이며|였|인|이었|을|를|과|와|만)",
    "gu",
  );
  return parts.some((s) => {
    if (
      uncertain.test(s) ||
      !/(?:기준|이전|baseline|before)/i.test(s) ||
      !/(?:관측|측정|실적|현재|actual|observed)/i.test(s)
    )
      return false;
    const found = Array.from(boundaryMatches(s, rx, left => !/[\d.,+-]$/.test(left)), (m) =>
      Number(m[1].replaceAll(",", "")),
    );
    return found[0] === axis.values[0] && found[1] === axis.values[1];
  });
}
