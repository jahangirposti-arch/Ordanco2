import { StyleSheet } from 'react-native';
import { corner, fonts, palettes, spacing, touch, type } from './tokens.js';

export { corner, spacing, type };

/** Fixed colours for content set over artwork, where the theme cannot guarantee contrast. */
export const heroColor = {
  background: '#061B1B', text: '#F6F2EB', detail: '#D6DCD8',
  // The primary control over art: a cream disc or pill with a near-black glyph, as on the identity's covers.
  button: '#F6F2EB', buttonText: '#061B1B', accent: palettes.dark.accent,
  // Secondary controls and labels that sit on the hero: a lift of its own paper, never the app's glass.
  scrim: '#F3EEE61F', scrimEdge: '#F3EEE633',
  gradient: ['#061B1B', '#061B1BCF', '#061B1B20'],
  strongGradient: ['#061B1B', '#061B1BEE'],
  // Veils over a blurred cover behind a card's text, light then strong.
  veil: ['#061B1B40', '#061B1BD0'],
  veilStrong: ['#061B1B60', '#061B1BD6'],
};

function createStyles(color) { return StyleSheet.create({
  shell: { flex: 1, backgroundColor: color.paper },
  workspace: { flex: 1 },
  workspaceWide: { flexDirection: 'row' },
  mainPane: { flex: 1, minWidth: 0 },
  tabLayer: { ...StyleSheet.absoluteFill },

  // Sidebar (tablet)
  sidebar: { paddingTop: spacing.xl, paddingHorizontal: spacing.md, backgroundColor: color.paper,
    borderEndWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  sidebarTabs: { marginTop: spacing.xl, gap: spacing.xxs },
  sidebarTab: { minHeight: 46, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: corner.md,
    borderCurve: 'continuous', flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  sidebarTabSelected: { backgroundColor: color.ink + '14' },
  sidebarLabel: { ...type.callout, color: color.soft, flex: 1, textAlign: 'left' },
  sidebarActions: { marginTop: spacing.xl, alignSelf: 'flex-start', flexDirection: 'row', gap: spacing.xs },

  // Header
  masthead: { width: '100%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    minHeight: 52, gap: spacing.sm },
  mastheadActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  brandMark: { width: 30, height: 30 },
  wordmarkImage: { width: 110, height: 21 },
  wordmark: { color: color.ink, fontFamily: fonts.display, fontSize: 22, fontWeight: 'normal', letterSpacing: -0.6, flexShrink: 1 },
  screenTitle: { ...type.headline, color: color.ink, textAlign: 'center' },
  kickerTitle: { ...type.kicker, fontSize: 12, lineHeight: 16, letterSpacing: 1.8, color: color.ink },

  // Layout
  content: { width: '100%', alignSelf: 'center', paddingTop: spacing.sm },
  dialogContent: { maxWidth: 720 },
  heading: { ...type.display, color: color.ink, marginBottom: spacing.md, flexShrink: 1 },
  title: { ...type.title1, color: color.ink, flexShrink: 1 },
  intro: { ...type.callout, fontWeight: '400', color: color.soft, marginVertical: spacing.sm },
  overline: { ...type.overline, color: color.soft },
  kicker: { ...type.kicker, color: color.faint },
  greeting: { ...type.display, color: color.ink, marginTop: spacing.xs },
  // The one word of a serif title set in italic ("Buenas *tardes*").
  italic: { fontFamily: fonts.displayItalic },

  // Hero cards over artwork
  hero: { minHeight: 196, alignItems: 'flex-start', justifyContent: 'flex-end', padding: spacing.xl, borderRadius: corner.xxl,
    borderCurve: 'continuous', overflow: 'hidden', backgroundColor: heroColor.background },
  heroCompact: { padding: spacing.lg },
  heroWide: { minHeight: 240, padding: spacing.xxl },
  heroCopy: { width: '64%', gap: spacing.xs },
  heroCopyExpanded: { width: '100%' },
  heroTitle: { ...type.title1, color: heroColor.text },
  heroDetail: { ...type.subhead, color: heroColor.detail },
  heroButton: { marginTop: spacing.md, backgroundColor: heroColor.button },
  heroButtonText: { ...type.callout, color: heroColor.buttonText, fontWeight: '700' },
  featureArtist: { ...type.body, color: color.soft },

  // Shelves
  releaseShelf: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  releaseTitle: { ...type.subhead, fontWeight: '600', color: color.ink, marginTop: spacing.sm },
  coverPlay: {
    position: 'absolute', bottom: spacing.sm, right: spacing.sm, width: 34, height: 34, borderRadius: 17,
    backgroundColor: heroColor.button, alignItems: 'center', justifyContent: 'center',
  },
  collectionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, rowGap: spacing.lg },
  coverFallback: { borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, backgroundColor: color.dark },
  artworkCollage: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: corner.lg, borderCurve: 'continuous', overflow: 'hidden' },

  // Buttons
  actionButton: {
    minHeight: touch.min, flexDirection: 'row', gap: spacing.sm, alignItems: 'center', alignSelf: 'flex-start',
    maxWidth: '100%', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: corner.round, backgroundColor: color.wash,
  },
  // The primary pill is solid ink: cream at night, teal by day, like the two colours of the logo.
  primaryAction: { backgroundColor: color.ink },
  primaryActionText: { ...type.callout, fontWeight: '700', color: color.paper },
  buttonText: { ...type.subhead, fontWeight: '600', color: color.ink },
  flexText: { flexShrink: 1 },
  textButton: { minHeight: touch.min, justifyContent: 'center', paddingHorizontal: spacing.xs },
  textButtonLabel: { ...type.subhead, fontWeight: '600', color: color.ink },
  kickerAction: { ...type.kicker, color: color.soft },
  // The play disc: solid ink inside a thin groove that marks it as the one control that plays.
  playButton: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: color.ink },
  playGroove: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: color.ink + '3D' },
  roundButton: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: color.wash },

  // Sections
  section: { ...type.title2, color: color.ink, marginTop: spacing.xxl, marginBottom: spacing.md },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sectionAtTop: { marginTop: 0 },
  sectionHeader: { marginTop: spacing.xxl - spacing.sm, marginBottom: spacing.xs, minHeight: touch.min },
  sectionLabel: { marginTop: 0, marginBottom: 0 },
  sectionCaption: { ...type.footnote, color: color.soft, marginTop: -spacing.md, marginBottom: spacing.md },
  stacked: { gap: spacing.md },
  inlineActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  spaceAbove: { marginTop: spacing.md },

  // Rows
  trackRow: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingVertical: spacing.xs },
  activeTrackRow: {},
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginStart: 64 },
  loadingCover: { width: 48, height: 48, borderRadius: 6, backgroundColor: color.wash },
  loadingCopy: { flex: 1, marginLeft: spacing.md, gap: spacing.sm },
  loadingTitle: { width: '46%', height: 12, borderRadius: 4, backgroundColor: color.wash },
  loadingArtist: { width: '28%', height: 9, borderRadius: 4, backgroundColor: color.wash },
  trackTap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  trackTitle: { ...type.headline, fontWeight: '500', color: color.ink },
  // The current song uses the brand accent, bold type and the stylus icon.
  activeTrackTitle: { color: color.accent, fontWeight: '700' },
  muted: { ...type.footnote, color: color.soft, marginTop: 2 },
  faint: { ...type.caption, color: color.faint },
  art: { borderRadius: corner.sm, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  coverImage: StyleSheet.absoluteFill,
  avatar: { backgroundColor: color.dark, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontFamily: fonts.displayItalic, fontWeight: 'normal', color: color.ink },
  creatorRow: { gap: spacing.md, paddingEnd: spacing.xs },
  creatorHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm, marginBottom: spacing.xs },
  detailPanel: { backgroundColor: color.wash, padding: spacing.lg, borderRadius: corner.lg },
  creatorHeaderStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  creatorHeaderCopy: { flex: 1 },
  creatorHeaderCopyStacked: { flex: 0, width: '100%' },
  backAction: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center', alignSelf: 'flex-start', minHeight: touch.min, marginStart: -spacing.xs, zIndex: 2 },
  disc: { alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: StyleSheet.hairlineWidth, position: 'absolute', opacity: .65 },
  spindle: { position: 'absolute' },
  grow: { flex: 1, minWidth: 0 },
  accent: { color: color.accent },
  iconButton: { flexShrink: 0, width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  iconCircle: { borderRadius: touch.min / 2, backgroundColor: color.wash },
  pressed: { opacity: .62 },
  disabled: { opacity: .38 },

  // Search
  search: { minHeight: 48, backgroundColor: color.wash, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', flexDirection: 'row',
    gap: spacing.sm, paddingStart: spacing.md, paddingEnd: spacing.xxs, borderRadius: corner.md, borderCurve: 'continuous' },
  searchFocused: { borderColor: color.ink },
  searchHeader: { gap: spacing.md, paddingBottom: spacing.sm },
  searchHeading: { marginBottom: 0 },
  searchKinds: { borderCurve: 'continuous', overflow: 'hidden', backgroundColor: color.wash },
  searchKindRow: { flexDirection: 'row', flexGrow: 1, padding: 3, gap: 2 },
  // Spelled out instead of `flex: 1`: with that shorthand Yoga takes any 'auto' basis for 0, and long labels would not get their width.
  searchKind: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, minHeight: touch.min, paddingHorizontal: spacing.xs, paddingVertical: spacing.xs,
    borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  searchKindSelected: { backgroundColor: color.elevated },
  searchKindPane: { position: 'absolute', top: 3, bottom: 3, left: 0, borderCurve: 'continuous', backgroundColor: color.elevated },
  searchKindText: { textAlign: 'center' },
  input: { ...type.body, flex: 1, minWidth: 0, minHeight: touch.min, color: color.ink, paddingVertical: spacing.sm },
  filters: { gap: spacing.sm },
  filterWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  searchSource: { flexDirection: 'row', gap: spacing.xs, minHeight: 36, maxWidth: '100%', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, borderRadius: corner.round, backgroundColor: 'transparent',
    borderWidth: 1, borderColor: color.lineStrong },
  // The chosen chip is a solid cream pill (teal by day); the others are outlined, as in the identity.
  activeSearchSource: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { ...type.subhead, fontWeight: '600', color: color.ink, flexShrink: 1 },
  chipTextSelected: { color: color.paper },

  // Menus and sheets
  menuAction: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    backgroundColor: color.wash, marginBottom: spacing.xs, borderRadius: corner.md, borderCurve: 'continuous' },
  menuGroup: { borderRadius: corner.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: color.wash },
  menuRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  menuDivider: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginStart: spacing.lg + 20 + spacing.md },
  optionTrack: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  actionText: { ...type.callout, color: color.ink, fontWeight: '600' },
  emptyState: { alignItems: 'flex-start', padding: spacing.xl, gap: spacing.sm, backgroundColor: color.wash, borderRadius: corner.xl, borderCurve: 'continuous' },

  // Mini player
  mini: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', width: '100%', minHeight: 60, paddingVertical: spacing.xs,
    paddingStart: spacing.md, paddingEnd: spacing.xs, overflow: 'hidden' },
  miniCompact: { minHeight: 50, paddingVertical: 2 },
  miniPlay: {},
  miniTitle: { ...type.headline, fontWeight: '700', color: color.ink },
  miniArtist: { ...type.subhead, lineHeight: 18, fontWeight: '400', color: color.soft },

  // Tab bar
  nav: { flexDirection: 'row', width: '100%', padding: spacing.xs },
  navStacked: { flexWrap: 'wrap' },
  tab: { flex: 1, minHeight: 50, minWidth: 0, paddingHorizontal: spacing.xxs, paddingVertical: spacing.xs,
    alignItems: 'center', justifyContent: 'center', gap: spacing.xxs, borderRadius: corner.xl, borderCurve: 'continuous' },
  tabCompact: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tabStacked: { flexBasis: '50%', flexGrow: 0 },
  activeTab: { backgroundColor: color.ink + '14' },
  tabSelectionTrack: { position: 'absolute', top: spacing.xs, bottom: spacing.xs, start: spacing.xs, end: spacing.xs },
  tabSelectionPill: { flex: 1, alignSelf: 'flex-start', borderRadius: corner.xl, borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  tabLabel: { ...type.caption, fontWeight: '600', maxWidth: '100%', color: color.ink, textAlign: 'center' },
  tabLabelSelected: { color: color.accent, fontWeight: '700' },

  // Now playing. The sums that make its cover and controls fit (layout.js) count on these spaces.
  playerMasthead: { maxWidth: 1024 },
  playerBody: { flex: 1 },
  playerContent: { width: '100%', maxWidth: 760, alignSelf: 'center', alignItems: 'stretch', paddingTop: spacing.md, paddingBottom: spacing.xxl },
  playerStage: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.xl },
  playerStageCompact: { paddingTop: spacing.xs, paddingBottom: spacing.sm },
  playerArtwork: { alignItems: 'center' },
  playerDeck: { width: '100%', alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  playerDeckSplit: { flexDirection: 'row' },
  playerDeckCompact: { gap: spacing.md },
  playerPanelCompact: { gap: spacing.sm },
  playerTrack: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  playerTrackCopy: { flex: 1, minWidth: 0, gap: 2 },
  playerTransport: { gap: spacing.sm },
  playerActionGroup: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: spacing.xxs, paddingHorizontal: spacing.xs },
  sourceLabel: { ...type.caption, color: color.soft, flexShrink: 1 },
  queueRowCompact: { flexDirection: 'column', alignItems: 'stretch' },
  queueActions: { flexDirection: 'row', alignSelf: 'flex-end' },
  playerTitle: { ...type.title1, fontSize: 36, lineHeight: 40, color: color.ink, includeFontPadding: false },
  playerTitleCompact: { fontSize: 28, lineHeight: 32 },
  playerArtist: { ...type.body, color: color.soft, includeFontPadding: false },
  artistAction: { minHeight: touch.min, flexDirection: 'row', gap: spacing.xxs, alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%' },
  artistName: { color: color.soft, flexShrink: 1 },
  // Keep both ends of the timeline clear of the system back-swipe area.
  seekRail: { justifyContent: 'center' },
  seekTrack: { position: 'absolute', left: 0, right: 0, borderRadius: corner.round, overflow: 'hidden', backgroundColor: color.ink + '2E' },
  seekFill: { position: 'absolute', left: 0, height: '100%', borderRadius: corner.round, backgroundColor: color.ink },
  progress: { height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: color.ink + '2E' },
  progressFill: { height: '100%', backgroundColor: color.ink },
  seekClocks: { minHeight: 22, justifyContent: 'center' },
  seekPreview: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: corner.round, backgroundColor: color.ink, justifyContent: 'center' },
  seekPreviewText: { textAlign: 'center', fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '700', color: color.paper,
    padding: 0, includeFontPadding: false },
  times: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  creditLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  notice: { ...type.footnote, color: color.accent, paddingVertical: spacing.xs },

  // Dock
  dockLayer: { zIndex: 2 },
  dock: { alignSelf: 'center', width: '100%', maxWidth: 664, paddingBottom: spacing.xs, gap: spacing.xs },
  dockStack: { gap: spacing.sm },
  dockInline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  floatingDock: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  dockFade: { position: 'absolute', top: -spacing.xl, bottom: 0, left: 0, right: 0 },
  dockNotice: { alignSelf: 'center', borderRadius: corner.round, backgroundColor: color.elevated, borderWidth: StyleSheet.hairlineWidth, borderColor: color.lineStrong,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  dockNoticeText: { ...type.footnote, fontWeight: '600', color: color.ink, textAlign: 'center' },

  // Stats and sheets
  stat: { flexGrow: 1, flexBasis: 90, gap: spacing.xxs },
  statValue: { ...type.title3, color: color.ink, fontVariant: ['tabular-nums'] },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: color.scrim },
  // Sheets float inset from the screen edges, as in iOS 26.
  sheet: { width: 'auto', maxWidth: 720, alignSelf: 'stretch', marginHorizontal: spacing.sm, marginBottom: spacing.sm },
  sheetHandle: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: color.lineStrong, marginTop: spacing.sm },
}); }

const themedStyles = Object.fromEntries(Object.entries(palettes).map(([name, colors]) => [name, createStyles(colors)]));

export { themedStyles, createStyles as stylesFor };
