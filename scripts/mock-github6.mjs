import { createHash } from "node:crypto";

// Synthetic only. No outbound requests. Share the fake Git database across API and Pages routes.
const setupKey = "github_pat_" + "S".repeat(32);
const dailyKey = "github_pat_" + "D".repeat(32);
const owner = "ultra-student";
const branch = "site/default";
const root = "https://talks.example.org/school/slides/";
const encode = (text) => new TextEncoder().encode(text);
const json = (value, status = 200) => ({ status, text: JSON.stringify(value) });
const hash = (type, bytes) =>
  createHash("sha1").update(`${type} ${bytes.length}\0`).update(bytes).digest("hex");

class LocalGitHub {
  blobs = new Map();
  trees = new Map();
  commits = new Map();
  requests = [];
  published = new Map();
  problems = [];
  writes = 0;
  patches = 0;
  accepted = 0;
  owner = owner;

  blob(bytes) {
    const sha = hash("blob", bytes);
    this.blobs.set(sha, Buffer.from(bytes));
    return sha;
  }

  tree(data) {
    const sha = hash("tree", Buffer.from(JSON.stringify(data)));
    this.trees.set(sha, data);
    return sha;
  }

  commit(message, entries, parent = this.head) {
    const tree = this.tree(entries);
    const sha = hash("commit", Buffer.from(JSON.stringify([message, tree, parent])));
    this.commits.set(sha, { sha, message, tree: { sha: tree }, parent });
    return sha;
  }

  entries(head = this.head) {
    if (!head) return {};
    return this.trees.get(this.commits.get(head).tree.sha);
  }

  put(path, text) {
    this.head = this.commit("Manual addition", { ...this.entries(), [path]: this.blob(encode(text)) });
  }

  bytes(path) {
    return this.blobs.get(this.entries()[path]);
  }

  /** Convert a browser request to a route.fulfill() payload. */
  response = async (request) => {
    const url = new URL(request.url);
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,OPTIONS",
      "access-control-allow-headers": "Accept,Authorization,Content-Type,X-GitHub-Api-Version,Cache-Control,Pragma",
      "cache-control": "no-store",
    };
    if (url.origin === "https://api.github.com") {
      if (request.method === "OPTIONS") return { status: 204, headers: cors, body: "" };
      const { status, text } = await this.api(request);
      return { status, headers: { ...cors, "content-type": "application/json" }, body: text };
    }
    if (!url.href.startsWith(root)) throw new Error("Unrecognized fixture origin or path");
    if (request.headers.authorization || request.headers.Authorization) this.problems.push("Token on public Pages");
    let path = url.pathname.slice(new URL(root).pathname.length);
    if (path.endsWith("/")) path += "index.html";
    const body = this.bytes(path);
    if (!body) return { status: 404, headers: cors, body: "Not found" };
    const media = {
      html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
      json: "application/json", png: "image/png", jpeg: "image/jpeg", jpg: "image/jpeg",
      gif: "image/gif", avif: "image/avif", webp: "image/webp", woff: "font/woff", woff2: "font/woff2",
    };
    const type = media[path.split(".").at(-1)] ?? "application/octet-stream";
    return { status: 200, headers: { ...cors, "content-type": type }, body };
  };

  read(path) {
    return this.blobs.get(this.entries()[path])?.toString("utf8");
  }

  create({ name, description, auto_init = true }) {
    this.meta = {
      name, description, owner: { login: owner }, id: 56789, default_branch: branch, private: false,
      permissions: { push: true }, has_pages: false,
    };
    if (auto_init) this.put("README.md", "# " + name + "\n" + description + "\n");
  }

  public = async (request) => {
    const url = new URL(request.url);
    this.requests.push({ host: url.host, path: url.pathname, method: request.method, public: true });
    if (Object.keys(request.headers).length || request.method !== "GET" || request.body ||
        !url.href.startsWith(root) || !url.searchParams.has("ultra") || url.href.includes(dailyKey))
      this.problems.push("Unexpected public request");
    if (this.offline) throw new Error("simulated offline");
    const path = url.origin + url.pathname;
    return this.published.get(path) ?? { status: 404, text: "missing" };
  };

  api = async (request) => {
    const url = new URL(request.url);
    const path = url.pathname;
    const { method, headers } = request;
    const authorization = headers.authorization ?? headers.Authorization;
    const setup = authorization === "Bearer " + setupKey;
    const data = request.body && JSON.parse(request.body);
    this.requests.push({ host: url.host, path, method, setup });
    if (method !== "GET") this.writes++;
    if (url.origin !== "https://api.github.com" || (!setup && authorization !== "Bearer " + dailyKey) ||
        [dailyKey, setupKey].some((token) => request.url.includes(token) || request.body?.includes(token)))
      this.problems.push("Unexpected GitHub request");
    if (this.revoked) return json({ message: dailyKey }, 401);
    if (!setup && (path === "/user/repos" || path.endsWith("/pages"))) {
      this.problems.push("Daily token requested setup permissions");
      return json({}, 403);
    }
    if (method === "GET" && path === "/user") return json({ login: this.owner });
    if (method === "POST" && path === "/user/repos") {
      if (this.meta || data.private !== false || !data.auto_init) this.problems.push("Unexpected creation");
      this.create(data);
      if (this.loseCreation) throw new Error("lost response");
      return json(this.meta, 201);
    }
    if (!this.meta) return json({}, 404);
    const repo = `/repos/${owner}/${this.meta.name}`;
    if (!path.startsWith(repo)) return json({}, 404);
    const relative = path.slice(repo.length);
    if (method === "PUT" && relative === "/contents/README.md") {
      if (this.denyWrite) return json({},403);
      if (this.head || "sha" in data || "branch" in data) return json({},422);
      this.put("README.md",Buffer.from(data.content,"base64").toString());
      if (this.loseBootstrap) throw Error("lost first commit response");
      return json({commit:{sha:this.head}},201);
    }
    if (method === "GET") {
      if (relative === "/branches") return json(this.head ? [{name:branch}] : []);
      if (relative.startsWith("/git/ref/heads/")&&!this.head) return json({},this.emptyStatus??409);
      if (relative === "") return json(this.meta);
      if (relative === "/pages") return this.pages ? json(this.pages) : json({}, 404);
      if (relative === "/git/ref/heads/" + branch) return json({ object: { sha: this.head } });
      const sha = relative.split("/").at(-1);
      if (relative.startsWith("/git/commits/")) return json(this.commits.get(sha));
      if (relative.startsWith("/git/trees/")) {
        if (url.searchParams.get("recursive") !== "1") this.problems.push("Missing recursive tree");
        return json({
          truncated: !!this.truncated,
          tree: Object.entries(this.trees.get(sha)).map(([path, sha]) =>
            ({ path, type: "blob", mode: "100644", sha })),
        });
      }
      if (relative.startsWith("/git/blobs/")) {
        const content = this.blobs.get(sha).toString("base64");
        return json({ sha, encoding: "base64", content: content.replace(/(.{60})/g, "$1\n") });
      }
      if (relative === "/commits") {
        const path = url.searchParams.get("path");
        const log = [];
        let current = url.searchParams.get("sha");
        while (current && log.length < Number(url.searchParams.get("per_page"))) {
          const { message, parent } = this.commits.get(current);
          if (this.entries(current)[path] !== (parent && this.entries(parent)[path])) {
            log.push({ sha: current, commit: { message } });
          }
          current = parent;
        }
        return json(log);
      }
    }
    if (method === "POST") {
      if (relative === "/pages") {
        this.meta.has_pages = true;
        this.pages = { ...data, html_url: root.slice(0, -1), public: true };
        if (this.loseCreation) throw new Error("lost response");
        return json(this.pages, 201);
      }
      if (this.denyWrite) return json({ message: dailyKey }, 403);
      if (relative === "/git/blobs") {
        const bytes = Buffer.from(data.content, data.encoding);
        if ([setupKey, dailyKey].some((token) => bytes.includes(token))) this.problems.push("Leaked token");
        return json({ sha: this.blob(bytes) }, 201);
      }
      if (relative === "/git/trees") {
        const copy = { ...this.trees.get(data.base_tree) };
        if (!this.trees.has(data.base_tree)) this.problems.push("Unbased tree");
        for (const { path, sha } of data.tree) {
          if (sha === null) delete copy[path];
          else copy[path] = sha;
        }
        return json({ sha: this.tree(copy) }, 201);
      }
      if (relative === "/git/commits") {
        const sha = this.commit(data.message, this.trees.get(data.tree), data.parents[0]);
        return json({ sha }, 201);
      }
    }
    if (method === "PATCH" && relative === "/git/refs/heads/" + branch) {
      this.patches++;
      if (data.force !== false) this.problems.push("Force push");
      const race = this.race;
      this.race = undefined;
      if (race) await race();
      if (this.commits.get(data.sha).parent !== this.head) return json({}, 422);
      if (this.lost === "before") {
        this.lost = "";
        throw new Error("network lost");
      }
      this.accepted++;
      this.head = data.sha;
      if (this.lost === "after") {
        this.lost = "";
        throw new Error("network lost");
      }
      return json({ object: { sha: this.head } });
    }
    this.problems.push(`No fake endpoint for ${method} ${relative}`);
    return json({}, 500);
  };
}

export function mockGitHub() {
  const repo = { owner, name: "ultraslide", id: 56789, branch, root };
  return { service: new LocalGitHub(), setupKey, dailyKey, root, owner, branch, repo };
}
