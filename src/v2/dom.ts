/** Serialized with the player. Only create in the requested document.
 * Obsidian's fragment helpers respect popout windows. Plain HTML exports and
 * detached measurement documents do not have Obsidian prototypes. */
export function makeElement<K extends keyof HTMLElementTagNameMap>(owner: Document, tag: K): HTMLElementTagNameMap[K] {
  const staging = owner.createDocumentFragment();
  if (typeof staging.createEl === "function") {
    const node = staging.createEl(tag);
    if (node.ownerDocument === owner) return staging.removeChild(node);
    node.remove();
  }
  const native: {createElement<T extends keyof HTMLElementTagNameMap>(name: T): HTMLElementTagNameMap[T]} = owner;
  return native.createElement(tag);
}
