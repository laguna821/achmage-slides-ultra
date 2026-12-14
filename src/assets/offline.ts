// Browser harnesses and development builds consume the pinned gzip sources.
// Production uses desktop.ts and the corresponding lossless build transform.
export async function expandModel(_id: string, bytes: Uint8Array<ArrayBuffer>) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function expandRoles(bytes: Int8Array<ArrayBuffer>) {
  return bytes;
}

export function unpackDictionary(_encoded: string): Uint8Array<ArrayBuffer> {
  throw new Error("Unexpected desktop dictionary in a browser build");
}
