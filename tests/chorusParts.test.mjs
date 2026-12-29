import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chorusParts, replayedPart } from '../src/playback/chorusParts.js';
import { getMostReplayed, parseHeat } from '../src/services/mostReplayed.js';

const song = (texts, pace = 5) => texts.map((text, index) => ({ time: index * pace, text }));
const starts = (texts, title) => chorusParts(song(texts), title).map(part => Math.round(part.start / 5));

test('the chorus is the run of lines that fills most of the song by repeating', () => {
  const lines = song(['Primera estrofa', 'que no vuelve', 'Dame la mano,', 'dame la vida', 'dame tu amor', '', 'Otra estrofa', 'distinta', '¡Dame la mano!', 'Dame la vida', 'dame tu amor']);
  const [first, last] = chorusParts(lines);
  assert.deepEqual(first, { start: 9.7, end: 25 });
  assert.equal(last.start, 39.7, 'whatever its case and punctuation, each time it is sung');
  assert.ok(last.end > 50 && last.end < 65, 'the last line lasts as long as a line does');
  assert.deepEqual(chorusParts(song(['Una', 'dos', 'tres', 'cuatro'])), [], 'nothing comes back');
  assert.deepEqual(chorusParts(song(['la la', 'la la', 'la la', 'la la'])), [], 'one line over and over is not a chorus');
  assert.deepEqual(chorusParts([]), []);
});

test('it is also found when a line or a word of it changes', () => {
  const verse = ['Llegué tarde a la estación', 'con el abrigo sin cerrar', 'nadie me quiso preguntar', 'de qué país era mi voz'];
  const other = ['Guardo un billete sin usar', 'para volver cuando haga sol', 'y una canción de carretera', 'que nunca supe terminar'];
  const lines = [...verse, 'Quédate conmigo esta noche', 'que la ciudad se va a apagar', 'quédate conmigo esta noche', 'y mañana ya se verá',
    ...other, 'Quédate conmigo otra noche', 'que la ciudad se va a apagar', 'quédate conmigo esta noche', 'y el tren ya nos esperará'];
  assert.deepEqual(starts(lines, 'Quédate conmigo'), [4, 12]);
});

test('the lines that sing the title win over a verse that is sung twice', () => {
  const verse = ['Subo al tejado cada tarde', 'cuento las luces del canal', 'hay una radio que se queja', 'y un gato que la oye igual', 'nadie me busca por mi nombre', 'nadie me manda regresar'];
  const chorus = ['Verano eterno, no termina', 'aunque se apague la ciudad', 'verano eterno en la cocina', 'verano eterno y nada más'];
  const lines = [...verse, '', ...chorus, ...verse, '', ...chorus];
  assert.deepEqual(starts(lines, 'Verano eterno'), [7, 18]);
});

test('a chorus of which only its first line comes back is what follows it', () => {
  const lines = ['Uno que se levanta tarde', 'dos que preguntan la razón', 'Esto es un baile de fantasmas', 'nadie te viene a rescatar', '', 'tres que se esconden en la sala', 'cuatro que rompen el reloj',
    'Esto es un baile de fantasmas', 'ya no hay salida ni final', '', 'cinco que cierran la ventana', 'seis que no quieren respirar', 'Esto es un baile de fantasmas', 'la noche acaba de empezar', '', 'siete campanas en la torre', 'ocho que vuelven a contar'];
  assert.deepEqual(starts(lines, 'Baile de fantasmas'), [2, 7, 12]);
});

test('a title of sounds is a chorus, and the sounds of any other song are not', () => {
  const lines = ['My baby will not talk to me', 'she only wants to be alone', 'Hey ya', 'Hey ya', 'Hey ya', 'Hey ya', 'You think you have it, then you do not', 'and there is nothing left to say', 'Hey ya', 'Hey ya', 'Hey ya', 'Hey ya'];
  assert.deepEqual(starts(lines, 'Hey Ya!'), [2, 8]);
  assert.deepEqual(chorusParts(song(['Oh oh oh', 'yeah yeah', 'Bajo despacio la escalera', 'llevo las llaves en la mano', 'Oh oh oh', 'yeah yeah', 'la calle huele a pan caliente', 'y a domingo de verano']), 'La escalera'), []);
});

test('a long wait after the chorus is not part of it', () => {
  const lines = [{ time: 10, text: 'Una noche sin dormir' }, { time: 13, text: 'otra vuelta por el barrio' }, { time: 16, text: 'Canta conmigo la canción' }, { time: 19, text: 'canta conmigo hasta mañana' },
    { time: 60, text: 'Otra noche de verdad' }, { time: 63, text: 'y las persianas a la mitad' }, { time: 66, text: 'Canta conmigo la canción' }, { time: 69, text: 'canta conmigo hasta mañana' }];
  assert.ok(chorusParts(lines, 'Canta conmigo')[0].end < 30);
});

const moments = heat => heat.map((value, index) => ({ time: index * 2, heat: value }));

test('the part that is played again most starts at its highest moment, without the start of the song', () => {
  const heat = Array.from({ length: 100 }, (_, at) => (at < 2 ? 1 : at >= 30 && at < 40 ? .9 - (at - 30) * .02 : .4));
  const [part] = replayedPart(moments(heat));
  assert.ok(part.start > 54 && part.start < 64, String(part.start));
  assert.ok(part.end - part.start >= 15 && part.end - part.start <= 34);
  assert.equal(part.name, 'lo más repetido');
  assert.deepEqual(replayedPart(moments(heat.map(() => .4))), [], 'no part stands out');
  assert.deepEqual(replayedPart([]), []);
});

test('the moments are read out of the answer of YouTube, whatever is around them', async () => {
  const body = '{"a":{"markersList":{"markerType":"MARKER_TYPE_HEATMAP","markers":[{"startMillis":"0","durationMillis":"2000","intensityScoreNormalized":1},{"startMillis":"2000","durationMillis":"2000"}]}}}';
  assert.deepEqual(parseHeat(body), [{ time: 0, heat: 1 }, { time: 2, heat: 0 }]);
  assert.deepEqual(parseHeat('{"contents":{}}'), []);
  assert.deepEqual(parseHeat('"MARKER_TYPE_HEATMAP","markers":[{broken]'), []);
  let asked;
  const found = await getMostReplayed('dQw4w9WgXcQ', { fetchImpl: async (url, options) => { asked = { url, body: JSON.parse(options.body) }; return /** @type {any} */ ({ ok: true, text: async () => body }); } });
  assert.equal(found.length, 2);
  assert.match(asked.url, /^https:\/\/www\.youtube\.com\/youtubei\/v1\/next/);
  assert.equal(asked.body.videoId, 'dQw4w9WgXcQ');
  assert.deepEqual(await getMostReplayed('not a video'), []);
  await assert.rejects(getMostReplayed('dQw4w9WgXcQ', { fetchImpl: async () => /** @type {any} */ ({ ok: false, status: 500 }) }));
});

test('a part that is not a chorus for sure says its own name', () => {
  const timeline = readFileSync(new URL('../src/playback/PlaybackTimeline.js', import.meta.url), 'utf8');
  assert.match(timeline, /part\.name \?\? 'estribillo'/);
});
