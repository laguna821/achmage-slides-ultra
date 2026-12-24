import { build } from "esbuild";
import { mkdirSync,writeFileSync,readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const result=await build({entryPoints:["src/studio7/web.ts"],platform:"browser",bundle:true,format:"iife",target:"es2022",charset:"utf8",minify:true,legalComments:"inline",write:false,metafile:true});
assert.ok(!Object.entries(Object.values(result.metafile.outputs)[0].inputs).some(([k,v])=>v.bytesInOutput>0&&/src\/(?:share\/(?!(?:document|github|shared7|web)\.ts$)|video\/|assets\/)|node_modules\/obsidian/.test(k)));
const js=result.outputFiles[0].text, hash=createHash("sha256").update(js).digest(),tag=hash.toString("hex").slice(0,16);
assert.ok(!/\(\?<[=!]/.test(js),"Unsupported mobile regular expression");
const file="studio-"+tag+".js";
const header='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><title>Slides Studio 7 · Achmage</title><style>html,body,#studio7{width:100%;height:100%;margin:0;overflow:hidden}body{height:100dvh}</style>';
const font=readFileSync("src/assets/fonts.generated.ts","utf8").match(/PRETENDARD_WOFF2_DATAURL = "(data:font\/woff2;base64,[^"]+)"/)?.[1];
assert.ok(font);
const shell='</head><body><div id="studio7"></div><template id="studio-font">'+font+'</template>';
const directory="build/studio7/web";
mkdirSync(directory,{recursive:true});
writeFileSync("build/studio7/Slides-Studio-7.html",header+shell+"<script>"+js.replaceAll(/<\/script/gi,"<\\/script")+"</script></body></html>");
writeFileSync(directory+"/"+file,js);
writeFileSync(directory+"/index.html",header+'<meta name="studio-offline" content="yes">'+shell+'<script integrity="sha256-'+hash.toString("base64")+'" src="./'+file+'"></script></body></html>');
writeFileSync(directory+"/sw.js",String.raw`
const cache="studio-7-"+self.registration.scope+"-${tag}";
self.addEventListener("install",event=>event.waitUntil(caches.open(cache).then(c=>c.addAll(["./","./index.html","./${file}"])).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(names=>Promise.all(names.filter(k=>k.startsWith("studio-7-"+self.registration.scope+"-")&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||!["./","./index.html","./${file}"].some(path=>new URL(path,self.registration.scope).href===event.request.url))return;
  event.respondWith(caches.open(cache).then(c=>c.match(event.request)).then(r=>r||fetch(event.request)));
});`);
console.log("Studio web JS",Buffer.byteLength(js),file);

// A portable example with only visual slots, no manuscript or linked media.
const example={
  "format": "asudesign",
  "version": 1,
  "designs": [
    {
      "id": "lecture-steps",
      "name": "강의 · 단계별 공개",
      "tags": [
        "발표",
        "순서"
      ],
      "favorite": false,
      "used": 0,
      "type": "slide",
      "paper": "#102436",
      "accent": "#63dec9",
      "slots": [
        {
          "x": 6,
          "y": 4,
          "w": 88,
          "h": 14,
          "kind": "text",
          "role": "title",
          "color": "#6deadc",
          "fill": "transparent",
          "size": 48,
          "bold": true,
          "align": "left",
          "motion": "auto",
          "duration": 850,
          "delay": 0,
          "rotation": 0,
          "variant": ""
        },
        {
          "x": 6,
          "y": 20,
          "w": 88,
          "h": 74,
          "kind": "list",
          "role": "body",
          "color": "#ffffff",
          "fill": "#183b53",
          "size": 32,
          "bold": false,
          "align": "left",
          "motion": "auto",
          "duration": 850,
          "delay": 0,
          "rotation": 0,
          "variant": "steps",
          "cue": {
            "order": 1,
            "when": "click",
            "accent": "none",
            "exit": "none",
            "hold": 800
          }
        }
      ]
    }
  ]
};
writeFileSync("build/studio7/Studio-example.asudesign",JSON.stringify(example));
