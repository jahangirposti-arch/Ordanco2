const maxContentWidth = 1040;
// A window goes as far as its screen: there the page takes nearly all of it.
const maxDeskWidth = 1680;
// The library along the start of the window, whole from this width on, and what sounds along its end, where there is room for it.
// `folded` it only shows its covers, and it never leaves the page with less than `page`.
const deskSide = { narrow: 208, wide: 248, from: 1080, folded: 64, page: 460 };
// The page and what sounds are pieces on a table, this far from its edges and from each other.
export const deskMargin = 8;
// From this width on, the songs of a page are a table, with their album and how long they are in columns.
const table = 560;
/** @param {{ desk?: boolean, contentWidth: number }} layout */
export const isTable = ({ desk, contentWidth }) => Boolean(desk) && contentWidth >= table;
const deskPanel = { from: 1160, width: 320, wideFrom: 1680, wide: 372 };
// Its pages scroll with a bar of their own, which takes this off them (desktop/bridge/surface.js).
const deskScrollbar = 12;
// How tall the picture is there at the head of a page, which it shares with the title: of its window, of the width of the page, and at most.
const deskPicture = { ofWindow: .46, ofPage: .5, least: 240, most: 440 };
// On a phone on its side it ends where the dock starts.
const phonePicture = .8;
// The shelves there are of whole covers, of about this size, from one side of the page to the other. The gap is spacing.md.
const deskTile = 184;
export const shelfGap = 12;
// A window this much wider than tall, or more, has their picture lying at the end of the page; a taller one has it on top, as a phone.
const lyingFrom = .62;
/** How far a sideways shelf of a page goes out of its content: up to where the page itself ends. @param {{ desk: boolean, pageEdge: number, margin: number }} layout */
export const shelfEdge = ({ desk, pageEdge, margin }) => (desk ? pageEdge : margin);

/** How tall the picture of an album, a playlist or an artist is where it lies beside their title: in a window of a computer of that height, or on a phone on its side. @param {{ sheetWidth: number, desk: boolean }} layout @param {number} height */
export const sheetPicture = ({ sheetWidth, desk }, height) => Math.round(!desk ? Math.min(height * phonePicture, sheetWidth * deskPicture.ofPage) : Math.max(deskPicture.least, Math.min(deskPicture.most, height * deskPicture.ofWindow, sheetWidth * deskPicture.ofPage)));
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
// Now Playing in the window of a computer: the song in a column, what opens beside it, and the space between the two.
export const deskGap = 64;
// Where the cover fills that window, this much of its foot is for the title and the controls.
export const deskControls = 380;
const deskColumn = { narrowest: 300, widest: 480 };
const deskPane = 660;
// A window this wide has the queue in a third column.
const deskQueue = { from: 1400, width: 380 };
// What the window has over the song and under it.
const deskAir = 44;
// With a video in it, its controls beside the picture, which is worth it from a size on.
const deskVideo = { controls: 400, narrowest: 440 };
// Some titles carry a note under them ("en directo", "feat."). The space at the foot gives way to the rest of its line.
const titleNote = 12;
// The controls start over the foot of an edge-to-edge cover, by this much: the chips over what is left of it, and the title
// where it has already faded into the page.
const coverOverlap = { screen: 88, title: 110 };
export const modalOrientations = ['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right'];

/**
 * The tab bar and mini player float over the content on phones. Every glass tier is legible over
 * scrolling content (native glass, system blur, or a near-opaque tinted surface), so this no longer depends on the platform.
 * In the window of a computer the mini player is a capsule over the foot of the page (`bar`).
 * @param {{isIPhone: boolean, wide: boolean, shortLandscape: boolean, largeText: boolean, contentWidth: number, desk?: boolean}} layout
 * @param {{keyboardOpen: boolean, hasAccessory: boolean, height: number}} state
 */
export function getDockMetrics(layout, { keyboardOpen, hasAccessory, height }) {
  const regularPhone = !layout.wide && !layout.largeText;
  // UIKit covers the bottom of an iPhone with its own keyboard window. Keeping the dock
  // mounted below that window also handles cancelled or missing keyboard-hide notifications.
  const visible = layout.isIPhone || !keyboardOpen;
  const floating = regularPhone && visible && !layout.shortLandscape;
  const inline = regularPhone && layout.shortLandscape && hasAccessory && layout.contentWidth >= 520;
  const bar = Boolean(layout.desk) && layout.wide;
  // On its side too it floats, in the shape it has there: the page goes on under it, to the foot of the screen.
  const lying = regularPhone && visible && layout.shortLandscape;
  // On a tablet, with the tabs at the side, only the mini player floats at the foot; without it there is nothing, and the page has it all.
  const aside = layout.wide && !layout.desk && !layout.largeText && visible;
  return {
    visible,
    floating,
    inline,
    bar,
    over: floating || lying || aside || bar,
    compact: layout.shortLandscape,
    bottomInset: bar ? hasAccessory ? Math.max(height, 76) : 0 : keyboardOpen ? 0 : lying ? Math.max(height, 66) : floating ? Math.max(height, hasAccessory ? 132 : 66) : aside ? height : 0,
    // The mini player's own buttons besides play: where it sounds and the next song.
    showTools: layout.contentWidth >= 290 && !layout.largeText && !inline,
  };
}

/**
 * Whether the field of Buscar is at the foot of the screen, in the place of the tabs: on a phone held upright. On a
 * tablet, on its side or with large text it stays over the results, and the tabs where they are.
 * @param {{wide: boolean, shortLandscape: boolean, largeText: boolean}} layout
 */
export const searchesBelow = layout => !layout.wide && !layout.shortLandscape && !layout.largeText;

/**
 * Where the dock stands: from the foot of the screen and from its sides. On iOS 26 (`system`) it is as far from both as the
 * system's own bar.
 * @param {number} bottom @param {number} gutter @param {boolean} system
 */
export const dockStand = (bottom, gutter, system) => (system ? { foot: Math.max(8, bottom - 13), side: 21 } : { foot: bottom + 4, side: gutter - 4 });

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
 * @param {{width: number, height: number, fontScale?: number, isIPhone?: boolean, desk?: boolean, panel?: boolean, side?: number, folded?: boolean}} dimensions `desk` is the window of a computer, `panel` whether it is to show what sounds along its end, and `side` how wide the listener has left the library there (0 if it is as it comes), or `folded`
 * @param {{top?: number, right?: number, bottom?: number, left?: number}} [insets]
 * @param {number} [playerExtra] what the player's controls take besides the usual: its volume, or larger buttons
 */
export function getLayoutMetrics({ width, height, fontScale = 1, isIPhone = false, desk = false, panel = false, side = 0, folded = false }, { top = 0, right = 0, bottom = 0, left = 0 } = {}, playerExtra = 0) {
  const availableWidth = Math.max(0, width - left - right);
  const availableHeight = Math.max(0, height - top - bottom);
  const largeText = fontScale >= 1.4;
  // A landscape iPhone can be wider than a windowed iPad but still uses bottom tabs.
  const wide = !isIPhone && availableWidth >= 760;
  const shortLandscape = (isIPhone || availableHeight < 440) && availableWidth > availableHeight;
  const deskSideWidth = folded ? deskSide.folded : Math.min(side || (availableWidth >= deskSide.from ? deskSide.wide : deskSide.narrow), availableWidth - deskSide.page);
  const sideNavWidth = !wide ? 0 : desk ? deskSideWidth : Math.round(Math.min(256, 176 * fontScale, availableWidth * .31));
  const fitsPanel = desk && wide && !largeText && availableWidth >= deskPanel.from;
  const panelWidth = !panel || !fitsPanel ? 0 : availableWidth >= deskPanel.wideFrom ? deskPanel.wide : deskPanel.width;
  // What there is at the end of the page: the edge of the table and, with it, what sounds.
  const sheetEnd = !desk || !wide ? 0 : panelWidth ? panelWidth + deskMargin * 2 : deskMargin;
  const gutter = availableWidth < 380 ? 16 : availableWidth < 640 ? 20 : desk ? 28 : 32;
  // On its side, a phone has its camera or its buttons at one end. The page goes under them, up to the edges of the glass, and what there is in
  // it keeps clear of them by as much on both sides, so that it stays in the middle.
  const clear = desk ? 0 : wide ? right : Math.max(left, right);
  const margin = gutter + clear;
  const pageWidth = desk ? availableWidth - sideNavWidth - sheetEnd : width - (wide ? sideNavWidth + left : 0);
  const contentWidth = Math.max(0, Math.min(desk ? maxDeskWidth : maxContentWidth, pageWidth - margin * 2 - (desk ? deskScrollbar : 0)));

  // The page is at most so wide, its margins included, in the middle of the place it has: from what it shows to the edge of that place there may be
  // more than its margin.
  const scrollbar = desk ? deskScrollbar : 0;
  const sheetWidth = pageWidth;
  const frameWidth = contentWidth + margin * 2 + scrollbar;
  const pageEdge = margin + Math.max(0, Math.ceil((sheetWidth - scrollbar - frameWidth) / 2));

  const detailArtSize = Math.floor(Math.min(largeText ? 126 : 156, contentWidth * (largeText ? .66 : .34)));
  const shelfWidth = Math.max(0, contentWidth - 12);
  const shelfCount = Math.max(2, Math.round((contentWidth + shelfGap) / (deskTile + shelfGap)));
  const shelfArtSize = desk && !largeText ? Math.floor((contentWidth - shelfGap * (shelfCount - 1)) / shelfCount)
    : Math.floor(Math.min(largeText ? 136 : 176, shelfWidth / (largeText ? 2.3 : 2.65)));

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
  // The song in a column with something beside it, where the window is tall enough for its cover over its controls.
  const deskWidth = availableWidth - gutter * 2;
  const deskCover = availableHeight - playerHeader - regularPlayer.controls - playerExtra - deskAir;
  const deskPlayer = desk && !largeText && deskWidth >= deskColumn.narrowest * 2 + deskGap && deskCover >= smallestCover;
  // The video is as large as the controls and the height of the window let it.
  const deskVideoWidth = Math.floor(Math.min(deskWidth - playerColumnGap - deskVideo.controls, (availableHeight - playerHeader - deskAir) * 16 / 9));
  const deskQueueWidth = deskPlayer && deskWidth >= deskQueue.from ? deskQueue.width : 0;
  const deskSongWidth = Math.round(Math.min(deskColumn.widest, Math.max(deskColumn.narrowest, (deskWidth - deskGap) * (deskQueueWidth ? .3 : .42))));
  const playerArtSize = Math.floor(deskPlayer ? Math.min(deskSongWidth, deskCover) : Math.min(coverWidth, Math.max(minimumCoverHeight, coverHeight)));
  const playerPanelWidth = deskPlayer ? deskSongWidth : Math.min(maxPlayerPanelWidth, splitPlayer ? playerWidth - playerArtSize - playerColumnGap : playerWidth);
  const compactControls = playerPanelWidth < 320 || largeText;
  // On a phone held upright everything has a place of its own and nothing scrolls: the lyrics and the queue open inside.
  const stagedPlayer = !splitPlayer && !largeText && !shortLandscape && availableHeight >= aroundCover(tightPlayer, playerExtra) + smallestCover;

  return {
    // How wide the page is, from the library to what sounds; how wide its content may be, with its margins; what each margin is; and how far the content is from the edges of the page.
    sheetWidth, frameWidth, margin, pageEdge,
    desk, onTable: desk && wide, lying: desk ? wide || availableWidth > availableHeight * lyingFrom : shortLandscape && !wide && !largeText, windowWidth: availableWidth, fitsPanel, panelWidth, sheetEnd, shelfCount, deskPlayer, deskQueueWidth,
    deskVideoWidth: deskPlayer && deskVideoWidth >= deskVideo.narrowest ? deskVideoWidth : 0,
    deskPaneWidth: deskPlayer ? Math.min(deskPane, deskWidth - deskGap - deskSongWidth - (deskQueueWidth ? deskGap + deskQueueWidth : 0)) : 0,
    isIPhone, wide, shortLandscape, largeText, sideNavWidth, gutter, contentWidth, detailArtSize,
    shelfArtSize, splitPlayer, playerWidth, playerArtSize, playerPanelWidth, compactPlayer, compactFramedPlayer, compactControls, stagedPlayer,
  };
}

/**
 * Where each column of Now Playing starts in the window of a computer: the song, the lyrics and the queue, those that are open in the middle
 * of it. `centre` is that of the song.
 * @param {{ playerPanelWidth: number, deskPaneWidth: number, deskQueueWidth: number }} layout @param {number} width
 * @param {{ lyrics: boolean, queue: boolean }} open
 */
export function deskColumns({ playerPanelWidth: song, deskPaneWidth: side, deskQueueWidth: third }, width, { lyrics, queue }) {
  const queueWidth = lyrics && third > 0 ? third : side;
  const taken = song + (lyrics ? deskGap + side : 0) + (queue ? deskGap + queueWidth : 0);
  const start = Math.round((width - taken) / 2);
  const lyricsAt = start + song + deskGap;
  return { start, centre: start + song / 2, lyricsAt, queueAt: lyricsAt + (lyrics ? side + deskGap : 0), queueWidth };
}

/**
 * The layout of Now Playing with a video in it: the same, but in the window of a computer, where the picture takes what the
 * controls leave.
 * @param {ReturnType<typeof getLayoutMetrics>} layout
 */
export function videoLayout(layout) {
  const { deskVideoWidth: width } = layout;
  if (!width) return layout;
  return { ...layout, splitPlayer: true, playerArtSize: width, playerPanelWidth: deskVideo.controls, playerWidth: width + playerColumnGap + deskVideo.controls };
}
