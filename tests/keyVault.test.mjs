import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// A phone in memory: what the app keeps in sight, what is in its keychain, and how the keychain behaves.
const phone = { rows: new Map(), secrets: new Map(), mood: 'well' };
globalThis.keyVaultTestPhone = phone;
const modules = {
  '@react-native-async-storage/async-storage': `const { rows } = globalThis.keyVaultTestPhone;
    export default { getItem: async key => rows.get(key) ?? null, setItem: async (key, value) => { rows.set(key, value); }, removeItem: async key => { rows.delete(key); } };`,
  expo: `const phone = globalThis.keyVaultTestPhone;
    const well = () => { if (phone.mood === 'broken') throw new Error('Keystore'); };
    export const requireOptionalNativeModule = name => (globalThis.keyVaultTestOld || name !== 'ExpoSecureStore' ? null : {
      AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
      getValueWithKeyAsync: async (key, options) => { well(); phone.options = options; return phone.secrets.get(key) ?? null; },
      setValueWithKeyAsync: async (value, key, options) => { well(); phone.options = options; if (phone.mood !== 'forgetful') phone.secrets.set(key, value); },
      deleteValueWithKeyAsync: async key => { well(); phone.secrets.delete(key); },
    });`,
};
const hooks = registerHooks({ resolve(specifier, context, next) {
  return Object.hasOwn(modules, specifier) ? { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true } : next(specifier, context);
} });
const { keyVault } = await import('../src/sync/keyVault.js');
globalThis.keyVaultTestOld = true;
hooks.deregister();
const oldHooks = registerHooks({ resolve(specifier, context, next) {
  return Object.hasOwn(modules, specifier) ? { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier] + '\n// old'), shortCircuit: true } : next(specifier, context);
} });
const { keyVault: before } = await import('../src/sync/keyVault.js?old');
oldHooks.deregister();

const start = (mood = 'well', rows = []) => {
  phone.rows.clear();
  phone.secrets.clear();
  for (const [key, value] of rows) phone.rows.set(key, value);
  phone.mood = mood;
};
const inSight = ['ondarco.sync.key.v1', 'la-llave'];

test('the key goes to the keychain of the phone, only of this device, and nowhere else', async () => {
  start();
  assert.equal(await keyVault.get(), null);
  await keyVault.set('la-llave');
  assert.equal(await keyVault.get(), 'la-llave');
  assert.deepEqual([[...phone.secrets.values()], phone.rows.size, phone.options], [['la-llave'], 0, { keychainAccessible: 1 }]);
  await keyVault.clear();
  assert.deepEqual([phone.secrets.size, phone.rows.size], [0, 0]);
});

test('the one an app of before kept in sight is moved, and is not lost if it cannot be', async () => {
  start('well', [inSight]);
  assert.equal(await keyVault.get(), 'la-llave');
  assert.deepEqual([[...phone.secrets.values()], phone.rows.size], [['la-llave'], 0]);
  for (const mood of ['broken', 'forgetful']) {
    start(mood, [inSight]);
    assert.equal(await keyVault.get(), 'la-llave', mood);
    assert.equal(phone.rows.get(inSight[0]), 'la-llave', mood);
    // A new one is not left in sight instead: whoever asks for it hears that it could not be.
    await assert.rejects(keyVault.set('otra'), mood);
    assert.equal(phone.rows.get(inSight[0]), 'la-llave', mood);
  }
});

test('an app that was built without the keychain goes on as it was', async () => {
  start();
  await before.set('la-llave');
  assert.equal(await before.get(), 'la-llave');
  assert.deepEqual([phone.secrets.size, phone.rows.get(inSight[0])], [0, 'la-llave']);
  await before.clear();
  assert.equal(phone.rows.size, 0);
});
