import { trouble } from './host.js';
import { alike, applyMerged, baseOf, cleanDetails, cleanImport, cleanShared, detailsOf, isBare, mergeShared, missingDetails, picturesOf, sharedOf, songsOf,
  travellingImport, withoutPictures } from './merge.js';

const partSize = 1024 * 1024;
// Before the id of a file that this phone is giving to the computer. If they are cut just there, only the computer knows whether it has it.
const onItsWay = '?';

/**
 * What both had the last time, for the three-way merge. The computer says which exchange it was left with: the last one of
 * this phone or, when that one never got there, the one before. With any other the two no longer have a past in common.
 * @typedef {{ token: string | null, base: any, before: { token: string | null, base: any } | null }} Kept
 * @param {Kept | null} kept @param {string | null} token
 */
export function baseFor(kept, token) {
  if (!kept) return null;
  if (kept.token && kept.token === token) return kept.base;
  return kept.before && kept.before.token === token ? kept.before.base : null;
}

/** Brings a file from the computer, from where it was left; false when it is not there. */
async function bring(client, files, kind, name, signal) {
  const target = await files.writer(kind, name);
  let at = target.at;
  try {
    for (;;) {
      const { head, body } = await client.say('pull', { kind, name, at }, { signal });
      if (!head.size) {
        await target.drop();
        return false;
      }
      // What was left half way was of another one.
      if (at > head.size || (!body.length && at < head.size)) {
        await target.drop();
        throw trouble('failed');
      }
      if (at === target.at) await files.room(head.size - at);
      if (body.length) await target.write(body, at);
      at += body.length;
      if (at >= head.size) break;
    }
  } catch (error) {
    await target.close();
    throw error;
  }
  await target.finish();
  return true;
}

/** Takes a file to the computer, from where it was left; false when it is not here. */
async function take(client, files, kind, name, signal) {
  const source = await files.reader(kind, name);
  if (!source) return false;
  const { size } = source;
  try {
    const { have, at: left = 0 } = await client.ask('have', { kind, name, size }, { signal });
    for (let at = left; !have && at < size;) {
      const body = await source.read(at, partSize);
      if (!body.length) throw trouble('failed');
      await client.ask('push', { kind, name, at, size }, { body, signal });
      at += body.length;
    }
  } catch (error) {
    await source.close();
    throw error;
  }
  await source.close();
  return true;
}

/** The covers go before the playlists that have them. Those that are nowhere are left out of what the two agree on. */
async function sharePictures(client, files, mine, theirs, merged, signal) {
  const here = picturesOf(mine);
  const there = picturesOf(theirs);
  const lost = new Set();
  for (const name of picturesOf(merged)) {
    const known = here.has(name) && there.has(name);
    if (known) continue;
    const moved = there.has(name) ? await files.has('cover', name) || await bring(client, files, 'cover', name, signal) : await take(client, files, 'cover', name, signal);
    if (!moved) lost.add(name);
  }
  return withoutPictures(merged, lost);
}

/**
 * The two libraries put in step, once. First what they say, which is little, and then the music files, one by one, each of
 * which is in its place as soon as it is there. It can be cut at any moment, and the next one goes on from there:
 * - this phone keeps the merge before it tells of it, and what the computer had until it is known to have it;
 * - a file that was half way goes on from its half;
 * - one that did get there without this phone hearing of it is not taken for a new one of the computer, if it is deleted here afterwards.
 *
 * @param {{ client: ReturnType<typeof import('./client.js').createClient>, shelf: ReturnType<typeof import('./shelf.js').createShelf>, files: any,
 *   kept: Kept | null, held: string[], keep: (kept: Kept) => Promise<void>, hold: (ids: string[]) => Promise<void>, newToken: () => string,
 *   onStep?: (step: { done: number, total: number } | null) => void, onClashes?: (clashes: import('./clash.js').Clash[]) => void, skip?: Set<string>, signal?: AbortSignal }} options
 *   `held` are the imported files both have; `skip`, those that could not be brought and are not asked for again
 */
export async function exchange({ client, shelf, files, kept, held, keep, hold, newToken, onStep, onClashes, skip = new Set(), signal }) {
  const check = () => { if (signal?.aborted) throw trouble('stopped'); };
  const answer = await client.ask('library', {}, { signal });
  check();
  const theirs = cleanShared(answer.shared);
  const theirFiles = new Map((Array.isArray(answer.imports) ? answer.imports : []).map(cleanImport).filter(Boolean).map(entry => [entry.id, entry]));
  const token = answer.token ?? null;
  const own = shelf.read();
  const mine = sharedOf(own);
  const myFiles = new Map(own.imports.map(entry => [entry.id, entry]));
  let base = baseFor(kept, token);
  // A side that is suddenly empty has been started again; it has not taken away all the listener had.
  if (base && !isBare(base) && (isBare(mine) || isBare(theirs))) base = null;

  const known = base ? held : [];
  const goneHere = known.filter(id => myFiles.has(id) && !theirFiles.has(id));
  const goneThere = known.map(id => id.replace(onItsWay, '')).filter(id => !myFiles.has(id) && theirFiles.has(id));
  /** @type {import('./clash.js').Clash[]} */
  const clashes = [];
  const merged = await sharePictures(client, files, mine, theirs, mergeShared(base, mine, theirs, clash => clashes.push(clash)), signal);
  const unknown = missingDetails(own, merged);
  const details = unknown.length ? cleanDetails((await client.ask('details', { ids: unknown }, { signal })).details) : [];
  check();
  await shelf.change(library => applyMerged(library, mine, merged, { details, gone: goneHere }), details);
  if (clashes.length) onClashes?.(clashes);
  let { version, heard } = answer;
  if (!base || goneThere.length || !alike(merged, theirs)) {
    const next = { token: newToken(), base: baseOf(merged) };
    await keep({ ...next, before: { token, base: baseOf(theirs) } });
    check();
    const heardThere = songsOf(theirs);
    const news = [...songsOf(merged)].filter(id => !heardThere.has(id));
    ({ version, heard } = await client.ask('save', { token: next.token, shared: merged, details: detailsOf(shelf.read(), news), gone: goneThere }, { signal }));
    await keep({ ...next, before: null });
  } else await keep({ token, base: baseOf(merged), before: null });

  for (const id of [...goneHere, ...goneThere]) {
    myFiles.delete(id);
    theirFiles.delete(id);
  }
  const common = new Set([...myFiles.keys()].filter(id => theirFiles.has(id)));
  await hold([...common]);
  const coming = [...theirFiles.values()].filter(entry => !common.has(entry.id) && !skip.has(entry.id));
  const going = [...myFiles.values()].filter(entry => !common.has(entry.id) && !skip.has(entry.id));
  const total = coming.length + going.length;
  let done = 0;
  for (const entry of [...coming, ...going]) {
    check();
    onStep?.({ done, total });
    const comes = theirFiles.has(entry.id);
    if (!comes) await hold([...common, onItsWay + entry.id]);
    if (comes ? await bring(client, files, 'music', entry.filename, signal) : await take(client, files, 'music', entry.filename, signal)) {
      if (comes) await shelf.change(library => (library.imports.some(other => other.id === entry.id) ? library : { ...library, imports: [...library.imports, entry] }));
      else ({ version = version, heard = heard } = await client.ask('adopt', { entry: travellingImport(entry) }, { signal }));
      common.add(entry.id);
      await hold([...common]);
    } else skip.add(entry.id);
    done++;
  }
  onStep?.(null);
  return { version, heard };
}
