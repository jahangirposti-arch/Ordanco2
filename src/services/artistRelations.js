/**
 * What another artist is to one, as the app says it. The records say it with a type and a direction ("member of band", forward): from
 * the one who does it to the one it is done to. Family and marriages are in them too, and are nothing of a music app.
 * @type {Record<string, [forward: string, backward: string]>}
 */
const relations = {
  'member of band': ['Su grupo', 'Miembro'],
  subgroup: ['Parte de este grupo', 'Formado con sus miembros'],
  founder: ['Lo fundó', 'Fundador'],
  collaboration: ['Colaboración', 'Colaboración'],
  'supporting musician': ['Ha tocado con', 'Músico de apoyo'],
  'vocal supporting musician': ['Ha cantado con', 'Voz de apoyo'],
  'instrumental supporting musician': ['Ha tocado con', 'Músico de apoyo'],
  'conductor position': ['Orquesta que dirige', 'Dirección'],
  'artistic director': ['Dirección artística', 'Dirección artística'],
  concertmaster: ['Concertino', 'Concertino'],
  teacher: ['Alumno', 'Maestro'],
  tribute: ['A quien rinde homenaje', 'Homenaje'],
  'is person': ['La misma persona', 'La misma persona'],
  'artist rename': ['Su nombre después', 'Su nombre antes'],
};

/** @param {string} type @param {string} [direction] @returns {string | null} null for what has nothing to do with music */
export function relationLabel(type, direction) {
  const label = relations[type];
  return label ? label[direction === 'backward' ? 1 : 0] : null;
}
