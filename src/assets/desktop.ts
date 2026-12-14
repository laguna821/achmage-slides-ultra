import { brotliDecompress, brotliDecompressSync } from "node:zlib";

// Decode only requested models, off the renderer thread. Garu's dictionary
// is already compressed internally. Return owned buffers safe for transfer.
export function expandModel(id: string, bytes: Uint8Array<ArrayBuffer>) {
  if (id === "ko") return Promise.resolve(bytes);
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    brotliDecompress(bytes, (error, output) => {
      if (error) reject(error);
      else resolve(new Uint8Array(output));
    });
  });
}

// The small role table is decoded once, on the first synchronous rank call.
export function expandRoles(bytes: Int8Array<ArrayBuffer>) {
  return new Int8Array(brotliDecompressSync(new Uint8Array(bytes.buffer)));
}
