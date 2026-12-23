import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

test('playlist and audio file IDs stay distinct when Expo Crypto is unavailable', async t => {
  const nativeId = 'c8686f86-1aa2-4c6b-85c4-9774013b8b1d';
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== 'expo') return next(specifier, context);
      return {
        url: 'data:text/javascript,export const requireOptionalNativeModule = name => globalThis.folioTestModules?.[name];',
        shortCircuit: true,
      };
    },
  });
  try {
    const { createLibraryId } = await import('../src/library/createLibraryId.js');
    t.mock.method(Date, 'now', () => 41000);
    t.mock.method(Math, 'random', () => 0.25);
    const ids = Array.from({ length: 8 }, () => createLibraryId());
    assert.equal(new Set(ids).size, ids.length);
    ids.forEach(id => assert.match(id, /^[a-z0-9_-]+$/i));

    globalThis.folioTestModules = { ExpoCrypto: { randomUUID: () => nativeId } };
    assert.equal(createLibraryId(), nativeId);
  } finally {
    hooks.deregister();
    delete globalThis.folioTestModules;
  }
});
