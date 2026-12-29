import { brand, palettes, schemeFor } from '../theme/tokens.js';

/** The paper of a theme and the colour of the logo over it. */
function coloursOf(scheme) {
  return { paper: palettes[scheme].paper, mark: scheme === 'light' ? brand.teal : palettes[scheme].seaInk };
}

/**
 * The screen with the logo as the app opens, in the theme that was chosen: its name (`light`, `dark`, `amoled`, `silver` or, if it
 * follows the phone, `system-` and the one of the night), and its colours with the phone in light and in dark.
 * @param {string} preference @param {string} [nightTheme]
 */
export function openingLook(preference, nightTheme) {
  const [light, dark] = ['light', 'dark'].map(system => schemeFor(preference, system, nightTheme));
  return { name: light === dark ? light : `system-${dark}`, colours: { light: coloursOf(light), dark: coloursOf(dark) } };
}
