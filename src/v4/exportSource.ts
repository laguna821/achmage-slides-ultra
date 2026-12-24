import { splitCells } from "../textBoundary";
import MarkdownIt from "markdown-it";
import type { App, MarkdownView, TFile } from "obsidian";

/** Resolve the destination *before* asynchronous work. An invalid source can
 * never fall through to a replace() that produces its own path. */
export function htmlDestination(path: string) {
  if (!/\.md$/i.test(path)) return;
  return path.slice(0, -3) + ".slides.html";
}

/** A TFile mutates on rename. Check the captured path, file identity and all
 * open editors again at publication, after the last asynchronous disk read. */
export function matchesNote(
  app: App,
  file: TFile,
  path: string,
  markdown: string,
) {
  if (!htmlDestination(path) || file.path !== path) return false;
  const vault = app.vault;
  if (vault.getAbstractFileByPath && vault.getAbstractFileByPath(path) !== file)
    return false;
  const views = app.workspace?.getLeavesOfType?.("markdown") ?? [];
  for (const leaf of views) {
    const { file: open, editor } = leaf.view as MarkdownView;
    if (open?.path !== path || !editor) continue;
    const value = editor.getValue();
    if (
      value !== markdown &&
      value.replace(/\r\n?/g, "\n") !== markdown.replace(/\r\n?/g, "\n")
    )
      return false;
  }
  return true;
}

const blockParser = new MarkdownIt();
function openFence(markdown: string) {
  if (!/(?:~{3}|`{3})/.test(markdown)) return false;
  // Let Markdown-it handle indentation, block quotes, list markers and
  // literal runs. The map includes a closer only when the parser consumed
  // one. A container that ends without a closer is still incomplete.
  return blockParser.parse(markdown, {}).some((token) => {
    if (token.type !== "fence" || !token.map) return false;
    let bodyLines = 0;
    for (const c of token.content) if (c === "\n") bodyLines++;
    if (token.content && !token.content.endsWith("\n")) bodyLines++;
    return token.map[1] - token.map[0] < bodyLines + 2;
  });
}

/** Also protect restored 2.0 layouts which have no semantic plans. A GFM
 * table need not have outer pipes. Only an incomplete final row is blocked. */
export function incompleteMarkdown(markdown: string) {
  if (openFence(markdown)) return true;
  const lines = markdown.split(/\r\n?|\n/);
  const end = lines[lines.length - 1].trim();
  if (!end.includes("|")) return false;
  const cells = (line: string) =>
    splitCells(line.trim().replace(/^\||\|$/g, ""));
  for (let i = lines.length - 2; i >= 1 && lines[i].includes("|"); i--) {
    const divider = cells(lines[i]);
    if (
      divider.every((c) => /^\s*:?-+:?\s*$/.test(c)) &&
      cells(lines[i - 1]).length === divider.length
    )
      return !end.endsWith("|") && cells(end).length < divider.length;
  }
  return false;
}
