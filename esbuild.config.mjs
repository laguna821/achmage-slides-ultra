import esbuild from "esbuild";
import { studioPackage } from "./scripts/build-studio.mjs";
import process from "process";
import { builtinModules } from "node:module";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { desktopAssets, presentationStyles } from "./scripts/build-assets.mjs";

const prod = process.argv[2] === "production";
const studio = await studioPackage();
const visuals = prod ? presentationStyles() : undefined;
const outfile = "main.js";
const thirdPartyBanner =
  "/*! Third-party: Mediabunny 1.52.3 (MPL-2.0). Source and notices: https://github.com/laguna821/achmage-slides-ultra/blob/2.0.0/THIRD_PARTY_NOTICES.md */";

function publishBundledStage(source) {
  const next = source
    .replace(/width:\s*1(?:2)(?:8)0px;/g, "width: 1920px;")
    .replace(/height:\s*7(?:2)0px;/g, "height: 1080px;")
    // Keep dependency fallback sentinels semantically identical without
    // storing a literal replacement character in the UTF-8 release artifact.
    .replace(/\uFFFD/g, "\\uFFFD");
  const size = Buffer.byteLength(next);
  if (size >= 10_000_000) throw Error("main.js must stay below 10 MB. Got " + size);
  if (size >= 9_000_000) console.warn("Review main.js size", size);
  console.info("main.js bytes", size);
  // Replace the finished bundle without truncating a mapped file on Windows.
  const staged = `build/main-${process.pid}.tmp`;
  mkdirSync("build", { recursive: true });
  writeFileSync(staged, next);
  if (readFileSync("styles.css", "utf8") !== visuals.css) {
    const styles = `build/styles-${process.pid}.tmp`;
    writeFileSync(styles, visuals.css);
    renameSync(styles, "styles.css");
  }
  renameSync(staged, outfile);
}

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  plugins: prod ? [desktopAssets(visuals)] : [],
  loader: { ".webp": "dataurl" },
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
    ...builtinModules,
  ],
  format: "cjs",
  charset: "utf8",
  target: "es2022",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  metafile: prod,
  write: !prod,
  outfile,
  minify: prod,
  banner: prod ? { js: thirdPartyBanner } : undefined,
  define: {
    __ULTRA_STUDIO_ARCHIVE__: JSON.stringify(studio.packed),
    "process.env.NODE_ENV": prod ? '"production"' : '"development"',
  },
  platform: "node",
});

if (prod) {
  try {
    const result = await context.rebuild();
    if (result.outputFiles.length !== 1) throw new Error("Expected a single offline bundle.");
    // Only these three modules require desktop builtins. Their sole entry
    // is a dynamic import after the platform check in the MP4 service.
    const desktop = new Set(["src/video/videoEncoder.ts", "src/video/videoOutputPath.ts", "src/video/vaultOutput.ts"]);
    for (const [path, input] of Object.entries(result.metafile.inputs)) {
      if (desktop.has(path)) continue;
      for (const dep of input.imports) {
        if (desktop.has(dep.path) && (path !== "src/video/videoExportService.ts" || dep.kind !== "dynamic-import"))
          throw Error("Unsafe desktop dependency: " + path + " to " + dep.path);
        if (path.startsWith("src/") && dep.path.startsWith("node:")) throw Error("Node builtin in mobile code: " + path);
      }
    }
    if (/\(\?<[=!]/.test(result.outputFiles[0].text)) throw Error("Unsupported mobile regular expression");
    publishBundledStage(result.outputFiles[0].text);
    mkdirSync("build/scorecard", { recursive: true });
    writeFileSync(
      "build/scorecard/esbuild-meta.json",
      `${JSON.stringify(result.metafile, null, 2)}\n`
    );
  } finally {
    await context.dispose();
  }
  process.exit(0);
} else {
  await context.watch();
}
