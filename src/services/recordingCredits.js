/**
 * Who made a recording, read from what MusicBrainz knows of it and of the work it is of.
 * @typedef {{ name: string, as?: string[] }} Person `as` is what they play, when it has a name here
 * @typedef {{ role: string, people: Person[] }} Credit
 */

/** The key of the records of songs among the answers that are kept (app/queryPersistence.js). */
export const songRecordQuery = 'song-record';

// What each thing somebody does is called there, in the order a record says it.
const roles = [
  ['Voz', ['vocal']],
  ['Músicos', ['instrument', 'performer']],
  ['Orquesta', ['performing orchestra']],
  ['Dirección', ['conductor', 'chorus master', 'concertmaster']],
  ['Autoría', ['writer']],
  ['Música', ['composer']],
  ['Letra', ['lyricist', 'librettist']],
  ['Traducción', ['translator']],
  ['Arreglos', ['arranger', 'instrument arranger', 'vocal arranger', 'orchestrator']],
  ['Producción', ['producer']],
  ['Programación', ['programming']],
  ['Grabación', ['recording', 'engineer', 'audio', 'sound']],
  ['Edición', ['editor']],
  ['Mezcla', ['mix', 'balance', 'mix-DJ']],
  ['Masterización', ['mastering']],
  ['Remezcla', ['remixer']],
];

/** What people play and sing, in Spanish. What is not here is left out: the name of the musician is what matters. @type {Record<string, string>} */
const parts = {
  guitar: 'guitarra', 'acoustic guitar': 'guitarra acústica', 'electric guitar': 'guitarra eléctrica', 'classical guitar': 'guitarra española',
  'lead guitar': 'guitarra solista', 'rhythm guitar': 'guitarra rítmica', 'slide guitar': 'guitarra slide', 'steel guitar': 'guitarra steel', 'pedal steel guitar': 'pedal steel',
  bass: 'bajo', 'bass guitar': 'bajo', 'electric bass guitar': 'bajo', 'double bass': 'contrabajo', 'acoustic bass guitar': 'bajo acústico',
  'drums (drum set)': 'batería', drums: 'batería', 'drum machine': 'caja de ritmos', percussion: 'percusión', cajón: 'cajón', congas: 'congas', bongos: 'bongós',
  tambourine: 'pandereta', timbales: 'timbales', handclaps: 'palmas', vibraphone: 'vibráfono', marimba: 'marimba', glockenspiel: 'glockenspiel', bell: 'campanas', shaker: 'shaker',
  piano: 'piano', 'grand piano': 'piano', 'electric piano': 'piano eléctrico', 'Rhodes piano': 'piano Rhodes', 'Wurlitzer electric piano': 'piano Wurlitzer',
  keyboard: 'teclados', synthesizer: 'sintetizador', organ: 'órgano', 'Hammond organ': 'órgano Hammond', harpsichord: 'clavecín', mellotron: 'melotrón', accordion: 'acordeón',
  bandoneón: 'bandoneón', clavinet: 'clavinet', strings: 'cuerdas', violin: 'violín', viola: 'viola', cello: 'violonchelo', harp: 'arpa', ukulele: 'ukelele', mandolin: 'mandolina', banjo: 'banjo',
  trumpet: 'trompeta', trombone: 'trombón', saxophone: 'saxofón', 'alto saxophone': 'saxo alto', 'tenor saxophone': 'saxo tenor', 'baritone saxophone': 'saxo barítono',
  'soprano saxophone': 'saxo soprano', horn: 'trompa', 'French horn': 'trompa', tuba: 'tuba', brass: 'metales', flute: 'flauta', clarinet: 'clarinete', oboe: 'oboe', bassoon: 'fagot',
  harmonica: 'armónica', whistle: 'silbido', turntable: 'platos', 'background vocals': 'coros', 'other vocals': 'coros', 'choir vocals': 'coro', 'spoken vocals': 'voz hablada',
};

const clean = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 120) : '');

/** Everybody credited in a recording, by what they did. An empty list when nobody has written it down. @param {any} raw @returns {Credit[]} */
export function recordingCredits(raw) {
  const own = Array.isArray(raw?.relations) ? raw.relations : [];
  const all = own.flatMap(relation => (Array.isArray(relation?.work?.relations) ? relation.work.relations : relation));
  return roles.flatMap(([role, types]) => {
    /** @type {Map<string, Set<string>>} */
    const people = new Map();
    for (const relation of all) {
      const name = clean(relation?.['target-credit']) || clean(relation?.artist?.name);
      if (!types.includes(relation?.type) || !name) continue;
      const played = people.get(name) ?? new Set();
      people.set(name, played);
      for (const part of Array.isArray(relation.attributes) ? relation.attributes : []) if (parts[part]) played.add(parts[part]);
    }
    if (!people.size) return [];
    const listed = [...people].map(([name, played]) => (played.size ? { name, as: [...played] } : { name }));
    // Whoever sings the song comes before its choirs: those are the ones that a record says something more of.
    if (role === 'Voz') listed.sort((a, b) => Number(Boolean(a.as)) - Number(Boolean(b.as)));
    return [{ role, people: listed }];
  });
}

// What is done to a song once it is written and played: who wants to know asks for it.
const behind = new Set(['Traducción', 'Arreglos', 'Programación', 'Grabación', 'Edición', 'Mezcla', 'Masterización']);

/**
 * The credits that go in sight, who made the song, and those `behind` it, who recorded and mixed it. When only the second are known, they
 * are the ones in sight.
 * @param {Credit[]} credits @returns {{ front: Credit[], rest: Credit[] }}
 */
export function creditParts(credits) {
  const front = credits.filter(credit => !behind.has(credit.role));
  return front.length ? { front, rest: credits.filter(credit => behind.has(credit.role)) } : { front: credits, rest: [] };
}

/** Somebody and what they play, as it is read: "Thom Yorke (guitarra, piano)". @param {Person} person */
export const personLabel = ({ name, as }) => (as?.length ? `${name} (${as.join(', ')})` : name);
