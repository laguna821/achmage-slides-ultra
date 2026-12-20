import { brotliDecompress, brotliDecompressSync } from "node:zlib";

// This prefix comes only from the digest-verified resource block.
let koreanPrefix: Uint8Array | undefined;
export function installLexicon(prefix: Uint8Array) {
  koreanPrefix = prefix;
}

export function unpackTable(encoded: string): unknown {
  const data = brotliDecompressSync(unpackDictionary(encoded));
  return JSON.parse(new TextDecoder().decode(data)) as unknown;
}

// Decode only requested models, off the renderer thread. Garu's dictionary
// is already compressed internally. Return owned buffers safe for transfer.
export function expandModel(id: string, bytes: Uint8Array<ArrayBuffer>) {
  if (id === "ko") {
    if (!koreanPrefix) throw Error("Missing Slides Ultra lexicon in styles.css");
    const model = new Uint8Array(koreanPrefix.length + bytes.length);
    model.set(koreanPrefix);
    model.set(bytes, koreanPrefix.length);
    return Promise.resolve(model);
  }
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    brotliDecompress(bytes, (error, output) => {
      if (error) reject(error);
      else {
        try { resolve(id === "en" ? restoreEnglish(output) : new Uint8Array(output)); }
        catch (cause) { reject(cause instanceof Error ? cause : new Error("Invalid English data")); }
      }
    });
  });
}

// The small role table is decoded once, on the first synchronous rank call.
export function expandRoles(bytes: Int8Array<ArrayBuffer>) {
  return new Int8Array(brotliDecompressSync(new Uint8Array(bytes.buffer)));
}

export function unpackDictionary(encoded: string): Uint8Array<ArrayBuffer> {
  const header = /^(?:dict91|table91):(\d+):/.exec(encoded);
  if (!header) throw new Error("Invalid asset header");
  const start = header[0].length;
  const size = Number(header[1]);
  if (!Number.isSafeInteger(size) || size < 1 || size > 4000000 ||
      encoded.length - start !== Math.ceil(size * 8 / 13) * 2) throw new Error("Invalid dictionary size");
  const digits = new Int16Array(128).fill(-1);
  let n = 0;
  for (let i = 33; i < 127; i++) if (i !== 34 && i !== 39 && i !== 92) digits[i] = n++;
  const output = new Uint8Array(size);
  let value = 0, bits = 0, index = 0;
  for (let i = start; i < encoded.length; i += 2) {
    const a = digits[encoded.charCodeAt(i)], b = digits[encoded.charCodeAt(i + 1)];
    const pair = a + b * 91;
    if (!(a >= 0 && b >= 0 && pair < 8192)) throw new Error("Corrupt dictionary");
    value |= pair << bits;
    bits += 13;
    while (bits >= 8 && index < size) {
      output[index++] = value & 255;
      value >>>= 8;
      bits -= 8;
    }
  }
  return output;
}

function restoreEnglish(bytes: Uint8Array) {
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
  if (!size || size % 16 || size + 4 >= bytes.byteLength) throw new Error("Invalid lexicon size");
  const lex = new Uint8Array(size);
  let at = 4;
  for (let i = 0; i < 16; i++) for (let j = i; j < size; j += 16) lex[j] = bytes[at++];
  const json = new TextDecoder().decode(bytes.subarray(at));
  const marker = '"lexicon":""';
  if (json.split(marker).length !== 2) throw new Error("Missing lexicon");
  return new TextEncoder().encode(json.replace(marker, '"lexicon":"' + base64(lex) + '"'));
}

export function base64(lex: Uint8Array) {
  // Use the browser's byte encoder when available. Older Obsidian hosts still
  // need the bounded binary-string path below.
  const bytes: Uint8Array & { toBase64?(): string } = lex;
  if (bytes.toBase64) return bytes.toBase64();
  const size = lex.length;
  let binary = "";
  for (let i = 0; i < size; i += 8192) binary += String.fromCharCode(...lex.subarray(i, i + 8192));
  return btoa(binary);
}
