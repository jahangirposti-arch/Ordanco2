/** How many covers the app has drawn (assets/covers), for songs without a usable image. */
export const drawnCoverCount = 8;

/**
 * Which of the drawn covers a track or collection has: picked from its ID, so the same one always gets the same.
 * @param {{ id?: string, title?: string, name?: string } | null | undefined} entry
 */
export function coverIndex(entry) {
  const key = String(entry?.id ?? entry?.title ?? entry?.name ?? '');
  let hash = 0;
  for (let index = 0; index < key.length; index++) hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  return hash % drawnCoverCount;
}
