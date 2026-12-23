/**
 * The choices of "Diseñar portada": how a playlist cover is laid out, its colours, an icon and a type face. Plain data,
 * so the designer and its tests share it; the cover itself is drawn by CoverDesigner and saved as an image.
 */

/** How the cover is laid out. */
export const coverLayouts = Object.freeze([
  { id: 'gradient', label: 'Degradado', icon: 'droplet' },
  { id: 'icon', label: 'Icono', icon: 'star' },
  { id: 'collage', label: 'Carátulas', icon: 'grid' },
  { id: 'blocks', label: 'Bloques', icon: 'layout' },
]);

/**
 * Colour pairs, from top left to bottom right, and the text that reads on them. `auto` takes the colours of the
 * playlist's own covers.
 */
export const coverPalettes = Object.freeze([
  { id: 'auto', label: 'De tus canciones', colors: null, text: null },
  { id: 'coral', label: 'Coral', colors: ['#FF6B5B', '#7B2CBF'], text: '#FFFFFF' },
  { id: 'ocean', label: 'Océano', colors: ['#0EA5E9', '#1E3A8A'], text: '#FFFFFF' },
  { id: 'forest', label: 'Bosque', colors: ['#22C55E', '#14532D'], text: '#FFFFFF' },
  { id: 'gold', label: 'Oro', colors: ['#F59E0B', '#B91C1C'], text: '#FFFFFF' },
  { id: 'rose', label: 'Rosa', colors: ['#F9A8D4', '#9D174D'], text: '#FFFFFF' },
  { id: 'lavender', label: 'Lavanda', colors: ['#C4B5FD', '#4C1D95'], text: '#FFFFFF' },
  { id: 'night', label: 'Noche', colors: ['#334155', '#020617'], text: '#FFFFFF' },
  { id: 'lime', label: 'Lima', colors: ['#D9F99D', '#0F766E'], text: '#052E2B' },
  { id: 'sand', label: 'Arena', colors: ['#FEF3C7', '#FB923C'], text: '#431407' },
  { id: 'ice', label: 'Hielo', colors: ['#F0F9FF', '#93C5FD'], text: '#0C1E3E' },
  { id: 'paper', label: 'Papel', colors: ['#FAFAF9', '#D6D3D1'], text: '#1C1917' },
]);

/** Icons the cover can carry (Feather names); `null` is none. */
export const coverIcons = Object.freeze([null, 'music', 'headphones', 'heart', 'star', 'sun', 'moon', 'zap', 'coffee', 'activity', 'wind', 'cloud',
  'map-pin', 'book-open', 'radio', 'disc', 'mic', 'smile', 'feather', 'compass']);

/** What a screen reader calls each icon. */
export const coverIconLabels = Object.freeze({
  music: 'nota musical', headphones: 'auriculares', heart: 'corazón', star: 'estrella', sun: 'sol', moon: 'luna', zap: 'rayo', coffee: 'café',
  activity: 'pulso', wind: 'viento', cloud: 'nube', 'map-pin': 'lugar', 'book-open': 'libro', radio: 'radio', disc: 'disco', mic: 'micrófono',
  smile: 'sonrisa', feather: 'pluma', compass: 'brújula',
});

/** Type faces of the title. */
export const coverFonts = Object.freeze([
  { id: 'display', label: 'Titular' },
  { id: 'bold', label: 'Negrita' },
  { id: 'mono', label: 'Mono' },
]);

const byId = (list, id) => list.find(item => item.id === id);

/** A small stable number from a text, so a playlist starts with the same palette every time. */
function hash(text) {
  let value = 0;
  for (const char of String(text ?? '')) value = (value * 31 + char.codePointAt(0)) >>> 0;
  return value;
}

/**
 * The design a playlist's designer opens with: its own colours when it has songs with covers, otherwise a palette
 * chosen from its name; its name as the title.
 * @param {{ title?: string }} list @param {boolean} hasCovers
 */
export function defaultDesign(list, hasCovers) {
  const fixed = coverPalettes.filter(palette => palette.colors);
  return {
    layout: hasCovers ? 'collage' : 'gradient',
    palette: hasCovers ? 'auto' : fixed[hash(list?.title) % fixed.length].id,
    icon: hasCovers ? null : 'music',
    font: 'display',
    title: String(list?.title ?? '').slice(0, 40),
    subtitle: '',
  };
}

/**
 * A design with only known choices: anything unknown falls back to the default, and texts are kept short.
 * @param {any} design @param {{ title?: string }} list @param {boolean} hasCovers
 */
export function validDesign(design, list, hasCovers) {
  const base = defaultDesign(list, hasCovers);
  const value = design ?? {};
  return {
    layout: byId(coverLayouts, value.layout) ? value.layout : base.layout,
    palette: byId(coverPalettes, value.palette) ? value.palette : base.palette,
    icon: coverIcons.includes(value.icon) ? value.icon : base.icon,
    font: byId(coverFonts, value.font) ? value.font : base.font,
    title: typeof value.title === 'string' ? value.title.slice(0, 40) : base.title,
    subtitle: typeof value.subtitle === 'string' ? value.subtitle.slice(0, 40) : base.subtitle,
  };
}

/**
 * The colours a palette gives: its own, or for `auto` the two colours of the playlist's covers (`tone`) with the text
 * that reads on them.
 * @param {string} paletteId @param {{ accent: string, paper: string, ink: string } | null} tone
 */
export function paletteColors(paletteId, tone) {
  const palette = byId(coverPalettes, paletteId) ?? coverPalettes[1];
  if (palette.colors) return { colors: palette.colors, text: palette.text };
  if (!tone) return { colors: coverPalettes[1].colors, text: coverPalettes[1].text };
  return { colors: [tone.accent, tone.paper], text: tone.ink };
}
