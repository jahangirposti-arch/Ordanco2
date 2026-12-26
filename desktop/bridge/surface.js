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
  /* A browser paints a field, which has no place of its own, under the glass that is behind it. */
  input, textarea { position: relative; z-index: 1; }
  [data-tabbing] :is(input, textarea):focus-visible { outline: none; }
  /* What is under the pointer answers: a cover lights up, and a button or a row without one darkens or lightens under it. */
  [role="button"] img, [role="link"] img { transition: filter 160ms ease-out; }
  [role="button"]:hover img, [role="link"]:hover img { filter: brightness(1.1); }
  :is([role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="link"]):not([aria-disabled="true"], :has(img)):hover { box-shadow: inset 0 0 0 100vmax rgba(128, 146, 142, .14); }
  /* A row with a cover answers all of it, not only its picture. */
  [data-row] { transition: background-color 120ms ease-out; }
  [data-row]:hover { background-color: rgba(128, 146, 142, .14); }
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
  #ondarco-title { position: fixed; top: 0; left: 0; right: 0; z-index: 2147483000; -webkit-app-region: drag; }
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
  document.body.append(title);
}
