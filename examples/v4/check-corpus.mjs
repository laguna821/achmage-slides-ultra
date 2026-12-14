// Standalone AC-2304 input checks. Keep this independent of the presentation engine.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('./', import.meta.url);
const sets = ['dev', 'blind'];
const kinds = ['sequence', 'comparison', 'time', 'hierarchy'];
const longReports = new Set(['manufacturing-quality.md', 'culture-facilities.md']);

// Hash UTF-8 with LF, the canonical repository form even on autocrlf checkouts.
const pinned = {
  'dev/column.md': '5df959ab34deeadf2c670742b05fa859ef6c08634bb5ebdde622aaa3895fd270',
  'dev/everyday.md': '15f5ef9af4fd2a47afaa26cbf1dbf5aa12f51d772892c5adf2ab977c291dedd4',
  'dev/lecture.md': '6aaca90b274f1573752b94824e207a2cb6d12dce3416ad3cd9245386fc20b336',
  'dev/manufacturing-quality.md': '7211d6bf979752f5f91541aaac2cca9dfc84dd82bdc266fa03a98cdbdbdbb2eb',
  'dev/truth.json': '41c5d608600a51b1c80cdb656f08ec670c57dd03bb4ac53e67a89faf62a0d41b',
  'blind/culture-facilities.md': '2e2ad3edf859e3b1462fb21c37ba50a6a45135b770d5b0ecb0059cb71dd8a06c',
  'blind/essay.md': '162ef6aff91c41ac8bdb5891b43e51cec7d2d29f6c9ea10ba4729b059e0f28b0',
  'blind/interview.md': '975d4615f17345eecca924f42fce05957c8bb04a3901475eb4955a14678e0c2e',
  'blind/troubleshooting.md': '61447a4ffe401849ac36834360baf9548ddb471d6a429940e4f388e414dfb407',
  'blind/truth.json': '10327273a989dfbeb280471b54b63dfbbcf7ab837839c52c2613e1ffaa602378',
};

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const length = text => Array.from(text).length;
const sum = values => values.reduce((a, b) => a + b, 0);
const digestRows = [];
const summary = [];
const byKind = [];
const documents = {};

function read(path) {
  const bytes = readFileSync(new URL(path, root));
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(bytes).replaceAll('\r\n', '\n');
  assert.ok(!/[\r\u0000\uFEFF\uFFFD]/u.test(text), path + ' encoding');
  const digest = sha(text);
  assert.equal(digest, pinned[path], path + ' SHA-256');
  digestRows.push([path, digest]);
  return text;
}

function parseTable(block) {
  const rows = block.split('\n').map(line => {
    assert.ok(line.startsWith('|') && line.endsWith('|'));
    return line.slice(1, -1).split('|').map(cell => cell.trim());
  });
  assert.ok(rows.length >= 3 && rows.every(row => row.length === rows[0].length));
  assert.ok(rows[1].every(cell => /^:?-{3,}:?$/.test(cell)));
  return rows.slice(2);
}

function manuscript(set, file) {
  const path = set + '/' + file;
  const text = read(path);
  const size = length(text);
  const [min, max] = longReports.has(file) ? [15000, 30000] : [2000, 8000];
  assert.ok(size >= min && size <= max, path + ' manuscript length');
  assert.equal(text.match(/^# /gm)?.length, 1, path + ' title');
  assert.ok(!/^(?:---\s*$|:::+|~~~| {4}|\t)|[\x60←-⇿⟵-⟿]|<!--|(?:-|=)>|<-(?!-)|!\[\[/mu.test(text), path + ' non-prose syntax');
  const blocks = text.trimEnd().split('\n\n');
  const tables = blocks.filter(b => b.startsWith('|')).map(parseTable);
  return { text, size, blocks, tables };
}

function checkLabels(set, docs, labels) {
  assert.ok(Array.isArray(labels));
  const positives = labels.filter(t => t.positive);
  const negatives = labels.filter(t => !t.positive);
  assert.ok(positives.length >= 20 && negatives.length >= 10);
  assert.ok(labels.filter(t => t.pair).length >= 10);
  assert.ok(Object.values(docs).some(d => !d.tables.length));
  const seen = new Set();
  let longSpans = 0;
  for (const [i, label] of labels.entries()) {
    const { file, kind, quote, positive, pair } = label;
    const id = set + ' truth #' + (i + 1);
    const keys = ['file', 'kind', 'positive', 'quote'];
    if ('pair' in label) keys.push('pair');
    assert.deepEqual(Object.keys(label).sort(), keys.sort(), id);
    assert.ok(Object.hasOwn(docs, file) && kinds.includes(kind), id);
    assert.equal(typeof positive, 'boolean', id);
    assert.ok(pair === undefined || (pair === true && positive), id);
    assert.ok(typeof quote === 'string' && quote.trim() === quote && quote.length, id);
    const { text, blocks } = docs[file];
    const start = text.indexOf(quote);
    assert.ok(start >= 0 && start === text.lastIndexOf(quote) && !seen.has(quote), id + ' unique quote');
    seen.add(quote);
    const at = blocks.findIndex(block => block.includes(quote));
    assert.ok(at >= 0 && !/^[|#]/.test(blocks[at]), id + ' prose');
    if (positive && length(blocks[at]) > 320) longSpans++;
    if (pair) {
      // A short explanation with an adjoining compact table or a short prose block.
      // Actual geometric fit is a separate layout evaluation.
      const adjacent = blocks[at + 1];
      assert.ok(adjacent && !adjacent.startsWith('#') && length(blocks[at]) <= 160, id + ' pair');
      if (adjacent.startsWith('|')) assert.ok(parseTable(adjacent).length <= 6, id + ' table');
      else assert.ok(length(adjacent) <= 180, id + ' prose');
    }
  }
  assert.ok(longSpans > 0, set + ' long paragraph evidence');
  for (const kind of kinds) {
    const rows = labels.filter(t => t.kind === kind);
    const counts = [rows.filter(t => t.positive), rows.filter(t => !t.positive), rows.filter(t => t.pair)];
    assert.ok(counts.every(group => group.length > 0), set + ' ' + kind);
    byKind.push([set, kind, ...counts.map(group => group.length)]);
  }
  for (const [file, doc] of Object.entries(docs)) {
    const rows = labels.filter(t => t.file === file);
    const yes = rows.filter(t => t.positive).length;
    assert.ok(yes > 0 && yes < rows.length);
    summary.push([set, file, doc.size, doc.tables.length, yes, rows.length - yes, rows.filter(t => t.pair).length]);
  }
}

// All numeric checks read cells in the manuscripts. Positions are zero-based
// in document order, with table headers and the leftmost row labels removed.
function numeric(doc, index) {
  return doc.tables[index].map(row => row.slice(1).map(cell => {
    assert.ok(/^\d[\d,]*(?:\.\d+)?(?:원|%)?$/.test(cell), 'numeric cell in table ' + index);
    return Number(cell.replace(/[,원%]/g, ''));
  }));
}

function totalRow(rows) {
  const body = rows.slice(0, -1);
  const total = rows.at(-1);
  total.forEach((value, col) => assert.equal(sum(body.map(row => row[col])), value));
  return total;
}

function inspectBudget(rows) {
  for (const [budget, paid, left] of rows) {
    assert.ok(left >= 0);
    assert.equal(budget - paid, left);
  }
  return totalRow(rows);
}

function checkManufacturing(doc) {
  const rows = index => numeric(doc, index);
  const quarters = rows(0);
  const categories = rows(2);
  const months = rows(3);
  const detail = rows(7);
  const outcomes = rows(8);
  const treatment = rows(9);
  const packing = rows(10);
  const costs = rows(12);
  const spending = rows(14);
  for (const [all, passed, held, percent] of quarters) {
    assert.equal(all, passed + held);
    assert.equal(all * percent, held * 100);
  }
  months.forEach(([all, held, percent], i) => {
    assert.equal(held, sum(detail[i]));
    assert.equal(all * percent, held * 100);
  });
  for (const [q, month] of [0, 3].entries()) {
    const [all, passed, held] = quarters[q];
    const [repaired, discarded] = outcomes.map(row => row[q]);
    assert.equal(sum(months.slice(month, month + 3).map(m => m[0])), all);
    assert.equal(totalRow(categories)[q], held);
    assert.equal(totalRow(outcomes)[q], held);
    assert.deepEqual(packing[q], [passed, repaired, passed + repaired, discarded]);
    assert.equal(packing[q][2] + discarded, all);
    assert.equal(repaired * 160, costs[0][q]);
    assert.equal(discarded * 460, costs[1][q]);
    assert.equal(totalRow(costs)[q], spending[0][q]);
    treatment.forEach((row, i) => {
      assert.equal(row[2 * q] + row[2 * q + 1], categories[i][q]);
      assert.equal(sum(detail.slice(month, month + 3).map(m => m[i])), categories[i][q]);
    });
    for (const col of [0, 1]) {
      assert.equal(sum(treatment.map(row => row[2 * q + col])), outcomes[col][q]);
    }
  }
  for (const [before, after, drop] of [...categories, ...costs]) assert.equal(before - after, drop);
  for (const [a, b, both] of [...outcomes, ...spending]) assert.equal(a + b, both);
  totalRow(rows(5));
  totalRow(packing);
  const [, paid] = inspectBudget(rows(13));
  const [first, second] = totalRow(spending);
  assert.deepEqual(spending[1], [0, paid, paid]);
  assert.equal(spending[2][1], 16000 * 3);
  assert.equal(second - first, 136400);
  assert.equal(first - (second - paid), 279600);
  assert.ok(doc.text.includes('136,400원') && doc.text.includes('279,600원'));
}

function checkFacilities(doc) {
  const rows = index => numeric(doc, index);
  const seats = rows(0);
  const periods = rows(4);
  const reservations = rows(5);
  const walkIns = rows(6);
  const rides = rows(9);
  const answers = rows(10);
  const requests = rows(11);
  const budget = rows(12);
  const expense = rows(13);
  const unit = rows(14);
  for (const sheet of [seats, periods, reservations, walkIns, rides, answers, requests, expense]) {
    totalRow(sheet);
  }
  for (const row of [...requests, ...expense]) assert.equal(sum(row.slice(0, -1)), row.at(-1));
  for (const [i, [offered, used, empty]] of seats.entries()) {
    const [reserved, arrived, released, open] = reservations[i];
    const [available, seated, unfilled] = walkIns[i];
    assert.equal(offered, used + empty);
    assert.equal(sum(periods[i]), used);
    assert.equal(reserved, arrived + released);
    assert.equal(offered, reserved + open);
    assert.equal(available, open + released);
    assert.equal(available, seated + unfilled);
    assert.equal(used, arrived + seated);
    assert.equal(empty, unfilled);
    const [received, duplicate, blank, valid] = answers[i];
    assert.equal(received - duplicate - blank, valid);
    assert.equal(valid, requests.at(-1)[i]);
    const [trips, bookings, passengers] = rides[i];
    assert.ok(trips * 9 >= bookings && bookings >= passengers);
    const [staff, , programs, transport] = expense[i];
    assert.equal(staff, trips * 4 * 80);
    assert.equal(programs, trips * 80);
    assert.equal(transport, trips * 90);
    if (i < seats.length - 1) {
      assert.deepEqual(unit[i], [used, Math.round(expense[i].at(-1) * 1000 / used)]);
      assert.deepEqual(rows(2)[i], [used, used, used]);
    }
  }
  const [, paid] = inspectBudget(budget);
  assert.deepEqual(budget.map(row => row[1]), expense.at(-1));
  assert.equal(paid * 1000, seats.at(-1)[1] * 23750);
  assert.equal(paid * 1000, seats.at(-1)[0] * 19000);
  assert.ok(doc.text.includes('23,750원') && doc.text.includes('19,000원'));
}

for (const set of sets) {
  const files = readdirSync(new URL(set + '/', root)).sort();
  assert.deepEqual(files.map(file => set + '/' + file), Object.keys(pinned).filter(path => path.startsWith(set + '/')).sort());
  const docs = Object.fromEntries(files.filter(f => f.endsWith('.md')).map(file => [file, manuscript(set, file)]));
  assert.equal(Object.keys(docs).length, 4);
  checkLabels(set, docs, JSON.parse(read(set + '/truth.json')));
  documents[set] = docs;
}
checkManufacturing(documents.dev['manufacturing-quality.md']);
checkFacilities(documents.blind['culture-facilities.md']);
const payments = numeric(documents.blind['interview.md'], 0);
totalRow(payments);
assert.equal(payments[0][0] * 500, payments[0][1]);
assert.equal(payments[1][0] * 1000, payments[1][1]);

function table(headers, rows) {
  return [headers, headers.map(() => '---'), ...rows].map(r => '| ' + r.join(' | ') + ' |').join('\n');
}

const totals = sets.map(set => {
  const rows = summary.filter(row => row[0] === set);
  return [set, '합계', ...[2, 3, 4, 5, 6].map(i => sum(rows.map(row => row[i])))];
});
const inventory = table(['묶음', '파일', '글자', '표', '긍정', '반례', '병치'], [...summary, ...totals]);
const labels = table(['묶음', '종류', '긍정', '반례', '병치'], byKind);
const hashes = table(['경로', 'SHA-256'], digestRows);
const report = [
  '# P-023 · AC-2304 원고 무결성 검사',
  'R-044 / F-001 · research:rr-95771cc381cbca9bf73e0196880ad2b8:76b5cec7c35e877f8ae639854ab148b608401b08be7ab8a78c05782deade4c87',
  '실행 명령은 node examples/v4/check-corpus.mjs --report 이며 실행 환경은 Node ' + process.version + '이다.',
  '결과는 PASS다. 두 묶음은 모두 이번 평가를 위해 새로 지은 가상 원고다. 원고 작성 시 엔진과 출력물을 보지 않고 평가할 구절을 함께 정했다. 인용문 하나는 원문의 연속된 문자열 한 개와 일치하며 해당 파일에 한 번만 나온다.',
  inventory,
  labels,
  '긍정은 문맥에서 명시한 관계, 반례는 질문과 추측, 부정, 단순 나열 등에 해당한다. 병치 표시가 있는 긍정 사례는 다음 블록에 작은 표 또는 짧은 설명이 이어진다. 두 묶음 모두 320자가 넘는 문단 안의 긍정 사례를 포함한다. 정답은 지정한 구절을 평가하며 전체 문장의 모든 의미를 망라하지 않는다.',
  '개발용 보고서의 월별 수량, 분기별 분류, 처리 결과, 단가와 예산을 교차 검산했다. 블라인드 보고서의 기간별 합계, 배정과 실제 이용, 응답 수, 지출 총액과 단가를 검산했다. 짧은 원고의 지급액 표도 단가와 대조했다.',
  '여기서는 원고와 평가 기준의 무결성만 검사한다. 검출률, 허위 관계, 실제 병치율, 원문 동기화와 화면 검토는 별도 시험 대상이다.',
  '## 원본 식별값',
  '줄바꿈은 LF로 통일한다. 글자 수에는 제목, 표, 공백과 마지막 줄바꿈을 포함하며 유니코드 코드 포인트로 센다. SHA-256은 같은 문자열을 BOM 없는 UTF-8로 인코딩해 계산한다.',
  hashes,
].join('\n\n') + '\n';

console.log(inventory + '\n\n' + labels + '\n\n' + hashes + '\n\nPASS AC-2304 corpus integrity');
if (process.argv.includes('--report')) {
  const build = new URL('../../build/v4/', root);
  mkdirSync(build, { recursive: true });
  writeFileSync(new URL('corpus-report.md', build), report, 'utf8');
}
