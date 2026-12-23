/**
 * The covers stacked in Now Playing while one song gives way to the next. The new cover lies on top, unseen, until its
 * picture has arrived ("reveal"); it then fades in, and once it covers the one below ("cover") that one leaves.
 */
export const firstLayer = track => [{ key: 0, track, revealed: true }];

export function coverLayersReducer(layers, action) {
  if (action.type === 'track') {
    const top = layers.at(-1);
    if (top.track === action.track) return layers;
    // The same song with more details (its genres, a better cover) stays in its layer.
    if (top.track.id === action.track.id) return [...layers.slice(0, -1), { ...top, track: action.track }];
    // Skipping quickly: a cover nobody saw leaves at once, so the last one seen stays until the new one arrives.
    return [...layers.filter(layer => layer.revealed), { key: top.key + 1, track: action.track, revealed: false }];
  }
  const at = layers.findIndex(layer => layer.key === action.key);
  if (at < 0) return layers;
  if (action.type === 'reveal') return layers[at].revealed ? layers : layers.map((layer, index) => index === at ? { ...layer, revealed: true } : layer);
  if (action.type === 'cover') return at > 0 ? layers.slice(at) : layers;
  return layers;
}
