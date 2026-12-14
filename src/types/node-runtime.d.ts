// Obsidian's desktop renderer provides these Node builtins at runtime. Keep a
// minimal declaration surface in the source tree because the Community
// Dashboard can type-check plugin source without automatically loading
// @types/node. The direct imports for compression, paths and hashing remain visible.

declare module "node:crypto" {
  interface Hash {
    update(data: string | Uint8Array | Uint8ClampedArray): this;
    digest(encoding: "hex"): string;
  }

  export function createHash(algorithm: string): Hash;
  export function randomUUID(): string;
}

declare module "node:zlib" {
  export function brotliDecompress(
    data: Uint8Array,
    callback: (error: Error | null, result: Uint8Array) => void
  ): void;
  export function brotliDecompressSync(data: Uint8Array): Uint8Array;
}

declare module "node:path" {
  export function basename(path: string): string;
  export function dirname(path: string): string;
  export function extname(path: string): string;
  export function isAbsolute(path: string): boolean;
  export function join(...paths: string[]): string;
}
