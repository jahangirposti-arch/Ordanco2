import { useSyncExternalStore } from 'react';

/**
 * What is open over the window of a computer, one thing at a time: the orders ('commands'), the sheet of the keys ('shortcuts'),
 * the reader of codes ('scan') or the choice of where it sounds ('output'). Anything can open them, wherever it is drawn.
 * @typedef {{ name: string, props?: any } | null} Stage
 */
/** @type {Stage} */
let stage = null;
const listeners = new Set();
const read = () => stage;
const subscribe = listener => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** @param {Stage} next */
function change(next) {
  if (next === stage) return;
  stage = next;
  for (const listener of [...listeners]) listener();
}

/** @param {string} name @param {any} [props] */
export const openStage = (name, props) => change({ name, props });
/** Closes it, or only if it is the one called `name`. @param {string} [name] */
export const closeStage = name => { if (!name || stage?.name === name) change(null); };
/** @param {string} name @param {any} [props] */
export const toggleStage = (name, props) => change(stage?.name === name ? null : { name, props });
/** @returns {Stage} */
export const useStage = () => useSyncExternalStore(subscribe, read, read);
