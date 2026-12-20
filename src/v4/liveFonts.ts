// Only the plugin's registered programmatic faces can be reused. A host CSS
// font with a matching family name is not proof of byte identity.
const installed = new WeakMap<Document, { faces: FontFace[] }>();
export function registerBundle(host: Document, faces: FontFace[]) {
  const bundle = { faces: [...faces] };
  if (faces.length && faces.every((f) => f.status === "loaded")) installed.set(host, bundle);
  return () => {
    if (installed.get(host) === bundle) installed.delete(host);
  };
}
export function attachBundle(host: Document, target: Document) {
  const fonts = installed.get(host)?.faces;
  if (!fonts) return false;
  try {
    for (const font of fonts) target.fonts.add(font);
    return fonts.every((f) => f.status === "loaded");
  } catch {
    return false;
  }
}
export function hasBundle(host: Document) {
  return installed.has(host);
}
// Identity only. A new registration must never inherit another bundle's
// measured widths just because the CSS family strings happen to match.
export function fontBundleKey(host: Document): object | undefined {
  const bundle = installed.get(host);
  return bundle?.faces.every((f) => f.status === "loaded") ? bundle : undefined;
}
