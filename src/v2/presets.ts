import {documentType} from "../v4/slideType";
import {compositionCss} from "../v5/styles";
import { typeCss } from "../v4/styles";
import { fontFaceCss } from "../themes/fontFace";
import { visuals } from "../assets/visuals";
import { stockPlate } from "../assets/plate";
import type { ToneSpec } from "./tone";
import { type AchmageSettings, TYPOGRAPHIC_SCALES } from "../settings";
import { presetFor, sceneArt } from "../settingsDefaults";
import { escape } from "./source";

import {palette as themeColors,plateLines} from "../v5/themes";
export type FrameKind =
  | "cover"
  | "divider"
  | "body"
  | "dense"
  | "overview"
  | "detail"
  | "chart";
export function design(s: AchmageSettings, assets: Record<string, string>, documentName = "") {
  const types = documentType(s, documentName);
  const { plates, google, pretendard, mono } = visuals();
  const key = presetFor(s.defaultTheme);
  const h = key === "hallym",
    energy = key === "spectrum" || key === "bloom",
    warm = key === "bloom";
  const sans =
    s.fontChoice === "google" || (!types && energy && s.fontChoice !== "pretendard");
  const font =
    (sans ? '"Google Sans Flex", ' : "") + '"Pretendard Variable", sans-serif';
  const base = s.baseFontSize,
    ratio = TYPOGRAPHIC_SCALES[s.typographicScale]?.ratio ?? 1.2;
  const fs = (level: number) => Math.round(base * Math.pow(ratio, level));
  const insetX = types ? 84 : h ? 96 : 72,
    insetY = h ? 104 : 86;
  const width = 1920 - 2 * insetX,
    height = types ? types.bottom - types.top : 1080 - 2 * insetY;
  const palette=themeColors(key);
  const {custom,artStyle}=sceneArt(s,assets);
  const contours=artStyle==="image"?"":plateLines(key);
  const night = s.tier3WashMode === "dark" ||
    (s.tier3WashMode === "auto" && key !== "mono" && key !== "bloom");
  const photo = s.tier3Backgrounds && artStyle !== "lines"
    ? custom || stockPlate(plates, key, night) : "";
  const tone: ToneSpec = { mode: s.tier3WashMode };
  if (photo && !custom) {
    tone.other = () => '.sheet.' + (night ? 'light' : 'dark') +
      '[data-backdrop]{--plate:url("' + stockPlate(plates, key, !night) + '")}';
  }
  const light = warm ? "#ffbf28" : "#51fff6",
    mid = warm ? "#ff3166" : "#206eff",
    end = warm ? "#9c21ff" : "#903cff";
  const faces =
    fontFaceCss(pretendard, mono) +
    (sans
      ? `@font-face{font-family:"Google Sans Flex";font-weight:100 900;font-display:block;src:url(${google}) format("woff2");}`
      : "");
  const background=photo?'url("'+photo+'")':"";
  const css=faces + palette +
    `
.sheet,.sheet *{box-sizing:border-box}
.sheet{position:relative;width:1920px;height:1080px;margin:0;background:var(--paper);color:var(--ink);font:430 ${base}px/1.48 ${font};letter-spacing:-.014em;word-break:keep-all;overflow-wrap:break-word;font-variant-numeric:tabular-nums;isolation:isolate;--border:color-mix(in srgb,var(--key) 19%,var(--paper));--muted:color-mix(in srgb,var(--ink) 77%,var(--paper));--shine:${mid};--flare:${light};--wave:${end}}
.sheet :is(pre,code,.time-ref){word-break:normal;overflow-wrap:anywhere}
.sheet .v5-plate{position:absolute;inset:0;color:var(--accent);opacity:${photo?".19":".56"};pointer-events:none}
.sheet .scene-clip{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:-2}
.sheet .scene,.sheet .veil{position:absolute;inset:0;z-index:-2;pointer-events:none}
.sheet[data-backdrop]{--plate:${background || "none"};--power:var(--scene-strength,${s.sceneOpacity ?? 1});--body-mix:var(--body-wash,${Math.round(100 * (s.bodyWashOpacity ?? 0.55))}%);--guard:calc(61% + var(--body-mix) * .39)}
.sheet .scene{background-image:var(--plate);background-position:center;background-size:cover;background-repeat:no-repeat;opacity:var(--power);overflow:hidden}
.sheet .veil{z-index:-1;background-color:color-mix(in srgb,var(--paper) var(--guard),transparent)}
.sheet[data-backdrop="blend"] .veil{background-image:linear-gradient(90deg,var(--paper) 0%,color-mix(in srgb,var(--paper) 94%,transparent) 32%,color-mix(in srgb,var(--paper) 84%,transparent) 56%,transparent 83%);background-color:color-mix(in srgb,var(--paper) var(--scene-wash,${Math.round(100 * s.tier3WashOpacity)}%),transparent)}
.sheet[data-backdrop="wash"] .scene{filter:saturate(1.08) contrast(1.03)}
.sheet[data-backdrop="wash"] .veil{background-image:linear-gradient(105deg,color-mix(in srgb,var(--paper) 34%,transparent),transparent 84%)}
.sheet[data-backdrop="tone"] .scene{background-position:88% 60%;transform:scale(1.09);transform-origin:78% 60%;filter:saturate(.68) contrast(1.04)}
.sheet[data-backdrop="tone"] .veil{background-image:linear-gradient(110deg,color-mix(in srgb,var(--paper) 55%,transparent),transparent)}
.sheet[data-backdrop="data"]{--guard:calc(71% + var(--body-mix) * .29)}
.sheet[data-backdrop="data"] .scene{filter:saturate(.82)}
.sheet[data-backdrop="data"] :is(pre,table,.diagram,.chart){background-color:color-mix(in srgb,var(--card) 92%,transparent)}
.sheet[data-backdrop="data"] :is(pre,table,.chart){box-shadow:0 4px 20px color-mix(in srgb,var(--key) 7%,transparent)}
.sheet[data-backdrop="material"]{--guard:calc(44% + var(--body-mix) * .56)}
.sheet[data-backdrop="material"] .veil{background-image:linear-gradient(150deg,color-mix(in srgb,var(--paper) 74%,transparent),transparent 82%)}
.sheet[data-backdrop="material"] .tiles:not(.flat) .item:not(.key){background-color:color-mix(in srgb,var(--card) 88%,transparent)}
.sheet[data-backdrop="material"] .tiles.brief .item.key:after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background-image:var(--plate);background-size:cover;background-position:right 58%;opacity:calc(var(--power) * (100% - var(--body-mix)) * .72);mask-image:linear-gradient(112deg,transparent 39%,black 110%)}
.sheet[data-backdrop="material"] .tiles.brief .item.key>*{position:relative;z-index:1}
.sheet[data-backdrop="material"] .tiles.brief .item.key:before{z-index:1}
.sheet[data-backdrop]:is(.light,.dark) .running span:not(:empty){background-color:color-mix(in srgb,var(--paper) 60%,transparent);box-shadow:0 0 0 4px color-mix(in srgb,var(--paper) 60%,transparent)}
.sheet[data-backdrop]:not(.cover,.divider) .area :is(p,li,h1,h2,h3,h4,h5,h6):not(.item *){text-shadow:0 1px 6px color-mix(in srgb,var(--paper) 40%,transparent)}
.sheet .area{position:absolute;left:${insetX}px;top:${insetY}px;width:${width}px;height:${height}px;display:flex;flex-direction:column;justify-content:center;gap:26px}
.sheet .area>*{flex:none;min-width:0;max-width:100%}
.sheet .running{position:absolute;top:38px;left:${insetX}px;right:${insetX}px;color:var(--muted);display:flex;align-items:center;gap:18px;font-size:20px;line-height:1.2;font-weight:640;letter-spacing:.01em}
.sheet .running:before{content:"";width:42px;height:5px;border-radius:5px;background:var(--accent)}
.sheet .running span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:75%}
.sheet .running img{margin-left:auto;width:46px;height:46px;object-fit:contain;border-radius:50%;background:white}
.sheet .folio{position:absolute;bottom:32px;right:${insetX}px;display:flex;align-items:center;gap:14px;font-size:20px;font-variant-numeric:tabular-nums;font-weight:650;color:var(--muted)}
.sheet .folio:before{content:"";width:46px;height:2px;background:var(--accent)}
.sheet :is(h1,h2,h3,h4,h5,h6,p,pre,ol,ul,figure,blockquote){margin:0}
.sheet :is(h1,h2,h3,h4,h5,h6){font-weight:770;letter-spacing:-.039em;line-height:1.21;color:var(--key);text-wrap:balance}
.sheet h1{font-size:${fs(3)}px}.sheet h2{font-size:${fs(2)}px}.sheet h3{font-size:${fs(1)}px}.sheet :is(h4,h5,h6){font-size:1.05em}
.sheet .headline{padding-bottom:20px;border-bottom:2px solid var(--border)}
.sheet .headline:before{display:block;content:"";margin-bottom:18px;width:64px;height:7px;border-radius:9px;background:var(--accent)}
.sheet.hallym .headline{border-color:#00b5ad}.sheet.hallym:where(:not([data-ultra-type])) .headline:before{display:none}
.sheet :is(.hero,.hero h1,.hero h2,.hero h3,.hero h4,.hero h5,.hero h6){font-size:${Math.round(Math.max(fs(3) * 1.22, base * (!types && h ? 2.85 : 3.34)))}px;font-weight:790;line-height:1.15;letter-spacing:-.05em}
.sheet .hero{padding-bottom:.09em;word-break:keep-all;width:57%;text-wrap:balance;color:var(--key)}
.sheet .hero:before{content:"";display:block;margin-bottom:44px;background:var(--accent);width:92px;height:9px;border-radius:99px}
.sheet:is(.cover,.divider) .folio{background:var(--paper);padding:8px 16px;border-radius:28px}
.sheet .lead{width:85%;font-size:1.5em;line-height:1.5;letter-spacing:-.028em;text-wrap:pretty}
.sheet strong,.sheet a,.sheet li::marker{color:var(--accent);font-weight:730}
.sheet mark{background:color-mix(in srgb,var(--accent) 16%,var(--paper));color:var(--ink)}
.sheet blockquote{border-left:7px solid var(--accent);padding:.55em 1.2em;background:var(--card);border-radius:0 22px 22px 0}
.sheet ol,.sheet ul{padding-left:1.5em}
.sheet .tiles{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:22px}
.sheet .item{position:relative;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:12px;grid-column:span var(--span);background:var(--card);border:1.5px solid var(--border);border-radius:${energy ? 42 : 22}px;padding:${!types && h ? 36 : 30}px;min-height:154px;line-height:1.38}
.sheet .item:before{content:attr(data-index);font-weight:740;font-size:.79em;color:var(--accent);font-variant-numeric:tabular-nums}
.sheet .item.key{background:var(--key);color:var(--paper)}
.sheet .key :is(a,strong,h1,h2,h3),.sheet .item.key:before{color:var(--paper)}
.sheet .tiles.brief .item{min-height:294px;font-size:1.3em;letter-spacing:-.024em;font-weight:590}
.sheet .tiles.brief .item:before{font-size:.63em}
.sheet .tiles.steps .item{border-top:7px solid var(--accent);justify-content:flex-start}
.sheet .tiles.steps .item:before{font-size:1.3em}
.sheet .tiles.entries{gap:16px}
.sheet .tiles.entries .item{display:block;padding:.65em 1.12em .65em 3.05em;min-height:0;line-height:1.45;letter-spacing:-.015em;border-radius:${energy ? 32 : 16}px;text-wrap:pretty}
.sheet .tiles.entries .item:before{position:absolute;top:.9em;left:1em;font-variant-numeric:tabular-nums}
.sheet .tiles.entries.labeled .item{padding-left:1.2em;border-inline-start:6px solid var(--accent)}
.sheet .tiles.entries.labeled:not(.ordered) .item:before{display:none}
.sheet .tiles.entries.labeled.ordered .item{padding-left:3.05em}
.sheet .tiles.entries.labeled .item>strong:first-child{display:inline-block;font-size:1.09em;letter-spacing:-.023em;margin-right:.38em}
.sheet .tiles.entries.feature .item{font-size:1.13em;padding-block:.87em}
.sheet .tiles.flat{gap:10px}
.sheet .tiles.flat .item{display:block;min-height:auto;padding:6px 0 6px 2.4em;background:none;border:0;border-bottom:1px solid var(--border);border-radius:0}
.sheet .tiles.flat .item:before{position:absolute;left:0;top:9px}
.sheet .area img{display:block;margin:auto;width:100%;height:${Math.floor(height * 0.67)}px;max-width:100%;object-fit:contain}
.sheet .item img,.sheet td img{height:210px}
.sheet pre,.sheet code{font-family:"JetBrains Mono",${font};font-size:.9em;letter-spacing:0}
.sheet pre{background:var(--card);border:1px solid var(--border);padding:24px 32px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.38;border-radius:20px;tab-size:4}
.sheet pre code{font-size:1em}
.sheet table{table-layout:fixed;border-spacing:0;border-collapse:separate;width:100%;line-height:1.29;font-size:.93em;font-variant-numeric:tabular-nums}
.sheet td,.sheet th{padding:.38em .59em;border-bottom:1px solid var(--border);text-align:left;vertical-align:middle}
.sheet th{color:var(--paper);background:var(--key);font-weight:690}
.sheet th :is(a,strong){color:inherit}.sheet td.num{text-align:right}
.sheet tbody tr:nth-child(even){background:var(--card)}
.sheet table.spacious{font-size:1.17em}
.sheet table.spacious :is(td,th){padding-block:.57em}
.sheet table.comfortable{font-size:1.04em}
.sheet .preface{width:88%;align-self:center;font-size:1.45em;letter-spacing:-.022em;line-height:1.53;word-break:keep-all;text-wrap:pretty}
.sheet .preface :is(h1,h2,h3,h4,h5,h6){font-size:1.3em;line-height:1.35;margin-bottom:.68em}
.sheet .preface :is(h3,h4,h5,h6){border-left:7px solid var(--accent);padding-left:.6em}
.sheet .preface .headline{margin-bottom:28px}
.sheet .table-note{padding:.55em 1.1em;border-inline-start:6px solid var(--accent);line-height:1.44;font-size:1.04em;text-wrap:pretty;letter-spacing:-.012em}
.sheet .pair{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:40px;align-items:center}
.sheet .chart{min-width:0;color:var(--ink)}
.sheet figcaption{font-size:1.1em;font-weight:700;color:var(--key);margin-bottom:.6em}
.sheet .bar{display:grid;grid-template-columns:1fr 2fr 1fr;align-items:center;gap:.6em;padding:.35em 0;font-size:.92em}
.sheet .bar strong{text-align:right}
.sheet .track{position:relative;height:.8em;border-radius:.5em;background:var(--border)}
.sheet .track i,.sheet .track b{position:absolute;inset-block:0;background:var(--accent);border-radius:.4em}
.sheet .track b{width:2px;background:var(--ink)}
.sheet .diagram{position:relative;cursor:zoom-in;border-radius:var(--radius-outer,18px);border:1px solid var(--border);padding:16px 24px;background:color-mix(in srgb,var(--card) 82%,transparent);--pele-bg:transparent;--pele-fg:var(--ink);--pele-muted:var(--muted);--pele-line:var(--key);--pele-surface:color-mix(in srgb,var(--card) 94%,var(--paper));--pulse:var(--accent);
--pele-series-1:var(--series-1);--pele-series-2:var(--series-2);
--pele-series-3:color-mix(in srgb,var(--series-3) 92%,var(--ink));--pele-series-4:var(--series-4);
--pele-series-5:color-mix(in srgb,var(--series-2) 67%,var(--series-3));
--pele-series-6:color-mix(in srgb,var(--series-1),var(--series-4));
--pele-series-7:color-mix(in srgb,var(--series-2) 33%,var(--series-3));
--pele-series-8:color-mix(in srgb,var(--series-2),var(--series-4));
--pele-critical:var(--series-4);--pele-surface-alt:var(--border);--pele-accent:var(--accent);--pele-border:var(--key);--pele-radius:12px;--pele-font:${font}}
.sheet .diagram .pele-edge-label text{paint-order:stroke;stroke:var(--paper);stroke-width:.24em;stroke-linejoin:round}
.sheet .diagram>svg{display:block;margin:auto;width:100%;height:100%!important;max-width:100%}
.sheet math{max-width:100%}
.sheet .accented{box-shadow:inset 0 0 0 5px var(--accent);border-radius:18px;background:color-mix(in srgb,var(--accent) 9%,var(--card));color:var(--ink)}
.sheet .item.accented.key :is(strong,a),.sheet .item.accented.key:before{color:var(--paper)}
.sheet .running:has(span:empty):before{display:none}
.sheet .running:has(span:empty):not(:has(img)){display:none}
.sheet .illustrated{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:48px;align-items:center}
.sheet .evidence{padding:12px 32px;border-inline-start:7px solid var(--accent);font-size:1.24em;line-height:1.51;font-weight:540}
.sheet .prose{word-break:keep-all;display:grid;align-items:center;gap:48px;font-size:1.23em;line-height:1.55;letter-spacing:-.019em;text-wrap:pretty}
.sheet .prose>div{min-width:0}
.sheet .prose p+p{margin-top:.7em}
.sheet .prose.opening,.sheet .prose.ask,.sheet .prose.contrast,.sheet .prose.resolve{grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:72px}
.sheet .prose.opening>div:first-child,.sheet .prose.ask>div:first-child{font-size:1.31em;letter-spacing:-.035em;line-height:1.38;font-weight:740;color:var(--key);padding-block:24px;border-top:8px solid var(--accent)}
.sheet .prose.ask>div:first-child{border:0;background:var(--card);padding:48px;border-radius:24px 84px 24px 24px}
.sheet .prose.contrast{grid-template-columns:repeat(2,minmax(0,1fr));gap:54px}
.sheet .prose.contrast>div:last-child{color:var(--key);font-weight:620;padding:30px 0 30px 52px;border-left:5px solid var(--accent)}
.sheet .prose.resolve{grid-template-columns:minmax(0,7fr) minmax(0,5fr)}
.sheet .prose.resolve>div:last-child{font-size:1.26em;letter-spacing:-.032em;font-weight:720;color:var(--paper);background:var(--key);padding:46px;border-radius:24px;line-height:1.42}
.sheet .prose.resolve>div:last-child :is(a,strong){color:inherit}
.sheet .prose.solo{width:84%;align-self:center;display:block;font-size:1.4em;line-height:1.56;letter-spacing:-.023em}
.sheet .prose.solo.focus{border-left:8px solid var(--accent);padding:18px 0 18px 60px}
.sheet .prose.facts{grid-template-columns:repeat(auto-fit,minmax(30%,1fr));align-items:stretch;gap:32px}
.sheet .prose.facts>div{background:var(--card);border-radius:${energy ? 44 : 22}px;padding:1.25em;font-size:1.09em;border-top:7px solid var(--accent)}
.sheet .prose.facts>div:first-child{background:var(--key);color:var(--paper)}
.sheet .prose.facts>div:first-child :is(a,strong){color:inherit}
.sheet .prose.facts strong:first-child{font-size:1.31em;line-height:1.41;display:inline-block;margin-bottom:.5em}
.sheet .prose.profile,.sheet .prose.reference{width:88%;align-self:center;gap:28px;font-size:1.36em}
.sheet .prose.profile>div:first-child,.sheet .prose.reference>div:first-child{color:var(--key);border-bottom:4px solid var(--accent);padding-bottom:22px;font-size:.89em;font-weight:620}
.sheet .prose.reference>div:first-child{font-size:.83em;font-weight:490}
.sheet .prose.profile>div+div{font-weight:530;letter-spacing:-.024em}
.sheet .prose.solo.focus:only-child{font-size:1.62em;width:78%}
.sheet .prose.contrast:only-child{font-size:1.46em;width:88%;align-self:center}
.sheet .prose.thesis,.sheet .prose.afterword{width:88%;align-self:center;gap:34px;font-size:1.33em}
.sheet .prose.thesis>div:first-child{font-size:1.4em;letter-spacing:-.04em;line-height:1.35;font-weight:750;color:var(--key);text-wrap:balance}
.sheet .prose.thesis>div+div,.sheet .prose.afterword>div+div{border-inline-start:7px solid var(--accent);padding:.68em 1em;background:var(--card);border-radius:0 ${energy ? 40 : 18}px ${energy ? 40 : 18}px 0}
.sheet .prose.afterword>div:first-child{font-weight:550;letter-spacing:-.027em;line-height:1.49;font-size:1.12em}
.sheet .prose.continuation{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start;gap:60px;font-size:1.35em}
.sheet .prose.continuation>div{border-top:4px solid var(--border);padding-block:30px}
.sheet .prose.continuation>div+div{border-color:var(--accent)}
.sheet .prose .time-ref{font-size:.73em;letter-spacing:0;line-height:1.48;color:var(--muted);font-variant-numeric:tabular-nums;font-weight:500;word-break:normal}
.sheet .prose .time-ref:last-child{display:block;margin-top:1em}
.sheet .prose.resolve>div:last-child .time-ref{color:inherit}
.sheet .prose.basic{display:block;font-size:1.09em;line-height:1.55;width:90%;align-self:center}
.sheet.energy .prose.opening>div:first-child{border-image:linear-gradient(90deg,var(--shine),var(--wave),var(--flare)) 1}
.sheet.hallym .prose.opening>div:first-child{border-color:#00b5ad}
.sheet.hallym .hero :is(h1,h2){color:var(--ink)}
.sheet.hallym.dark .hero :is(h1,h2){color:white}
.sheet.hallym .hero:before{background:linear-gradient(90deg,#00b5ad 0 55%,#0066b3 55%);border-radius:0}
.sheet .item.key mark,.sheet .prose.resolve mark{background:var(--paper);color:var(--key)}
` + typeCss(s) + compositionCss;
  const fixed = s.layoutEngine==="semantic" && s.semanticSelection==="combined" && s.typographyMode==="fixed";
  const fixedBody = fixed ? ".sheet .area>.lead,.sheet .area>.lead>p:not([data-font-lock]){font-size:"+base+"px}" : "";
  // The trial surface and serialized frame must describe exactly the same
  // shell. Change its attributes in place without reparsing the chosen body.
  function frame(kind:FrameKind,section:number,body:string) {
    const hero = kind === "cover" || kind === "divider";
    const posterFocal = /class="[^"]*\bv4-poster\b/.test(body) && /data-focal="(?:question|conclusion|number)"/.test(body);
    const natural = h
          ? (hero && section % 2 === 0) || (posterFocal && section % 2 === 1)
          : key === "signature"
            ? hero || posterFocal
            : key === "bloom"
              ? posterFocal
              : key === "spectrum" || key==="oxide";
    const dark = s.tier3WashMode === "dark" || (s.tier3WashMode === "auto" && natural);
    const art = s.tier3Backgrounds;
    const backdrop = hero
      ? "blend"
      : kind === "dense" ||
          kind === "chart" ||
          kind === "overview" ||
          kind === "detail" ||
          /<(?:table|pre)\b|class="(?:diagram|viz|asu-code-split)\b/.test(body)
        ? "data"
        : (/class="tiles\b/.test(body) && !body.includes("tiles flat")) ||
            /data-archetype="(?:bento|timeline|kpi-strip|versus)"/.test(body)
          ? "material"
          : /class="(?:prose (?:resolve|contrast|ask)|v4-story (?:pivot|verdict|inquiry)|v4-poster\b)/.test(body) ||
              /data-archetype="callout-split"/.test(body)
            ? "tone"
            : "wash";
    return {hero,art,backdrop,natural,classes:`sheet ${kind} ${key} ${dark ? "dark" : "light"} ${energy ? "energy" : ""}`};
  }
  function sheet(
    kind: FrameKind,
    group: number,
    name: string,
    number: number,
    section: number,
    body: string,
  ) {
    const {hero,art,backdrop,classes,natural}=frame(kind,section,body);
    const auto = s.tier3WashMode === "auto" ? "" : ' data-natural="' + (natural ? "dark" : "light") + '"';
    const emblem =
      h && assets.mark ? '<img alt="" src="' + escape(assets.mark) + '">' : "";
    return `<section class="${classes}"${auto} data-section="${group}" data-kind="${kind}"${art ? ' data-backdrop="' + backdrop + '"' : ""}>${art ? '<div class="scene-clip"><div class="scene">'+contours+'</div></div><div class="veil"></div>' : ""}<div class="running"><span>${hero ? "" : escape(name)}</span>${emblem}</div><div class="area">${body}</div>${s.autoPaginate ? '<div class="folio">' + String(number).padStart(2, "0") + "</div>" : ""}</section>`;
  }
  return { types, width, height, css:css+fixedBody, background, tone, faceLength:faces.length, font, frame, sheet, energy, h, base };
}
export type Design = ReturnType<typeof design>;
