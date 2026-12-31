import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { parseSync, traverse } = createRequire(import.meta.url)('@babel/core');

/**
 * For the listener there is one catalogue: no text of the app says who answers behind it. The names written as such are looked for in
 * the texts of the code, and not in its comments, its identifiers nor the addresses it asks.
 */
const services = /\b(?:YouTube(?: Music)?|Audius|Deezer|MusicBrainz|LRCLIB|Radio Browser|Cover Art Archive|Spotify|Apple Music|SoundCloud|Musixmatch|exportify|Wikipedia|Wikimedia(?: Commons)?|MBID)\b/;
// Not for reading: the names of the errors and what is said to a server of who asks.
const inner = /^(?:YouTubeAudioUnavailable|YouTubeMusicError|MusicBrainzError)$|^https?:|^[A-Z][\w-]*-Client/;

function* sources(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', 'build', 'dist'].includes(entry.name)) yield* sources(path);
    } else if (/\.(?:jsx?|cjs|mjs)$/.test(entry.name)) yield path;
  }
}

function texts(path) {
  const found = [];
  const add = (value, node) => { if (services.test(value ?? '') && !inner.test(value.trim())) found.push(`${path}:${node.loc.start.line} ${value.trim().slice(0, 120)}`); };
  traverse(parseSync(readFileSync(path, 'utf8'), { filename: path, configFile: false, babelrc: false, sourceType: 'unambiguous',
    parserOpts: { plugins: ['jsx'], errorRecovery: true } }), {
    StringLiteral: ({ node }) => add(node.value, node),
    TemplateElement: ({ node }) => add(node.value.cooked, node),
    JSXText: ({ node }) => add(node.value, node),
  });
  return found;
}

test('no text of the app names a service: for the listener there is one catalogue', () => {
  const root = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const found = [...sources(join(root, 'src')), ...sources(join(root, 'desktop'))].flatMap(texts);
  assert.deepEqual(found, []);
});
