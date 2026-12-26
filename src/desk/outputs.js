import { useSyncExternalStore } from 'react';
import { audioRoute } from '../playback/audioRoute.js';
import { deskStore } from './deskStore.js';

/**
 * Where the music of Ondarco comes out, apart from the rest of the programs: the outputs Windows has now, the one that is
 * chosen, and the players, which are all sent to it.
 * @typedef {{ id: string, name: string, kind: import('../playback/audioRoute.js').RouteKind }} Output
 * @typedef {{ list: Output[], system: string, chosen: string, away: boolean }} Outputs `system` is the name of the one Windows uses, and `away` whether the chosen one is not connected
 */
const worn = /auricular|cascos|headphone|headset|earphone|earbud|\bbuds\b|manos libres|hands.?free/i;
const screens = /hdmi|displayport|monitor|pantalla|televis|\btv\b|high definition audio/i;
const aliases = new Set(['default', 'communications']);

/** The name of an output, without what only means something to Windows. @param {string} label */
export const outputName = label => label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '').trim();

/** What an output is, by its name. @param {string} name @returns {import('../playback/audioRoute.js').RouteKind} */
export function outputKind(name) {
  const known = audioRoute({ type: 'BluetoothA2DPOutput', name })?.kind;
  // Without a word that says it, over Bluetooth it would be some headphones: here it is what is on the table.
  if (known && known !== 'headphones') return known;
  return known === 'headphones' && /airpods\s*max/i.test(name) ? 'headphones' : worn.test(name) ? 'headphones' : screens.test(name) ? 'tv' : 'phone';
}

/** The outputs of the devices a page is told of. @param {{ kind: string, deviceId: string, label: string }[]} devices @returns {{ list: Output[], system: string }} */
export function outputsOf(devices) {
  const found = devices.filter(({ kind, deviceId, label }) => kind === 'audiooutput' && deviceId && label);
  // The one of Windows comes twice, and the first time after a word: «Predeterminado - Altavoces (…)».
  const system = found.find(({ deviceId }) => deviceId === 'default')?.label.replace(/^[^-]+ - /, '') ?? '';
  const list = found.filter(({ deviceId }) => !aliases.has(deviceId)).map(({ deviceId, label }) => ({ id: deviceId, name: outputName(label), kind: outputKind(label) }));
  return { list, system: outputName(system) };
}

const players = new Set();
const listeners = new Set();
/** @type {Outputs} */
let now = { list: [], system: '', chosen: '', away: false };
let looking = false;

/** Where the players go: to the chosen one or, while it is not connected, to that of Windows. */
const sink = () => (now.away ? '' : now.chosen);
function send(audio) {
  if (typeof audio.setSinkId !== 'function' || audio.sinkId === sink()) return Promise.resolve();
  return audio.setSinkId(sink());
}

function settle(devices) {
  const { output, outputName: name } = deskStore.get();
  // The page may be given another number for the same device: its name is still its own.
  const found = output ? devices.list.find(entry => entry.id === output) ?? devices.list.find(entry => entry.name === name) : undefined;
  const next = { ...devices, chosen: found?.id ?? output, away: Boolean(output) && !found };
  if (JSON.stringify(next) === JSON.stringify(now)) return;
  now = next;
  for (const audio of players) send(audio).catch(() => {});
  for (const listener of [...listeners]) listener();
}

async function look() {
  const media = globalThis.navigator?.mediaDevices;
  if (!media) return;
  settle(outputsOf(await media.enumerateDevices()));
}

/** What is connected is only followed from when it matters: with an output chosen, or while someone looks. */
function follow() {
  if (looking) return;
  looking = true;
  globalThis.navigator?.mediaDevices?.addEventListener('devicechange', () => { look().catch(() => {}); });
  look().catch(() => {});
}

/** A player, from when it is made until what this gives is called: it sounds where the others do. */
export function joinOutput(audio) {
  players.add(audio);
  if (deskStore.get().output) {
    follow();
    send(audio).catch(() => {});
  }
  return () => { players.delete(audio); };
}

/** Sends the music to an output, or to the one of Windows without one. It says so if it could not be. @param {Output | null} output */
export async function chooseOutput(output) {
  const before = { now, kept: deskStore.get() };
  deskStore.set({ output: output?.id ?? '', outputName: output?.name ?? '' });
  now = { ...now, chosen: output?.id ?? '', away: false };
  try {
    await Promise.all([...players].map(send));
  } catch {
    now = before.now;
    deskStore.set({ output: before.kept.output, outputName: before.kept.outputName });
    await Promise.all([...players].map(send)).catch(() => {});
    throw new Error('No se pudo usar esa salida.');
  } finally {
    for (const listener of [...listeners]) listener();
  }
}

const subscribe = listener => {
  listeners.add(listener);
  follow();
  return () => { listeners.delete(listener); };
};
/** @returns {Outputs} */
export const useOutputs = () => useSyncExternalStore(subscribe, () => now);

/** The output of the moment, as its button shows it. @param {Outputs} outputs @returns {import('../playback/audioRoute.js').AudioRoute} */
export function outputNow({ list, system, chosen, away }) {
  const found = away ? undefined : list.find(entry => entry.id === chosen);
  return found ? { kind: found.kind, name: found.name } : { kind: system ? outputKind(system) : 'phone', name: system };
}
