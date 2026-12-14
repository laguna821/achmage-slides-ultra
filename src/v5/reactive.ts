// Player-only feedback uses local coordinates from installInteractions.
export const reactiveCss=`
@media (prefers-reduced-motion:no-preference){
.reactive .sheet :is(.v5-anchor,.v4-story>div,.v4-copy,.v4-cell,.v4-notes,.v4-quantity,.v4-plot,.v4-poster,.v5-plate){transition:box-shadow 165ms ease-out,filter 165ms ease-out,background-color 165ms ease-out,border-radius 165ms ease-out,opacity .24s,transform .48s cubic-bezier(.2,.8,.3,1)}
.reactive .sheet :is(.v5-anchor,.v4-poster)[data-point] .v4-quantity{filter:drop-shadow(0 5px 12px var(--lit));text-decoration:underline;text-decoration-thickness:.05em;text-underline-offset:.08em}
.reactive .sheet :is(.v4-cell,.v4-story>div,.v4-copy,.v4-notes,.v4-plot)[data-point]{box-shadow:inset 0 -5px var(--accent);background-image:radial-gradient(ellipse 45% 100% at var(--mx) var(--my),var(--soft),transparent)}
.reactive .sheet :is(.v4-poster,.v5-anchor)[data-point]{text-shadow:0 3px 26px var(--soft)}
.reactive .sheet .v4-poster:before{transition:transform .32s cubic-bezier(.17,.85,.33,1.35);transform-origin:left}
.reactive .sheet .v4-poster[data-point]:before{transform:scaleX(1.68)}
.reactive .sheet.hallym .hero:after{transition:transform .35s ease-out;transform-origin:top}
.reactive .sheet.hallym .hero[data-point]:after{transform:scaleY(1.85)}
.reactive .sheet.signature .v4-copy[data-point]{box-shadow:inset 6px 0 var(--accent)}
.reactive .sheet.mono :is(.v4-cell,.item,.v4-story>div)[data-point]{box-shadow:inset 0 0 0 5px var(--ink),inset 0 -12px 0 var(--ink)}
.reactive .sheet.mono .scene.motion-peer .v5-plate{transform:skew(-8deg) translateX(-3%);opacity:.54}
.reactive .sheet.oxide .scene.motion-peer .v5-plate{transform:translate(-3%,2%) rotate(3deg);opacity:.51}
.reactive .sheet.oxide :is(.v4-cell,.item,.v4-story>div)[data-point]{box-shadow:inset 4px 0 var(--accent),inset 0 -4px var(--series-2);background-image:linear-gradient(112deg,transparent calc(var(--mx) - 24px),var(--soft) var(--mx),transparent calc(var(--mx) + 24px))}
.reactive .sheet.energy :is(.v4-cell,.v4-story>div,.v4-copy)[data-point]{background-image:radial-gradient(ellipse 50% 150% at var(--mx) var(--my),color-mix(in srgb,var(--energy-a) 18%,transparent),transparent);border-radius:16px 52px 16px 52px}
.reactive .sheet.bloom :is(.v4-cell,.v4-story>div,.v4-copy)[data-point]{border-radius:60px 18px 60px 18px}
.reactive #tray button{transition:background-color 165ms,color 165ms,border-radius 165ms,transform 165ms}
.reactive #tray button:is(:hover,:focus-visible){border-radius:22px;transform:translateY(-2px)}
body[data-brand=mono] #tray button{border-radius:2px}
}
`;
