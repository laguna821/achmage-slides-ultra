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
  // Permit only the independently built offline Studio graph and the existing
  // authenticated Pages host. Neither may pull in the Obsidian plugin or its assets.
  const reference=await build({entryPoints:["src/studio7/web.ts"],platform:"browser",bundle:true,write:false,metafile:true,target:"es2022"});
  const allowed=new Set(Object.keys(reference.metafile.inputs));
  const unexpected=Object.keys(output.metafile.inputs).filter(p=>!allowed.has(p)&&!/^src\/(?:share\/|studio7\/scene\.ts$|v2\/(?:directRuntime|dom|htmlEscape|tone|motion|interaction)\.ts$|v3\/(?:explorer|routes)\.ts$)/.test(p));
  assert.deepEqual(unexpected,[],"Unexpected dependency in Studio: "+unexpected.join(", "));
  const blocked=Object.entries(Object.values(output.metafile.outputs)[0].inputs)
    .filter(([p,v])=>v.bytesInOutput>0&&/^(?:src\/(?:assets|video)\/|node_modules\/obsidian\/|src\/main\.ts$)|\/obsidian\.ts$/.test(p));
  assert.deepEqual(blocked,[],"Desktop or bundled media in shared Studio: "+JSON.stringify(blocked));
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
