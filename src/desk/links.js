import { parsePlaylistShare } from '../library/playlistLink.js';
import { parsePlaylistLink } from '../services/playlistImport.js';
import { songInLink } from './commands.js';

/**
 * What a text that was pasted, dropped or read from a code brings: a playlist (a link of YouTube, Spotify or Ondarco), a song of
 * YouTube, or nothing of these.
 * @param {unknown} text @returns {{ kind: 'playlist', text: string } | { kind: 'song', id: string } | null}
 */
export function musicLink(text) {
  const value = String(text ?? '').trim();
  if (!value) return null;
  if (parsePlaylistLink(value) ?? parsePlaylistShare(value)) return { kind: 'playlist', text: value };
  const id = songInLink(value);
  return id ? { kind: 'song', id } : null;
}
