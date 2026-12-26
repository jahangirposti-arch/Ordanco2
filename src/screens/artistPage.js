/** The picture of an artist page, best first: YouTube Music cuts any of its images to a portrait around the face, or to a wide one (`lies`). */
export function portraitUrls(artist, lies = false) {
  const urls = [...artist.artworkLargeUrls ?? [], ...artist.artworkUrls ?? [], artist.artworkUrl].filter(Boolean);
  const portraits = urls.filter(url => /googleusercontent\.com\/[^?]*=w\d+-h\d+[^/]*$/.test(url))
    .map(url => url.replace(/=w\d+-h\d+[^/]*$/, lies ? '=w1530-h900-p-l90-rj' : '=w1080-h1440-p-l90-rj'));
  return [...new Set([...portraits, ...urls])];
}

/**
 * The listener's figures with an artist, or null when there is nothing to show.
 * @param {{ topArtists: { id?: string, name: string, plays: number, seconds: number }[] } | undefined} summary
 */
export function artistListening(summary, artist) {
  const name = artist.name?.toLowerCase();
  const list = summary?.topArtists ?? [];
  const byId = list.findIndex(item => item.id && item.id === artist.id);
  const index = byId >= 0 ? byId : list.findIndex(item => item.name?.toLowerCase() === name);
  const found = list[index];
  if (!found?.plays) return null;
  return { rank: index + 1, plays: found.plays, hours: Math.floor(found.seconds / 3600), minutes: Math.round(found.seconds / 60) };
}

const whole = new Intl.NumberFormat('es');

/** The same figures in a line: "Tu nº 8, con 10 escuchas y 22 min". */
export function listeningLine({ rank, plays, hours, minutes }) {
  const time = hours ? `${whole.format(hours)} h` : minutes ? `${minutes} min` : null;
  return `Tu nº ${rank}, con ${whole.format(plays)} ${plays === 1 ? 'escucha' : 'escuchas'}${time ? ` y ${time}` : ''}`;
}
