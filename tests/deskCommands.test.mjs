import assert from 'node:assert/strict';
import test from 'node:test';
import { bestOf, indexed, libraryCommands, nameToCreate, numberOrders, saysOrder, songInLink } from '../src/desk/commands.js';
import { musicLink } from '../src/desk/links.js';
import { deskOrders } from '../src/desk/orders.js';

const track = { id: 'youtube:djV11Xbc914', title: 'Take On Me', artist: 'a-ha', creatorId: 'UCqMdY7Cm9NMC6ykKIpcu6Tw', albumId: 'MPREb_x', album: 'Hunting High and Low' };
const now = { track, playing: true, saved: false, shuffle: false, repeat: 'off', sleeping: false, waiting: 3, privately: false, folded: false, lyrics: true, editable: true, muted: false, canNext: true };
const titles = (query, index = indexed(deskOrders(now))) => bestOf(index, query, 6).map(({ command }) => command.title);

test('an order is found by its name, by what else it is called and without its accents', () => {
  assert.equal(titles('pausar')[0], 'Pausar');
  assert.equal(titles('aleat')[0], 'Activar el aleatorio');
  assert.equal(titles('shuffle')[0], 'Activar el aleatorio');
  assert.ok(titles('dormir').some(title => title.startsWith('Parar')));
  assert.equal(titles('album').some(title => title === 'Tus álbumes'), true);
  assert.equal(titles('mini reproductor')[0], 'Disco flotante');
  assert.equal(titles('coche')[0], 'Modo sala');
  assert.equal(titles('iphone')[0], 'Sincronizar con el móvil');
  // The theme that follows the system is one, whichever of its names is written.
  for (const name of ['automático', 'automatico', 'sistema', 'tema del sistema', 'tema automatico']) assert.equal(titles(name)[0], 'Tema automático', name);
  assert.deepEqual(titles('zzz'), []);
  assert.deepEqual(titles(''), []);
});

test('an order that makes no sense now is not offered, and none is there twice', () => {
  const all = deskOrders(now);
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length);
  const quiet = deskOrders({ ...now, track: null, playing: false, waiting: 0, lyrics: false, canNext: false }).map(({ run }) => run);
  for (const run of ['toggle', 'next', 'favorite', 'disc', 'room', 'lyrics', 'saveQueue', 'sleep']) assert.ok(!quiet.includes(run), run);
  for (const run of ['wave', 'create', 'settings', 'shortcuts', 'tab']) assert.ok(quiet.includes(run), run);
  const live = deskOrders({ ...now, track: { id: 'radio:1', title: 'Una emisora', live: true } }).map(({ run }) => run);
  assert.ok(live.includes('disc') && !live.includes('favorite') && !live.includes('album'));
  const locked = deskOrders({ ...now, editable: false }).map(({ run }) => run);
  for (const run of ['create', 'import', 'theme', 'private', 'files']) assert.ok(!locked.includes(run), run);
});

test('Enter looks for what was written, unless it is the name of an order', () => {
  const index = indexed(deskOrders(now));
  const says = query => saysOrder(query, bestOf(index, query, 1)[0]);
  for (const order of ['pausar', 'modo sala', 'disco flotante', 'tema automático', 'tema del sistema']) assert.ok(says(order), order);
  for (const music of ['cyndi lauper', 'a-ha', 'zzz', 'pa', '']) assert.ok(!says(music), music);
});

test('a number says how much', () => {
  const only = (query, limits) => { const [first, ...rest] = numberOrders(query, { rates: [.5, .75, 1, 1.25, 1.5, 1.75, 2], duration: 240, ...limits }); assert.equal(rest.length, 0); return first && [first.run, ...(first.values ?? [])]; };
  assert.deepEqual(only('volumen 40'), ['volume', .4]);
  assert.deepEqual(only('Volumen al 250 %'), ['volume', 1]);
  assert.deepEqual(only('temporizador 30'), ['sleep', 30]);
  assert.deepEqual(only('apagar en 1 hora'), ['sleep', 60]);
  assert.deepEqual(only('Parar la música en 30 minutos'), ['sleep', 30]);
  assert.equal(only('temporizador 0'), undefined);
  assert.deepEqual(only('velocidad 1,25'), ['speed', 1.25]);
  assert.deepEqual(only('velocidad 1.3x'), ['speed', 1.25]);
  assert.deepEqual(only('fundido 40'), ['fade', 12]);
  assert.deepEqual(only('2:15'), ['moment', 135]);
  assert.equal(only('5:00'), undefined);
  assert.deepEqual(only('retroceder 30'), ['jump', -30]);
  assert.equal(only('adelantar 30', { duration: 0 }), undefined);
  assert.equal(only('99 luftballons'), undefined);
  assert.equal(only('volumen'), undefined);
});

test('a playlist is created with the name as it is written', () => {
  assert.equal(nameToCreate('crear Gimnasio'), 'Gimnasio');
  assert.equal(nameToCreate('nueva playlist Para el Coche '), 'Para el Coche');
  assert.equal(nameToCreate('crear una lista «Verano 2026»'), 'Verano 2026');
  assert.equal(nameToCreate('crear'), null);
  assert.equal(nameToCreate('nueva playlist'), null);
  assert.equal(nameToCreate('creep'), null);
});

test('the library is found by its names, the playlist before the songs that have its word', () => {
  const library = { lists: [{ id: 'a', title: 'Rock', ids: ['1'] }, { id: 'b', title: 'Rock suave para viajar', ids: [] }], folders: [{ id: 'f', title: 'Viajes', ids: ['b'] }],
    savedAlbums: [{ id: 'MPREb_1', title: 'Discovery', artist: 'Daft Punk' }, { id: 'MPREb_2' }], followedArtists: [{ id: 'UC1', name: 'Daft Punk' }] };
  const index = indexed(libraryCommands(library, [{ id: '1', title: 'Rock Your Body', artist: 'Justin Timberlake' }, { id: '2', title: 'One More Time', artist: 'Daft Punk', album: 'Discovery' }]));
  assert.deepEqual(titles('rock', index), ['Rock', 'Rock Your Body', 'Rock suave para viajar']);
  assert.deepEqual(bestOf(index, 'daft', 5).map(({ command }) => command.kind), ['artist', 'album', 'song']);
  assert.deepEqual(titles('one time punk', index), ['One More Time']);
  assert.equal(titles('viaj', index)[0], 'Viajes');
});

test('a link that is pasted is a playlist or a song, and any other text is neither', () => {
  assert.equal(songInLink('https://music.youtube.com/watch?v=djV11Xbc914&si=abc'), 'djV11Xbc914');
  assert.equal(songInLink('https://youtu.be/djV11Xbc914?t=10'), 'djV11Xbc914');
  assert.equal(songInLink('https://www.youtube.com/shorts/djV11Xbc914'), 'djV11Xbc914');
  assert.equal(songInLink('https://www.youtube.com/@canal'), null);
  assert.equal(songInLink('djV11Xbc914'), null);
  assert.equal(musicLink('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')?.kind, 'playlist');
  assert.equal(musicLink('https://music.youtube.com/watch?v=djV11Xbc914&list=PLabcdefghijkl')?.kind, 'playlist');
  assert.deepEqual(musicLink('  https://youtu.be/djV11Xbc914 '), { kind: 'song', id: 'djV11Xbc914' });
  assert.equal(musicLink('hola'), null);
  assert.equal(musicLink(null), null);
});
