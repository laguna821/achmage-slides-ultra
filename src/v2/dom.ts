/** Serialized with the player. Only create in the requested document.
 * Obsidian's fragment helpers respect popout windows. Plain HTML exports and
 * detached measurement documents do not have Obsidian prototypes. */
export function makeElement<K extends keyof HTMLElementTagNameMap>(owner: Document, tag: K): HTMLElementTagNameMap[K] {
  if (typeof createEl === "function") {
    const node = createEl(tag);
    if (node.ownerDocument === owner) return node;
  }
  // Standalone exports and foreign frames must retain their own HTML realm.
  return owner.createElementNS("http://www.w3.org/1999/xhtml", tag) as HTMLElementTagNameMap[K];
}

/** Inline geometry must travel with the exported fragment. Plain documents
 * do not inherit Obsidian's HTMLElement prototype extensions. */
export function layoutStyles(node: HTMLElement, props: Record<string, string>) {
  if (typeof node.setCssProps === "function") node.setCssProps(props);
  else for (const [key, value] of Object.entries(props)) node.style.setProperty(key, value);
}

/** Some Chromium versions load even detached image nodes on import.
 * Measurement never needs to retry a failed network resource. */
export function measurementDocument(frame: HTMLIFrameElement) {
  const doc = frame.contentDocument!;
  const policy = makeElement(doc, "meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = "img-src data: blob:";
  doc.head.appendChild(policy);
  return doc;
}
