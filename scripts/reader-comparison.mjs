// Offline P-057 study preparation. This script never scores or submits responses.
// node scripts/reader-comparison.mjs <capture-a> <capture-b> <capture-c> <new-output> [--seed S] [--glimpse-ms N] [--preview]
import {createHash, createHmac, randomBytes} from "node:crypto";
import {linkSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";

// Fixed before allocation. The English variants and the 7/10 example can
// prime a later answer even when their Markdown hashes are different.
const families = {
  regions: ["neutral", "all", "last", "en-all", "en-last"],
  waiting: ["proof", "conflict", "en-conflict"],
  comparison: ["comparison"],
  quote: ["quote"],
  path: ["path"],
  definition: ["definition"],
};
const ids = Object.values(families).flat();
const hash = data => createHash("sha256").update(data).digest("hex");
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const json = data => JSON.stringify(data, null, 2) + "\n";
function check(ok, message) {
  if (!ok) throw new Error(message);
}

export function readCaptures(folders, read = readFileSync) {
  check(folders.length === 3, "비교할 폴더 세 개가 필요합니다.");
  const inputHashes = new Map(), mains = new Set();
  return folders.map(folder => {
    const bytes = read(join(folder, "comparison.json"));
    const {sha, main, results, requests, errors} = JSON.parse(bytes);
    check(typeof sha === "string" && /^[a-f0-9]{40}$/.test(sha), folder + " — sha 확인 필요");
    check(digest(main) && !mains.has(main), folder + " — main 해시 누락 또는 중복");
    mains.add(main);
    check(Array.isArray(requests) && !requests.length && Array.isArray(errors) && !errors.length,
      folder + " — 캡처 오류 또는 외부 요청 기록 확인 필요");
    check(Array.isArray(results) && results.length === ids.length &&
      new Set(results.map(row => row.id)).size === ids.length &&
      results.every(row => ids.includes(row.id)), folder + " — 비교 문항 누락, 중복 또는 미등록");
    const rows = new Map();
    for (const {id, input, pages} of results) {
      check(digest(input) && (!inputHashes.has(id) || inputHashes.get(id) === input), id + " — 원고 해시 불일치");
      inputHashes.set(id, input);
      check(Array.isArray(pages) && pages.length, id + " — 화면 누락");
      rows.set(id, {input, pages: pages.map(({image}, k) => {
        const file = join(folder, id + "-" + k + ".png");
        const data = read(file);
        check(digest(image) && hash(data) === image && data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
          && data.subarray(-12).toString("hex") === "0000000049454e44ae426082", file + " — PNG 형식 또는 해시 불일치");
        return {image, data};
      })});
    }
    check(new Set(inputHashes.values()).size === ids.length, "서로 다른 문항의 원고 해시가 같습니다. 배정 기준을 확인하세요.");
    return {sha, main, manifestSha256: hash(bytes), rows};
  });
}

function protocolFor(glimpseMs, preview) {
  return {
    status: "unconfirmed", preview, glimpseMs, families,
    unit: "한 독자에게 한 폴더만 전달합니다. 3인 단위로 같은 문항을 서로 다른 세 판에 배정합니다. 45개 폴더는 배정 주기이며 목표 표본 수가 아닙니다.",
    display: "각 원고의 첫 장만 잠깐 보여 주고 가립니다. 첫 요지를 확정한 뒤에는 그 판의 모든 장을 순서대로 탐색할 수 있습니다.",
    beforeStudy: [
      "이 자료만으로 본 시험을 시작할 수 없습니다. 원고·글꼴·설정·자산을 독립 대조하고 페이지별 원문 구간과 질문의 누락·분할을 확인하세요. 캡처에는 글꼴·설정·자산 해시가 없습니다.",
      "화면을 보기 전 별도 판독자가 원문에서 허용 요지·동등 답·필수 근거·조건·금지 해석을 정하고 불일치와 미확정 문항을 남깁니다. 판독자와 참가자를 분리하세요.",
      "노출 시간, 표집·중단·제외 규칙, 두 기준판 각각에 대한 최소 개선 폭과 비열화 한계, 불확실성 산출법을 사전 봉인하세요. 기본 시간은 점검용입니다.",
      "언어·전문성별로 세 판을 균형 배정하세요. 이 묶음은 짧은 예시 원고로만 구성되어 고밀도 사업계획서와 일반 원고에 대한 별도 검증이 필요합니다.",
      "admin은 진행자만 보관합니다. 한 사람에게 participants 아래 지정 폴더 하나만 통째로 전달하세요. 파일명과 PNG 해시는 key.json과 대조하세요.",
    ],
    scoring: [
      "study·code·token으로 배정표와 응답을 연결합니다. 점검, 자동화, 중복, 노출 중단과 무응답을 구분하고 실제 참여가 확인된 응답만 사전 규칙에 따라 독립 채점하세요.",
      "첫 요지는 주제만 언급, 관계까지 정확, 경쟁 결론, 방향·범위 반전, 무응답으로 나눕니다. 과제별 허용 답을 적용하고 제목 암기를 요구하지 않습니다.",
      "근거 정답, 조건 누락, 탐색 시간, 포기, 페이지 왕복, 필수 조작, 부담과 정돈감을 따로 봅니다. 독자·원고의 반복 측정과 언어·밀도별 오독을 분리하세요.",
      "첫 요지 개선과 근거·조건·부담의 비열화를 두 기준판에 대해 각각 판단합니다. 실제 판독과 불확실성 검토 전 효과는 미확정입니다.",
    ],
  };
}

export function createKit(captures, {seed = randomBytes(24).toString("hex"), glimpseMs = 5000, preview = false}, put) {
  check(Number.isSafeInteger(glimpseMs) && glimpseMs > 0 && glimpseMs <= 2_147_483_647, "노출 시간은 양의 정수 밀리초로 입력하세요.");
  check(typeof seed === "string" && seed.length > 0, "비어 있는 seed입니다.");
  const builds = captures.map(({sha, main, manifestSha256}) => ({sha, main, manifestSha256}));
  const protocol = json(protocolFor(glimpseMs, preview));
  const protocolSha256 = hash(protocol);
  const study = hash(json({builds, protocolSha256, seed, ui: hash(participant.toString())})).slice(0, 24);
  const opaque = (...parts) => createHmac("sha256", seed).update(JSON.stringify([study, ...parts])).digest("hex").slice(0, 24);
  const shuffle = (items, name) => [...items].sort((a, b) => opaque(name, a) < opaque(name, b) ? -1 : 1);
  const order = shuffle(Object.keys(families), "order");
  const variants = new Map(order.map(f => [f, shuffle(families[f], "variants")]));
  const assignments = [];

  // 15 blocks cover the 5 × 3 question pairs. Each block crosses the same
  // six prompts with all three builds, two per reader. Rotate position too.
  for (let block = 0; block < (preview ? 1 : 15); block++) {
    const offsets = shuffle(order, "offset-" + block);
    for (let arm = 0; arm < 3; arm++) {
      const serial = block * 3 + arm;
      const code = opaque("packet", serial);
      const dir = "participants/" + code + "/";
      const items = order.map((_, position) => {
        const family = order[(serial + position) % order.length];
        const choices = variants.get(family);
        const id = choices[block % choices.length];
        const build = (offsets.indexOf(family) + arm) % 3;
        const {input, pages} = captures[build].rows.get(id);
        const token = opaque("item", code, position);
        return {token, family, id, input, build, pages: pages.map(({image, data}, k) => {
          const file = opaque("image", token, k) + ".png";
          put(dir + file, data, image);
          return {file, image};
        })};
      });
      // Only opaque local filenames and response join keys cross this boundary.
      const html = participant({study, code, glimpseMs, preview,
        items: items.map(({token, pages}) => ({token, pages: pages.map(p => p.file)}))});
      put(dir + "index.html", html);
      assignments.push({block, code, items, htmlSha256: hash(html)});
    }
  }
  put("admin/protocol.json", protocol);
  put("admin/key.json", json({study, seed, builds, protocolSha256, assignments}));
  return {study, packets: assignments.length, status: "unconfirmed", preview};
}

function writeKit(folders, output, options) {
  const captures = readCaptures(folders);
  mkdirSync(output); // Refuse to mix allocations with an earlier study.
  const images = new Map();
  return createKit(captures, options, (relative, data, image) => {
    const file = join(output, relative);
    mkdirSync(dirname(file), {recursive: true});
    if (image && images.has(image)) {
      // Share bytes only within this output. Never link to evidence originals.
      try {
        linkSync(images.get(image), file);
        return;
      } catch (error) {
        if (!["EPERM", "ENOTSUP", "EXDEV", "EACCES", "EMLINK", "ENOSYS"].includes(error.code)) throw error;
      }
    }
    writeFileSync(file, data, {flag: "wx"});
    if (image) images.set(image, file);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {positionals, values} = parseArgs({allowPositionals: true, options: {
    seed: {type: "string"}, "glimpse-ms": {type: "string"}, preview: {type: "boolean"}, help: {type: "boolean"},
  }});
  if (values.help || positionals.length !== 4) {
    console.log("node scripts/reader-comparison.mjs <capture-a> <capture-b> <capture-c> <new-output> [--seed S] [--glimpse-ms N] [--preview]");
    if (!values.help) process.exitCode = 1;
  } else {
    const result = writeKit(positionals.slice(0, 3), positionals[3], {
      seed: values.seed, glimpseMs: Number(values["glimpse-ms"] ?? 5000), preview: values.preview,
    });
    console.log(JSON.stringify(result));
    console.log("진행자는 admin/protocol.json을 먼저 확인하세요. 독자에게는 개별 폴더 하나만 전달하세요. 실제 독자 효과는 미확정입니다.");
  }
}

// The exported page contains no paths, labels, source text or build metadata.
function participant(packet) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>슬라이드 읽기</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f7f9;color:#192e3d;font:17px/1.6 system-ui,sans-serif;word-break:keep-all}
main{max-width:1500px;margin:auto;padding:1rem 2vw}header,nav,.line{display:flex;gap:1rem;align-items:center;flex-wrap:wrap}
header{justify-content:space-between;border-bottom:1px solid #c2ced7;padding-bottom:.5rem}
section{max-width:44rem;margin:3vh auto}h1{font-size:1.65rem;line-height:1.3}p{margin:.75rem 0}
button,textarea,select{font:inherit;color:inherit;border:1px solid #92a6b6;border-radius:.45rem;background:white;padding:.55rem .85rem}
button{cursor:pointer}button.primary{background:#075e64;color:white;border-color:#075e64}button:disabled{opacity:.45;cursor:default}
label{display:block;margin:.9rem 0}textarea{display:block;width:100%;min-height:6rem;margin-top:.35rem;resize:vertical}
button:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #c16c11;outline-offset:3px}
#screen img{display:block;object-fit:contain;max-width:100%;max-height:calc(100vh - 12rem);margin:.7rem auto}
#screen[hidden],[hidden]{display:none!important}nav,.line{justify-content:center}small{color:#476277}
#finding{text-align:center}#message{color:#803009}#answer{margin:1rem auto}#answer textarea{min-height:4rem}
</style></head>
<body><main>
<header><strong>슬라이드 읽기</strong><span id="progress" aria-live="polite"></span></header>
<p id="message" role="alert" hidden></p>
<section id="ready">
<h1 id="heading">잠깐 본 뒤, 기억에 남은 내용을 적어 주세요.</h1>
<div id="intro">
<p>각 자료의 첫 장이 <b id="seconds"></b> 동안 보인 뒤 사라집니다. 처음 떠오른 내용을 적고 나면 자료를 다시 볼 수 있습니다. 여러 장이면 앞뒤로 넘겨 보세요.</p>
<p>이름이나 연락처는 적지 마세요. 응답은 이 창에만 남습니다. 마지막에 파일을 저장해 주세요. 새로고침하면 응답이 사라집니다.</p>
<label>읽기 편한 언어 <select id="language"><option value="">선택 안 함</option><option>한국어</option><option>영어</option><option>한국어와 영어</option></select></label>
<label>이런 자료를 읽는 빈도 <select id="expertise"><option value="">선택 안 함</option><option>거의 없음</option><option>가끔</option><option>자주</option></select></label>
<label><input type="checkbox" id="practice"> 진행자 점검용 응답</label>
</div>
<button class="primary" id="start">첫 장 보기</button>
</section>
<div id="screen" hidden><div id="slide"></div>
<nav id="navigation" aria-label="자료 탐색" hidden><button id="prev">이전 장</button><span id="page" aria-live="polite"></span><button id="next">다음 장</button></nav></div>
<section id="memory" hidden>
<h1>무엇이 가장 기억에 남았나요?</h1>
<label>처음 떠오른 요지를 자신의 말로 적어 주세요. 기억나지 않으면 비워 두세요.<textarea id="recall"></textarea></label>
<p>다시 열면 첫 응답을 수정할 수 없습니다.</p>
<button class="primary" id="reopen">첫 응답 확정하고 다시 보기</button>
</section>
<div id="finding" hidden>
<p>근거와 적용 범위, 예외를 찾아보세요. 찾으면 바로 눌러 주세요.</p>
<div class="line"><button id="found" class="primary">찾았어요</button><button id="giveup">찾기를 포기할게요</button></div>
</div>
<section id="answer" hidden>
<label>어떤 근거를 어디서 찾았나요?<textarea id="evidence"></textarea></label>
<label>어디까지 적용되나요? 조건이나 예외가 있다면 적어 주세요.<textarea id="condition"></textarea></label>
<label>읽기 부담 <select id="burden" aria-label="읽기 부담"></select> <small>1 매우 낮음 · 5 매우 높음</small></label>
<label>정돈감 <select id="order" aria-label="정돈감"></select> <small>1 매우 어수선함 · 5 매우 정돈됨</small></label>
<button id="continue" class="primary">응답 저장 후 계속</button>
</section>
<section id="done" hidden>
<h1>읽기를 마쳤습니다.</h1>
<p>응답 파일을 이 기기에 저장하고 진행자에게 전달해 주세요. 자동으로 전송되는 정보는 없습니다.</p>
<button id="download" class="primary">응답 파일 저장</button>
</section>
</main><script>(${runParticipant.toString()})(${JSON.stringify(packet)})</script></body></html>`;
}

// Self-contained browser logic. User text goes only to the response Blob.
function runParticipant(packet) {
  const el = id => document.getElementById(id);
  const now = () => performance.now();
  const elapsed = since => Math.round(now() - since);
  const show = (id, visible) => { el(id).hidden = !visible; };
  const focus = id => { el(id).focus({preventScroll: true}); };
  const data = {
    study: packet.study, code: packet.code, glimpseMs: packet.glimpseMs,
    session: Array.from(crypto.getRandomValues(new Uint32Array(4)), x => x.toString(16).padStart(8, "0")).join(""),
    verification: "pending", trials: [],
  };
  let trial, images, page, phase, startTime, recallTime, searchTime, writingTime, timer;
  for (const id of ["burden", "order"]) {
    el(id).add(new Option("선택 안 함", ""));
    for (let n = 1; n <= 5; n++) el(id).add(new Option(String(n), String(n)));
  }
  el("seconds").textContent = packet.glimpseMs / 1000 + "초";
  el("practice").checked = el("practice").disabled = Boolean(packet.preview || navigator.webdriver);

  function ready() {
    phase = "ready";
    el("progress").textContent = (data.trials.length + 1) + " / " + packet.items.length;
    if (data.trials.length) {
      show("intro", false);
      el("heading").textContent = "준비되면 다음 자료를 열어 주세요.";
    }
    el("start").disabled = false;
    show("ready", true);
    window.scrollTo(0, 0);
    focus("start");
  }
  function display() {
    el("slide").replaceChildren(images[page]);
    el("page").textContent = (page + 1) + " / " + images.length;
    el("prev").disabled = page === 0;
    el("next").disabled = page === images.length - 1;
  }
  function hideFirst(interrupted) {
    if (phase !== "glimpse") return;
    clearTimeout(timer);
    trial.exposureMs = elapsed(startTime);
    trial.interrupted = interrupted;
    phase = "recall";
    show("screen", false);
    el("slide").replaceChildren();
    show("memory", true);
    focus("recall");
    recallTime = now();
  }
  document.addEventListener("visibilitychange", () => {
    if (phase === "glimpse" && document.hidden) hideFirst(true);
    if (phase === "search" || phase === "writing")
      trial.visibility.push({hidden: document.hidden, atMs: elapsed(searchTime)});
  });
  el("start").onclick = async () => {
    if (phase !== "ready") return;
    phase = "loading";
    el("start").disabled = true;
    const item = packet.items[data.trials.length];
    images = item.pages.map(src => {
      const image = new Image();
      image.alt = "읽기 자료";
      image.src = src;
      return image;
    });
    try {
      await Promise.all(images.map(image => image.decode()));
    } catch {
      el("message").textContent = "화면을 불러올 수 없습니다. 진행자에게 폴더의 그림 파일을 확인해 달라고 요청하세요.";
      show("message", true);
      ready();
      return;
    }
    if (document.hidden) { ready(); return; }
    if (!data.trials.length) {
      data.language = el("language").value;
      data.expertise = el("expertise").value;
      data.verification = packet.preview || navigator.webdriver || el("practice").checked ? "exclude-test" : "pending";
    }
    show("message", false);
    show("ready", false);
    show("navigation", false);
    trial = {token: item.token, navigation: [], visibility: [], viewport: [innerWidth, innerHeight]};
    for (const id of ["recall", "evidence", "condition", "burden", "order"]) el(id).value = "";
    page = 0;
    display();
    window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      if (document.hidden) { ready(); return; }
      phase = "glimpse";
      show("screen", true);
      startTime = now();
      timer = setTimeout(() => hideFirst(false), packet.glimpseMs);
    });
  };
  el("reopen").onclick = () => {
    if (phase !== "recall") return;
    trial.recall = el("recall").value;
    trial.recallMs = elapsed(recallTime);
    phase = "search";
    show("memory", false);
    show("screen", true);
    show("navigation", images.length > 1);
    show("finding", true);
    display();
    window.scrollTo(0, 0);
    searchTime = now();
  };
  function move(step) {
    if (!["search", "writing"].includes(phase) || !images[page + step]) return;
    trial.navigation.push({phase, from: page + 1, to: page + step + 1, atMs: elapsed(searchTime)});
    page += step;
    display();
  }
  el("prev").onclick = () => move(-1);
  el("next").onclick = () => move(1);
  function finishSearch(gaveUp) {
    if (phase !== "search") return;
    trial.searchMs = elapsed(searchTime);
    trial.gaveUp = gaveUp;
    trial.foundOnPage = gaveUp ? null : page + 1;
    phase = "writing";
    writingTime = now();
    show("finding", false);
    show("answer", true);
    el("evidence").focus();
  }
  el("found").onclick = () => finishSearch(false);
  el("giveup").onclick = () => finishSearch(true);
  el("continue").onclick = () => {
    if (phase !== "writing") return;
    trial.writingMs = elapsed(writingTime);
    for (const id of ["evidence", "condition"]) trial[id] = el(id).value;
    for (const id of ["burden", "order"]) trial[id] = Number(el(id).value) || null;
    data.trials.push(trial);
    show("answer", false);
    show("screen", false);
    el("slide").replaceChildren();
    if (data.trials.length < packet.items.length) { ready(); return; }
    phase = "done";
    show("done", true);
    window.scrollTo(0, 0);
    focus("download");
  };
  el("download").onclick = () => {
    if (phase !== "done") return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: "application/json"}));
    const link = document.createElement("a");
    link.download = "response-" + data.session + ".json";
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  ready();
}
