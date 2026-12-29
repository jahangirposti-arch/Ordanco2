/**
 * A playlist in a link, `ondarco://playlist?t=<title>&v=<video ids>&s=<other songs>`, as earlier versions of the app made them: they
 * are still imported. The songs of YouTube Music travel as their 11-character ids, one after another; any other song, as its title,
 * artist and length, to be searched for.
 */
// Windows hands it over with a slash before the question mark.
const opening = /ondarco:\/\/playlist\/?\?/;
const idLength = 11;
// Far above any real playlist: a longer link is not one.
const linkLimit = 200_000;

/** The playlist in a text that holds one of these links: `{ title, ids, songs }`, or null. */
export function parsePlaylistShare(text) {
  const value = String(text ?? '');
  const start = value.length > linkLimit ? null : opening.exec(value);
  if (!start) return null;
  const fields = /^\S*/.exec(value.slice(start.index + start[0].length))[0].split('&').map(part => part.split('='));
  const field = name => fields.find(([key]) => key === name)?.[1] ?? '';
  let title;
  let lines;
  try {
    title = decodeURIComponent(field('t')).replace(/\s+/g, ' ').trim().slice(0, 60);
    lines = decodeURIComponent(field('s')).split('\n');
  } catch {
    return null;
  }
  const packed = field('v');
  const ids = /^[\w-]*$/.test(packed) && packed.length % idLength === 0 ? packed.match(/.{11}/g) ?? [] : [];
  const songs = lines.map(line => line.split('\t')).filter(([name, artist]) => name?.trim() && artist?.trim())
    .map(([name, artist, length]) => ({ title: name.trim(), artist: artist.trim(), duration: Number(length) > 0 ? Number(length) : undefined }));
  if (!ids.length && !songs.length) return null;
  return { title: title || 'Playlist importada', ids: [...new Set(ids)], songs };
}
