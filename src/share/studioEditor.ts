import { DeviceError, type DeviceStore, type Session } from "./device";
import { GitHub, GitHubError, browser, deckUrl } from "./github";
import type { Repo } from "./github";
import { mountEditor, buildWebUpdate } from "./frame";
import { mountStudio } from "../studio7/editor";
import type { Project } from "../studio7/scene";
import { publicFont } from "./web";
import { fullDraft, isDraft7, isPublic7, openPublic7, restoreDraft7, sharedFiles } from "./shared7";
import { element, brand, button, confirmAction, notice, publicLink } from "./studioUI";

interface Options {
  repo: Repo;
  deck: string;
  page: number;
  store: DeviceStore;
  session: Session;
  current: () => boolean;
  lock: (reason: string, error?: boolean) => void;
  onDispose: (callback: () => void) => void;
}

interface Update {
  html: string;
  assets: string[];
  sequence: number;
}

const idle = 10 * 60_000;

function download(deck: string, drafts: unknown) {
  confirmAction("초안을 내려받을까요?", "변경 내용이 암호화되지 않은 JSON 파일로 저장됩니다. 안전한 개인 기기에만 보관하세요.", "내려받기", () => {
    const file = new Blob([JSON.stringify({ deck, drafts }, null, 2)], { type: "application/json" });
    const link = element("a");
    link.href = URL.createObjectURL(file);
    link.download = "slide-draft-" + deck + ".json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  });
}

export async function showEditor(options: Options) {
  const { repo, deck, store, session, current, lock } = options;
  let deadline = Date.now() + idle;
  let timer = 0;
  type Quick=ReturnType<typeof mountEditor>;
  type Editor=Pick<Quick,"page"|"flush"|"destroy">&{snapshot:()=>unknown;capture?:Quick["capture"];project?:()=>Project};
  let frame: Editor | undefined;
  let changes = 0;
  let saved = 0;
  // The current field or preview still lives inside the isolated frame. It
  // becomes part of the encrypted draft only after the editor accepts it.
  let editing = false;
  let busy = false;
  let conflict = false;
  let disposed = false;
  let unresolved: Update | undefined;
  let pending: { revision: string; assets: string[] } | undefined;
  let pollTimer = 0;
  let pollCount = 0;
  const listeners = new AbortController();

  function active() {
    if (disposed || !current()) return false;
    if (Date.now() < deadline) return true;
    lock("10분 동안 사용하지 않아 잠겼습니다." + (editing || saved < changes ? " 저장되지 않은 변경이 있을 수 있습니다." : ""));
    return false;
  }
  function touch() {
    if (!active()) return;
    deadline = Date.now() + idle;
    window.clearTimeout(timer);
    timer = window.setTimeout(expire, idle);
  }
  function expire() {
    if (active()) timer = window.setTimeout(expire, Math.max(1, deadline - Date.now()));
  }
  function failClosed(error: unknown) {
    if (!active()) return true;
    if ((error instanceof DeviceError && error.code === "expired") ||
        (error instanceof GitHubError && (error.code === "auth" || error.code === "unsafe"))) {
      lock(error.message, true);
      return true;
    }
    return false;
  }

  options.onDispose(() => {
    disposed = true;
    window.clearTimeout(timer);
    listeners.abort();
    frame?.destroy();
    frame = undefined;
    window.clearTimeout(pollTimer);
  });
  // Check the local grant again before every authenticated write in the
  // multi-request Git transaction, even if another tab forgot this device.
  const github = new GitHub(session.token, async request => {
    if (!active()) throw new Error();
    if (request.method !== "GET") {
      try { await store.assertActive(session); }
      catch (error) { failClosed(error); throw error; }
    }
    if (!active()) throw new Error();
    return browser(request);
  }, browser);
  touch();
  const remote = await github.read(repo, deck);
  if (!remote) throw new DeviceError("draft", "공유가 중지되었거나 이 슬라이드를 찾을 수 없습니다.");
  let revision = remote.revision;
  let html = remote.html;
  const draft = await store.load(session, deck, revision);
  const old = (await store.revisions(session, deck)).filter(id => id !== revision);
  await store.assertActive(session);
  if (!active()) return;
  let snapshot = draft.snapshot;
  let tag = draft.tag;
  let dirty = tag !== null && !(isDraft7(snapshot)&&snapshot.checkpoint);
  let writing: Promise<void> | undefined;
  let unsaved = false;

  const shell = element("main", "workbench");
  const bar = element("header", "bar");
  const leave = button("lock", "잠금");
  const publish = button("publish", "변경사항 게시", "primary");
  const full=button("full","Studio 7 전체 편집");
  bar.append(brand(), publicLink(deckUrl(repo, deck), "공개본 보기"), full, leave, publish);
  const progress = element("div", "progress");
  const draftStatus = element("span");
  draftStatus.id = "studio-draft";
  draftStatus.setAttribute("role", "status");
  const status = element("span");
  status.id = "studio-status";
  status.setAttribute("role", "status");
  const check = button("check", "웹 반영 확인");
  const backup = button("backup", "초안 내려받기");
  const discard = button("discard", "초안 버리기");
  const older = button("older", "이전 버전 초안 " + old.length + "건 보관");
  older.hidden = !old.length;
  progress.append(draftStatus, status, check, backup, discard, older);
  const container = element("section");
  container.id = "studio-editor";
  container.setAttribute("aria-label", "슬라이드 편집 영역");
  shell.append(bar, progress, container);
  document.body.replaceChildren(shell);
  notice(draftStatus, dirty ? "이 기기의 임시 초안을 복원했습니다." : "현재 게시본");
  if (old.length) notice(status, "이전 버전 초안은 적용하지 않고 보관했습니다.");

  function refresh() {
    publish.disabled = (!dirty && !editing) || busy || conflict || !!unresolved;
    container.inert = busy;
    full.disabled=busy||conflict||!!unresolved;
    full.hidden=!frame?.capture;
    check.hidden = !pending && !unresolved;
    check.textContent = unresolved ? "GitHub 저장 확인" : "웹 반영 확인";
    check.disabled = busy;
    backup.hidden = !dirty || (!conflict && !unsaved && !unresolved);
    discard.hidden = !dirty || conflict || !!unresolved;
    discard.disabled = busy;
  }

  function draftNotice() {
    if (unsaved || conflict) return;
    if (editing) notice(draftStatus, "편집 중 · 적용 후 임시 저장", "pending");
    else if (saved === changes) notice(draftStatus, dirty ? "이 기기에 임시 저장됨" : "현재 게시본");
    else notice(draftStatus, "임시 저장 중…", "pending");
  }

  function reportStorage(error: unknown) {
    if (failClosed(error)) return;
    unsaved = true;
    if (error instanceof DeviceError && error.code === "concurrent") conflict = true;
    notice(draftStatus, error instanceof DeviceError ? error.message : "임시 저장에 실패했습니다. 초안을 파일로 보관하세요.", "error");
    refresh();
  }

  // Only one encryption/write can be in flight. Coalesce intermediate
  // snapshots, always persisting the most recent input before going idle.
  async function drain() {
    while (saved !== changes) {
      const version = changes;
      try {
        tag = await store.save(session, deck, revision, snapshot, tag);
        saved = version;
        unsaved = false;
        if (saved === changes) draftNotice();
      } catch (error) {
        reportStorage(error);
        if (version === changes || conflict) break;
      }
    }
    writing = undefined;
    refresh();
  }

  function changed(value: unknown) {
    if (!active()) return;
    touch();
    // The bridge returns a map of non-empty per-page adjustments. Undoing
    // the last change should clear its draft, not publish a fresh revision.
    dirty = !!value && typeof value === "object" && Object.keys(value).length > 0;
    snapshot = dirty ? value : undefined;
    changes++;
    draftNotice();
    refresh();
    writing ??= drain();
  }

  // Fetch author-selected public images through img-src. Do not broaden the
  // editor's authenticated connect-src policy or send a GitHub token.
  async function loadImage(url:string){
    const image=element("img");
    image.crossOrigin="anonymous";
    image.referrerPolicy="no-referrer";
    image.src=url;
    try{
      await image.decode();
      if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>16000000)throw Error();
      const canvas=element("canvas");
      canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      canvas.getContext("2d")!.drawImage(image,0,0);
      const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,"image/png"));
      if(!blob||blob.size>16*1024*1024)throw Error();
      return {mime:"image/png",data:new Uint8Array(await blob.arrayBuffer())};
    }catch{throw Error("외부 이미지를 읽지 못했습니다. 이미지 파일을 선택해 주세요.")}
  }
  function mountFull(project:Project,page:number){
    const host=element("div");
    host.id="studio7";
    const studio=mountStudio(host,{initial:project,page:page-1,font:publicFont,remoteImage:loadImage,shared:{
      changed:next=>changed(fullDraft(next)),
      save:async()=>{
        if(!active()||conflict)throw Error("다시 잠금을 해제하고 초안을 확인해 주세요.");
        if(saved!==changes)writing??=drain();
        await writing;
        if(saved!==changes||unsaved)throw Error("초안을 저장하지 못했습니다. 파일 메뉴에서 사본을 내려받으세요.");
      }
    }});
    frame?.destroy();
    container.replaceChildren(host);
    editing=false;
    frame={
      project:studio.project,page:()=>studio.page()+1,snapshot:()=>snapshot,
      flush:async()=>{
        const shadow=host.shadowRoot;
        (shadow?.activeElement as HTMLElement|null)?.blur();
        await Promise.resolve();
        if(shadow?.querySelector('[role="dialog"],dialog[open],.modal,.player'))throw Error("편집을 마쳐 주세요.");
      },
      destroy:()=>{studio.destroy();host.remove()}
    };
    refresh();
  }

  full.onclick=()=>{
    const quick=frame;
    if(!active()||busy||!quick?.capture)return;
    const capture=quick.capture;
    busy=true;refresh();
    notice(status,"공개 장표와 이미지를 불러오는 중…","pending");
    void (async()=>{
      await quick.flush();
      if(editing||!active()||frame!==quick)return;
      const project=await capture();
      if(!active()||frame!==quick)return;
      mountFull(project,quick.page());
      notice(status,"공개본에서 가져왔습니다. 원표가 없는 도표는 그림으로 열립니다. 게시 전 배치를 확인하세요.");
    })().catch(()=>{
      if(active())notice(status,"전체 편집을 열지 못했습니다. 진행 중인 편집을 마치고 이미지와 연결 상태를 확인하세요. 공개본은 유지됩니다.","error");
    }).finally(()=>{busy=false;refresh()});
  };

  async function mount(page: number) {
    if(isDraft7(snapshot)||isPublic7(html)){
      const project=isDraft7(snapshot)?await restoreDraft7(snapshot):await openPublic7(html,deckUrl(repo,deck));
      if(active())mountFull(project,page);
      return;
    }
    frame?.destroy();
    editing = false;
    container.replaceChildren();
    frame = mountEditor(container, html, page, snapshot, changed, touch, deckUrl(repo, deck), pending => {
      if (!active() || editing === pending) return;
      editing = pending;
      draftNotice();
      refresh();
    });
    refresh();
  }

  async function live() {
    const target = pending;
    if (!active() || !target) return;
    window.clearTimeout(pollTimer);
    check.disabled = true;
    const ok = await github.live(repo, deck, target.revision, target.assets).catch(() => false);
    if (!active() || pending !== target) return;
    if (ok) pending = undefined;
    else if (pollCount<5) {
      pollCount++;
      pollTimer=window.setTimeout(()=>{void live();},pollCount*4000);
    }
    notice(status, ok ? "웹 반영 완료" : "GitHub 저장 완료 · 웹 반영 대기 중", ok ? "ok" : "pending");
    refresh();
  }

  function stale() {
    conflict = true;
    notice(status, "다른 게시본이 있습니다. 초안을 내려받고 최신본을 다시 열어 주세요.", "error");
    refresh();
  }

  async function committed(update: Update, next: string) {
    unresolved = undefined;
    pending = { revision: next, assets: update.assets };
    pollCount=0;
    notice(status, "GitHub 저장 완료 · 웹 반영 확인 중", "pending");
    // Never clear an edit that arrived after the publish snapshot, including
    // queued frame messages and writes that race another tab.
    await writing;
    if (!active()) return;
    let retained:typeof tag=null;
    const checkpoint=isDraft7(snapshot)?{...snapshot,checkpoint:true}:undefined;
    if(!editing&&changes===update.sequence&&checkpoint){
      try{retained=await store.save(session,deck,next,checkpoint,null)}
      catch(error){
        if(failClosed(error))return;
        // The publication succeeded, but the private media must not be deleted.
        conflict=true;busy=false;refresh();
        notice(draftStatus,"게시는 완료되었습니다. 기기의 이전 초안을 유지했습니다. 사본을 내려받고 다시 열어 주세요.","error");
        void live();return;
      }
    }
    if (!editing && changes === update.sequence && tag !== null) {
      try { tag = await store.save(session, deck, revision, undefined, tag); }
      catch (error) {
        if (failClosed(error)) return;
        notice(draftStatus, "기기에 남은 이전 버전의 초안을 삭제하지 못했습니다.", "error");
      }
    }
    if (!active()) return;
    if (!editing && changes === update.sequence) {
      const page = frame?.page() ?? options.page;
      revision = next;
      html = update.html;
      dirty = false;
      snapshot = checkpoint;
      saved = changes;
      tag = retained;
      unsaved = false;
      if (draftStatus.dataset.level !== "error") notice(draftStatus, "현재 게시본");
      try { await mount(page); }
      catch { lock("GitHub에 저장했습니다. 새 버전을 편집하려면 다시 열어 주세요.", true); return; }
    } else {
      conflict = true;
      notice(draftStatus, "게시 이후의 추가 편집을 이전 버전 초안으로 유지합니다. 파일로 보관한 후 최신본을 열어 주세요.", "error");
    }
    busy = false;
    refresh();
    void live();
  }

  async function send() {
    if (!active() || !frame || publish.disabled) return;
    busy = true;
    pending = undefined;
    refresh();
    notice(status, "게시 중…", "pending");
    let update: Update | undefined;
    try {
      // Wait for the sandbox to commit any focused text and acknowledge
      // earlier edits before taking the immutable publish snapshot.
      const accepted = await frame.flush().then(() => true, () => false);
      if (!active()) return;
      if (!accepted || editing) {
        notice(status, "게시를 보류했습니다. 마지막 편집을 적용하거나 취소하세요. 기존 초안은 유지됩니다.", "error");
        return;
      }
      const value: unknown = frame.snapshot();
      if (value !== undefined && JSON.stringify(value) !== JSON.stringify(snapshot)) changed(value);
      if (!dirty) {
        notice(status, "게시할 변경이 없습니다.");
        return;
      }
      const sequence = changes;
      const files = frame.project ? await sharedFiles(document,repo,deck,frame.project()) : await buildWebUpdate(html, snapshot, deck);
      const index = "d/" + deck + "/index.html";
      if (!files[index]?.length) throw new Error();
      update = {
        html: new TextDecoder("utf-8", { fatal: true }).decode(files[index]),
        assets: Object.keys(files).filter(name => name !== index),
        sequence,
      };
      await writing;
      if (conflict || !active()) return;
      await store.assertActive(session);
      const result = await github.publish(repo, deck, revision, files);
      if (!result.revision) throw new GitHubError("unknown");
      if (active()) await committed(update, result.revision);
    } catch (error) {
      if (failClosed(error)) return;
      if (error instanceof GitHubError && error.code === "conflict") stale();
      else if (error instanceof GitHubError && error.code === "unknown" && update) {
        unresolved = update;
        notice(status, "저장 결과를 확인하지 못했습니다. 다시 게시하기 전에 GitHub 저장을 확인하세요.", "error");
      } else {
        notice(status, error instanceof GitHubError ? error.message : "게시할 변경을 확인하지 못했습니다. 초안은 유지됩니다.", "error");
      }
    } finally {
      busy = false;
      refresh();
    }
  }

  async function observe() {
    const attempt = unresolved;
    if (!active() || busy) return;
    if (!attempt) return live();
    busy = true;
    refresh();
    try {
      const result = await github.read(repo, deck);
      if (!active()) return;
      if (result?.html === attempt.html) await committed(attempt, result.revision);
      else {
        unresolved = undefined;
        if (result?.revision !== revision) stale();
        else notice(status, "GitHub에 직전 버전이 남아 있습니다. 변경사항을 다시 게시할 수 있습니다.");
      }
    } catch (error) {
      if (!failClosed(error)) notice(status, "저장 결과를 확인하지 못했습니다. 잠시 후 다시 확인하세요.", "error");
    } finally {
      busy = false;
      refresh();
    }
  }

  leave.onclick = () => {
    const leaveNow = () => lock("편집기를 잠갔습니다.");
    if (editing || unsaved || saved < changes)
      confirmAction("지금 잠글까요?", "저장되지 않은 변경을 잃을 수 있습니다.", "잠금", leaveNow);
    else leaveNow();
  };
  discard.onclick = () => confirmAction("이 초안을 버릴까요?", "이 슬라이드에서 게시하지 않은 변경을 지우고 마지막 게시본으로 돌아갑니다.", "초안 버리기", () => {
    if (!active() || busy || conflict || unresolved || !frame) return;
    const page = frame.page();
    changed(undefined);
    busy=true;refresh();
    void mount(page).catch(()=>lock("공개본을 다시 열어 주세요.",true)).finally(()=>{busy=false;refresh()});
  });
  backup.onclick = () => { if (active()) download(deck, [{ revision, snapshot }]); };
  older.onclick = () => {
    if (!active()) return;
    void Promise.all(old.map(async version => ({
      revision: version, snapshot: (await store.load(session, deck, version)).snapshot,
    }))).then(drafts => { if (active()) download(deck, drafts); }).catch(error => {
      if (!failClosed(error)) notice(status, "이전 초안을 불러오지 못했습니다. 기기의 초안은 유지됩니다.", "error");
    });
  };
  publish.onclick = () => {
    if(frame?.project&&!isPublic7(html)){
      confirmAction("같은 주소에 Studio 7로 게시할까요?",
        "이전 공개본의 글꼴, 배치, 링크와 일부 효과가 달라질 수 있습니다. 표·차트 데이터와 도식이 공개됩니다. 발표 화면을 먼저 확인하세요. 기존 버전은 공유 관리에서 복원할 수 있습니다.",
        "같은 주소에 게시",()=>{void send()});
    }else void send();
  };
  check.onclick = () => { void observe(); };
  for (const event of ["keydown", "pointerdown", "wheel"]) {
    window.addEventListener(event, touch, { signal: listeners.signal, passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && active()) void store.assertActive(session).catch(error => {
      if (!failClosed(error)) lock("기기 등록을 확인하지 못했습니다.", true);
    });
  }, { signal: listeners.signal });
  window.addEventListener("beforeunload", event => {
    if (editing || busy || saved < changes) {
      event.preventDefault();
    }
  }, { signal: listeners.signal });
  await mount(options.page);
}
