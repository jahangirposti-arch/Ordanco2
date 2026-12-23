const versionLabel = /\b(?:remix(?:ed|es)?|remezcla|edits?|editad[oa]|bootleg|mash[ -]?up|megamix|medley|sped up|speed(?:ed)? up|slowed|reverb|nightcore|daycore|remaster(?:ed|izado)?|preview|snippet|teaser|trailer|fragmento|adelanto|avance|demo|karaoke|instrumental|a[ -]?cap[p]?ella|cover|live|en vivo|en directo|acoustic|acustic[oa]|unplugged|(?:extended|club|radio|short|clean|alternate|alternat[oa]|video|mini|dj|vip) (?:mix|version|cut)|dj set|version (?:corta|extendida|alternativa|de radio))\b/;
const explicitSuffix = /(?:^|\s)(?:remix(?:ed|es)?|remezcla|edit|(?:radio|extended|club|mini|dj|vip) (?:edit|mix|version)|dj set|megamix|sped up|speed(?:ed)? up|slowed(?:[ +&]*(?:and )?reverb)?|nightcore|bootleg|mash[ -]?up|remaster(?:ed|izado)?(?: \d{4})?|(?:audio |track )?preview|(?:\d+ ?(?:s|sec|seconds?) )?(?:snippet|teaser)|demo version|karaoke version|instrumental version)$/;
const trailingNotes = /(?:\s*(?:\([^()]*\)|\[[^\]]*\]))+$/;

/** @param {unknown} text */
export function hasAlternateVersionLabel(text) {
  if (typeof text !== 'string') return false;
  const title = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
  if (explicitSuffix.test(title.replace(trailingNotes, '').trim()) || /^(?:preview|snippet|teaser|remix)\s*[:–—-]\s*/.test(title)) return true;
  return [...title.matchAll(/[([]([^()[\]]+)[)\]]|(?:\s[-–—·:]\s*|:\s+)([^()[\]]+)/g)]
    .some(([, bracket, suffix]) => {
      const label = (bracket ?? suffix).trim();
      return versionLabel.test(label) || /^(?:faster|slower)$/.test(label);
    });
}
