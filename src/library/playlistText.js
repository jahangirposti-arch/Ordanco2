/** How long these songs last together, "1 h 5 min": null while some of them do not say. @param {{ duration?: number }[]} tracks */
export function totalDuration(tracks) {
  const known = tracks.map(track => track.duration).filter(duration => typeof duration === 'number' && Number.isFinite(duration) && duration > 0);
  if (!known.length || known.length < tracks.length) return null;
  const minutes = Math.round(known.reduce((/** @type {number} */ sum, duration) => sum + /** @type {number} */ (duration), 0) / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

/** A playlist as text, for someone without the app: its first songs, with a link where there is one. */
export function shareMessage(title, tracks, description) {
  const lines = tracks.slice(0, 40).map((track, index) => {
    const link = track.audiusUrl ?? track.creditUrl;
    return `${index + 1}. ${track.title} — ${track.artist ?? ''}${link ? ` ${link}` : ''}`;
  });
  const more = tracks.length > 40 ? [`… y ${tracks.length - 40} más`] : [];
  return [title, description, '', ...lines, ...more].filter(line => line !== undefined).join('\n');
}
