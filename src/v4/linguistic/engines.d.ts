// Typed interface shared by the worker and synchronous fallback.
export function createKorean(compiled: WebAssembly.Module, dictionary: Uint8Array): {
  analyze(text: string): { tokens: Array<{ start: number; end: number; text: string; pos: string }> };
  free(): void;
};
export function createEnglish(models: unknown): (input: string) => { values: string[]; tags: string[]; lemmas: string[] };
