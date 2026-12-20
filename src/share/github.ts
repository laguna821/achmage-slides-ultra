/** GitHub REST only. A Transport must refuse redirects and must never log requests. */
export interface Repo {
  owner: string;
  name: string;
  id: number;
  branch: string;
  root: string;
}

export type Files = Record<string, Uint8Array>;
export interface Publication {
  revision: string | null;
  commit: string;
  url: string;
}

interface Request {
  url: string;
  method: "GET" | "POST" | "PATCH";
  headers: Record<string, string>;
  body?: string;
}

export type Transport = (request: Request) => Promise<{ status: number; text: string }>;

const messages = {
  auth: "GitHub 계정과 이 저장소의 쓰기 권한을 다시 확인하세요.",
  conflict: "게시본이 변경되었습니다. 최신본을 확인한 뒤 다시 진행하세요.",
  unsafe: "Ultra 등록 정보, 공개 저장소 또는 Pages 경로가 맞지 않아 중단했습니다.",
  network: "GitHub에 연결하지 못했습니다. 연결 상태를 확인하세요.",
  unknown: "저장 결과를 확인할 수 없습니다. 다시 게시하기 전에 공유 상태를 확인하세요.",
  api: "GitHub 요청이 처리되지 않았습니다. 권한과 저장소 상태를 확인하세요.",
  history: "복원할 이전 게시본을 찾지 못했습니다.",
};

export class GitHubError extends Error {
  readonly code: keyof typeof messages;
  readonly status?: number;

  constructor(code: keyof typeof messages, status?: number) {
    super(messages[code]);
    this.name = "GitHubError";
    this.code = code;
    this.status = status;
  }
}

interface Metadata {
  owner: { login: string };
  name: string;
  id: number;
  default_branch: string;
  permissions?: { push: boolean };
  private: boolean;
  archived?: boolean;
  disabled?: boolean;
  fork?: boolean;
  description?: string;
  has_pages?: boolean;
}

interface Pages {
  html_url: string;
  build_type?: string;
  source: { branch: string; path: string };
  public?: boolean;
}

interface Entry {
  path: string;
  type: string;
  mode: string;
  sha: string;
}

interface Snapshot {
  head: string;
  tree: string;
  entries: Map<string, Entry>;
}

interface History {
  sha: string;
  commit: { message: string };
}

interface Edit {
  path: string;
  sha: string | null;
  bytes?: Uint8Array;
}

const marker = ".ultraslide.json";
const description = "Achmage Slides Ultra 6 · Personal slides";
const brand = "assets/brand/titanium-gold.png";
const studio = ["studio/index.html", "studio/studio-6.js"];
const player = /^assets\/player\/v6-[a-zA-Z0-9_-]{1,128}\.(?:js|css|woff2?|png|webp|jpe?g|gif|avif)$/;
const identifier = /^[0-9a-f]{16}$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

// Both Studio and Obsidian need Fetch's redirect refusal for authenticated calls.
export const browser: Transport = async ({ url, ...init }) => {
  if (Object.keys(init.headers).some((name) => name.toLowerCase() === "authorization")) {
    check(new URL(url).origin === "https://api.github.com");
  }
  const result = await self.fetch(url, {
    ...init,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(60000),
  });
  return { status: result.status, text: await result.text() };
};

function check(condition: unknown, code: keyof typeof messages = "unsafe"): asserts condition {
  if (!condition) throw new GitHubError(code);
}

function parse<T>(text: string, code: keyof typeof messages = "api"): T {
  try {
    const parsed = JSON.parse(text) as T;
    check(parsed && typeof parsed === "object", code);
    return parsed;
  } catch {
    throw new GitHubError(code);
  }
}

function oid(value: string): string {
  check(typeof value === "string" && /^[0-9a-f]{40}$/.test(value), "api");
  return value;
}

function repository(owner: string, name: string): string {
  check(/^[a-zA-Z0-9-]{1,39}$/.test(owner));
  check(/^[a-zA-Z0-9_.-]{1,100}$/.test(name) && !/^\.+$/.test(name));
  return `/repos/${owner}/${name}`;
}

function branchPath(branch: string): string {
  check(typeof branch === "string" && branch.length && !branch.includes(".."));
  const parts = branch.split("/");
  check(parts.every((part) => part && part[0] !== "." && !/[\s\\?#]/.test(part)));
  return parts.map(encodeURIComponent).join("/");
}

function rootUrl(value: string): string {
  check(typeof value === "string" && /^https:\/\/[^\s?#\\]+$/i.test(value));
  let root: URL;
  try {
    root = new URL(value);
  } catch {
    throw new GitHubError("unsafe");
  }
  check(!root.username && !root.password && !root.port && root.hostname.includes("."));
  check(!/^[0-9.]+$/.test(root.hostname) && !/\.(?:localhost|local)$/.test(root.hostname));
  check(!/%(?:2e|2f|5c)/i.test(value) && !/(?:^|\/)\.\.?(?:\/|$)/.test(value));
  return root.href.endsWith("/") ? root.href : root.href + "/";
}

function indexPath(id: string): string {
  check(identifier.test(id));
  return `d/${id}/index.html`;
}

export function deckUrl(repo: Repo, id: string): string {
  return rootUrl(repo.root) + indexPath(id).slice(0, -"index.html".length);
}

function revisionOf(html: string): string {
  const head = html.split(/<\/head\s*>/i, 1)[0] ?? "";
  const matches = [...head.matchAll(/<meta\s+name=["']ultra-revision["']\s+content=["']([a-f0-9]{16})["']\s*\/?>/gi)];
  const value = matches[0]?.[1];
  check(matches.length === 1 && value && identifier.test(value));
  return value;
}

function decode(bytes: Uint8Array): string {
  try {
    return decoder.decode(bytes);
  } catch {
    throw new GitHubError("unsafe");
  }
}

function base64(bytes: Uint8Array): string {
  const blocks = [];
  // Keep all but the final chunk on a 3-byte boundary.
  for (let i = 0; i < bytes.length; i += 24576) {
    blocks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  }
  return blocks.join("");
}

// Git blob IDs let identical, already-installed assets skip the network entirely.
async function blobId(bytes: Uint8Array): Promise<string> {
  const prefix = encoder.encode(`blob ${bytes.length}\0`);
  const buffer = new Uint8Array(prefix.length + bytes.length);
  buffer.set(prefix);
  buffer.set(bytes, prefix.length);
  const digest = await crypto.subtle.digest("SHA-1", buffer);
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

function file(at: Snapshot, path: string): string | undefined {
  const entry = at.entries.get(path);
  if (entry) check(entry.type === "blob" && entry.mode === "100644");
  for (let i = path.indexOf("/"); i !== -1; i = path.indexOf("/", i + 1)) {
    const ancestor = at.entries.get(path.slice(0, i));
    check(!ancestor || ancestor.type === "tree");
  }
  return entry?.sha;
}

function validateRepo(meta: Metadata, owner: string, name: string, expected?: Repo): void {
  check(meta.owner?.login === owner && meta.name?.toLowerCase() === name.toLowerCase());
  check(Number.isSafeInteger(meta.id) && meta.id > 0 && !meta.archived && !meta.disabled);
  check(meta.private === false && !meta.fork);
  check(meta.permissions?.push === true, "auth");
  repository(owner, meta.name);
  branchPath(meta.default_branch);
  if (expected) {
    check(expected.owner === owner && expected.name === meta.name);
    check(expected.id === meta.id && expected.branch === meta.default_branch);
    check(rootUrl(expected.root) === expected.root);
  }
}

function registered(repo: Repo, text: string): void {
  const data = parse<Repo & { format: string }>(text, "unsafe");
  check(data.format === "ultraslide-6" && data.id === repo.id);
  check(data.owner === repo.owner && data.name === repo.name && data.branch === repo.branch);
  check(data.root === repo.root);
}

// Credentials are not object properties and cannot be included in serialized settings.
const tokens = new WeakMap<GitHub, string>();

export class GitHub {
  private readonly apiTransport: Transport;
  private readonly publicTransport: Transport;

  constructor(token: string, transport: Transport = browser, publicTransport: Transport = transport) {
    tokens.set(this, token.trim());
    this.apiTransport = transport;
    this.publicTransport = publicTransport;
  }

  private async api<T>(path: string, method: Request["method"] = "GET", data?: unknown): Promise<T> {
    const token = tokens.get(this);
    check(token && /^[A-Za-z0-9_-]+$/.test(token), "auth");
    check(path.startsWith("/"));
    const url = "https://api.github.com" + path;
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2026-03-10",
    };
    if (data !== undefined) headers["Content-Type"] = "application/json";
    let result;
    try {
      result = await this.apiTransport({ method, url, headers, body: JSON.stringify(data) });
    } catch {
      throw new GitHubError("network");
    }
    const { status, text } = result;
    if (status === 401 || status === 403) throw new GitHubError("auth", status);
    if (status < 200 || status >= 300) throw new GitHubError("api", status);
    return parse<T>(text);
  }

  private async maybe<T>(path: string): Promise<T | null> {
    try {
      return await this.api<T>(path);
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return null;
      throw error;
    }
  }

  async user(): Promise<string> {
    const data = await this.api<{ login: string }>("/user");
    check(data.login && /^[A-Za-z0-9-]{1,39}$/.test(data.login), "auth");
    return data.login;
  }

  private async snapshot(repo: Repo, pinned?: string): Promise<Snapshot> {
    const path = repository(repo.owner, repo.name);
    const head = pinned ? oid(pinned) : oid((await this.api<{ object: { sha: string } }>(
      `${path}/git/ref/heads/${branchPath(repo.branch)}`,
    )).object?.sha);
    const commit = await this.api<{ tree: { sha: string } }>(`${path}/git/commits/${head}`);
    const tree = oid(commit.tree?.sha);
    const listing = await this.api<{ tree: Entry[]; truncated: boolean }>(`${path}/git/trees/${tree}?recursive=1`);
    check(listing.truncated === false && Array.isArray(listing.tree));
    return { head, tree, entries: new Map(listing.tree.map((entry) => [entry.path, entry])) };
  }

  private async blob(repo: Repo, sha: string): Promise<string> {
    const path = repository(repo.owner, repo.name);
    const data = await this.api<{ content: string; encoding: string; sha: string }>(`${path}/git/blobs/${oid(sha)}`);
    check(data.sha === sha && data.encoding === "base64" && typeof data.content === "string", "api");
    try {
      const binary = atob(data.content);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return decode(bytes);
    } catch {
      throw new GitHubError("api");
    }
  }

  // Read-only preflight. GitHub enforces the PAT's actual Contents grant on write.
  // A daily token needs no permissions for creating repositories or configuring Pages.
  private async current(repo: Repo): Promise<Snapshot> {
    const owner = await this.user();
    check(repo.owner === owner, "auth");
    const meta = await this.api<Metadata>(repository(owner, repo.name));
    validateRepo(meta, owner, repo.name, repo);
    check(meta.has_pages !== false);
    const at = await this.snapshot(repo);
    const sha = file(at, marker);
    check(sha);
    registered(repo, await this.blob(repo, sha));
    return at;
  }

  async verify(repo: Repo): Promise<void> {
    await this.current(repo);
  }

  private async content(repo: Repo, at: Snapshot, id: string) {
    const sha = file(at, indexPath(id));
    if (!sha) return null;
    const html = await this.blob(repo, sha);
    return { html, revision: revisionOf(html) };
  }

  async read(repo: Repo, id: string): Promise<{ html: string; revision: string } | null> {
    indexPath(id);
    return this.content(repo, await this.current(repo), id);
  }

  private async initialize<T>(create: string, data: unknown, observe: string): Promise<T> {
    try {
      await this.api(create, "POST", data);
    } catch (error) {
      if (!(error instanceof GitHubError) || error.code === "auth") throw error;
      // On a race or lost response, observe the resource. Never replay its creation.
      const found = await this.maybe<T>(observe);
      if (found) return found;
      throw error.status && error.status < 500 ? error : new GitHubError("unknown");
    }
    return this.api<T>(observe);
  }

  async setup(name: string, files: Files | ((repo: Repo) => Promise<Files>), expected?: Repo): Promise<Repo> {
    const owner = await this.user();
    name = name.trim() || "ultraslide";
    const path = repository(owner, name);
    if (expected) check(owner === expected.owner && name === expected.name);
    let meta = await this.maybe<Metadata>(path);
    if (!meta) {
      check(!expected);
      meta = await this.initialize<Metadata>("/user/repos", {
        name, description, private: false, auto_init: true,
      }, path);
    }
    validateRepo(meta, owner, name, expected);
    const repo = { owner, name: meta.name, id: meta.id, branch: meta.default_branch, root: "" };
    const at = await this.snapshot(repo);
    const sha = file(at, marker);
    if (sha) {
      const text = await this.blob(repo, sha);
      repo.root = rootUrl(parse<Repo>(text, "unsafe").root);
      registered(repo, text);
      if (expected) check(repo.root === expected.root);
    } else {
      // The only recoverable gap between auto_init and installing the marker.
      const readme = file(at, "README.md");
      check(!expected && meta.description === description && at.entries.size === 1 && readme);
      const lines = (await this.blob(repo, readme)).trim().split(/\r?\n/).filter(Boolean);
      check(lines.length === 2 && lines[0] === "# " + repo.name && lines[1] === description);
    }
    const pagesPath = path + "/pages";
    let pages = await this.maybe<Pages>(pagesPath);
    if (!pages) {
      check(meta.has_pages !== true);
      pages = await this.initialize<Pages>(pagesPath, {
        build_type: "legacy", source: { branch: repo.branch, path: "/" },
      }, pagesPath);
    }
    // GitHub's legacy site response can omit build_type, but source is required.
    check((pages.build_type === undefined || pages.build_type === "legacy") &&
      pages.source?.branch === repo.branch && pages.source.path === "/");
    check(pages.public !== false);
    const root = rootUrl(pages.html_url);
    check(!repo.root || repo.root === root);
    repo.root = root;
    const shared = typeof files === "function" ? await files({ ...repo }) : files;
    check([...studio, brand].every((key) => shared[key]?.length));
    check(Object.keys(shared).every((key) => studio.includes(key) || key === brand || player.test(key)));
    const edits = await this.prepare(at, {
      ...shared,
      ".nojekyll": new Uint8Array(),
      [marker]: encoder.encode(JSON.stringify({ format: "ultraslide-6", ...repo }) + "\n"),
    });
    await this.commit(repo, at, edits, "Ultra 6 setup");
    return repo;
  }

  private async prepare(at: Snapshot, files: Files): Promise<Edit[]> {
    const edits: Edit[] = [];
    const token = tokens.get(this);
    check(token, "auth");
    for (const [path, input] of Object.entries(files)) {
      check(input instanceof Uint8Array && input.length <= 100 * 1024 * 1024);
      const bytes = input.slice();
      if (/\.(?:html|js|css|json)$/.test(path)) {
        const text = decode(bytes);
        check(token.length < 12 || !text.includes(token));
        check(!/(?:github_pat_|gh[pousr]_)[a-zA-Z0-9_]{30,}/.test(text));
      }
      const sha = await blobId(bytes);
      const old = file(at, path);
      if (old === sha) continue;
      check(!old || !player.test(path));
      edits.push({ path, sha, bytes });
    }
    return edits;
  }

  private async commit(repo: Repo, at: Snapshot, edits: Edit[], message: string): Promise<string> {
    if (!edits.length) return at.head;
    const path = repository(repo.owner, repo.name);
    for (const edit of edits) {
      if (!edit.bytes) continue;
      const blob = await this.api<{ sha: string }>(path + "/git/blobs", "POST", {
        encoding: "base64", content: base64(edit.bytes),
      });
      check(blob.sha === edit.sha, "api");
    }
    const tree = edits.map(({ path, sha }) => ({ path, type: "blob", mode: "100644", sha }));
    // At most one rebase, only after an explicit non-fast-forward rejection.
    for (let attempt = 0; ; attempt++) {
      const next = await this.api<{ sha: string }>(path + "/git/trees", "POST", { base_tree: at.tree, tree });
      const created = await this.api<{ sha: string }>(path + "/git/commits", "POST", {
        message, parents: [at.head], tree: oid(next.sha),
      });
      const sha = oid(created.sha);
      try {
        const ref = await this.api<{ object: { sha: string } }>(
          `${path}/git/refs/heads/${branchPath(repo.branch)}`, "PATCH", { sha, force: false },
        );
        check(ref.object?.sha === sha, "unknown");
        return sha;
      } catch (error) {
        if (!(error instanceof GitHubError) || error.code === "auth") throw error;
        const refused = error.status === 409 || error.status === 422;
        if (!refused && error.status && error.status < 500) throw error;
        const latest = await this.snapshot(repo).catch(() => null);
        check(latest, "unknown");
        if (latest.head === sha) return sha;
        if (latest.head !== at.head && edits.every((edit) => (file(latest, edit.path) ?? null) === edit.sha)) {
          return latest.head;
        }
        check(refused, "unknown");
        check(!attempt && latest.head !== at.head && file(latest, marker) === file(at, marker), "conflict");
        check(edits.every((edit) => {
          const now = file(latest, edit.path);
          return now === file(at, edit.path) || now === edit.sha;
        }), "conflict");
        at = latest;
      }
    }
  }

  async publish(repo: Repo, id: string, base: string | null, files: Files): Promise<Publication> {
    const path = indexPath(id);
    check(base === null || identifier.test(base));
    check(Object.keys(files).every((key) => key === path || key === brand || player.test(key)));
    const bytes = files[path]?.slice();
    check(bytes);
    const revision = revisionOf(decode(bytes));
    const at = await this.current(repo);
    const edits = await this.prepare(at, { ...files, [path]: bytes });
    // Only setup can replace an installed brand image shared by other decks.
    check(!file(at, brand) || !edits.some((edit) => edit.path === brand));
    const url = deckUrl(repo, id);
    if (!edits.length) return { revision, commit: at.head, url };
    // A reused revision may only describe the exact same, already-installed files.
    const current = (await this.content(repo, at, id))?.revision ?? null;
    check(current === base && current !== revision, "conflict");
    const commit = await this.commit(repo, at, edits, `Ultra 6 publish ${id} ${revision}`);
    return { revision, commit, url };
  }

  async stop(repo: Repo, id: string, base: string): Promise<Publication> {
    const path = indexPath(id);
    check(identifier.test(base));
    const at = await this.current(repo);
    const current = await this.content(repo, at, id);
    check(!current || current.revision === base, "conflict");
    const commit = current
      ? await this.commit(repo, at, [{ path, sha: null }], `Ultra 6 stop ${id}`)
      : at.head;
    return { revision: null, commit, url: deckUrl(repo, id) };
  }

  private async history(repo: Repo, id: string, sha: string): Promise<History[]> {
    const path = repository(repo.owner, repo.name);
    const query = new URLSearchParams({ path: indexPath(id), sha: oid(sha), per_page: "3" });
    const items = await this.api<History[]>(`${path}/commits?${query.toString()}`);
    check(Array.isArray(items) && items.length, "history");
    return items;
  }

  async restore(repo: Repo, id: string, base: string | null): Promise<Publication> {
    const path = indexPath(id);
    check(base === null || identifier.test(base));
    const at = await this.current(repo);
    const current = (await this.content(repo, at, id))?.revision ?? null;
    let log = await this.history(repo, id, at.head);
    const restored = new RegExp(`^Ultra 6 restore ${id} ([0-9a-f]{16}|-) ([0-9a-f]{40})$`);
    const from = restored.exec(log[0].commit.message);
    if (current !== base) {
      check(from && from[1] === (base ?? "-") && current, "conflict");
      return { revision: current, commit: log[0].sha, url: deckUrl(repo, id) };
    }
    // Follow the original publish, not the rollback commit. Consecutive restores
    // walk C → B → A instead of toggling between C and B.
    if (from) log = await this.history(repo, id, from[2]);
    const previous = log.slice(1).find((entry) => entry.commit.message !== `Ultra 6 stop ${id}`);
    check(previous, "history");
    const pointer = restored.exec(previous.commit.message);
    const publication = pointer ? (await this.history(repo, id, pointer[2]))[0] : previous;
    const source = oid(publication.sha);
    const match = new RegExp(`^Ultra 6 publish ${id} ([0-9a-f]{16})$`).exec(publication.commit.message);
    check(match, "history");
    const historic = await this.snapshot(repo, source);
    const sha = file(historic, path);
    check(sha, "history");
    const revision = revisionOf(await this.blob(repo, sha));
    check(revision === match[1] && revision !== current, "history");
    const commit = await this.commit(repo, at, [{ path, sha }], `Ultra 6 restore ${id} ${base ?? "-"} ${source}`);
    return { revision, commit, url: deckUrl(repo, id) };
  }

  async live(repo: Repo, id: string, revision: string | null, assets: string[] = []): Promise<boolean> {
    const url = deckUrl(repo, id);
    check(revision === null || identifier.test(revision));
    check(assets.every((path) => path === brand || player.test(path)));
    const get = (url: string) => this.publicTransport({
      url: url + "?ultra=" + crypto.randomUUID(), method: "GET", headers: {},
    });
    try {
      const page = await get(url);
      if (revision === null) return page.status === 404 || page.status === 410;
      if (page.status !== 200 || revisionOf(page.text) !== revision) return false;
      for (const asset of new Set(assets)) {
        const result = await get(rootUrl(repo.root) + asset);
        if (result.status !== 200 || !result.text.length) return false;
      }
      return true;
    } catch {
      return false;
    }
  }
}
