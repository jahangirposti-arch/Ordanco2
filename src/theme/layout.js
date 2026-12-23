const maxContentWidth = 1040;
const maxPlayerWidth = 960;
const maxPlayerPanelWidth = 440;
const playerColumnGap = 24;
// Now Playing, in points at the standard text size: its header; its controls, from the chips over the title to the tools; and
// the spaces around them (styles.js). A short screen tightens those spaces before it makes the cover smaller.
export const playerHeader = 52;
const regularPlayer = { top: 8, gap: 20, controls: 332, bottom: 8 };
const tightPlayer = { top: 4, gap: 10, controls: 282, bottom: 6 };
// With the lyrics or the queue open, the cover waits small at the top beside the title: `top` is where it starts under the
// status bar, and `gap` the space before the text or the songs.
export const paneHeader = { top: 22, cover: 56, radius: 10, gap: 12 };
// The smallest cover worth seeing over the controls. Where not even that fits, the page scrolls instead.
const smallestCover = 140;
// Some titles carry a note under them ("en directo", "feat."). The space at the foot gives way to the rest of its line.
const titleNote = 12;
// The controls start over the foot of an edge-to-edge cover, by this much: the chips over what is left of it, and the title
// where it has already faded into the page.
const coverOverlap = { screen: 88, title: 110 };
export const modalOrientations = ['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right'];

/**
 * The tab bar and mini player float over the content on phones. Every glass tier is legible over
 * scrolling content (native glass, system blur, or a near-opaque tinted surface), so this no longer depends on the platform.
 * @param {{isIPhone: boolean, wide: boolean, shortLandscape: boolean, largeText: boolean, contentWidth: number}} layout
 * @param {{keyboardOpen: boolean, hasAccessory: boolean, height: number}} state
 */
export function getDockMetrics(layout, { keyboardOpen, hasAccessory, height }) {
  const regularPhone = !layout.wide && !layout.largeText;
  // UIKit covers the bottom of an iPhone with its own keyboard window. Keeping the dock
  // mounted below that window also handles cancelled or missing keyboard-hide notifications.
  const visible = layout.isIPhone || !keyboardOpen;
  const floating = regularPhone && visible && !layout.shortLandscape;
  const inline = regularPhone && layout.shortLandscape && hasAccessory && layout.contentWidth >= 520;
  return {
    visible,
    floating,
    inline,
    compact: layout.shortLandscape,
    bottomInset: floating && !keyboardOpen ? Math.max(height, hasAccessory ? 132 : 66) : 0,
    // The mini player's own buttons besides play: where it sounds and the favourite.
    showTools: layout.contentWidth >= 290 && !layout.largeText && !inline,
  };
}

/** The spaces of Now Playing around its cover and its controls. @param {boolean} compact */
export const playerSpaces = compact => (compact ? tightPlayer : regularPlayer);

/** What Now Playing takes up besides its cover. @param {typeof regularPlayer} player @param {number} extra */
const aroundCover = ({ top, gap, controls, bottom }, extra) => playerHeader + top + gap + controls + extra + bottom;

/**
 * The height of the edge-to-edge cover: taller than square, so that it reaches behind the title, and never more than two
 * thirds of the screen. On a short screen it follows the controls up, so that its faded foot is always behind the title.
 * @param {number} width
 * @param {number} height
 * @param {number} [bottom] the inset under the controls
 */
export function immersiveCoverHeight(width, height, bottom = 0) {
  const room = height - bottom - tightPlayer.bottom - tightPlayer.controls + coverOverlap.screen;
  return Math.round(Math.min(width * 1.42, height * .66, Math.max(height * .4, room)));
}

/**
 * The open space above the controls that shows that cover, under the header. The controls rest at the foot of the page;
 * when they do not fit (large text) they start where the cover fades, never over its bright part.
 * @param {number} coverHeight
 * @param {number} top the inset over the header
 * @param {boolean} compact
 */
export function immersiveStageHeight(coverHeight, top, compact) {
  const player = playerSpaces(compact);
  return Math.max(96, coverHeight - coverOverlap.title - top - playerHeader - player.top - player.gap);
}

/**
 * @param {{width: number, height: number, fontScale?: number, isIPhone?: boolean}} dimensions
 * @param {{top?: number, right?: number, bottom?: number, left?: number}} [insets]
 * @param {number} [playerExtra] what the player's controls take besides the usual: its volume, or larger buttons
 */
export function getLayoutMetrics({ width, height, fontScale = 1, isIPhone = false }, { top = 0, right = 0, bottom = 0, left = 0 } = {}, playerExtra = 0) {
  const availableWidth = Math.max(0, width - left - right);
  const availableHeight = Math.max(0, height - top - bottom);
  const largeText = fontScale >= 1.4;
  // A landscape iPhone can be wider than a windowed iPad but still uses bottom tabs.
  const wide = !isIPhone && availableWidth >= 760;
  const shortLandscape = (isIPhone || availableHeight < 440) && availableWidth > availableHeight;
  const sideNavWidth = wide ? Math.round(Math.min(256, 176 * fontScale, availableWidth * .31)) : 0;
  const gutter = availableWidth < 380 ? 16 : availableWidth < 640 ? 20 : 32;
  const contentWidth = Math.max(0, Math.min(maxContentWidth, availableWidth - sideNavWidth - gutter * 2));

  const detailArtSize = Math.floor(Math.min(largeText ? 126 : 156, contentWidth * (largeText ? .66 : .34)));
  const shelfWidth = Math.max(0, contentWidth - 12);
  const shelfArtSize = Math.floor(Math.min(largeText ? 136 : 176, shelfWidth / (largeText ? 2.3 : 2.65)));

  const playerWidth = Math.max(0, Math.min(maxPlayerWidth, availableWidth - gutter * 2));
  const splitPlayer = !largeText && (availableHeight < 600 ? playerWidth >= 470 : playerWidth >= 700);
  const compactPlayer = largeText || availableHeight < (splitPlayer ? 620 : 720);
  const coverWidth = splitPlayer ? Math.min(384, (playerWidth - playerColumnGap) * .46)
    : Math.min(maxPlayerPanelWidth, playerWidth);
  // A framed cover is as wide as the controls under it, and most phones need the tighter spaces for both to fit.
  const compactFramedPlayer = compactPlayer || (!splitPlayer && availableHeight < coverWidth + aroundCover(regularPlayer, playerExtra));
  const coverHeight = splitPlayer ? availableHeight - 80
    : largeText ? Math.min(240, availableHeight * .24)
      : availableHeight - (compactFramedPlayer ? aroundCover(tightPlayer, playerExtra) + titleNote : aroundCover(regularPlayer, playerExtra));
  // On the smallest phones the cover stops shrinking and the page scrolls a little instead.
  const minimumCoverHeight = Math.min(largeText ? 96 : smallestCover, availableHeight * .32);
  const playerArtSize = Math.floor(Math.min(coverWidth, Math.max(minimumCoverHeight, coverHeight)));
  const playerPanelWidth = Math.min(maxPlayerPanelWidth, splitPlayer ? playerWidth - playerArtSize - playerColumnGap : playerWidth);
  const compactControls = playerPanelWidth < 320 || largeText;
  // On a phone held upright everything has a place of its own and nothing scrolls: the lyrics and the queue open inside.
  const stagedPlayer = !splitPlayer && !largeText && !shortLandscape && availableHeight >= aroundCover(tightPlayer, playerExtra) + smallestCover;

  return {
    isIPhone, wide, shortLandscape, largeText, sideNavWidth, gutter, contentWidth, detailArtSize,
    shelfArtSize, splitPlayer, playerWidth, playerArtSize, playerPanelWidth, compactPlayer, compactFramedPlayer, compactControls, stagedPlayer,
  };
}
