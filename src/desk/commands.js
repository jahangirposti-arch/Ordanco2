import { searchKey } from '../catalog/localSearch.js';

/**
 * What can be asked for by writing it (CommandPalette.js): the orders, what there is in the library, and what a number says.
 * `kind` is what it is, `run` the order it gives, with `values`, and `entry` the song, playlist, album or artist it is. `also` is another
 * name it goes by, as good as its title.
 * @typedef {{ id: string, kind: 'order' | 'playlist' | 'folder' | 'album' | 'artist' | 'song', title: string, also?: string, detail?: string, words?: string, icon?: string,
 *   keys?: string, run?: string, values?: any[], entry?: any, usual?: boolean }} Command
 * @typedef {{ command: Command, title: string, also: string, more: string }} Indexed
 */

const say = number => String(number).replace('.', ',');
const pad = number => String(number).padStart(2, '0');

/** The commands with their words as they are compared, which only have to be prepared once. @param {Command[]} commands @returns {Indexed[]} */
export function indexed(commands) {
  return commands.map(command => ({ command, title: searchKey(command.title), also: searchKey(command.also ?? ''), more: searchKey([command.also, command.detail, command.words].filter(Boolean).join(' ')) }));
}

const begins = (text, term) => (' ' + text).includes(' ' + term);

/**
 * How well something answers what was written, from 0, which is that it does not, to 100. Its title counts more than its other words,
 * and how a word begins more than what is inside of it.
 * @param {Indexed} entry @param {string} key what was written, as `searchKey` leaves it
 */
export function scoreOf({ title, also, more }, key) {
  if (!key) return 0;
  if (title === key || also === key) return 100;
  if (title.startsWith(key) || also.startsWith(key)) return 90;
  const terms = key.split(' ');
  if (terms.every(term => begins(title, term))) return 80;
  if (begins(more, key) && (' ' + more + ' ').includes(' ' + key + ' ')) return 75;
  if (terms.every(term => begins(title, term) || begins(more, term))) return 60;
  // A letter alone is inside of almost everything.
  if (key.length > 2 && terms.every(term => title.includes(term) || more.includes(term))) return 30;
  return 0;
}

/** The best of them for what was written, at most `most`. @param {Indexed[]} index @param {string} query @param {number} most @returns {{ command: Command, score: number }[]} */
export function bestOf(index, query, most) {
  const key = searchKey(query);
  /** @type {{ command: Command, score: number, length: number, at: number }[]} */
  const found = [];
  index.forEach((entry, at) => {
    const score = scoreOf(entry, key);
    if (score) found.push({ command: entry.command, score, length: entry.title.length, at });
  });
  // Of two that answer as well, the one that says less besides, and then the one that came first.
  return found.sort((a, b) => b.score - a.score || (a.score >= 80 ? a.length - b.length : 0) || a.at - b.at).slice(0, most).map(({ command, score }) => ({ command, score }));
}

/**
 * Whether what was written is plainly the name of an order, and not something to look for: Enter then does it.
 * @param {string} query @param {{ score: number } | undefined} best the one that answers it best
 */
export const saysOrder = (query, best) => query.trim().length > 2 && (best?.score ?? 0) >= 90;

/** @param {string} title @param {string} run @param {any[]} values @param {string} icon @returns {Command} */
const order = (title, run, values, icon) => ({ id: `${run}:${values.join()}`, kind: 'order', title, run, values, icon });

/**
 * The orders that have a number: «volumen 40», «temporizador 30», «velocidad 1,25», «fundido 6», «2:15», «adelantar 30».
 * @param {string} query @param {{ rates?: number[], longestFade?: number, duration?: number }} [limits] @returns {Command[]}
 */
export function numberOrders(query, { rates = [], longestFade = 12, duration = 0 } = {}) {
  const text = searchKey(query);
  const volume = /^(?:volumen|volume|vol)(?: al?| en)? (\d{1,3}) ?%?$/.exec(text);
  if (volume) {
    const level = Math.min(100, Number(volume[1]));
    return [order(`Volumen al ${level} %`, 'volume', [level / 100], 'volume-2')];
  }
  const timer = /^(?:temporizador|apagar|apagado|dormir|parar|pausar)(?: la musica)?(?: en| dentro de)? (\d{1,3}) ?(m|min|minutos?|h|horas?)?$/.exec(text);
  if (timer) {
    const minutes = Math.min(720, Number(timer[1]) * (timer[2]?.startsWith('h') ? 60 : 1));
    return minutes ? [order(`Parar la música en ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`, 'sleep', [minutes], 'clock')] : [];
  }
  const speed = /^(?:velocidad|vel)(?: a)? (?:x ?)?(\d(?:[.,]\d{1,2})?) ?x?$/.exec(text);
  if (speed && rates.length) {
    const asked = Number(speed[1].replace(',', '.'));
    const rate = rates.reduce((best, value) => (Math.abs(value - asked) < Math.abs(best - asked) ? value : best));
    return [order(`Velocidad ${say(rate)}×`, 'speed', [rate], 'fast-forward')];
  }
  const fade = /^(?:fundido|crossfade)(?: de| a)? (\d{1,2}) ?(?:s|seg|segundos?)?$/.exec(text);
  if (fade) {
    const seconds = Math.min(longestFade, Number(fade[1]));
    return [order(seconds ? `Fundido de ${seconds} s entre canciones` : 'Sin fundido entre canciones', 'fade', [seconds], 'shuffle')];
  }
  const moment = /^(?:(?:ir|saltar) al? |minuto )?(\d{1,2}):([0-5]\d)$/.exec(text);
  if (moment) {
    const seconds = Number(moment[1]) * 60 + Number(moment[2]);
    return duration && seconds < duration ? [order(`Ir al ${Number(moment[1])}:${pad(moment[2])} de la canción`, 'moment', [seconds], 'skip-forward')] : [];
  }
  const jump = /^(adelantar|avanzar|retroceder|atrasar) (\d{1,3}) ?(?:s|seg|segundos?)?$/.exec(text);
  if (jump && duration) {
    const back = jump[1] === 'retroceder' || jump[1] === 'atrasar';
    const seconds = Number(jump[2]);
    return seconds ? [order(`${back ? 'Retroceder' : 'Avanzar'} ${seconds} segundos`, 'jump', [back ? -seconds : seconds], back ? 'rewind' : 'fast-forward')] : [];
  }
  return [];
}

/** The name in «crear Gimnasio» or «nueva playlist Gimnasio», as it was written; null when nothing is being created. @param {string} query */
export function nameToCreate(query) {
  const said = /^\s*(?:crear|nueva|crea)(?:\s+(?:la\s+|una\s+)?(?:playlist|lista))?\s+(.+?)\s*$/i.exec(query);
  const name = said?.[1].replace(/^[«"']|[»"']$/g, '').trim();
  return name && !/^(?:playlist|lista|carpeta|una|la)$/i.test(name) ? name.slice(0, 60) : null;
}

/** The video of a link to a song of YouTube or YouTube Music, which is not one of a playlist. @param {string} text */
export function songInLink(text) {
  const link = /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/\S+$/i.exec(String(text ?? '').trim());
  if (!link) return null;
  try {
    const { hostname, pathname, searchParams } = new URL(link[0]);
    const id = hostname.endsWith('youtu.be') ? pathname.slice(1) : searchParams.get('v') ?? /^\/shorts\/([^/]+)/.exec(pathname)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * What is in the library, as commands: its folders, playlists, albums and artists, and the songs one has.
 * @param {any} library @param {any[]} songs @returns {Command[]}
 */
export function libraryCommands(library, songs) {
  const count = ids => `${ids.length} ${ids.length === 1 ? 'canción' : 'canciones'}`;
  return [
    ...library.lists.map(entry => ({ id: 'playlist:' + entry.id, kind: /** @type {const} */ ('playlist'), title: entry.title, detail: 'Playlist · ' + count(entry.ids), entry })),
    ...library.folders.map(entry => ({ id: 'folder:' + entry.id, kind: /** @type {const} */ ('folder'), title: entry.title, detail: 'Carpeta', icon: 'folder', entry })),
    ...library.savedAlbums.filter(entry => entry.title).map(entry => ({ id: 'album:' + entry.id, kind: /** @type {const} */ ('album'), title: entry.title,
      detail: [String(entry.id).startsWith('VL') || entry.kind === 'playlist' ? 'Playlist' : 'Álbum', entry.artist].filter(Boolean).join(' · '), entry })),
    ...library.followedArtists.filter(entry => entry.name).map(entry => ({ id: 'artist:' + entry.id, kind: /** @type {const} */ ('artist'), title: entry.name, detail: 'Artista', entry })),
    ...songs.filter(entry => entry.title).map(songCommand),
  ];
}

/** @param {any} entry @returns {Command} */
export const songCommand = entry => ({ id: 'song:' + entry.id, kind: 'song', title: entry.title, detail: [entry.artist, entry.album].filter(Boolean).join(' · '), entry });
/** @param {any} entry @returns {Command} */
export const artistCommand = entry => ({ id: 'artist:' + entry.id, kind: 'artist', title: entry.name, detail: 'Artista', entry });
/** @param {any} entry @returns {Command} */
export const albumCommand = entry => ({ id: 'album:' + entry.id, kind: 'album', title: entry.title, detail: ['Álbum', entry.artist, entry.releaseYear].filter(Boolean).join(' · '), entry });
