import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { searchKey } from './localSearch.js';

export function groupTracks(tracks, mode, providerId) {
  const albums = mode === 'albums';
  const groups = new Map();
  for (const track of tracks) {
    const artist = track.artist?.trim();
    const names = albums ? [track.album?.trim()] : [...new Set([artist, track.composer?.trim()])];
    for (const name of names) {
      if (!name || searchKey(name) === 'tu musica') continue;
      const id = albums ? `${providerId}:album:${JSON.stringify([searchKey(artist ?? ''), searchKey(name)])}`
        : `${providerId}:artist:${searchKey(name)}`;
      let group = groups.get(id);
      if (!group) {
        group = albums
          ? { id, kind: 'album', title: name, artist, artworkAsset: track.artworkAsset, artworkUrl: track.artworkUrl }
          : { id, kind: 'artist', name, artworkUrl: track.creatorArtworkUrl };
        group = { ...group, providerId, tracks: [], terms: new Set() };
        groups.set(id, group);
      }
      group.tracks.push(track);
      if (albums) {
        if (track.searchAlias) group.terms.add(track.searchAlias);
        if (track.composer) group.terms.add(track.composer);
      }
    }
  }
  return [...groups.values()];
}

export function matchTrackGroups(groups, query) {
  const words = searchKey(query).split(' ');
  return groups.filter(entry => {
    const fields = searchKey([entry.title ?? entry.name, entry.artist, ...entry.terms].filter(Boolean).join(' '));
    return words.every(word => fields.includes(word));
  });
}

/** What an entry is called, to recognise the same song, album or artist in another catalog. */
function nameKey(entry, mode) {
  const plain = value => searchKey(value ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const name = plain(entry.title ?? entry.name);
  if (mode === 'artists') return name;
  const artist = plain(entry.artist);
  // Untagged files share a placeholder artist, and playlists a title, without being the same thing.
  return mode === 'playlists' || !name || !artist || artist === 'tu musica' ? '' : `${name}|${artist}`;
}

/**
 * Every catalog's results as one list. `sources` holds the pages of each catalog, the preferred one first: its page
 * leads each round, then the others add what it did not have. Later pages go below, so nothing on screen moves.
 */
export function mergeSearchSources(mode, sources) {
  const ids = new Set();
  const owners = new Map();
  const merged = [];
  const rounds = Math.max(0, ...sources.map(pages => pages.length));
  for (let round = 0; round < rounds; round++) {
    sources.forEach((pages, source) => {
      for (const entry of pages[round] ?? []) {
        if (ids.has(entry.id) || (mode === 'songs' && (entry.metadataPending || entry.isPlayable === false))) continue;
        const key = nameKey(entry, mode);
        // The preferred catalog may list several versions under one name; the others never repeat a name.
        if (key && owners.has(key) && (source > 0 || owners.get(key) !== source)) continue;
        ids.add(entry.id);
        if (key && !owners.has(key)) owners.set(key, source);
        merged.push(entry);
      }
    });
  }
  return mode === 'songs' ? uniqueRecordings(merged) : merged;
}

function distance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, current[j]);
    }
    if (best > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length];
}

/**
 * Suggest a spelling for a query that found nothing, using only names the listener already knows:
 * past searches, followed artists and the artists of their own files. Nothing is invented.
 */
export function closestKnownTerm(query, candidates) {
  const term = searchKey(query);
  if (term.length < 4) return null;
  const limit = term.length >= 8 ? 2 : 1;
  let best = null;
  let bestDistance = limit + 1;
  for (const candidate of new Set(candidates.filter(value => typeof value === 'string' && value.trim()))) {
    const key = searchKey(candidate);
    if (!key || key === term) continue;
    const score = distance(term, key, limit);
    if (score < bestDistance) {
      best = candidate.trim();
      bestDistance = score;
    }
  }
  return best;
}
