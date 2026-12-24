// Kept with the studio bundle so the public presentation never loads editor CSS.
export const studioStyle = `
:root {
  color-scheme: dark;
  --gold: #E2BF83;
  --line: #41434a;
  --muted: #b5b8c2;
  --ink: #f8f7f5;
  --surface: #212329;
  font: 16px/1.55 Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;
  color: var(--ink);
  background: #17181d;
}
* { box-sizing: border-box }
[hidden] { display: none !important }
body, h1, p { margin: 0 }
body { word-break: keep-all; overflow-wrap: anywhere }
a { color: var(--gold); text-underline-offset: .22em }
button, input, summary { font: inherit; color: inherit }
button, summary { cursor: pointer }
button, .field input {
  border: 1px solid var(--line); border-radius: .65rem; padding: .58rem .9rem; min-height: 44px;
}
button { background: #2a2d34; font-size: .9rem; font-weight: 640 }
button:hover:enabled { border-color: var(--gold) }
button.primary { color: #271c0b; border-color: var(--gold); background: var(--gold) }
button.primary:hover:enabled { background: #f2d2a0 }
button.link { background: transparent; border-color: transparent; color: var(--muted); padding-inline: .4rem }
button:disabled { opacity: .48; cursor: default }
dialog { max-width: min(90vw,26rem); padding: 1.5rem; border: 1px solid var(--line); border-radius: 1rem; background: var(--surface) }
dialog::backdrop { background: #080a0dcc }
dialog h2 { margin: 0 0 .6rem; font-size: 1.25rem }
dialog p { color: var(--muted) }
dialog div { display: flex; gap: .75rem; justify-content: flex-end; margin-top: 1.5rem }
:focus-visible { outline: 2px solid #ffdc9f; outline-offset: 3px }
.brand { color: var(--gold); font-weight: 680; font-size: 1.02rem; letter-spacing: -.02em; white-space: nowrap }
.brand small { margin-left: .65rem; font-weight: 570; font-size: .63rem; letter-spacing: .16em; color: var(--muted) }
.lock {
  display: grid; align-items: center; justify-content: center; gap: clamp(2rem,8vw,8rem);
  grid-template-columns: minmax(16rem,24rem) minmax(22rem,29rem);
  min-height: 100vh; min-height: 100dvh; padding: clamp(1.25rem,5vw,5rem);
  background: radial-gradient(ellipse at 10% 25%,#282a32,transparent 65%);
}
.lock h1 { margin-block: 1.7rem 1rem; font-size: clamp(2rem,4vw,3.35rem); line-height: 1.19; letter-spacing: -.055em }
.lock .repo { color: var(--gold); font-weight: 550; margin-bottom: 1.4rem }
.lock p { color: var(--muted); max-width: 44ch }
.lock .return { display: inline-block; margin-top: 1.65rem; font-size: .91rem }
.lock form {
  display: grid; gap: 1rem; padding: clamp(1.25rem,3vw,2.2rem); background: var(--surface);
  border: 1px solid var(--line); border-radius: 1.1rem; box-shadow: 0 14px 44px #0002;
}
.field { display: grid; gap: .4rem; font-weight: 580; font-size: .9rem }
.field input { background: #15171b; width: 100%; font-size: 1rem; font-weight: 400; min-width: 0 }
.field input::placeholder { color: #989ca7 }
small, summary, #studio-status, #studio-draft { font-size: .85rem; color: var(--muted); font-weight: 450 }
.lock details .field { margin-top: .75rem }
.lock .primary { min-height: 49px; font-size: 1rem }
.lock .minor { display: flex; gap: .5rem; justify-content: space-between; flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: .5rem }
.lock #studio-status:empty { display: none }
#studio-status[data-level=error], #studio-draft[data-level=error] { color: #ffb7a9 }
#studio-status[data-level=ok] { color: #a8dfbc }
#studio-status[data-level=pending] { color: var(--gold) }
.workbench { display: flex; flex-direction: column; height: 100vh; height: 100dvh }
.bar, .progress { display: flex; align-items: center; gap: .65rem; flex-wrap: wrap; padding: .58rem 1.1rem }
.bar { border-bottom: 1px solid var(--line); background: var(--surface); padding-top: max(.58rem,env(safe-area-inset-top)) }
.bar .brand { margin-right: auto }
.bar a { margin-right: .5rem; font-size: .9rem }
.progress { gap: .5rem 1rem; padding-block: .45rem; max-height: 25dvh; overflow-y: auto }
.progress #studio-draft { margin-right: auto }
.progress button { padding: .28rem .5rem; font-size: .85rem; min-height: 36px }
#studio-editor { flex: 1; min-height: 0; display: grid; grid-template: minmax(0,1fr)/minmax(0,1fr) }
#studio7 { min-width: 0; min-height: 0 }
#studio-editor iframe { border: 0; width: 100%; height: 100%; display: block }
#studio-editor[inert] { opacity: .8; pointer-events: none }
@media(max-width: 780px) {
  .lock { grid-template-columns: minmax(0,30rem); gap: 1.4rem; align-content: center; padding: 1.2rem }
  .lock h1 { margin-block: .85rem .55rem }
  .lock .repo { margin-bottom: .8rem }
  .lock .return { margin-top: .9rem }
  .lock form { gap: .85rem }
  .bar, .progress { padding-inline: .75rem; gap: .45rem .6rem }
  .bar .brand { font-size: .87rem }
  .bar .brand small { display: none }
  .bar a { margin: 0; font-size: .82rem }
  .bar button { padding-inline: .65rem; font-size: .82rem }
  .progress { padding-block: .32rem }
  .progress button { min-height: 40px }
}
@media(max-width: 500px) {
  .bar .brand { display: none }
  .bar:has(#studio-full:not([hidden])) { gap: .25rem }
  #studio-full:not([hidden]) { flex: 1 0 auto; color: var(--gold) }
  .bar a { margin-right: auto }
  .bar { padding-bottom: .36rem; padding-top: max(.36rem,env(safe-area-inset-top)) }
  .progress #studio-status, .progress #studio-draft { font-size: .79rem }
}
`;
