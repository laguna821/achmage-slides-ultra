import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

// These are deployment files for the user's own Pages repository. The plugin
// never evaluates them or loads any third-party code from the network.
export async function studioPackage() {
  const output = await build({
    entryPoints:["src/share/studio.ts"], platform:"browser", format:"iife",
    bundle:true, minify:true, charset:"utf8", target:"es2022", write:false,
    legalComments:"inline", metafile:true
  });
  assert.ok(Object.keys(output.metafile.inputs).every(p=>/^src\/(?:share\/|v2\/(?:directRuntime|dom|htmlEscape|tone|motion|interaction)\.ts$|v3\/(?:explorer|routes)\.ts$)/.test(p)), "Unexpected dependency in Studio");
  const studio = output.outputFiles[0].contents;
  const logo = readFileSync("src/share/titanium-gold.svg","utf8").replaceAll("\r\n","\n");
  const sha = source => createHash("sha256").update(source).digest("hex");
  assert.equal(sha(logo),"f43436dcdd15d608b0d12a63181d013fa7574ae802f124c31f64776396f4ce17");
  const archive = Buffer.from(JSON.stringify([new TextDecoder().decode(studio),logo]));
  const data = gzipSync(archive,{level:9});
  // RFC 1952 OS=unknown keeps the bundle identical on Windows and Linux.
  data[9] = 255;
  assert.ok(archive.equals(gunzipSync(data)));
  return {packed:data.toString("base64"),studio,logo};
}
