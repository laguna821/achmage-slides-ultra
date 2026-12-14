// Only the plugin's registered programmatic faces can be reused. A host CSS
// font with a matching family name is not proof of byte identity.
const installed = new WeakMap<Document, FontFace[]>();
export function registerBundle(host: Document, faces: FontFace[]) {
  if (faces.every((f) => f.status === "loaded")) installed.set(host, faces);
  return () => {
    if (installed.get(host) === faces) installed.delete(host);
  };
}
export function attachBundle(host: Document, target: Document) {
  const fonts = installed.get(host);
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
