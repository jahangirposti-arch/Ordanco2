/**
 * Where the keyboard was in a page that something covers. What is hidden cannot keep the focus (domProps), so going back to a page
 * would start again from its first button: it goes back instead to the card or the song it was left from.
 */
export function keepFocusPlace(page = document) {
  /** @type {WeakMap<Element, Element>} */
  const left = new WeakMap();
  const lost = () => !page.activeElement || page.activeElement === page.body || Boolean(page.activeElement.closest('[inert]'));
  const watch = new MutationObserver(changes => {
    // First what each one leaves, as the page that goes and the one that comes back change at once.
    for (const { target } of changes) if (target.inert && target.contains(page.activeElement)) left.set(target, page.activeElement);
    for (const { target } of changes) {
      const before = target.inert ? null : left.get(target);
      if (!before) continue;
      left.delete(target);
      if (lost() && before.isConnected && !before.closest('[inert]')) before.focus({ preventScroll: true });
    }
  });
  watch.observe(page.body, { subtree: true, attributes: true, attributeFilter: ['inert'] });
  return () => watch.disconnect();
}
