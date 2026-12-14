/* global atlasCatalog */
"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s));
const current = () =>
  atlasCatalog.find((e) => e.key === location.hash.slice(1));
const family = { pele: "Pele", ztd: "ZTD", board: "복합 조판" };
const themes = {
  signature: "Signature",
  hallym: "Hallym",
  spectrum: "Energy Spectrum",
  bloom: "Energy Bloom",
};
let entry = current() || atlasCatalog.find((e) => e.key === "board-panel-3");
let theme = "spectrum",
  mode = "live",
  tab = entry.provider,
  matches = [];
const titleOf = (o) => (o.provider === "ztd" ? o.name : o.title);
const subtitle = (o) => (o.provider === "board" ? o.caption : o.kind);
const search = $("#search"),
  combo = $("#combo"),
  items = $("#items"),
  movie = $("video"),
  player = $("iframe"),
  code = $("pre");
function pressed(selector, key, value) {
  for (const b of $$(selector))
    b.setAttribute("aria-pressed", String(b.dataset[key] === value));
}
function filter() {
  const q = search.value.trim().toLowerCase();
  matches = atlasCatalog.filter((o) =>
    q
      ? [o.title, o.name, o.kind, o.provider, o.tip, o.caption]
          .join(" ")
          .toLowerCase()
          .includes(q)
      : o.provider === tab,
  );
  $("#count").textContent = matches.length
    ? (q ? "검색 결과 " : "예제 ") + matches.length + "개"
    : "검색 결과가 없습니다.";
  pressed("[data-filter]", "filter", q ? "" : tab);
  const keep = items.scrollTop;
  items.replaceChildren();
  combo.replaceChildren();
  for (const o of matches) {
    const b = document.createElement("button"),
      sub = document.createElement("span"),
      name = titleOf(o);
    b.textContent = name;
    sub.textContent = (q ? family[o.provider] + " · " : "") + subtitle(o);
    b.appendChild(sub);
    b.setAttribute("aria-pressed", String(o === entry));
    b.onclick = () => go(o);
    items.appendChild(b);
    const label = name + " · " + subtitle(o);
    combo.add(new Option(label, o.key, false, o === entry));
  }
  items.scrollTop = keep;
  const active = items.querySelector("[aria-pressed=true]");
  if (active && active.offsetHeight) {
    const top =
      active.getBoundingClientRect().top - items.getBoundingClientRect().top;
    if (top < 0 || top + active.offsetHeight > items.clientHeight)
      items.scrollTop += top - items.clientHeight * 0.38;
  }
}
function render() {
  const board = entry.provider === "board";
  if (board && mode === "film") mode = "live";
  const live = mode === "live",
    film = mode === "film";
  const path = entry.key + "-" + theme + ".html",
    clip = entry.key + ".mp4";
  document.title = titleOf(entry) + " · 도식 실험실";
  $("#source").textContent =
    family[entry.provider] + "　/　" + (board ? entry.caption : entry.kind);
  $("#title").textContent = titleOf(entry);
  $("[data-mode=film]").hidden = board;
  $(".tabs").style.gridTemplateColumns = board ? "repeat(2,1fr)" : "";
  pressed("[data-mode]", "mode", mode);
  pressed("[data-theme]", "theme", theme);
  $(".themes").hidden = !live;
  $("#filmed").hidden = live;
  $("#filmed").textContent = film
    ? themes[entry.theme] + " · 대표 조작 영상"
    : "수정 전 Markdown";
  $("#enlarge").hidden = mode === "text";
  $("#enlarge").href = film ? clip : path;
  $("#deck").href = "compare.html";
  $("#cue").textContent = board ? entry.caption + " · " + entry.tip : entry.tip;
  $("#detail").textContent =
    mode === "text"
      ? board
        ? "이 예제는 고밀도 모드가 자동 배치했습니다."
        : entry.provider === "ztd"
          ? "표의 열과 단위가 허용하는 후보 중 이 유형을 선택했습니다."
          : "도식은 원문 코드 블록에서 생성됩니다."
      : film
        ? "대표 영상은 한 테마로 녹화했습니다. 직접 조작에서 네 테마를 모두 볼 수 있습니다."
        : "두 항목의 비교는 Shift를 누르고 차례로 클릭하세요. 터치로는 항목을 누르고 ‘비교 +’를 선택하세요.";
  code.textContent = "## " + entry.title + "\n\n" + entry.md;
  code.hidden = mode !== "text";
  movie.hidden = !film;
  player.hidden = !live;
  if (!film) {
    movie.pause();
    if (movie.hasAttribute("src")) {
      movie.removeAttribute("src");
      movie.load();
    }
  } else if (movie.getAttribute("src") !== clip) {
    movie.src = clip;
    movie.load();
  }
  if (live && player.getAttribute("src") !== path) player.src = path;
  if (!live) player.removeAttribute("src");
}
function go(o, keep = false) {
  if (!o) return;
  entry = o;
  tab = o.provider;
  if (!keep) history.replaceState(null, "", "#" + entry.key);
  filter();
  render();
}
function step(i) {
  if (!matches.length) return;
  const at = matches.indexOf(entry);
  go(matches[at < 0 ? 0 : (at + i + matches.length) % matches.length]);
}
for (const b of $$("[data-theme]"))
  b.onclick = () => {
    theme = b.dataset.theme;
    render();
  };
for (const b of $$("[data-mode]"))
  b.onclick = () => {
    mode = b.dataset.mode;
    render();
  };
for (const b of $$("[data-filter]"))
  b.onclick = () => {
    search.value = "";
    const f = b.dataset.filter;
    items.scrollTop = 0;
    go(atlasCatalog.find((o) => o.provider === f));
  };
search.oninput = filter;
search.onkeydown = (e) => {
  if (e.key === "Enter" && matches.length) go(matches[0]);
  if (e.key === "Escape") {
    search.value = "";
    filter();
  }
};
combo.onchange = () => go(atlasCatalog.find((o) => o.key === combo.value));
$("#prev").onclick = () => step(-1);
$("#next").onclick = () => step(1);
window.addEventListener("hashchange", () => {
  if (current()) {
    search.value = "";
    go(current(), true);
  }
});
window.addEventListener("keydown", (e) => {
  if (
    e.target.closest("input,select,video,pre") ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  if (["ArrowLeft", "ArrowRight"].includes(e.key))
    step(e.key === "ArrowLeft" ? -1 : 1);
});
go(entry, true);
