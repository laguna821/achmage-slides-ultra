import type { Vault, TFile, MetadataCache } from "obsidian";
export interface Medium {
  src: string;
  label: string;
  width?: number;
  height?: number;
  actualWidth?: number;
  actualHeight?: number;
  unavailable?: boolean;
  revision?: string;
}
export function medium(src: string, alt: string): Medium {
  const parts = /^(?:(.*)\|)?(\d{1,5})(?:x(\d{1,5}))?$/u.exec(alt);
  return {
    src,
    label: parts ? parts[1] || "" : alt,
    ...(parts
      ? {
          width: +parts[2] || undefined,
          height: parts[3] ? +parts[3] : undefined,
        }
      : {}),
  };
}
const images = new WeakMap<Vault, Map<string, Resource>>();
const changes = new WeakMap<Vault, Map<string, string>>();
export function clearMedia(vault: Vault) {
  images.delete(vault);
}

/** Register once with the plugin's lifetime. Events also cover changes that
 * preserve both file size and mtime. Hosts without events use stat stamps. */
const links = new WeakMap<Vault, MetadataCache>();
export function attachMediaEvents(vault: Vault, metadata?: MetadataCache) {
  if (metadata) links.set(vault, metadata);
  if (typeof vault.on !== "function" || typeof vault.offref !== "function")
    return () => clearMedia(vault);
  const generations = new Map<string, string>();
  changes.set(vault, generations);
  let event = 0;
  const update = (path: string) => {
    if (!/\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(path)) return;
    generations.set(path, Date.now() + "/" + ++event);
    const cache = images.get(vault);
    if (cache) for (const [k, value] of cache)
      if (value.path === path) cache.delete(k);
  };
  const refs = [
    vault.on("create", (file) => update(file.path)),
    vault.on("modify", (file) => update(file.path)),
    vault.on("delete", (file) => update(file.path)),
    vault.on("rename", (file, old) => { update(old); update(file.path); }),
  ];
  return () => {
    for (const ref of refs) vault.offref(ref);
    clearMedia(vault);
    changes.delete(vault);
    links.delete(vault);
  };
}
type Resource = {
  path: string;
  uri: string;
  revision: string;
  width?: number;
  height?: number;
};
export function filesFor(vault: Vault, path: string) {
  return (key: string) => {
    let raw: string;
    try {
      raw = decodeURIComponent(key).split("#")[0].replaceAll("\\", "/");
    } catch {
      return;
    }
    if (!raw || /[:?]/.test(raw) || raw.includes("\0") || raw.startsWith("/"))
      return;
    const folder = path.split("/").slice(0, -1);
    for (const p of raw.split("/")) {
      if (p === "..") {
        if (!folder.length) return;
        folder.pop();
      } else if (p !== ".") {
        if (p.startsWith(".")) return;
        folder.push(p);
      }
    }
    if (!/\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(raw)) return;
    const target = vault.getFileByPath?.(folder.join("/")) ??
      (!raw.includes("..") && vault.getFileByPath?.(raw));
    if (target) return target;
    const linked = links.get(vault)?.getFirstLinkpathDest(raw, path);
    return linked && /\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(linked.name) ? linked : undefined;
  };
}
export const revision = (file: TFile, vault: Vault) =>
  JSON.stringify([file.path, file.stat?.mtime, file.stat?.size, changes.get(vault)?.get(file.path)]);
export async function loadResources(
  vault: Vault,
  sourcePath: string,
  keys: string[],
  signal?: AbortSignal,
) {
  const resources = new Map<string, Resource>();
  if (!keys.length) return resources;
  const resolve = filesFor(vault, sourcePath);
  let cache = images.get(vault);
  if (!cache) images.set(vault, (cache = new Map<string, Resource>()));
  const loaded = new Map<string, Promise<Resource | undefined>>();
  async function read(file: TFile) {
    const key = revision(file, vault);
    const known = file.stat && cache!.get(key);
    if (known) return known;
    try {
      const bytes = new Uint8Array(await vault.readBinary(file));
      const ext = file.name.split(".").pop()!.toLowerCase();
      let data = "";
      for (let i = 0; i < bytes.length; i += 16384)
        data += String.fromCharCode(...bytes.subarray(i, i + 16384));
      const uri =
        "data:image/" +
        (ext === "svg" ? "svg+xml" : ext === "jpg" ? "jpeg" : ext) +
        ";base64," +
        btoa(data);
      const r: Resource = { path: file.path, uri, revision: key };
      if (typeof Image !== "undefined") {
        const img = new Image();
        img.src = uri;
        await img.decode();
        r.width = img.naturalWidth;
        r.height = img.naturalHeight;
      }
      if (file.stat && uri.length < 2000000 && key === revision(file, vault)) {
        while (cache!.size >= 48) {
          const oldest: unknown = cache!.keys().next().value;
          if (typeof oldest !== "string") break;
          cache!.delete(oldest);
        }
        cache!.set(key, r);
      }
      return r;
    } catch {
      return;
    }
  }
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(keys.length, 4) }, async () => {
      while (cursor < keys.length) {
        signal?.throwIfAborted();
        const k = keys[cursor++],
          f = resolve(k);
        if (!f) continue;
        if (!loaded.has(f.path)) loaded.set(f.path, read(f));
        const value = await loaded.get(f.path);
        if (value) resources.set(k, value);
      }
    }),
  );
  return resources;
}

/** object-fit:contain leaves empty bands. Only the fitted rectangle counts. */
export function containedSize(w: number, h: number, width: number, height: number) {
  const scale = w && h ? Math.min(width / w, height / h) : 0;
  return { width: scale * w, height: scale * h, scale };
}

/** Keep a full overview and overlap neighboring crops by at least 8%.
 * The overview can share its page with a list, a heading or a caption. */
export function detailTiles(m: Medium, width: number, height: number, shownScale?: number) {
  const w = m.actualWidth ?? 0,
    h = m.actualHeight ?? 0;
  const W = Math.floor(width * 0.96),
    H = Math.floor(height * 0.86);
  if (!w || !h || !W || !H) return [];
  const overview = shownScale ?? Math.min(W / w, H / h);
  if (overview >= 0.52) return [];
  const cols = Math.min(3, Math.ceil((w * 0.83) / W)),
    rows = Math.min(3, Math.ceil((h * 0.83) / H));
  const scale = Math.min(
    1,
    ((1 + 0.91 * (cols - 1)) * W) / w,
    ((1 + 0.91 * (rows - 1)) * H) / h,
  );
  if (scale < 1.3 * overview) return [];
  const bw = Math.max(1, Math.floor(scale * w)),
    bh = Math.max(1, Math.floor(scale * h));
  const dx = Math.min(W, bw),
    dy = Math.min(H, bh);
  const nx = bw > dx ? cols : 1,
    ny = bh > dy ? rows : 1;
  return Array.from({ length: nx * ny }, (_, i) => ({
    w: dx,
    h: dy,
    size: bw + "px " + bh + "px",
    position:
      (100 * (i % nx)) / Math.max(1, nx - 1) +
      "% " +
      (100 * Math.floor(i / nx)) / Math.max(1, ny - 1) +
      "%",
    index: i + 1 + " / " + nx * ny,
  }));
}
