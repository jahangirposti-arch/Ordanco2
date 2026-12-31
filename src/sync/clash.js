/**
 * Something that is one thing on the phone and another on the computer, because both have changed it since they last met or because
 * they had never met: only one of the two can stay, and it is that of the phone, which is the one that puts them together (merge.js).
 * The listener is told, with what the other one said.
 * @typedef {{ what: 'title' | 'folder' | 'description' | 'cover' | 'order' | 'name' | 'photo', of?: string, kept?: string, lost?: string }} Clash
 */
export const clashLimit = 20;

/** @param {Clash} clash @returns {{ label: string, detail: string }} */
export function clashText({ what, of = '', kept = '', lost = '' }) {
  if (what === 'title') return { label: `«${kept}»`, detail: `En el PC se llamaba «${lost}». Se queda el nombre del móvil.` };
  if (what === 'folder') return { label: `Carpeta «${kept}»`, detail: `En el PC se llamaba «${lost}». Se queda el nombre del móvil.` };
  if (what === 'description') return { label: `Descripción de «${of}»`, detail: `En el PC decía: «${lost}». Se queda ${kept ? 'la del móvil' : 'sin ella, como en el móvil'}.` };
  if (what === 'cover') return { label: `Portada de «${of}»`, detail: 'En el PC era otra. Se queda la del móvil.' };
  if (what === 'order') return { label: `Orden de «${of}»`, detail: 'En el PC lo habías cambiado de otra manera. Se queda el del móvil.' };
  if (what === 'name') return { label: 'Tu nombre', detail: `En el PC era «${lost}». Se queda ${kept ? `«${kept}»` : 'vacío, como en el móvil'}.` };
  return { label: 'Tu foto', detail: 'En el PC era otra. Se queda la del móvil.' };
}

/** One line for all of them, for when they have just been found. @param {Clash[]} clashes */
export function clashNotice(clashes) {
  if (clashes.length > 1) return `${clashes.length} cosas eran distintas en el móvil y en el PC. Se queda lo del móvil: las tienes en Ajustes, en Sincronizar con el PC.`;
  const { label, detail } = clashText(clashes[0]);
  return `${label}. ${detail}`;
}

/** The new ones before those that have not been read yet, and each once: an exchange that was cut finds them again. @param {Clash[]} found @param {Clash[]} [before] */
export function addClashes(found, before = []) {
  return [...new Map([...found, ...before].map(clash => [JSON.stringify(clash), clash])).values()].slice(0, clashLimit);
}
