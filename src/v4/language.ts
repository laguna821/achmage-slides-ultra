import { languageData } from "./languageData";
import { expandModel, unpackDictionary } from "../assets/offline";
import { createEnglish, createKorean } from "./linguistic/engines.js";

export const LEX_VERSION = "garu-96fb7740/wink-c2fa2f15-449d7c8e/1";

export interface Lexeme {
  start: number;
  end: number;
  text: string;
  tag: string;
  lemma?: string;
  language: "ko" | "en" | "other";
}

interface Morpheme {
  start: number;
  end: number;
  text: string;
  pos: string;
}
interface Korean {
  analyze(text: string): { tokens: Morpheme[] };
  free(): void;
}
type English = (text: string, entities?:boolean) => { entities?:[string,number][]; values: string[]; tags: string[]; lemmas: string[] };
type KoFactory = (module: WebAssembly.Module, bytes: Uint8Array) => Korean;
type EnFactory = (models: unknown) => English;
type Model = keyof typeof languageData;
type Models = Partial<Record<Model, Uint8Array<ArrayBuffer>>>;
type Input = { recognize?:boolean; texts: string[]; models: Models };

async function unpack(id: Model, encoded: string) {
  if (encoded.startsWith("dict91:")) return expandModel(id, unpackDictionary(encoded));
  const raw = atob(encoded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  return expandModel(id, bytes);
}

// This closure and the two static, source-pinned JS factories are shared by
// the worker and the in-thread fallback. All data enters as ordinary arguments.
function analyzer(korean: KoFactory, english: EnFactory) {
  let ko: Korean | undefined;
  let en: English | undefined,recognize=false;
  let closed = false;
  const hangul = /\p{Script=Hangul}/u;
  const latin = /\p{Script=Latin}/u;

  // Garu's offsets index Unicode scalars, with a shared range for every
  // morpheme of a spacing unit. Align a contracted form inside that unit
  // only. A surface syllable can support both a stem and an ending.
  function letters(s: string, offsets?: number[]) {
    const chars: string[] = [];
    let at = 0;
    for (const c of s) {
      for (const j of c.normalize("NFD")) {
        const k = j.charCodeAt(0);
        chars.push(
          "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[k - 0x1100] ??
          "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"[k - 0x1161] ??
          "ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"[k - 0x11a8] ?? j,
        );
        offsets?.push(at);
      }
      at += c.length;
    }
    return chars;
  }

  // Bounded minimum edit alignment. Map each analysis letter to the
  // nearest supporting source letter, including elided copulas and vowels.
  function align(from: string[], to: string[]) {
    const width = to.length + 1;
    const d = new Uint16Array(width * (from.length + 1));
    for (let j = 0; j < width; j++) d[j] = j;
    for (let i = 1; i <= from.length; i++) {
      const row = i * width;
      d[row] = i;
      for (let j = 1; j < width; j++) {
        const p = row + j;
        d[p] = Math.min(
          d[p - 1] + 1,
          d[p - width] + 1,
          d[p - width - 1] + Number(from[i - 1] !== to[j - 1]),
        );
      }
    }
    let i = from.length;
    let j = to.length;
    const match = new Uint16Array(i);
    while (i > 0) {
      const p = i * width + j;
      if (j && d[p] === d[p - width - 1] + Number(from[i - 1] !== to[j - 1]))
        match[--i] = --j;
      else if (d[p] === d[p - width] + 1) match[--i] = Math.max(0, j - 1);
      else j--;
    }
    return match;
  }

  function tagKorean(text: string, base: number, covered: Uint8Array, out: Lexeme[]) {
    if (!ko) throw new Error("Korean analyzer unavailable");
    const units = [0];
    for (const c of text) units.push(units[units.length - 1] + c.length);
    const ts = ko.analyze(text).tokens;
    for (let i = 0; i < ts.length;) {
      const first = ts[i];
      const begin = units[first.start], end = units[first.end];
      if (!(begin >= 0 && end > begin && end <= text.length))
        throw new Error("Invalid Korean word offsets");
      let j = i + 1;
      while (j < ts.length && ts[j].start === first.start && ts[j].end === first.end) j++;
      const surface = text.slice(begin, end);
      const word = ts.slice(i, j);
      i = j;
      const literal = word.map((m) => m.text).join("") === surface;
      let at = 0;
      let match: Uint16Array | undefined;
      const offsets: number[] = [];
      const counts: number[] = [];
      // Long irregular words retain the model's original word ranges.
      if (!literal && surface.length <= 128 && word.length <= 128) {
        const actual = letters(surface, offsets);
        const forms = word.flatMap((m) => {
          const part = letters(m.text);
          counts.push(part.length);
          return part;
        });
        if (forms.length <= 384 && actual.length) match = align(forms, actual);
      }
      for (let k = 0; k < word.length; k++) {
        const m = word[k];
        if (!m.text) continue;
        let a = begin, b = end;
        if (literal) {
          a += at;
          at += m.text.length;
          b = begin + at;
        } else if (match) {
          a += offsets[match[at]];
          at += counts[k];
          const last = begin + offsets[match[at - 1]];
          b = last + ((text.codePointAt(last) ?? 0) > 0xffff ? 2 : 1);
        }
        if (covered[a]) continue;
        out.push({
          start: base + a, end: base + b, text: text.slice(a, b),
          tag: m.pos, lemma: m.text, language: "ko",
        });
      }
    }
  }

  function tagEnglish(text: string, base: number, out: Lexeme[]) {
    if (!en) throw new Error("English analyzer unavailable");
    const { values, tags, lemmas, entities } = en(text,recognize);
    let offset = 0;
    for (let i = 0; i < values.length; i++) {
      const value = values[i];
      if (!value.trim()) continue;
      const a = text.indexOf(value, offset);
      if (a < 0 || /\S/u.test(text.slice(offset, a)))
        throw new Error("Invalid English token offsets");
      offset = a + value.length;
      out.push({
        start: base + a, end: base + offset, text: value,
        tag: tags[i], lemma: lemmas[i], language: "en", ...(entities?.[i]?{entity:entities[i][0],entityId:entities[i][1]}:{}),
      });
    }
    if (/\S/u.test(text.slice(offset))) throw new Error("Incomplete English token offsets");
  }

  function section(text: string, base: number, out: Lexeme[]) {
    if (!text.trim()) return;
    if (!hangul.test(text)) {
      if (latin.test(text)) return tagEnglish(text, base, out);
      for (const m of text.matchAll(/\S+/gu)) {
        const start = base + m.index;
        out.push({ start, end: start + m[0].length, text: m[0], tag: "X", language: "other" });
      }
      return;
    }
    // Let Garu see the full context for Korean particles attached to Latin
    // words. Replace only the corresponding Latin runs with English UPOS.
    const covered = new Uint8Array(text.length);
    if (latin.test(text)) {
      for (const m of text.matchAll(/[^\p{Script=Hangul}]+/gu)) {
        if (!latin.test(m[0])) continue;
        const a = m.index + m[0].search(/[\p{Script=Latin}\d]/u);
        const b = m.index + m[0].trimEnd().length;
        covered.fill(1, a, b);
        tagEnglish(text.slice(a, b), base + a, out);
      }
    }
    tagKorean(text, base, covered, out);
  }

  function project(text: string): Lexeme[] {
    const result: Lexeme[] = [];
    // Protected inline-code sentinels are hard boundaries, never tokens.
    for (const m of text.matchAll(/[^\ufffc]+/gu)) {
      let start = m.index;
      const stop = start + m[0].length;
      while (start < stop) {
        let end = Math.min(stop, start + 4096);
        if (end < stop) {
          const space = text.lastIndexOf(" ", end);
          if (space > start + 2048) end = space;
          if ((text.charCodeAt(end) & 0xfc00) === 0xdc00) end--;
        }
        section(text.slice(start, end), start, result);
        start = end;
      }
    }
    return result.sort((a, b) => a.start - b.start);
  }

  return {
    async tag({ texts, models,recognize:ner }: Input) { recognize=!!ner;
      if (!ko && models.wasm && models.ko) {
        const wasm = await WebAssembly.compile(models.wasm);
        if (!closed) ko = korean(wasm, models.ko);
      }
      if (!en && !closed && models.en)
        en = english(JSON.parse(new TextDecoder().decode(models.en)));
      if (closed) throw new DOMException("Language analysis closed", "AbortError");
      return texts.map(project);
    },
    close() {
      closed = true;
      ko?.free();
      ko = undefined;
      en = undefined;
    },
  };
}

type Runtime = ReturnType<typeof analyzer>;
type Answer = { result: Lexeme[][] } | { error: true };

function serve(
  scope: { onmessage: ((event: MessageEvent<Input>) => void) | null; postMessage(value: Answer): void },
  open: typeof analyzer, ko: KoFactory, en: EnFactory,
) {
  const runtime = open(ko, en);
  scope.onmessage = (event) => {
    void runtime.tag(event.data).then(
      (result) => scope.postMessage({ result }),
      () => scope.postMessage({ error: true }),
    );
  };
}

function openWorker() {
  if (typeof Worker === "undefined") return;
  // Only bundled static functions enter the script. Text and model bytes
  // travel in messages. No Node dependency is needed in the worker.
  const blob = new Blob([
    '"use strict";(', serve.toString(), ")(self,", analyzer.toString(), ",",
    createKorean.toString(), ",", createEnglish.toString(), ");",
  ], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  try {
    return new Worker(url, { name: "Slides Ultra language" });
  } catch {
    // Some hosts allow WebAssembly but disallow dedicated blob workers.
    return;
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface Request { recognize?:boolean;
  texts: string[];
  signal?: AbortSignal;
  abort: () => void;
  resolve(value: Lexeme[][]): void;
  reject(error: Error): void;
}
const queue: Request[] = [];
let active: Request | undefined;
let worker: Worker | undefined;
let local: Runtime | undefined;
let idle: AbortSignal | undefined;
const loaded = new Set<Model>();

function dispose() {
  loaded.clear();
  idle?.removeEventListener("abort", dispose);
  idle = undefined;
  worker?.terminate();
  worker = undefined;
  local?.close();
  local = undefined;
}

function settle(request: Request, answer: Answer) {
  if (request !== active) return;
  request.signal?.removeEventListener("abort", request.abort);
  if (worker) worker.onmessage = worker.onerror = worker.onmessageerror = null;
  active = undefined;
  if ("result" in answer) request.resolve(answer.result);
  else {
    dispose();
    request.reject(new Error("Offline language analysis unavailable"));
  }
  dispatch();
}

function dispatch() {
  if (active) return;
  const request = queue.shift();
  if (!request) {
    if (worker || local) {
      idle = AbortSignal.timeout(30_000);
      idle.addEventListener("abort", dispose, { once: true });
    }
    return;
  }
  idle?.removeEventListener("abort", dispose);
  idle = undefined;
  active = request;
  const fail = () => settle(request, { error: true });
  void send(request, fail).catch(fail);
}

async function send(request: Request, fail: () => void) {
  const { texts } = request;
  const needed: Model[] = [];
  if (!loaded.has("ko") && texts.some((t) => /\p{Script=Hangul}/u.test(t)))
    needed.push("wasm", "ko");
  if (!loaded.has("en") && texts.some((t) => /\p{Script=Latin}/u.test(t)))
    needed.push("en");
  const models: Models = {};
  await Promise.all(needed.map(async (id) => {
    models[id] = await unpack(id, languageData[id]);
  }));
  // A canceled decode must not initialize or mark the replacement worker.
  if (active !== request) return;
  for (const id of needed) loaded.add(id);
  if (!worker && !local) worker = openWorker();
  if (worker) {
    worker.onmessage = (event: MessageEvent<Answer>) => settle(request, event.data);
    worker.onerror = worker.onmessageerror = fail;
    worker.postMessage({ texts, models,recognize:request.recognize }, Object.values(models).map((bytes) => bytes.buffer));
  } else {
    local ??= analyzer(createKorean, createEnglish);
    const result = await local.tag({ texts, models,recognize:request.recognize });
    settle(request, { result });
  }
}

function cancel(request: Request) {
  request.signal?.removeEventListener("abort", request.abort);
  request.reject(new DOMException("Language analysis canceled", "AbortError"));
}

export async function tagPassages(texts: string[], signal?: AbortSignal,recognize=false): Promise<Lexeme[][]> {
  if (signal?.aborted) throw new DOMException("Language analysis canceled", "AbortError");
  if (!texts.length) return [];
  return new Promise((resolve, reject) => {
    const request: Request = {
      texts: texts.slice(), signal, resolve, reject, recognize,
      abort() {
        if (active === request) {
          active = undefined;
          dispose();
        } else {
          const i = queue.indexOf(request);
          if (i < 0) return;
          queue.splice(i, 1);
        }
        cancel(request);
        dispatch();
      },
    };
    signal?.addEventListener("abort", request.abort, { once: true });
    queue.push(request);
    dispatch();
  });
}

/** Close on renderer unload. A later request opens a fresh independent runtime. */
export function closeLanguage(): void {
  for (const request of queue.splice(0)) cancel(request);
  if (active) cancel(active);
  active = undefined;
  dispose();
}
