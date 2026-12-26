import { randomUUID } from 'node:crypto';

/**
 * YouTube's own player, which takes over when a song has no audio, only plays inside a page with an address of the web, and asks
 * the app that shows it to say which one it is with it: the videos of the record companies refuse a page of nobody. So its
 * page has here the address it has on a phone, the name of the app, and this process answers for it: nothing goes out to look for
 * it. Each page has a name nobody can guess, and there is nothing else there.
 */
export const embedScheme = 'http';
const embedHost = 'fm.folio.listener';
export const embedOrigin = embedScheme + '://' + embedHost;
const pages = new Map();
const kept = 4;

/** Puts a page at an address of its own. What it says of `base`, the address it has on a phone, is said of this one. */
export function embedPage(html, base) {
  const name = randomUUID();
  if (pages.size >= kept) pages.delete(pages.keys().next().value);
  pages.set(name, String(html).replaceAll(base, embedOrigin));
  return embedOrigin + '/' + name;
}

/** Answers what is asked of that address; anything else of the same scheme, the app does not ask for. */
export function answerEmbed({ url, method }) {
  const { host, pathname } = new URL(url);
  const page = host === embedHost && method === 'GET' ? pages.get(pathname.slice(1)) : undefined;
  if (!page) return new Response(null, { status: 404 });
  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'strict-origin-when-cross-origin' } });
}
