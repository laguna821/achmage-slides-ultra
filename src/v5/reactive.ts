// Player-only feedback uses local coordinates from installInteractions.
// Incorporates live design.google 165ms square->circle morph & 250ms chip invert
// across ALL unified [data-role] components, continuation topics, and all 6 themes.
export const reactiveCss=`
@media (prefers-reduced-motion:no-preference){
/* Entry and its cancellation write opacity directly. Only peer feedback
   needs a CSS fade, otherwise replay can measure a half-faded original. */
.reactive .sheet :is([data-role],.gd-chip,.v5-anchor,.v4-story>div,.v4-copy,.v4-cell,.v4-notes,.v4-quantity,.v4-plot,.v4-poster,.v5-plate,.cluster,.branch-list>div,.asu-kpi-val,.asu-kpi-unit,.asu-callout-title svg,.asu-code-card-pre){transition:box-shadow 165ms ease-out,filter 165ms ease-out,background-color 180ms ease-out,border-color 165ms ease-out,border-radius 165ms cubic-bezier(0,0,.2,1),opacity var(--asu-peer-fade,0ms) ease-out,transform 165ms cubic-bezier(0,0,.2,1)}
.reactive .sheet :is(.asu-versus-col.contrast-peer,.v5-plate){--asu-peer-fade:180ms}
/* Live design.google 250ms dual-shape chip invert */
.reactive .sheet .gd-chip{transition:background-color 250ms cubic-bezier(0,.4,.2,1),color 250ms cubic-bezier(0,.4,.2,1),border-color 250ms cubic-bezier(0,.4,.2,1),transform 140ms ease-out}
.reactive .sheet .gd-chip:is([data-point],:hover,:focus-visible){background:var(--ink);color:var(--paper);border-color:var(--ink)}
.reactive .sheet .gd-chip[data-point="press"]{transform:scale(.96)}
.reactive .sheet :is(.v5-anchor,.v4-poster)[data-point] .v4-quantity{filter:drop-shadow(0 5px 12px var(--lit));text-decoration:underline;text-decoration-thickness:.05em;text-underline-offset:.08em}
.reactive .sheet :is([data-role=card],[data-role=step],[data-role=panel],[data-role=metric],.cluster,.branch-list>div,.v4-cell,.v4-copy,.v4-notes,.v4-plot)[data-point]{box-shadow:inset 0 -5px var(--accent),0 10px 28px var(--soft) var(--asu-rest-shadow,)!important;background-image:radial-gradient(ellipse 52% 100% at var(--mx) var(--my),var(--soft),transparent)}
/* Compose feedback around the existing placement. An inline !important
   declaration keeps its priority, with independent feedback on that axis. */
.reactive .sheet :is(.asu-bento-card,.asu-case-card,.asu-code-card,.asu-step,.cluster)[data-point]:not(.chosen,.chosen *,.dragging *){transform:translateY(-2px) var(--asu-rest-pose,)!important}
.reactive .sheet :is(.asu-bento-card,.asu-case-card,.asu-code-card,.asu-step,.cluster)[data-point="press"]:not(.chosen,.chosen *,.dragging *){transform:var(--asu-rest-pose,) scale(.995)!important}
.reactive .sheet .motion-fixed-pose[data-point="over"]:not(.chosen,.chosen *,.dragging *){translate:0 -2px}
.reactive .sheet .motion-fixed-pose[data-point="press"]:not(.chosen,.chosen *,.dragging *){scale:.995}
.reactive .sheet .motion-fixed-shadow[data-point]{filter:drop-shadow(0 6px 14px var(--lit))}
.reactive #stage .sheet :is(.chosen,.chosen *,[contenteditable],.dragging *){transition:none!important}
.reactive .sheet [data-role=row][data-point]{box-shadow:inset 6px 0 var(--accent) var(--asu-rest-shadow,)!important;background-image:linear-gradient(90deg,var(--soft),transparent 78%)}
.reactive .sheet [data-role=quote][data-point]{filter:drop-shadow(0 6px 20px var(--soft))}
/* Live design.google 165ms square->circle badge morph on expressive themes */
.reactive .sheet:not(.hallym,.mono,.oxide) :is(.asu-step,.asu-bento-card,.asu-versus-col,.asu-case-card,.asu-code-card)[data-point] :is(.asu-step-badge,.asu-bento-idx,.asu-versus-idx,.asu-case-idx){border-radius:999px;transform:scale(1.09)}
/* Bespoke per-component Energy reactions */
.reactive .sheet .asu-step[data-point] .asu-step-rail,.reactive .sheet .asu-step-rail.motion-peer{filter:drop-shadow(0 0 8px var(--lit));opacity:1}
.reactive .sheet .asu-kpi[data-point] .asu-kpi-val{transform:scale(1.045);transform-origin:left center;filter:drop-shadow(0 4px 14px var(--lit))}
.reactive .sheet .asu-kpi[data-point] .asu-kpi-unit{filter:brightness(1.15)}
.reactive .sheet .asu-versus-col.contrast-peer{opacity:.82}
.reactive .sheet .asu-ledger-row .asu-ledger-term.motion-peer{color:var(--accent)}
.reactive .sheet .asu-code-frame pre.motion-peer,.reactive .sheet .asu-code-card-pre.motion-peer{border-color:var(--accent);box-shadow:inset 0 0 0 1.5px var(--accent),0 6px 20px var(--soft)}
.reactive .sheet .asu-code-copy.motion-peer{box-shadow:inset 6px 0 var(--accent),0 8px 24px var(--soft)}
.reactive .sheet .cluster header.motion-peer{border-bottom-color:var(--pulse);filter:drop-shadow(0 2px 8px var(--lit))}
.reactive .sheet .asu-cluster-note.motion-peer{box-shadow:inset 6px 0 var(--pulse),0 8px 22px var(--soft)}
.reactive .sheet .asu-callout-title svg.motion-peer{transform:scale(1.14);filter:drop-shadow(0 2px 8px var(--lit))}
/* Editorial prose v4-story bespoke hover (open hairline glow, zero awkward box jump) */
.reactive .sheet .v4-story:not(.pivot,.inquiry)>div[data-point]{box-shadow:inset 0 -4px var(--accent);background-image:radial-gradient(ellipse 64% 90% at var(--mx) var(--my),var(--soft),transparent)}
.reactive .sheet .v4-story.focus>div[data-point]{box-shadow:inset 10px 0 var(--pulse);background-image:linear-gradient(90deg,var(--soft),transparent 65%)}
.reactive .sheet .v4-story.pivot>div:last-child[data-point],.reactive .sheet .v4-story.inquiry>div:first-child[data-point]{filter:brightness(1.06);box-shadow:0 12px 32px var(--lit)}
.reactive .sheet :is(.v4-poster,.v5-anchor)[data-point]{text-shadow:0 3px 26px var(--soft)}
.reactive .sheet .v4-poster:before{transition:transform 210ms cubic-bezier(0,0,.2,1);transform-origin:left}
.reactive .sheet .v4-poster[data-point]:before{transform:scaleX(1.68)}
/* 6-Theme Native Reactive Personality */
.reactive .sheet.hallym .hero:after{transition:transform 240ms cubic-bezier(0,0,.2,1);transform-origin:top}
.reactive .sheet.hallym .hero[data-point]:after{transform:scaleY(1.85)}
.reactive .sheet.hallym :is([data-role=card],[data-role=step],[data-role=panel],[data-role=metric],.cluster)[data-point]{box-shadow:inset 0 6px var(--accent),inset 0 -3px var(--key) var(--asu-rest-shadow,)!important}
.reactive .sheet.signature :is(.v4-copy,[data-role=card],[data-role=panel],.cluster)[data-point]{box-shadow:inset 6px 0 var(--accent),0 10px 26px var(--soft) var(--asu-rest-shadow,)!important}
.reactive .sheet.mono :is([data-role=card],[data-role=step],[data-role=panel],[data-role=metric],.cluster,.v4-cell,.item)[data-point]{box-shadow:inset 0 0 0 3px var(--ink),inset 0 -8px 0 var(--ink) var(--asu-rest-shadow,)!important;background-image:none}
.reactive .sheet.mono .v4-story>div[data-point]{box-shadow:inset 0 -5px var(--ink);background-image:none}
.reactive .sheet.mono .scene.motion-peer .v5-plate{transform:skew(-6deg) translateX(-2.5%);opacity:.54}
.reactive .sheet.oxide .scene.motion-peer .v5-plate{transform:translate(-2.5%,1.5%) rotate(2.5deg);opacity:.51}
.reactive .sheet.oxide :is([data-role=card],[data-role=step],[data-role=panel],[data-role=metric],.cluster,.v4-cell,.item)[data-point]{box-shadow:inset 4px 0 var(--accent),inset 0 -4px var(--series-2) var(--asu-rest-shadow,)!important;background-image:linear-gradient(112deg,transparent calc(var(--mx) - 24px),var(--soft) var(--mx),transparent calc(var(--mx) + 24px))}
.reactive .sheet.spectrum :is([data-role=card],[data-role=step],[data-role=panel],.cluster,.v4-cell,.v4-copy)[data-point]{background-image:radial-gradient(ellipse 56% 140% at var(--mx) var(--my),color-mix(in srgb,var(--energy-a) 22%,transparent),transparent);border-radius:16px 48px 16px 48px}
.reactive .sheet.bloom :is([data-role=card],[data-role=step],[data-role=panel],.cluster,.v4-cell,.v4-copy)[data-point]{background-image:radial-gradient(ellipse 56% 140% at var(--mx) var(--my),color-mix(in srgb,var(--energy-b) 22%,transparent),transparent);border-radius:48px 18px 48px 18px}
.reactive #tray button{transition:background-color 150ms,color 150ms,border-radius 165ms cubic-bezier(0,0,.2,1),transform 150ms}
.reactive #tray button:is(:hover,:focus-visible){border-radius:18px;transform:translateY(-1px)}
body[data-brand=mono] #tray button{border-radius:0}
body[data-brand=hallym] #tray button{border-radius:2px}
}
`;
