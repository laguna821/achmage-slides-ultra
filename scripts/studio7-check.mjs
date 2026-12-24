import {spawnSync} from "node:child_process";
const commands={
  replica:["scripts/check-studio-site.mjs",process.env.ACHMAGE_PAGES_CHECKOUT??"../ultraslide-pages-studio7"],
  offlineSite:["scripts/package-studio7.mjs","--browser"],
  stage:["scripts/stage-v4.mjs","--v7"],verify:["scripts/acceptance-release4.mjs","--v7","build/v7/review"],pack:["scripts/package-studio7.mjs"],
  videoExport:["scripts/video-export-acceptance.mjs"],
  type:["node_modules/typescript/bin/tsc","--noEmit","--incremental","--tsBuildInfoFile","build/studio7/check.tsbuildinfo","--pretty","false"],
  catalog:["scripts/studio7-catalog.mjs"],core:["scripts/acceptance-studio7.mjs"],
  web:["scripts/build-studio7.mjs"],screen:["scripts/acceptance-studio7-screen.mjs"],
  tools7:["scripts/acceptance-tools7.mjs"],movie:["scripts/acceptance-studio7-screen.mjs","--movie"],
  chain:["scripts/acceptance-assets.mjs","--studio7-chain"],
  assets:["scripts/acceptance-assets.mjs"],plugin:["esbuild.config.mjs","production"],
  lint:["node_modules/eslint/bin/eslint.js","src/**/*.ts","studies/**/*.ts","--max-warnings","0"],
  v6:["scripts/acceptance-v6.mjs"],layout:["scripts/acceptance-v6-layout.mjs"],media:["scripts/acceptance-v6-media.mjs"],
  free:["scripts/acceptance-free-transform.mjs"],rich:["scripts/acceptance-rich-editor.mjs"],
  markdown:["scripts/acceptance-markdown.mjs"],chrono:["scripts/acceptance-chronology.mjs"],
  coordinate:["scripts/acceptance-coordination.mjs"],parallel:["scripts/acceptance-parallel-measures.mjs","--integrated"],
  share:["scripts/acceptance-share6.mjs"],github:["scripts/acceptance-github6.mjs"],
  device:["scripts/acceptance-device6.mjs"],wizard:["scripts/acceptance-wizard6.mjs"],
  advanced:["scripts/acceptance-advanced6.mjs"],privacy:["scripts/acceptance-private.mjs"],
  scorecard:["scripts/scorecard-preflight.mjs"],release:["scripts/acceptance-release4.mjs","--v7"],
};
const requested=process.argv.slice(2);
for(const key of requested.length?requested:["type","catalog","core","web","screen"]){
  if(!Object.hasOwn(commands,key))throw Error("Unknown check "+key);
  console.log("Studio check",key);
  const r=spawnSync(process.execPath,commands[key],{stdio:"inherit",env:{...process.env,GOMAXPROCS:"1",GOMEMLIMIT:"96MiB"}});
  if(r.status!==0){process.exitCode=1;console.error(key,"failed",r.status);if(["core","web","plugin","stage","verify"].includes(key))break}
}
