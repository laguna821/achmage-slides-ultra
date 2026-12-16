type Kind = "local" | "external" | "poster";
type Counts = { loaded: number; included: number; failed: number; blocked: number; cached: number };
export type MediaReport = Record<Kind, Counts> & {
  externalImages: boolean;
  domains: Record<string, number>;
};

/** One entry per distinct source and role. Keep the data URI only during composition. */
export interface MediaAsset {
  kind: Kind;
  domain?: string;
  uri?: string;
  disposition?: "blocked" | "cached";
}

export function mediaAsset(
  key: string,
  poster: boolean,
  uri?: string,
  disposition?: MediaAsset["disposition"],
): MediaAsset {
  const kind = poster ? "poster" : /^https?:/i.test(key) ? "external" : "local";
  let domain: string | undefined;
  if (kind !== "local") {
    try {
      domain = new URL(key).hostname.replace(/\.$/, "");
    } catch {
      // Malformed addresses count as blocked without copying any URL text.
    }
  }
  return { kind, domain, uri, disposition };
}

export function mediaReport(
  assets: MediaAsset[],
  pages: { html: string }[],
  externalImages: boolean,
): MediaReport {
  const counts = (): Counts => ({ loaded: 0, included: 0, failed: 0, blocked: 0, cached: 0 });
  const local = counts(), external = counts(), poster = counts();
  const totals = { local, external, poster };
  const domains = new Map<string, number>();
  const images = new Set<string>(), posters = new Set<string>();
  if (assets.some(item => item.uri)) {
    for (const { html } of pages) {
      for (const [, uri] of html.matchAll(/<img\b[^>]*\bsrc="(data:image\/[^"]+)"/g))
        images.add(uri);
      for (const [, uri] of html.matchAll(/class="asu-poster"[^>]*url\((data:image\/[^)]+)\)/g))
        posters.add(uri);
    }
  }
  for (const { kind, domain, uri, disposition } of assets) {
    const row = totals[kind];
    if (domain) domains.set(domain, (domains.get(domain) ?? 0) + 1);
    if (disposition === "blocked") row.blocked++;
    else if (!uri) row.failed++;
    else {
      row.loaded++;
      if (disposition === "cached") row.cached++;
      if ((kind === "poster" ? posters : images).has(uri)) row.included++;
    }
  }
  return { ...totals, externalImages, domains: Object.fromEntries(domains) };
}

function korean(doc: Document) {
  return (doc.documentElement.lang || navigator.language).startsWith("ko");
}

export function mediaPermission(enabled: boolean, doc: Document) {
  if (korean(doc)) return enabled ? "외부 이미지 허용" : "외부 이미지 차단";
  return enabled ? "External images on" : "External images off";
}

export function mediaSummary(report: MediaReport, doc: Document) {
  const { local, external, poster, domains } = report;
  const sum = (key: keyof Counts) => local[key] + external[key] + poster[key];
  const names = Object.entries(domains);
  const list = names.map(([name, n]) => name + " ×" + n);
  const parts = korean(doc) ? [
    `불러옴 ${sum("loaded")} (캐시 ${sum("cached")})`,
    `포함 ${sum("included")} (로컬 ${local.included}, 외부 ${external.included}, 동영상 표지 ${poster.included})`,
    `실패 ${sum("failed")}`, `차단 ${sum("blocked")}`, `도메인 ${names.length}`,
  ] : [
    `Loaded ${sum("loaded")} (cached ${sum("cached")})`,
    `Included ${sum("included")} (local ${local.included}, external ${external.included}, posters ${poster.included})`,
    `Failed ${sum("failed")}`, `Blocked ${sum("blocked")}`, `Domains ${names.length}`,
  ];
  return [mediaPermission(report.externalImages, doc), ...parts, ...list].join(" · ");
}
