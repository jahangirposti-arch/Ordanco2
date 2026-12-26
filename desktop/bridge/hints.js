/**
 * What an icon that stands alone is called: it is said under the pointer when it rests on it for a moment, as in any program.
 */
const patience = 480;
const gap = 8;

const named = element => {
  const button = element instanceof Element ? element.closest('[role="button"][aria-label], [role="tab"][aria-label]') : null;
  // What something comes out of under the pointer says it with that.
  if (!button || button.closest('[data-told]')) return null;
  const label = button.getAttribute('aria-label');
  const { width, height } = button.getBoundingClientRect();
  // One with words of its own already says it, and a cover or a row is not a button with an icon.
  const words = Array.from(button.textContent ?? '').some(letter => /[\p{L}\p{N}]/u.test(letter));
  return label && !words && width <= 64 && height <= 64 ? { button, label } : null;
};

export function startHints() {
  const hint = document.createElement('div');
  hint.className = 'ondarco-hint';
  hint.setAttribute('aria-hidden', 'true');
  document.body.append(hint);
  let over = null;
  let timer = 0;
  const hide = () => {
    clearTimeout(timer);
    over = null;
    delete hint.dataset.shown;
  };
  const show = ({ button, label }) => {
    if (!button.isConnected) return;
    hint.textContent = label;
    const { left, top, bottom, width } = button.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = hint;
    const under = bottom + gap + offsetHeight < innerHeight;
    hint.style.left = Math.round(Math.max(gap, Math.min(innerWidth - offsetWidth - gap, left + width / 2 - offsetWidth / 2))) + 'px';
    hint.style.top = Math.round(under ? bottom + gap : top - gap - offsetHeight) + 'px';
    hint.dataset.shown = '';
  };
  document.addEventListener('pointerover', event => {
    const found = event.pointerType === 'mouse' ? named(event.target) : null;
    if (found?.button === over) return;
    hide();
    if (!found) return;
    over = found.button;
    timer = setTimeout(show, patience, found);
  });
  for (const name of ['pointerdown', 'wheel', 'keydown', 'blur']) window.addEventListener(name, hide, { capture: true, passive: true });
  document.addEventListener('pointerleave', hide);
}
