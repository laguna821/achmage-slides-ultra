import type { Vault } from "obsidian";
import { createHash } from "node:crypto";
import {
  boundedVideoOutputFilename,
  type VideoOutputContentSeal,
  type VideoOutputTransaction,
} from "./videoOutputPath";

const PAGE = 1024 * 1024;

/** No filesystem handle or vault entry exists while encoding or validating.
 * Mediabunny can seek back to patch headers. Only publish the exact sealed
 * bytes via Vault.createBinary, which rejects an existing target. */
export function createVideoOutputTransaction(vault: Vault, note: string): VideoOutputTransaction {
  const parts = note.split("/");
  const stem = parts.pop()?.replace(/\.md$/i, "");
  if (!stem || !/\.md$/i.test(note) || /[\\:\0]/.test(note) ||
      parts.some(part => !part || part === "." || part === "..")) {
    throw new Error("Expected a Markdown file inside the vault.");
  }
  const folder = parts.length ? parts.join("/") + "/" : "";
  const pages = new Map<number, Uint8Array>();
  let size = 0;
  let sealed: VideoOutputContentSeal | undefined;
  let closed = false;
  function check(nonempty = false): void {
    if (closed) throw new Error("The video buffer is closed.");
    if (nonempty && !size) throw new Error("The video is empty.");
  }
  function read(start: number, end: number): Uint8Array<ArrayBuffer> {
    check();
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 ||
        end < start || end > size) throw new RangeError("Invalid video read.");
    const out = new Uint8Array(end - start);
    for (let at = start; at < end;) {
      const page = pages.get(Math.floor(at / PAGE));
      const offset = at % PAGE;
      const count = Math.min(end - at, PAGE - offset);
      if (page) out.set(page.subarray(offset, offset + count), at - start);
      at += count;
    }
    return out;
  }
  function seal(signal?: AbortSignal): VideoOutputContentSeal {
    check(true);
    const hash = createHash("sha256");
    for (let at = 0; at < size; at += PAGE) {
      signal?.throwIfAborted();
      const page = pages.get(at / PAGE) ?? new Uint8Array(PAGE);
      hash.update(page.subarray(0, Math.min(PAGE, size - at)));
    }
    return { bytes: size, sha256: hash.digest("hex") };
  }
  return {
    partialPath: folder + boundedVideoOutputFilename(stem, 1),
    async writeAt(data, position) {
      check();
      if (sealed) throw new Error("Cannot write to a verified video.");
      const end = position + data.length;
      if (!Number.isSafeInteger(position) || position < 0 || !Number.isSafeInteger(end) ||
          end > 0xffffffff) throw new RangeError("Video exceeds the in-memory export range.");
      for (let at = position; at < end;) {
        const index = Math.floor(at / PAGE);
        let page = pages.get(index);
        if (!page) pages.set(index, page = new Uint8Array(PAGE));
        const offset = at % PAGE;
        const count = Math.min(end - at, PAGE - offset);
        page.set(data.subarray(at - position, at - position + count), offset);
        at += count;
      }
      if (data.length) size = Math.max(size, end);
    },
    async readRange(start, end) { return read(start, end); },
    async getSize() { check(); return size; },
    async sync() { check(); },
    async assertIdentity(nonempty) { check(nonempty); },
    async captureContentSeal(signal) { return seal(signal); },
    async sealVerifiedContent(expected, signal) {
      const actual = seal(signal);
      if (expected.bytes !== actual.bytes || expected.sha256 !== actual.sha256) {
        throw new Error("The MP4 changed during validation.");
      }
      sealed = Object.freeze(actual);
      return actual;
    },
    async commit() {
      check(true);
      if (!sealed) throw new Error("Validate the MP4 before publication.");
      const data = read(0, size);
      pages.clear();
      closed = true;
      if (data.length !== sealed.bytes || createHash("sha256").update(data).digest("hex") !== sealed.sha256) {
        throw new Error("The validated MP4 bytes changed.");
      }
      for (let suffix = 1; suffix <= 10_000; suffix++) {
        const path = folder + boundedVideoOutputFilename(stem, suffix);
        if (vault.getAbstractFileByPath(path) || await vault.adapter.exists(path)) continue;
        // A concurrent creation or write error is not safe to replay. Never
        // replace, modify or delete whatever is now at the destination.
        const created = await vault.createBinary(path, data.buffer);
        if (created.stat.size !== size) throw new Error("The vault reported an incomplete MP4 at " + created.path);
        return created.path;
      }
      throw new Error("No free MP4 filename in the note folder.");
    },
    async cleanup() { closed = true; pages.clear(); },
  };
}
