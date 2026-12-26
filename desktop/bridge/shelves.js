/**
 * The shelves that scroll sideways under a finger, for who has a mouse: with the pointer over one, a button at each end that has
 * more to show turns it, as a page.
 */
const least = 24;
const inset = 10;
const arrows = { before: 'M15 5l-7 7 7 7', after: 'M9 5l7 7-7 7' };

/** The shelf the pointer is over, if what is there is wider than what shows of it. */
function shelfAt(target) {
  for (let element = target instanceof Element ? target : null; element && element !== document.body; element = element.parentElement) {
    if (element.scrollWidth - element.clientWidth <= least || element.clientHeight < 40) continue;
    const { overflowX } = getComputedStyle(element);
    if (overflowX === 'auto' || overflowX === 'scroll') return /** @type {HTMLElement} */ (element);
  }
  return null;
}

export function startShelves() {
  /** @type {HTMLElement | null} */
  let shelf = null;
  const button = way => {
    const element = document.createElement('button');
    element.className = 'ondarco-turn';
    element.tabIndex = -1;
    element.setAttribute('aria-hidden', 'true');
    element.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${arrows[way]}"/></svg>`;
    element.addEventListener('mousedown', event => event.preventDefault());
    element.addEventListener('click', event => {
      event.stopPropagation();
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      shelf?.scrollBy({ left: (way === 'before' ? -1 : 1) * shelf.clientWidth * .8, behavior: calm ? 'auto' : 'smooth' });
    });
    document.body.append(element);
    return element;
  };
  const before = button('before');
  const after = button('after');
  const show = (element, on) => { element.toggleAttribute('data-shown', on); };

  function place() {
    if (!shelf?.isConnected) { shelf = null; show(before, false); show(after, false); return; }
    const { left, top, width, height } = shelf.getBoundingClientRect();
    const end = shelf.scrollWidth - shelf.clientWidth;
    const y = top + height / 2 - 19 + 'px';
    before.style.top = after.style.top = y;
    before.style.left = left + inset + 'px';
    after.style.left = left + width - inset - 38 + 'px';
    show(before, shelf.scrollLeft > least);
    show(after, shelf.scrollLeft < end - least);
  }
  document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse' || event.target === before || event.target === after || before.contains(event.target) || after.contains(event.target)) return;
    const next = shelfAt(event.target);
    if (next === shelf) return;
    shelf = next;
    place();
  }, { passive: true });
  document.addEventListener('scroll', () => { if (shelf) place(); }, { capture: true, passive: true });
  document.documentElement.addEventListener('pointerleave', () => { shelf = null; place(); });
  window.addEventListener('resize', place);
}
