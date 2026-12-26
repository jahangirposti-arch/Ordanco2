/**
 * A list of songs as a file or a text: the CSV that Exportify, TuneMyMusic or Soundiiz make of a playlist of any size, the M3U of
 * a player for computers, or one song to a line. Each song is `{ title, artist, duration }`.
 */
const titleNames = ['track name', 'track', 'title', 'song', 'name', 'título', 'titulo', 'canción', 'cancion', 'nombre de la canción', 'nombre del track'];
const artistNames = ['artist name(s)', 'artist name', 'artists', 'artist', 'artista', 'artistas', 'nombre del artista', 'nombre(s) del artista'];
const durationNames = ['duration (ms)', 'track duration (ms)', 'duración (ms)', 'duration', 'duración'];

/** The rows of a CSV, with its own separator (comma, semicolon or tab) and quoted fields. */
function csvRows(text) {
  const head = text.slice(0, text.search(/\r?\n/) < 0 ? undefined : text.search(/\r?\n/));
  const separator = [',', ';', '\t'].map(sign => ({ sign, count: head.split(sign).length })).sort((a, b) => b.count - a.count)[0].sign;
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && !field) quoted = true;
    else if (char === separator) { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      rows.push([...row, field]);
      row = [];
      field = '';
    } else field += char;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows.filter(cells => cells.some(cell => cell.trim()));
}

function secondsOf(value, milliseconds) {
  const clock = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const number = Number(value);
  if (!(number > 0)) return undefined;
  return Math.round(milliseconds || number > 10_000 ? number / 1000 : number);
}

function fromCsv(text) {
  const [head, ...rows] = csvRows(text);
  const names = head?.map(cell => cell.trim().toLowerCase()) ?? [];
  const column = choices => choices.map(name => names.indexOf(name)).find(index => index >= 0) ?? -1;
  const [title, artist, duration] = [column(titleNames), column(artistNames), column(durationNames)];
  if (title < 0 || artist < 0) return null;
  return rows.map(cells => ({
    title: (cells[title] ?? '').trim(), artist: (cells[artist] ?? '').replace(/\s*;\s*/g, ', ').trim(),
    duration: duration < 0 ? undefined : secondsOf((cells[duration] ?? '').trim(), names[duration].includes('ms')),
  })).filter(song => song.title && song.artist);
}

const byArtist = text => {
  const [, artist, title] = /^(.+?)\s+[-–]\s+(.+)$/.exec(text.trim()) ?? [];
  return artist ? { title: title.trim(), artist: artist.trim() } : null;
};

/** An M3U: each song in its line of notes ("#EXTINF:214,Artista - Título") or, without one, in the name of its file. */
function fromM3u(text) {
  let noted = null;
  return text.split(/\r?\n/).map(line => line.trim()).flatMap(line => {
    const note = /^#EXTINF:\s*(-?\d+)[^,]*,(.*)$/i.exec(line);
    if (note) {
      const song = byArtist(note[2]);
      noted = song && { ...song, ...(Number(note[1]) > 0 ? { duration: Number(note[1]) } : null) };
      return [];
    }
    if (!line || line.startsWith('#')) return [];
    const file = line.split(/[\\/]/).at(-1).replace(/\.[a-z0-9]{2,4}$/i, '').replace(/^\d+\s*[.)-]?\s+/, '');
    const song = noted ?? byArtist(file);
    noted = null;
    return song ? [song] : [];
  });
}

/** One song to a line: "Artista - Título", or "1. Título — Artista" as the app itself shares a playlist. */
function fromLines(text) {
  return text.split(/\r?\n/).map(line => line.replace(/https?:\/\/\S+/g, '').replace(/^\s*\d+[.)]\s+/, '').trim()).flatMap(line => {
    const own = /^(.+?)\s+—\s+(.+)$/.exec(line);
    if (own) return [{ title: own[1].trim(), artist: own[2].trim() }];
    const common = /^(.+?)\s+[-–]\s+(.+)$/.exec(line);
    return common ? [{ title: common[2].trim(), artist: common[1].trim() }] : [];
  });
}

/** The songs of a list, each once; empty when the text is not one. */
export function parseSongList(text) {
  const value = String(text ?? '').replace(/^﻿/, '');
  const songs = /^\s*#EXT(?:M3U|INF)/i.test(value) ? fromM3u(value) : fromCsv(value) ?? fromLines(value);
  const seen = new Set();
  return songs.filter(song => {
    const key = (song.title + '\n' + song.artist).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
