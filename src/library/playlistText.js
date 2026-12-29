/** How long these songs last together, "1 h 5 min": null while some of them do not say. @param {{ duration?: number }[]} tracks */
export function totalDuration(tracks) {
  const known = tracks.map(track => track.duration).filter(duration => typeof duration === 'number' && Number.isFinite(duration) && duration > 0);
  if (!known.length || known.length < tracks.length) return null;
  const minutes = Math.round(known.reduce((/** @type {number} */ sum, duration) => sum + /** @type {number} */ (duration), 0) / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}
