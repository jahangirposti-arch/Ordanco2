/**
 * What the process of Windows offers the page (desktop/preload.cjs). A browser that opens the page without it has nothing to
 * play or to keep with.
 */
export const windows = globalThis.ondarco;
export const origin = globalThis.location?.origin ?? '';

/** The address through which the page plays a sound of the network. @param {string} uri @param {Record<string, string>} [headers] */
export function streamAddress(uri, headers = {}) {
  if (!/^https?:\/\//.test(uri)) return uri;
  const agent = Object.entries(headers).find(([name]) => name.toLowerCase() === 'user-agent')?.[1];
  return '/stream?' + new URLSearchParams({ u: uri.replace(/^http:/, 'https:'), ...(agent ? { a: agent } : {}) });
}
