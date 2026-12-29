import { splitTitle } from '../catalog/cleanTitle.js';
import { lettersOfMoods, moodFinder, moodOfSongs, moodOfWord, moodsOf, moodsOfGenre } from './albumLetters.js';
import { artistFaces, knownLetters } from './artistFaces.js';
import { hash, keyOf, looksOf } from './artistLetters.js';

/**
 * The lettering of the name of a playlist made by the listener. It is the one they chose for it or the one of the cover they designed; and, until
 * then, one that goes with what the playlist is for: what its name says (to train, to sleep, for the car, rock, the eighties…), or else its songs.
 */

/** What is kept in a playlist whose name is written in the letters of the app. */
export const appLetters = 'app';

/**
 * What people call a playlist after, besides what an album may be about (moodWords), and what it brings to mind. Here «sueño» is to sleep.
 * @type {Record<string, string>}
 */
export const playlistWords = {
  heavy: 'gym gimnasio* entreno* entrena* workout* pesas crossfit* cardio fuerza motiva* energia* energetic* energy boxeo* lunes monday 2000s 00s',
  speed: 'correr bici* ciclis* spinning road roadtrip* ruta rutas',
  space: 'dormir* sleep* siesta* sueno* lofi ambient* zen yoga* medita*',
  sea: 'relax* relaj* chill* calma* tranqui* spa ducha* shower* desconect*',
  elegant: 'estudi* study* concentra* focus* deberes work working trabaj* oficina* office* leer lectura* reading clasica classical instrumental* bach mozart beethoven chopin vivaldi',
  deco: 'cena* dinner* brunch* cafe* coffee* bossa* lounge* pelicula* movie* bso soundtrack*',
  rock: 'rock* grunge* alternativ* garage*',
  metal: 'heavy heavymetal hardcore* deathcore* metalcore* thrash*',
  punk: 'skate*',
  street: 'drill hiphop freestyle* urbano* urbana* rapero* raper*',
  electronic: 'electro* techno* tecno* house* edm* trance* rave* dubstep* remix* dj djs bass* makina* hardstyle* dnb',
  groovy: 'funky rnb 60s 60 70s 70 sesenta* setenta* sixties seventies oldies domingo* sunday* cocina* cooking',
  fifties: '50s cincuenta* fifties',
  eighties: '80s 80 ochenta* eighties retro*',
  nineties: '90s 90 noventa* nineties',
  pop: 'pop hits exitos temazo* top viral* tiktok* trend* novedades',
  gold: 'favorit* favourit* best mejor* greatest himno* anthem*',
  indie: 'indie*',
  party: 'previa* botellon* after afterparty* perrear* dembow* cubata* copas nochevieja* cumbia* merengue*',
  summer: 'latin* piscina* manana* morning* desayun* breakfast* despert*',
  nature: 'folk* acustic* acoustic* unplugged paseo* paseando walk* senderis* hiking',
  love: 'bachata* pareja* crush* cita',
  sorrow: 'desamor* depre* bajon* ruptura* breakup*',
  sweet: 'infantil* peque* familia* family* amig* friend* bebe*',
  digital: 'gaming twitch',
  asia: 'kpop* jpop* korean* corean*',
  africa: 'afrobeat* amapiano*',
  flamenco: 'flamenquit* rumbas copla*',
  western: 'norten*',
  ice: 'villancico*',
  holy: 'cofrad* procesion* cristian* worship* alabanza*',
};

const own = moodFinder(playlistWords);
/** @param {string} word */
const moodInName = word => own(word) ?? moodOfWord(word);

/** @type {Map<string, string>} */
const artists = new Map(Object.entries(knownLetters).flatMap(([letters, names]) => names.map(name => /** @type {[string, string]} */ ([name, letters]))));

/** What the name of a playlist says it is for. @param {string} title */
function moodsOfName(title) {
  const found = moodsOf(title, moodInName);
  // «Verano 2025» is of the summer: the year says nothing more.
  if (found.size > 1) found.delete('pop');
  return found;
}

/** The face a cover was designed with, when it is one that a name can be written in too. @param {{ font?: string } | null | undefined} design */
export const faceOfCover = design => (design?.font && Object.hasOwn(artistFaces, design.font) ? design.font : undefined);

/** Whether the name of a playlist, or what was chosen for it, is enough to know its letters. @param {{ title: string, letters?: string | null }} list */
export const namesItself = ({ title, letters }) => Boolean(letters) || artists.has(keyOf(title)) || moodsOfName(title).size > 0;

/**
 * The albums by which the genre of a playlist is known: one of each of the artists it has most of. @param {{ album?: string, artist?: string }[]} tracks
 * @param {number} [most]
 */
export function albumsThatTell(tracks, most = 3) {
  /** @type {Map<string, { title: string, artist: string, times: number }>} */
  const found = new Map();
  for (const { album, artist } of tracks) {
    if (!album || !artist) continue;
    const key = keyOf(artist);
    const before = found.get(key);
    found.set(key, before ? { ...before, times: before.times + 1 } : { title: album, artist, times: 1 });
  }
  return [...found.values()].sort((a, b) => b.times - a.times).slice(0, most).map(({ title, artist }) => ({ title, artist }));
}

/**
 * The face and the cut of the name of a playlist, or null when it goes in the letters of the app. `letters` is what was chosen for it, `songs` the
 * titles of its songs and `genres` those of a few of its albums, by the numbers of Deezer.
 * @param {{ title: string, letters?: string | null, songs?: string[], genres?: (number | null | undefined)[] }} playlist
 */
export function playlistLetters({ title, letters, songs = [], genres = [] }) {
  if (letters === appLetters) return null;
  const name = splitTitle(title).name;
  const key = keyOf(name);
  if (letters && Object.hasOwn(artistFaces, letters)) {
    const { cuts } = artistFaces[letters];
    const chosen = looksOf(name, [{ face: letters, cut: cuts[hash(key || name) % cuts.length] }]);
    if (chosen) return chosen;
  }
  /** @type {Map<string, number>} */
  const weights = new Map([['pop', 1]]);
  /** @param {string | null | undefined} mood @param {number} weight */
  const add = (mood, weight) => { if (mood) weights.set(mood, (weights.get(mood) ?? 0) + weight); };
  for (const [mood, times] of moodsOfName(name)) add(mood, 12 * times);
  add(moodOfSongs(songs), 6);
  for (const genre of genres) moodsOfGenre(genre).forEach((mood, index) => add(mood, index ? 1 : 3));
  // One that is called after an artist is written as they are.
  return lettersOfMoods(name, weights, '', artists.get(key));
}
