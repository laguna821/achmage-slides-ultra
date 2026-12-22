import { GitHub, GitHubError, deckUrl, type Repo } from "./github";
import { DeviceError, DeviceStore } from "./device";
import { showEditor } from "./studioEditor";
import { brand, button, confirmAction, element, notice, publicLink } from "./studioUI";
import { studioStyle } from "./studioStyle";
import { startFrame } from "./frame";

function field(form: HTMLElement, id: string, label: string, placeholder: string, required = true) {
  const row = element("label", "field", label);
  const input = element("input");
  input.type = "password";
  input.id = "studio-" + id;
  input.placeholder = placeholder;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.required = required;
  input.maxLength = 256;
  if (id !== "token") input.minLength = 12;
  row.append(input);
  form.append(row);
  return input;
}

function tokenField(parent: HTMLElement, required: boolean) {
  const input = field(parent, "token", "GitHub 세분화 토큰", "github_pat_…", required);
  parent.append(element("small", "", "이 저장소 하나만 선택하고 Contents에 읽기·쓰기 권한을 부여한 토큰을 사용하세요. 토큰은 GitHub API에만 전송됩니다."));
  return input;
}

function checkAddress(repo: Repo) {
  const root = new URL(repo.root);
  const url = new URL(location.href);
  const studio = new URL("studio/", root);
  const deck = url.searchParams.get("deck") ?? "";
  const page = url.searchParams.get("page") ?? "1";
  if (window.top !== window || !isSecureContext || url.protocol !== "https:" || root.origin !== url.origin ||
    !repo.root.endsWith("/") || root.username || root.password || root.hash || root.search ||
    url.username || url.password || url.hash || ![studio.pathname, studio.pathname + "index.html"].includes(url.pathname) ||
    !/^[0-9a-f]{16}$/.test(deck) || !/^[1-9]\d{0,5}$/.test(page) || url.searchParams.getAll("deck").length !== 1 ||
    url.searchParams.getAll("page").length > 1 || Array.from(url.searchParams.keys()).some(k => k !== "deck" && k !== "page"))
    throw new Error();
  return { deck, page: Number(page) };
}

function problem(message: string) {
  const panel = element("main", "lock");
  const info = element("div");
  info.append(brand(), element("h1", "", "편집기가 잠겼습니다"), element("p", "", message));
  panel.append(info);
  document.body.replaceChildren(panel);
}

export async function bootStudio(repo: Repo) {
  const style = element("style", "", studioStyle);
  document.head.append(style);
  const { deck, page } = checkAddress(repo);
  window.opener = null;
  const store = await DeviceStore.open(repo, token => new GitHub(token).verify(repo));
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(store.scope) : null;
  let generation = 0;
  let dispose = () => {};

  function lock(message = "", change = false, warning = false) {
    const view = ++generation;
    dispose();
    dispose = () => {};
    document.body.replaceChildren();
    void store.enrolled().then(enrolled => {
      if (view !== generation) return;
      const changing = change && enrolled;
      const shell = element("main", "lock");
      const info = element("section");
      const heading = changing ? "편집 비밀번호 변경" : enrolled ? "슬라이드 편집" : "이 기기 등록";
      info.append(brand(), element("h1", "", heading), element("p", "repo", repo.owner + " / " + repo.name),
        element("p", "", enrolled
          ? "이 브라우저의 비밀번호로 잠금을 풉니다. 10분 동안 사용하지 않으면 다시 잠깁니다."
          : "본인만 사용하는 브라우저에서 등록하세요. 토큰과 임시 초안은 이 브라우저에 암호화해 보관합니다. 사이트 데이터를 지우면 초안도 삭제됩니다."),
        publicLink(deckUrl(repo, deck), "공개 슬라이드 보기"));
      const form = element("form");
      form.autocomplete = "off";
      // No field names, no URL submission. The site also sets form-action 'none'.
      form.method = "post";
      let token: HTMLInputElement | undefined;
      if (!enrolled) token = tokenField(form, true);
      const password = field(form, "password", changing ? "현재 편집 비밀번호" : "편집 비밀번호", enrolled ? "이 브라우저의 비밀번호" : "12자 이상");
      if (!enrolled) form.append(element("small", "", "GitHub 비밀번호와 다르게 정하세요. 편집 비밀번호는 전송되지 않으며 공개 슬라이드의 열람은 제한하지 않습니다."));
      const replacement = changing ? field(form, "new", "새 편집 비밀번호", "12자 이상") : undefined;
      const confirm = (!enrolled || changing) ? field(form, "confirm", "비밀번호 확인", "같은 비밀번호를 한 번 더 입력") : undefined;
      if (enrolled && !changing) {
        const details = element("details");
        details.append(element("summary", "", "토큰이 만료되었나요?"));
        token = tokenField(details, false);
        form.append(details);
      }
      const status = element("p");
      status.id = "studio-status";
      status.setAttribute("role", "status");
      notice(status, message, warning ? "error" : "info");
      const submit = button("submit", changing ? "비밀번호 변경" : enrolled ? "잠금 해제" : "등록하고 편집하기", "primary");
      submit.type = "submit";
      form.append(status, submit);
      if (enrolled) {
        const minor = element("div", "minor");
        const toggle = button("change", changing ? "돌아가기" : "비밀번호 변경", "link");
        toggle.onclick = () => lock("", !changing);
        minor.append(toggle);
        if (!changing) {
          const forget = button("forget", "기기 등록 해제", "link");
          forget.onclick = () => confirmAction("기기 등록을 해제할까요?", "이 브라우저에서 해당 저장소의 토큰과 모든 임시 초안을 삭제합니다. 복구할 수 없습니다. GitHub 토큰 자체는 GitHub에서 별도로 폐기해야 합니다.", "등록 해제", () => {
            setBusy(true);
            void store.forget().then(() => {
              channel?.postMessage("changed");
              lock("기기 등록과 이 저장소의 임시 초안을 삭제했습니다.");
            }).catch(() => {
              setBusy(false);
              notice(status, "기기 등록을 해제하지 못했습니다. 사이트 데이터 설정을 확인하세요.", "error");
            });
          });
          minor.append(forget);
        }
        form.append(minor);
      }
      function setBusy(busy: boolean) {
        form.querySelectorAll("button,input").forEach(node => node.toggleAttribute("disabled", busy));
        form.setAttribute("aria-busy", String(busy));
      }
      async function enter() {
        if (submit.disabled || view !== generation) return;
        if (confirm && confirm.value !== (replacement ?? password).value) {
          notice(status, "비밀번호 확인란에 같은 비밀번호를 입력하세요.", "error");
          confirm.focus();
          return;
        }
        const previous = password.value;
        const next = replacement?.value;
        const credential = token?.value.trim();
        form.reset();
        setBusy(true);
        notice(status, "기기 잠금과 저장소 소유 권한을 확인하고 있습니다.", "pending");
        try {
          const session = await store.authorize(enrolled ? "unlock" : "enroll", previous, credential || undefined);
          if (view !== generation) return;
          if (next !== undefined) {
            await store.changePassword(session, previous, next);
            channel?.postMessage("changed");
            lock("비밀번호를 변경했습니다. 새 비밀번호로 잠금을 풀어 주세요.");
            return;
          }
          if (credential) channel?.postMessage("changed");
          await showEditor({
            repo, deck, page, store, session,
            current: () => view === generation,
            lock: (reason, error) => { if (view === generation) lock(reason, false, error); },
            onDispose: callback => { dispose = callback; },
          });
        } catch (error) {
          if (view !== generation) return;
          const message = error instanceof DeviceError || error instanceof GitHubError
            ? error.message : "슬라이드를 열지 못했습니다. 공개 주소와 네트워크 상태를 확인하세요.";
          if (error instanceof DeviceError && error.code === "password") {
            setBusy(false);
            notice(status, message, "error");
            password.focus();
          } else lock(message, changing, true);
        }
      }
      form.onsubmit = event => { event.preventDefault(); void enter(); };
      shell.append(info, form);
      document.body.replaceChildren(shell);
      dispose = () => form.reset();
    }).catch(() => { if (view === generation) problem("사이트 데이터 저장을 허용한 후 다시 열어 주세요."); });
  }

  if (channel) channel.onmessage = () => lock("다른 탭에서 기기 등록이 변경되었습니다.");
  window.addEventListener("pagehide", () => {
    generation++;
    dispose();
    dispose = () => {};
    document.body.replaceChildren();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) lock(); });
  lock();
}

function configured(value: unknown): value is Repo {
  if (!value || typeof value !== "object") return false;
  const config = value as Partial<Repo>;
  return typeof config.owner === "string" && typeof config.name === "string" && typeof config.branch === "string" &&
    typeof config.root === "string" && typeof config.id === "number" && Number.isSafeInteger(config.id) && config.id > 0;
}

async function start() {
  const config: unknown = JSON.parse(document.getElementById("studio-config")?.textContent ?? "null");
  if (!configured(config)) throw new Error();
  await bootStudio(config);
}

function ready() {
  if (window.parent!==window && location.href==="about:srcdoc" && document.getElementById("web-pager")) {
    startFrame();
    return;
  }
  void start().catch(error => problem(error instanceof DeviceError ? error.message :
    "주소나 브라우저를 확인할 수 없습니다. 공개 슬라이드의 ‘슬라이드 편집’에서 다시 열어 주세요."));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready, { once: true });
else ready();
