import { makeElement } from "../v2/dom";

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") {
  const node = makeElement(document,tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function brand() {
  const mark = element("div", "brand", "Achmage Slides Ultra");
  mark.append(element("small", "", "STUDIO 7"));
  return mark;
}

export function button(id: string, label: string, className = "") {
  const node = element("button", className, label);
  node.id = "studio-" + id;
  node.type = "button";
  return node;
}

export function publicLink(url: string, text: string) {
  const link = element("a", "return", text);
  link.href = url;
  link.rel = "noreferrer noopener";
  link.target = "_blank";
  return link;
}

export function notice(node: HTMLElement, text: string, level: "info" | "pending" | "ok" | "error" = "info") {
  node.textContent = text;
  node.dataset.level = level;
}

export function confirmAction(title: string, detail: string, label: string, proceed: () => void) {
  const dialog = element("dialog");
  const heading = element("h2", "", title);
  heading.id = "studio-decision";
  dialog.setAttribute("aria-labelledby", heading.id);
  const cancel = button("cancel", "취소");
  const accept = button("accept", label, "primary");
  cancel.onclick = () => dialog.close();
  accept.onclick = () => { dialog.close(); proceed(); };
  dialog.onclose = () => dialog.remove();
  const controls = element("div");
  controls.append(cancel, accept);
  dialog.append(heading, element("p", "", detail), controls);
  document.body.append(dialog);
  dialog.showModal();
}
