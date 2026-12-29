// What an edition, a credit or an upload says in brackets after a title: "(Live From…)", "[From GTAVI…]", "(feat. …)".
const aside = /\b(?:live|from|feat|ft|featuring|with|con|remaster(?:ed|izad[oa])?|version|versión|remix|mix|edit|edición|edition|acoustic|acústic[oa]|bonus|deluxe|official|oficial|videoclip|video|vídeo|audio|visuali[sz]er|lyrics?|letra|en vivo|en directo|desde|soundtrack|banda sonora|instrumental|demo|cover|sped up|slowed|mono|stereo|original|extended|prod|explicit|radio|session|sesión|sessions|anniversary|aniversario|remake|rework|reprise|interlude|unplugged|karaoke|20\d\d|19\d\d)\b/i;
const trailingGroup = /^(.*\S)\s*(?:\(([^()]*)\)|\[([^[\]]*)\])\s*$/s;
const trailingDash = /^(.*\S)\s+[-–—]\s+(\S.*)$/s;
// A bracket this long is never part of the name.
const longAside = 22;

/**
 * A title and what it carries after it: "Runaway (Live From Coachella)" → `{ name: 'Runaway', note: 'Live From Coachella' }`.
 * Brackets that are part of the name ("Runaway (U & I)") and leading ones ("(I Can't Get No) Satisfaction") stay.
 * @param {string | null | undefined} title
 */
export function splitTitle(title) {
  let name = String(title ?? '').trim();
  const notes = [];
  for (;;) {
    const group = trailingGroup.exec(name);
    const text = (group?.[2] ?? group?.[3] ?? '').trim();
    if (!group || !text || !(aside.test(text) || text.length >= longAside)) break;
    name = group[1];
    notes.unshift(text);
  }
  const dash = trailingDash.exec(name);
  if (dash && /\b(?:remaster(?:ed|izad[oa])?|live|en vivo|en directo|version|versión|edit|remix|mono|stereo|acoustic|acústic[oa]|bonus track)\b/i.test(dash[2])) {
    name = dash[1];
    notes.unshift(dash[2].trim());
  }
  return { name, note: notes.join(' · ') || null };
}
