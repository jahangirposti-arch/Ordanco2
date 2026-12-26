/**
 * The choices of "Diseñar portada": how a playlist cover is laid out, its colours, an icon and a type face. Plain data,
 * so the designer and its tests share it; the cover itself is drawn by CoverDesigner and saved as an image.
 */

/**
 * How the cover is laid out. `songs` are made from the covers of the playlist and need one, `photo` shows a single one of them,
 * which can be chosen, `forms` is a drawing that can be drawn again another way (`variant`), and `icon` has a place for the icon.
 * @type {ReadonlyArray<{ id: string, label: string, songs?: boolean, photo?: boolean, forms?: boolean, icon?: boolean }>}
 */
export const coverLayouts = Object.freeze([
  { id: 'collage', label: 'Carátulas', songs: true, icon: true },
  { id: 'photo', label: 'Foto', songs: true, photo: true, icon: true },
  { id: 'reflection', label: 'Reflejo', songs: true, photo: true },
  { id: 'arch', label: 'Arco', songs: true, photo: true },
  { id: 'aura', label: 'Aura', forms: true, icon: true },
  { id: 'poster', label: 'Póster', icon: true },
  { id: 'vinyl', label: 'Vinilo', photo: true },
  { id: 'wave', label: 'Onda', forms: true },
  { id: 'arcs', label: 'Arcos', forms: true },
  { id: 'shapes', label: 'Formas', forms: true },
  { id: 'dots', label: 'Puntos', forms: true },
  { id: 'picture', label: 'Ilustración', forms: true },
  { id: 'gradient', label: 'Degradado', icon: true },
  { id: 'icon', label: 'Icono', icon: true },
  { id: 'blocks', label: 'Bloques', icon: true },
]);

/** How many ways there are to draw a cover whose drawing can change. */
export const coverVariants = 1000;

/**
 * Colour pairs: the one that draws and the one it is drawn on, which is also where the words stand, with the text that
 * reads on it. `auto` takes the colours of the playlist's own covers.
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
  { id: 'electric', label: 'Eléctrico', colors: ['#FF3D8B', '#2A1BD8'], text: '#FFFFFF' },
  { id: 'neon', label: 'Neón', colors: ['#B6FF3C', '#101418'], text: '#FFFFFF' },
  { id: 'aurora', label: 'Aurora', colors: ['#34D399', '#1E1B4B'], text: '#FFFFFF' },
  { id: 'cobalt', label: 'Cobalto', colors: ['#FFD60A', '#0B3BA8'], text: '#FFFFFF' },
  { id: 'clay', label: 'Arcilla', colors: ['#E07A5F', '#3D405B'], text: '#FFFFFF' },
  { id: 'graphite', label: 'Grafito', colors: ['#F5F5F4', '#18181B'], text: '#FFFFFF' },
  { id: 'lime', label: 'Lima', colors: ['#65A30D', '#D9F99D'], text: '#1A2E05' },
  { id: 'sand', label: 'Arena', colors: ['#FEF3C7', '#FB923C'], text: '#431407' },
  { id: 'mint', label: 'Menta', colors: ['#14B8A6', '#D1FAE5'], text: '#064E3B' },
  { id: 'peach', label: 'Melocotón', colors: ['#FF7A90', '#FFE5D9'], text: '#4A1525' },
  { id: 'ice', label: 'Hielo', colors: ['#F0F9FF', '#93C5FD'], text: '#0C1E3E' },
  { id: 'paper', label: 'Papel', colors: ['#57534E', '#F5F5F4'], text: '#1C1917' },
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

/**
 * Type faces of the title (drawn by coverFaces.js). `letter` is how wide one of its letters is and `line` how tall a line of it
 * has to be, as shares of its size. Those of `apple` come with the iPhone, and Android has nothing of the kind.
 * @type {ReadonlyArray<{ id: string, label: string, letter: number, line?: number, apple?: boolean }>}
 */
export const coverFonts = Object.freeze([
  { id: 'display', label: 'Titular', letter: .47 },
  { id: 'italic', label: 'Itálica', letter: .45 },
  { id: 'bold', label: 'Negrita', letter: .6 },
  { id: 'rounded', label: 'Redonda', letter: .64, apple: true },
  { id: 'condensed', label: 'Estrecha', letter: .52 },
  { id: 'wide', label: 'Abierta', letter: .92 },
  { id: 'thin', label: 'Fina', letter: .55 },
  { id: 'modern', label: 'Moderna', letter: .63, apple: true },
  { id: 'poster', label: 'Cartel', letter: .56, apple: true },
  { id: 'impact', label: 'Impacto', letter: .55, apple: true },
  { id: 'industrial', label: 'Industrial', letter: .5, apple: true },
  { id: 'ultra', label: 'Ultra', letter: .82, apple: true },
  { id: 'editorial', label: 'Editorial', letter: .62 },
  { id: 'magazine', label: 'Revista', letter: .58, apple: true },
  { id: 'engraved', label: 'Grabada', letter: .74 },
  { id: 'typewriter', label: 'Máquina', letter: .66 },
  { id: 'mono', label: 'Mono', letter: .68 },
  { id: 'script', label: 'Caligrafía', letter: .54, line: 1.3 },
  { id: 'marker', label: 'Rotulador', letter: .56, line: 1.2 },
  { id: 'hand', label: 'A mano', letter: .56, line: 1.4, apple: true },
  { id: 'chalk', label: 'Tiza', letter: .7, line: 1.3, apple: true },
]);

/** The type faces that a phone has. @param {string} os */
export const fontsOf = os => coverFonts.filter(font => os !== 'android' || !font.apple);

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
    variant: hash(list?.title) % coverVariants,
    photo: null,
  };
}

/**
 * A design with only known choices: anything unknown falls back to the default, and texts are kept short. `photo` is the ID of
 * the song whose cover it shows; the first one's, while it has none.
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
    variant: Number.isInteger(value.variant) && value.variant >= 0 && value.variant < coverVariants ? value.variant : base.variant,
    photo: typeof value.photo === 'string' ? value.photo : null,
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
