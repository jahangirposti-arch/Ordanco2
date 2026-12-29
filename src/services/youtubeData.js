const videoIdPattern = /^[\w-]{11}$/;
const recordingPrefix = 'musicbrainz:recording:';
const deezerSong = /^deezer:\d{1,15}$/;

export function isVideoId(value) {
  return typeof value === 'string' && videoIdPattern.test(value);
}

/** A MusicBrainz recording, which plays through the YouTube upload matched to its credits. */
export function isYouTubeRecording(track) {
  return typeof track?.id === 'string' && track.id.startsWith(recordingPrefix);
}

/** The video of a YouTube Music song (`youtube:<videoId>`), which plays directly without a match. */
export function youtubeVideoId(track) {
  const match = typeof track?.id === 'string' ? /^youtube:([\w-]{11})$/.exec(track.id) : null;
  return match ? match[1] : null;
}

/** A song of a catalogue without audio of its own (MusicBrainz, Deezer), which plays through the upload its details are matched to. */
export function isMatchedSong(track) {
  return isYouTubeRecording(track) || (typeof track?.id === 'string' && deezerSong.test(track.id));
}

/** Whether a track plays from YouTube, so its visible player can take over when the audio is withheld. */
export function playsFromYouTube(track) {
  return isMatchedSong(track) || Boolean(youtubeVideoId(track));
}

function decode(text) {
  return String(text ?? '').replace(/&amp;|&#38;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
}

/** Lowercase words without accents, apostrophes or punctuation, so "Don’t (Live)" reads "dont live". */
function words(text) {
  return decode(text).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’‘`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function tokens(text) {
  const list = words(text);
  return list ? list.split(' ').filter(word => word !== 'and') : [];
}

const compact = list => list.join('');

// Words that describe the upload rather than the recording: "(Official Music Video) [4K]", "| Letra".
const uploadWords = new Set(['official', 'oficial', 'officiel', 'ufficiale', 'offizielles', 'music', 'musical', 'video', 'videos',
  'videoclip', 'clip', 'audio', 'visualizer', 'visualiser', 'lyric', 'lyrics', 'letra', 'letras', 'con', 'with', 'hd', 'hq', '4k',
  '8k', 'uhd', '1080p', '720p', '60fps', 'explicit', 'clean', 'version', 'full', 'song', 'original', 'album', 'single', 'mv',
  'm', 'v', 'pseudo', 'subtitulado', 'subtitulada', 'sub', 'espanol', 'english', 'remastered', 'remaster', 'remasterizado',
  'remasterizada', 'new', 'premiere', 'estreno', 'vevo', 'topic']);
const connectors = new Set(['x', 'y', 'e', 'et', 'with', 'con', 'vs', 'by', 'prod', 'ft', 'feat', 'featuring', 'presents', 'the']);
// Performances that differ from the studio recording. They must be in the MusicBrainz title or credit to be accepted.
const otherPerformance = /^(?:live|vivo|directo|concierto|concert|session|sessions|remix|remixed|remezcla|cover|covers|karaoke|instrumental|acoustic|acustico|acustica|unplugged|slowed|reverb|sped|speed|nightcore|daycore|8d|demo|mashup|bootleg|medley|megamix|extended|tutorial|lesson|leccion|reaction|reaccion|piano|guitar|guitarra|drum|drums|bass|boosted|loop|hour|hora|horas|rehearsal|ensayo|orchestral|orquestal|parody|parodia|trailer|teaser|snippet|preview|fanmade|fan|tribute|tributo)$/;
const requiredEdition = /\b(?:live|en vivo|en directo|acoustic|acustic[oa]|unplugged|remix|remezcla|instrumental|karaoke|demo|cover|a ?capp?ella|orchestral|orquestal|piano version)\b/;
const channelSuffixes = ['vevo', 'official', 'oficial', 'officiel', 'music', 'musica', 'musique', 'tv', 'channel', 'canal', 'band', 'pr'];

/**
 * The words of each "|"-separated part of a YouTube title, without upload descriptors and guest
 * credits, which MusicBrainz keeps in the artist credit.
 */
function captionParts(title) {
  return decode(title)
    .replace(/[([{【「]([^)\]}】」]*)[)\]}】」]/g, (segment, inside) => {
      const list = tokens(inside);
      return !list.length || list.every(word => uploadWords.has(word)) || /^(?:feat|ft|featuring|with|con|prod)\b/.test(list[0] ?? '') ? ' ' : segment;
    })
    .replace(/\b(?:feat|ft|featuring)\b\.?\s+[^-–—|([{【]+/gi, ' ')
    .split(/\s[|｜•]\s|\s\/\/\s/).map(tokens).filter(list => list.length && !list.every(word => uploadWords.has(word)));
}

/** "Title | Album" and "Artist | Title | Label" also read without their extra parts. */
function captionReadings(parts) {
  const readings = [parts.flat()];
  if (parts.length > 1) {
    parts.forEach((part, index) => {
      readings.push(part);
      if (index) readings.push([...parts[index - 1], ...part]);
    });
  }
  return readings;
}

function countWords(list) {
  const counts = new Map();
  for (const word of list) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

function stripGuests(title) {
  return decode(title).replace(/[([]\s*(?:feat|ft|featuring|with)\b[^)\]]*[)\]]/gi, ' ').replace(/\s(?:feat|ft|featuring)\b\.?\s.*$/i, ' ');
}

/** Every [start, end) window of `list` that spells `target` once spaces are ignored. */
function spans(list, target) {
  const found = [];
  if (!target) return found;
  for (let start = 0; start < list.length; start++) {
    let joined = '';
    for (let end = start; end < list.length && joined.length < target.length; end++) {
      joined += list[end];
      if (joined === target) found.push([start, end + 1]);
    }
  }
  return found;
}

const overlaps = (a, b) => a[0] < b[1] && b[0] < a[1];

/** The channel name, and the same name without "VEVO", "Official", "Music"… (`TaylorSwiftVEVO`, `BadBunnyPR`). */
function channelNames(title) {
  let name = compact(tokens(String(title ?? '').replace(/\s+-\s+topic$/i, '')));
  const names = [name];
  for (let changed = true; changed;) {
    changed = false;
    for (const suffix of channelSuffixes) {
      if (name.length > suffix.length + 1 && name.endsWith(suffix)) {
        name = name.slice(0, -suffix.length);
        names.push(name);
        changed = true;
      }
    }
  }
  return names;
}

function creditNames(track) {
  const names = [track.primaryArtist, ...String(track.artist ?? '')
    .split(/\s*(?:,|&|\+|\/|;|\bfeat\.?|\bft\.?|\bfeaturing\b|\bx\b|\by\b|\band\b|\bwith\b|\bcon\b|\bvs\.?)\s*/i)];
  return [...new Set(names.map(name => compact(tokens(name))).filter(Boolean))];
}

function durationInSeconds(value) {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(value ?? '');
  return match ? Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0) : 0;
}

const years = list => list.filter(word => /^(?:19|20)\d\d$/.test(word));

/**
 * Score every public, embeddable upload whose title carries the song title and whose title or channel
 * carries the artist, with a compatible length and no other performance (live, remix, cover…).
 * The channel's auto-generated "Artista - Topic" uploads and official audio, which show the cover, rank first.
 * Returns the video IDs from best to worst.
 */
export function rankYouTubeVideos(track, items) {
  const titleWords = tokens(stripGuests(track?.title));
  const title = compact(titleWords);
  const credits = creditNames(track ?? {});
  const primary = credits[0];
  if (!title || !primary) return [];
  const duration = track.duration > 0 ? track.duration : 0;
  const editionWords = tokens(track.disambiguation);
  const edition = editionWords.join(' ');
  const shownEdition = requiredEdition.test(titleWords.join(' ')) ? [] : (edition.match(requiredEdition)?.[0].split(' ') ?? []);
  const remasterYears = /remaster/.test(edition) ? years(editionWords) : [];
  const creditWords = new Set(tokens(track.artist).concat(tokens(track.primaryArtist)));
  const expected = new Set([...titleWords, ...editionWords, ...creditWords, ...tokens(track.album)]);
  const allowedVersion = new Set([...editionWords, ...creditWords]);
  const titleCounts = countWords(titleWords);
  const ranked = [];
  items.forEach((item, order) => {
    if (!isVideoId(item?.id) || item.status?.embeddable !== true || item.status.privacyStatus !== 'public'
      || item.status.uploadStatus !== 'processed' || item.snippet?.liveBroadcastContent !== 'none') return;
    const length = durationInSeconds(item.contentDetails?.duration);
    const delta = duration && length ? Math.abs(length - duration) : 0;
    if (!length || (duration && delta > Math.max(10, duration * .07))) return;
    const rawTitle = String(item.snippet.title ?? '');
    const parts = captionParts(rawTitle);
    const full = parts.flat();
    // Title words never excuse a version marker elsewhere: "Live Forever (Live at Knebworth)" has one "live" too many.
    for (const [word, count] of countWords(full)) {
      if (otherPerformance.test(word) && !allowedVersion.has(word) && count > (titleCounts.get(word) ?? 0)) return;
    }
    if (!shownEdition.every(word => full.includes(word))) return;
    if (remasterYears.length && years(full).some(year => !remasterYears.includes(year) && !titleCounts.has(year))) return;
    const topic = /\s-\stopic$/i.test(item.snippet.channelTitle ?? '');
    const artistChannel = channelNames(item.snippet.channelTitle).some(name => credits.includes(name));
    // Without a known length only the artist's own channel is trusted.
    if (!duration && !artistChannel) return;
    let best = null;
    for (const caption of captionReadings(parts)) {
      for (const titleSpan of spans(caption, title)) {
        const artistSpan = credits.flatMap(name => spans(caption, name)).find(span => !overlaps(span, titleSpan)) ?? null;
        if (!artistSpan && !artistChannel) continue;
        const leftover = caption.filter((word, index) => !(index >= titleSpan[0] && index < titleSpan[1])
          && !(artistSpan && index >= artistSpan[0] && index < artistSpan[1])
          && !uploadWords.has(word) && !connectors.has(word) && !expected.has(word) && !/^(?:19|20)\d\d$/.test(word));
        if (!best || leftover.length < best.leftover.length) best = { leftover, artistSpan };
      }
    }
    if (!best || best.leftover.length > 3) return;
    const coverOnly = topic || /\b(?:audio|visuali[sz]er|pseudo)\b/i.test(rawTitle);
    const score = (topic && artistChannel ? 50 : artistChannel ? 30 : 0) + (best.artistSpan ? 8 : 0) + (coverOnly ? 12 : 0)
      + (best.leftover.length ? -4 * best.leftover.length : 10) + (edition && editionWords.every(word => full.includes(word)) ? 6 : 0)
      - 2.5 * delta;
    ranked.push({ id: item.id, score, order });
  });
  ranked.sort((a, b) => b.score - a.score || a.order - b.order);
  return [...new Set(ranked.map(entry => entry.id))];
}

export function matchYouTubeVideo(track, items) {
  return rankYouTubeVideos(track, items)[0] ?? null;
}
