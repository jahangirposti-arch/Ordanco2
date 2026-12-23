/** A MusicBrainz discography in the parts a listener looks for, so that the albums are not lost among live records and compilations. */
const live = new Set(['Live', 'En directo']);
const compilation = new Set(['Compilation', 'Recopilatorio']);
// What an album or a single may also be and still be one.
const ordinary = new Set(['Soundtrack', 'Banda sonora', 'Remix', 'Remezclas', 'Mixtape/Street', 'Mixtape']);

const sections = [
  { id: 'albums', title: 'Álbumes' }, { id: 'singles', title: 'Sencillos y EP' }, { id: 'live', title: 'En directo' },
  { id: 'compilations', title: 'Recopilatorios' }, { id: 'others', title: 'Otros' },
];

/** Which part of the discography a release group belongs to. */
export function releaseKind({ primaryType, secondaryTypes, typeLabel }) {
  // Discographies kept on the device from earlier versions only say it in their label: "Álbum · Live".
  const types = secondaryTypes ?? String(typeLabel ?? '').split(' · ').slice(1);
  if (types.some(type => live.has(type))) return 'live';
  if (types.some(type => compilation.has(type))) return 'compilations';
  if (types.some(type => !ordinary.has(type))) return 'others';
  const primary = primaryType ?? String(typeLabel ?? '').split(' · ')[0];
  if (primary === 'Album' || primary === 'Álbum') return 'albums';
  return primary === 'Single' || primary === 'EP' ? 'singles' : 'others';
}

/** The parts of a discography that have something, each with its releases in the order they come. */
export function discographySections(groups) {
  const kinds = groups.map(releaseKind);
  return sections.map(section => ({ ...section, releases: groups.filter((_, index) => kinds[index] === section.id) }))
    .filter(section => section.releases.length);
}
