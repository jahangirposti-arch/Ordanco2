import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audienceText, ownerName, plainAbout, plainTitle } from '../src/catalog/unbranded.js';

test('a playlist made by a service has no author, and one made by a person keeps theirs', () => {
  for (const service of ['YouTube Music', 'Listas de éxitos de YouTube', 'Deezer Editors', 'Spotify']) assert.equal(ownerName(service), undefined);
  assert.equal(ownerName('Ana Pérez'), 'Ana Pérez');
  assert.equal(ownerName(undefined), undefined);
});

test('the title of a playlist keeps what it says without the name of the service', () => {
  const plain = {
    'Top 100 España': 'Top 100 España',
    'Éxitos de YouTube Music': 'Éxitos',
    'Pop latino | Deezer': 'Pop latino',
    'Hits 2026 (Spotify Playlist)': 'Hits 2026',
    'YouTube Music: novedades': 'novedades',
    'Lo mejor de Apple Music - Rock': 'Lo mejor - Rock',
    'YouTube Music': 'Playlist',
    '': '',
  };
  for (const [title, expected] of Object.entries(plain)) assert.equal(plainTitle(title), expected);
  assert.equal(plainTitle(undefined), undefined);
});

test('of what is said of a playlist, the sentences that name a service are left out', () => {
  assert.equal(plainAbout('Las canciones del momento. Solo en YouTube Music. Cada viernes, nuevas.'), 'Las canciones del momento. Cada viernes, nuevas.');
  assert.equal(plainAbout('Para correr'), 'Para correr');
  assert.equal(plainAbout('Síguenos en Spotify'), '');
});

test('how many hear an artist is said in one way, whoever counts them', () => {
  const said = {
    '512 M usuarios mensuales': '512 M de oyentes al mes',
    '10 M de suscriptores': '10 M de seguidores',
    '1,2 mil seguidores': '1,2 mil seguidores',
    '35,4 K subscribers': '35,4 K seguidores',
    '820 oyentes mensuales': '820 oyentes al mes',
    'Artista': 'Artista',
  };
  for (const [text, expected] of Object.entries(said)) assert.equal(audienceText(text), expected);
  // Of some there is only the amount, and what it counts is known by where it was.
  assert.equal(audienceText('5,1 M', 'seguidores'), '5,1 M de seguidores');
  assert.equal(audienceText(undefined), undefined);
  assert.equal(audienceText(''), '');
});
