/**
 * The manners of a program and not of a page: nothing is selected or dragged by accident, what is under the pointer answers,
 * who goes by the keyboard sees where they are, and the window moves by its upper edge.
 */
const rules = `
  html, body { overflow: hidden; background: #061B1B; }
  body { user-select: none; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
  input, textarea, [contenteditable="true"] { user-select: text; }
  img, a { -webkit-user-drag: none; }
  :focus { outline: none; }
  /* Only for who goes with the Tab key: a page that opens takes the focus too, and nobody looks for it then. */
  :focus-visible { outline: none; }
  [data-tabbing] :focus-visible { outline: 2px solid #80C7C7; outline-offset: 2px; }
  /* A row shows it whole, and in a menu it is the one that is chosen. */
  [data-tabbing] [data-row] :focus-visible:is([data-songtap], [data-rowtap]), [data-tabbing] [role="menuitem"]:focus-visible { outline: none; }
  [data-tabbing] [data-row]:has(:is([data-songtap], [data-rowtap]):focus-visible) { outline: 2px solid #5FB3B0; outline-offset: -2px; }
  [data-tabbing] [role="menuitem"]:focus-visible { background-color: rgba(95, 179, 176, .24); }
  /* A browser paints a field, which has no place of its own, under the glass that is behind it. */
  input, textarea { position: relative; z-index: 1; }
  [data-tabbing] :is(input, textarea):focus-visible { outline: none; }
  /* What is under the pointer answers: a cover lights up, and a button or a row without one darkens or lightens under it. What is
     already chosen keeps its own colour, and the song of a row is lit with the whole row. */
  [role="button"] img, [role="link"] img { transition: filter 160ms ease-out; }
  [role="button"]:hover img, [role="link"]:hover img { filter: brightness(1.1); }
  :is([role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="link"]):not([aria-disabled="true"], [tabindex="-1"], [aria-selected="true"], [data-songtap], [data-rowtap], :has(img)):hover { box-shadow: inset 0 0 0 100vmax rgba(128, 146, 142, .14); }
  /* A row with a cover answers all of it, not only its picture. */
  [data-row] { transition: background-color 120ms ease-out; }
  [data-row]:hover { background-color: rgba(128, 146, 142, .14); }
  [data-song] { scroll-margin: 72px 0 112px; }
  /* The window from one theme to another (src/app/themeFade.web.js): the page goes on answering meanwhile. */
  ::view-transition { pointer-events: none; }
  ::view-transition-group(root), ::view-transition-old(root), ::view-transition-new(root) { animation-duration: 260ms; animation-timing-function: ease; }
  /* Songs carried with the mouse: what can take them says so, and the one under the pointer more (src/desk/songDrag.js). */
  [data-carrying], [data-carrying] * { cursor: grabbing !important; }
  [data-carrying] [data-row]:hover { background-color: transparent; }
  [data-carrying] [data-drop]:not([data-drop="queue"]) { box-shadow: inset 0 0 0 1px rgba(128, 199, 199, .38); }
  [data-carrying] [data-drop][data-drop-over] { box-shadow: inset 0 0 0 2px #5FB3B0, 0 0 0 1px #5FB3B0; background-color: rgba(95, 179, 176, .2); }
  .ondarco-carried { position: fixed; top: 0; left: 0; z-index: 2147483002; pointer-events: none; display: flex; align-items: center; gap: 10px; max-width: 280px; padding: 7px 12px 7px 7px; border-radius: 10px;
    background: #10201F; color: #F6F2EB; font: 600 13px/17px "Segoe UI Variable Text", "Segoe UI", sans-serif; box-shadow: 0 12px 32px rgba(0, 0, 0, .42), 0 0 0 1px rgba(246, 242, 235, .16); }
  .ondarco-carried[data-taken] { box-shadow: 0 12px 32px rgba(0, 0, 0, .42), 0 0 0 2px #5FB3B0; }
  .ondarco-carried img { width: 36px; height: 36px; border-radius: 6px; object-fit: cover; }
  .ondarco-carried > div { min-width: 0; }
  .ondarco-carried b, .ondarco-carried span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ondarco-carried b { font-weight: 600; }
  .ondarco-carried span { font-weight: 400; font-size: 12px; line-height: 16px; color: #B9C6C2; }
  .ondarco-carried i { font-style: normal; min-width: 22px; padding: 2px 6px; border-radius: 6px; text-align: center; background: #5FB3B0; color: #061B1B; }
  .ondarco-between { position: fixed; z-index: 2147483001; height: 2px; border-radius: 2px; background: #5FB3B0; pointer-events: none; box-shadow: 0 0 0 1px rgba(6, 27, 27, .25); }
  /* The settings go in two columns, whose pieces are not cut. */
  #root [data-columns] { display: block; container: columns / inline-size; columns: 320px 2; column-gap: 32px; }
  #root [data-columns] > * { break-inside: avoid; }
  /* The texts of a page are the title of what follows them, or a note on what is before. */
  #root [data-columns] > [dir] { display: block; break-before: avoid; }
  #root [data-columns] > [role="heading"] { break-before: auto; break-after: avoid; }
  #root [data-columns] > :first-child { margin-top: 0; }
  #root [data-columns="home"] > * { margin-bottom: 12px; }
  /* A cover that lives is over the one it is of, and in its corners (livingCover.js). */
  .ondarco-living { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; pointer-events: none; opacity: 0; transition: opacity 240ms ease-out; }
  .ondarco-living[data-shown] { opacity: 1; }
  .ondarco-hint { position: fixed; z-index: 2147483001; max-width: 300px; padding: 6px 10px; border-radius: 8px; pointer-events: none; opacity: 0;
    background: #10201F; color: #F6F2EB; font: 600 12px/16px "Segoe UI Variable Text", "Segoe UI", sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    box-shadow: 0 6px 20px rgba(0, 0, 0, .36), 0 0 0 1px rgba(246, 242, 235, .14); transition: opacity 120ms ease-out; }
  .ondarco-hint[data-shown] { opacity: 1; }
  /* The window moves by its upper edge, except where there is a key of the app (src/desk/DeskStrip.js). */
  #ondarco-title { position: fixed; top: 0; left: 0; right: 0; pointer-events: none; -webkit-app-region: drag; }
  [data-nodrag] { -webkit-app-region: no-drag; }
  /* What a row can do comes out when the pointer is on it. */
  [data-onhover] { opacity: 0; transition: opacity 120ms ease-out; }
  [data-row]:hover [data-onhover], [data-onhover]:focus-within { opacity: 1; }
  /* Modo sala, while nobody touches anything: only what sounds is left (src/playback/RoomMode.web.js). */
  [data-quiet], [data-quiet] * { cursor: none !important; }
  [data-edge]::after { content: ''; position: absolute; top: 12px; bottom: 12px; right: 1px; width: 2px; border-radius: 2px; background: rgba(128, 146, 142, .8); opacity: 0; transition: opacity 140ms ease-out; }
  [data-edge]:hover::after { opacity: 1; }
  ::-webkit-scrollbar { width: 12px; height: 12px; }
  ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-thumb { border: 3px solid transparent; border-radius: 999px; background: rgba(140, 158, 154, .38) content-box; min-height: 44px; }
  ::-webkit-scrollbar-thumb:hover { background-color: rgba(140, 158, 154, .7); }
  .ondarco-turn { position: fixed; z-index: 2147482000; width: 38px; height: 38px; border: 0; border-radius: 19px; padding: 0; cursor: pointer; opacity: 0; pointer-events: none;
    background: rgba(16, 30, 30, .82); color: #F6F2EB; backdrop-filter: blur(14px); box-shadow: 0 4px 18px rgba(0, 0, 0, .34), inset 0 0 0 1px rgba(246, 242, 235, .16);
    display: flex; align-items: center; justify-content: center; transition: opacity 140ms ease-out, transform 120ms ease-out; }
  .ondarco-turn[data-shown] { opacity: 1; pointer-events: auto; }
  .ondarco-turn:hover { background: rgba(34, 58, 57, .95); }
  .ondarco-turn:active { transform: scale(.94); }
  @media (prefers-reduced-motion: reduce) { .ondarco-turn { transition: none; } }
`;

/** @param {number} titleBar how tall the upper edge of the window is */
export function startSurface(titleBar) {
  const style = document.createElement('style');
  style.textContent = rules;
  document.head.append(style);
  document.documentElement.lang = 'es';
  window.addEventListener('keydown', event => { if (event.key === 'Tab') document.documentElement.dataset.tabbing = ''; }, true);
  window.addEventListener('pointerdown', () => { delete document.documentElement.dataset.tabbing; }, true);
  if (!titleBar) return;
  const title = document.createElement('div');
  title.id = 'ondarco-title';
  title.style.height = titleBar + 'px';
  // The first thing in the page: of two regions, the one that comes later wins.
  document.body.prepend(title);
}
