import { youtubeVideoId } from '../services/youtubeData.js';

/**
 * A playlist as a link, with no server behind it: `ondarco://playlist?t=<title>&v=<video ids>&s=<other songs>`. The
 * songs of YouTube Music travel as their 11-character ids, one after another; any other song, as its title, artist and
 * length, to be searched for on the other phone.
 */
const prefix = 'ondarco://playlist?';
// Windows hands it over with a slash before the question mark.
const opening = /ondarco:\/\/playlist\/?\?/;
const idLength = 11;
// A QR of more than this is too dense for a phone to read off another's screen: about 140 songs.
const qrLimit = 1600;
// Far above any real playlist: a longer link is not one.
const linkLimit = 200_000;

function songLine({ title, artist, duration }) {
  return [title, artist ?? '', duration > 0 ? Math.round(duration) : ''].map(part => String(part).replace(/[\t\n]+/g, ' ')).join('\t');
}

/** The link of a playlist, with how many songs it carries; null when it has none. */
export function playlistLink(title, tracks) {
  const ids = [];
  const others = [];
  for (const track of tracks) {
    const id = youtubeVideoId(track);
    if (id) ids.push(id);
    else if (track?.title && track.artist && track.kind !== 'station' && !track.live) others.push(songLine(track));
  }
  const count = ids.length + others.length;
  if (!count) return null;
  const parts = ['t=' + encodeURIComponent(String(title).slice(0, 60))];
  if (ids.length) parts.push('v=' + ids.join(''));
  if (others.length) parts.push('s=' + encodeURIComponent(others.join('\n')));
  return { url: prefix + parts.join('&'), count };
}

export function fitsInQr(url) {
  return url.length <= qrLimit;
}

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
  return { title: title || 'Playlist compartida', ids: [...new Set(ids)], songs };
}
