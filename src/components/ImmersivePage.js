import React, { createContext, use, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChromeContext, useChromeScroll } from '../app/chrome.js';
import { splitTitle } from '../catalog/cleanTitle.js';
import { GlassGroup, useNativeGlass } from '../theme/appearance.js';
import { FolioTheme, PageThemeContext, useFolioTheme } from '../theme/context.js';
import { sheetPicture } from '../theme/layout.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, fonts, spacing, touch } from '../theme/tokens.js';
import { useLayout } from '../theme/useLayout.js';
import { AliveCover } from './AliveCover.js';
import { AlbumTitle } from './AlbumTitle.js';
import { ArtistAvatar } from './ArtistAvatar.js';
import { GlassButton } from './Controls.js';
import { CoverBefore, CoverCopy, OverCover } from './coverCopy.js';
import { FitText } from './FitText.js';
import { GlideGradient, glide } from './glide.js';
import { PressableScale } from './motion.js';
import { PictureShade } from './PictureShade.js';
import { PlaylistTitle } from './PlaylistTitle.js';
import { SystemBars } from './SystemBars.js';
import { PagePart, PageScrollView } from './pageScroll.js';
import { SlidingList } from './SlidingList.js';

/**
 * The page of an artist, an album or a playlist on phones: its picture fills the top of the screen and dissolves into
 * a page of its own colour, dark in every theme. In the window of a computer, and on a phone on its side, it is the same page, lying
 * down: the picture fills the end of its head, and dissolves towards the title too (`lying`). Tablets, large text on its side and opaque
 * surfaces (accessibility) get a plain header in the app's theme instead, drawn by each screen.
 */
export function isEdgeToEdge(layout, solidSurfaces) {
  return (!layout.wide || Boolean(layout.onTable)) && (!layout.shortLandscape || (Boolean(layout.lying) && !layout.desk)) && !solidSurfaces;
}

export function useEdgeToEdge(layout) {
  return isEdgeToEdge(layout, useFolioTheme().solidSurfaces);
}

/** Whether the page has its colour, so that its picture never shows over another one. */
const PictureReady = createContext(true);

/** Draws its children, and the dock over them, in the colours of a picture: the first of `urls` that loads, else `fallback` (#RRGGBB). */
export function PictureTheme({ enabled, urls, fallback, children }) {
  const { theme, ready } = usePictureTheme({ enabled, urls, fallback });
  const report = use(PageThemeContext);
  // Not before the picture has given its colour: the dock would pass through another one on the way. By day it does not wait:
  // the page is dark from the start, and a light dock would stand out over it.
  const known = enabled && (ready || theme.appScheme === 'light') ? theme : null;
  useEffect(() => { if (known) report?.(known); }, [known, report]);
  useEffect(() => (enabled ? () => report?.(null) : undefined), [enabled, report]);
  return (
    <PictureReady.Provider value={ready}>
      <FolioTheme.Provider value={theme}>{children}</FolioTheme.Provider>
    </PictureReady.Provider>
  );
}

/** Native glass lights itself; anywhere else a pane over the page's own colour needs a lift to be seen. */
export function usePane() {
  const { color } = useFolioTheme();
  return useNativeGlass() ? undefined : alpha(color.ink, .13);
}

/**
 * The title, the artist (with a small portrait when `artist` says who it is), what there is to know and the buttons of an album or a playlist, under its cover, or beside it on a computer.
 * That of an album is written in letters that go with what it is about (`album`, for AlbumTitle.js), and that of a playlist of the listener in its own (`playlist`, its
 * `list` and its `tracks`, for PlaylistTitle.js).
 */
export function CoverHeading({ title, album = undefined, playlist = undefined, subtitle, onSubtitle, artist, meta, children }) {
  const { color, styles } = useFolioTheme();
  const { lying, desk, sheetWidth, contentWidth } = useLayout();
  const { name, note } = splitTitle(title);
  const table = lying && desk;
  const plain = [ui.title, name.length > 20 && ui.longTitle, lying && ui.start, table && ui.tableTitle, table && (name.length > 20 || sheetWidth < tightSheet) && ui.longTableTitle];
  const drawn = { name, centered: !lying, large: table, width: lying ? sheetWidth * .5 : contentWidth, plain, lines: 3, shade: shadow };
  return (
    <>
      {album ? <AlbumTitle album={album} {...drawn} /> : playlist ? <PlaylistTitle {...playlist} {...drawn} />
        : <FitText accessibilityRole="header" accessibilityLabel={title} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={.6} maxFontSizeMultiplier={1.3}
          style={[plain, shadow, { color: color.ink }]}>{name}</FitText>}
      {note ? <Text style={[styles.muted, shadow, ui.note, lying && ui.start]} numberOfLines={2}>{note}</Text> : null}
      {subtitle ? onSubtitle ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={`Ver artista ${subtitle}`} onPress={onSubtitle} hitSlop={8} style={[ui.subtitle, lying && ui.start]}>
          {artist ? <ArtistAvatar artist={artist} size={24} /> : null}
          <Text style={[styles.featureArtist, shadow, ui.subtitleText, { color: color.accent }]} numberOfLines={1}>{subtitle}</Text>
          <Feather accessible={false} name="chevron-right" size={16} color={color.accent} />
        </PressableScale>
      ) : <Text style={[styles.featureArtist, shadow, ui.subtitle, lying && ui.start, { color: color.soft }]} numberOfLines={1}>{subtitle}</Text> : null}
      {meta ? <Text style={[styles.buttonText, shadow, ui.meta, lying && ui.start, { color: color.soft }]}>{meta}</Text> : null}
      {children}
    </>
  );
}

/** Covers what passes under the clock and the buttons: it comes in as the heading, `top` down the page, reaches them. There is none of it over a page that has not moved, however high its heading starts. */
function TopShade({ offset, headingTop, bottom, compact, end = 0 }) {
  const { color } = useFolioTheme();
  const shown = useAnimatedStyle(() => {
    const reach = headingTop.get() - bottom;
    return { opacity: compact ? 1 : reach > 0 ? interpolate(offset.get(), [Math.max(0, reach - 72), reach], [0, 1], Extrapolation.CLAMP) : 0 };
  });
  return (
    <Animated.View pointerEvents="none" style={[ui.edge, { top: 0, right: end, height: bottom + spacing.xl }, shown]}>
      <GlideGradient colors={[color.paper, color.paper, alpha(color.paper, 0)]} locations={[0, .7, 1]} />
    </Animated.View>
  );
}

/** The picture stays still behind the page, which slides up over it, and dims away as it is left behind. The cover the page came out of is under it, so that there is a picture before its own has come. With a `width` it is at the end of the page, and that part of it (`melt`) dissolves towards the start as well. It is darker at the top where there are buttons over it that are not the page's own (`shaded`). */
function Picture({ children, height, width, melt, fade, shaded, top, offset, headingTop, bottom }) {
  const { color } = useFolioTheme();
  const shown = use(PictureReady);
  const before = use(CoverBefore);
  // Pulled down past the top, the picture grows from its top edge to fill the gap instead of leaving one, as the finger goes.
  const stretch = useAnimatedStyle(() => {
    const pull = Math.max(0, -offset.get());
    return { transform: [{ scale: 1 + pull / Math.max(1, height) }] };
  });
  const dim = useAnimatedStyle(() => {
    const reach = headingTop.get() - bottom;
    return { opacity: reach > 0 ? interpolate(offset.get(), [reach * .4, reach], [0, 1], Extrapolation.CLAMP) : 0 };
  });
  return (
    <Animated.View {...landing(shown)} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[ui.picture, width ? { left: 'auto', width } : null, { height }, stretch]}>
      {/* At its side the picture starts a point later than what dissolves it: the half point that a screen rounds would leave a thread of it there. */}
      {before ? <View style={[ui.before, { width: before.place.width, transform: [{ scale: height / before.place.width }] }]}><CoverCopy.Provider value={true}>{before.cover}</CoverCopy.Provider></View> : null}
      {shown ? <OverCover.Provider value={Boolean(before)}>{width ? <View style={ui.inside}><View style={ui.back}>{children}</View></View> : children}</OverCover.Provider> : null}
      {/* The shade ends where the picture does: under the side that dissolves, or its own edge would be seen. */}
      {shaded ? <PictureShade top={top} /> : null}
      {width ? <GlideGradient colors={[color.paper, alpha(color.paper, .7), alpha(color.paper, 0)]} locations={[0, .4, 1]} start={across.start} end={across.end}
        style={[ui.beside, { width: Math.round(width * melt) }]} /> : null}
      <GlideGradient colors={[alpha(color.paper, 0), alpha(color.paper, .55), color.paper]} locations={[0, .55, 1]}
        style={[ui.edge, { bottom: 0, height: Math.round(height * fade) }]} />
      {/* A veil rather than a fading picture: Android fades each layer of a cover on its own, and the lower ones show through. */}
      <Animated.View {...veil} style={[StyleSheet.absoluteFill, dim]}><Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.paper }, glide]} /></Animated.View>
    </Animated.View>
  );
}

/** The page's name, small in the top bar, once its large title has gone under it. */
function BarTitle({ title, offset, headingTop, bottom }) {
  const { color } = useFolioTheme();
  const shown = useAnimatedStyle(() => {
    const reach = headingTop.get() - bottom;
    const progress = reach > 0 ? interpolate(offset.get(), [reach - 4, reach + 36], [0, 1], Extrapolation.CLAMP) : 0;
    return { opacity: progress, transform: [{ translateY: (1 - progress) * 6 }] };
  });
  return (
    <Animated.Text accessibilityElementsHidden importantForAccessibility="no" numberOfLines={1} pointerEvents="none" maxFontSizeMultiplier={1.3}
      style={[ui.barTitle, { color: color.ink }, shown]}>{title}</Animated.Text>
  );
}

/**
 * The foot of the page as it goes up over the picture, on a computer: the rows end where the bar that scrolls them starts, and beside
 * them the picture would still be seen.
 */
function Foot({ offset, height }) {
  const { color } = useFolioTheme();
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -offset.get() }] }));
  return (
    <Animated.View pointerEvents="none" style={[ui.edge, { top: height - ledge, height: height + ledge }, slide]}>
      <GlideGradient colors={[alpha(color.paper, 0), color.paper, color.paper]} locations={[0, ledge / (height + ledge), 1]} />
    </Animated.View>
  );
}

/**
 * The way back, the page's name once its large title has gone under, and the page's buttons. The name never goes behind
 * the buttons: it is in the middle of the screen when it fits there, else in the middle of what they leave. `actions`
 * may be a function of whether the name shows, for buttons that make room for it. On a computer the way back is over the page
 * (DeskStrip): without `onBack` the name is where the title was, at the start.
 */
function TopBar({ title, actions, onBack, backLabel, style, offset, headingTop, bottom }) {
  const [named, setNamed] = useState(false);
  const [actionsWidth, setActionsWidth] = useState(0);
  useAnimatedReaction(() => {
    const reach = headingTop.get() - bottom;
    return reach > 0 && offset.get() > reach;
  }, (under, before) => {
    if (under !== (before ?? false)) scheduleOnRN(setNamed, under);
  });
  const uneven = actionsWidth - touch.min;
  return (
    <View pointerEvents="box-none" style={[ui.topBar, style]}>
      {onBack ? <GlassButton icon="chevron-left" iconSize={24} label={backLabel} onPress={onBack} /> : null}
      <View pointerEvents="none" style={ui.barMiddle}>
        {onBack ? <View style={[ui.barSpace, { flexBasis: Math.max(0, uneven) }]} /> : null}
        {title ? <BarTitle title={title} offset={offset} headingTop={headingTop} bottom={bottom} /> : null}
        <View style={[ui.barSpace, { flexBasis: Math.max(0, -uneven) }]} />
      </View>
      <View onLayout={event => setActionsWidth(event.nativeEvent.layout.width)}>
        {typeof actions === 'function' ? actions(Boolean(title) && named) : actions}
      </View>
    </View>
  );
}

/**
 * `heading` goes over the foot of `picture`, `actions` beside the way back, and `children` below. A long collection
 * passes `list` (the props of a virtualized list), whose rows follow the children. `headingStart` holds the heading to
 * that height, clear of a picture with words of its own, however long it is. `compact` puts the picture and the heading
 * away, so that the children are at the top: a search, with the keyboard over the rest. In the window of a computer (`layout`) the
 * picture is `pictureWidth` wide, at the end of the page, with the heading beside it, and `melt` is the part of it that dissolves there.
 * One of a single colour (`plain`), over which light type is read already, is not darkened at the top: it would leave a stripe of it.
 * @param {{ picture: React.ReactNode, pictureHeight: number, pictureWidth?: number, melt?: number, layout?: any, headingHeight?: number, headingStart?: number, fade?: number, plain?: boolean, compact?: boolean, heading: React.ReactNode,
 *   actions?: React.ReactNode | ((named: boolean) => React.ReactNode), title?: string, onBack: () => void, backLabel?: string, frame: { paddingHorizontal: number }, bottomInset: number,
 *   list?: any, children?: React.ReactNode }} props
 */
export function ImmersivePage({ picture, pictureHeight, pictureWidth, melt = .6, layout, headingHeight: given, headingStart, fade = .42, plain = false, compact = false, heading, actions, onBack,
  backLabel = 'Volver', frame, bottomInset, list, title, children }) {
  const headingHeight = given ?? pictureHeight + spacing.sm;
  const { color, styles } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const { onTable = false, lying = false, desk = false } = layout ?? {};
  // There the page starts under the bar of the window.
  const top = onTable ? spacing.sm : insets.top;
  const rows = useRef(null);
  const chromeProps = useChromeScroll(rows);
  const active = Boolean(use(ChromeContext));
  const offset = useSharedValue(0);
  const headingTop = useSharedValue(0);
  const virtualized = Boolean(list);
  // Changing scrollers (a playlist being put in order) starts again at the top.
  useEffect(() => { offset.set(0); }, [offset, virtualized]);
  // At once, and again when the keyboard is up: Android scrolls to where the field was.
  useEffect(() => {
    if (!compact) return undefined;
    const toTop = () => rows.current?.scrollToOffset?.({ offset: 0, animated: false });
    const frame = requestAnimationFrame(toTop);
    const keyboard = Keyboard.addListener('keyboardDidShow', toTop);
    return () => {
      cancelAnimationFrame(frame);
      keyboard.remove();
    };
  }, [compact]);
  const bottom = top + spacing.xs + touch.min;
  // In a window wider than a page can be read, what there is in it stays in the middle.
  const edge = frame.paddingHorizontal + (lying ? Math.max(0, Math.round((layout.sheetWidth - (frame.maxWidth ?? layout.sheetWidth)) / 2)) : 0);
  const side = { paddingHorizontal: edge };
  // It glides if the colour of the picture comes when the page is already in sight.
  const paper = [{ backgroundColor: color.paper }, glide];
  const scrollProps = {
    ...chromeProps, keyboardShouldPersistTaps: 'handled', keyboardDismissMode: 'on-drag', scrollEventThrottle: 16, scrollIndicatorInsets: { bottom: bottomInset },
    onScroll: event => {
      offset.set(event.nativeEvent.contentOffset.y);
      chromeProps.onScroll?.(event);
    },
  };
  // Over the foot of the picture. Its shade slides with the page, which the solid body below continues.
  const head = compact ? <Animated.View style={[{ height: bottom + spacing.md }, paper]} /> : lying ? (
    <View style={[ui.head, ui.tableHead, side, { minHeight: pictureHeight, paddingTop: bottom + spacing.md }]}>
      <View style={[ui.heading, { maxWidth: Math.round(layout.sheetWidth - edge - pictureWidth * (1 - melt * .6)) }]} onLayout={event => headingTop.set(event.nativeEvent.layout.y)}>{heading}</View>
    </View>
  ) : headingStart ? (
    <View style={{ paddingTop: headingStart }}>
      <GlideGradient colors={[alpha(color.paper, 0), alpha(color.paper, .7), color.paper]} locations={[0, .6, 1]}
        style={[ui.edge, { top: headingStart - ledge, height: ledge }]} />
      <Animated.View style={[ui.heading, ui.underCover, side, paper]} onLayout={event => headingTop.set(event.nativeEvent.layout.y)}>{heading}</Animated.View>
    </View>
  ) : (
    <View style={[ui.head, side, { minHeight: headingHeight, paddingTop: top + touch.min + spacing.xxl }]}>
      <GlideGradient colors={[alpha(color.paper, 0), alpha(color.paper, 0), alpha(color.paper, .5), color.paper]} locations={[0, .5, .74, 1]} />
      <View style={ui.heading} onLayout={event => headingTop.set(event.nativeEvent.layout.y)}>{heading}</View>
    </View>
  );
  const shared = { offset, headingTop, bottom };
  return (
    <Animated.View {...(lying ? picturePage : null)} style={[styles.grow, paper]}>
      {active ? <SystemBars light /> : null}
      {compact ? null : <Picture height={pictureHeight} width={lying ? pictureWidth : undefined} melt={melt} fade={fade} shaded={!onTable && !plain} top={top} {...shared}>{picture}</Picture>}
      {lying && !compact ? <Foot offset={offset} height={pictureHeight} /> : null}
      {list ? (
        <SlidingList {...scrollProps} maintainVisibleContentPosition={held} data={list.data} view={list.view} keyExtractor={list.keyExtractor}
          renderItem={list.renderItem} rowStyle={[side, paper]}
          ListHeaderComponent={<>{head}<Animated.View style={[ui.body, side, paper]}>{children}</Animated.View></>}
          ListEmptyComponent={list.empty ? <Animated.View style={[side, paper]}>{list.empty}</Animated.View> : null}
          footer={list.footer} footerStyle={[side, paper, { paddingBottom: 32 + bottomInset }]} />
      ) : (
        <PageScrollView {...scrollProps} style={styles.grow} contentContainerStyle={ui.scroll}>
          {head}
          <PagePart style={[ui.body, ui.grow, side, paper, { paddingBottom: 32 + bottomInset }]}>{children}</PagePart>
        </PageScrollView>
      )}
      <TopShade {...shared} compact={compact} end={desk ? scrollBar : 0} />
      <TopBar {...shared} title={compact ? undefined : title} actions={actions} onBack={desk && !compact ? undefined : onBack} backLabel={backLabel}
        style={{ top: top + spacing.xs, left: desk ? edge : edge - spacing.xs, right: desk ? edge + scrollBar : edge - spacing.xs }} />
    </Animated.View>
  );
}

/**
 * The page of an album or a playlist: `cover` draws its square cover at the size it is given. Covers often carry words,
 * so the title never goes over one: it starts where the cover has dissolved. In the window of a computer the cover is whole at the end
 * of the page, and `alive`: the song, or the songs, it is of (AliveCover).
 */
export function CoverPage({ cover, alive = undefined, ...props }) {
  const { layout } = props;
  const { width, height } = useWindowDimensions();
  if (layout?.lying) {
    const size = sheetPicture(layout, height);
    return <ImmersivePage {...props} pictureWidth={size} pictureHeight={size} melt={.36} fade={.3}
      picture={alive ? <AliveCover {...alive} size={size} radius={0}>{cover(size)}</AliveCover> : cover(size)} />;
  }
  return <ImmersivePage {...props} picture={cover(width)} pictureHeight={Math.round(width)} headingStart={Math.round(width - spacing.lg)} fade={.3} />;
}

/** The buttons of a page, in glass, at the end of its top bar. */
export function TopActions({ children }) {
  return <GlassGroup spacing={spacing.sm} style={ui.topActions}>{children}</GlassGroup>;
}

// Rows may come and go under a search: the list does not follow them.
const held = { disabled: true };
// On a page narrower than this the title beside its picture is a smaller one.
const tightSheet = 640;
// How far above the heading of a cover page its shade begins.
const ledge = 72;
// The bar that scrolls a page of a computer is inside of it (desktop/bridge/surface.js).
const scrollBar = spacing.md;
const across = { start: { x: 0, y: 0 }, end: { x: 1, y: 0 } };
// How the picture knows that the page is over it, and when it can no longer be seen (desktop/bridge/livingCover.js).
const picturePage = { dataSet: { picturePage: '' } };
const veil = Platform.OS === 'web' ? { dataSet: { veil: '' } } : null;
// Where the cover that opens the page goes to, and whether its own is drawn there (desktop/bridge/coverFlight.js).
const landing = shown => (Platform.OS === 'web' ? { dataSet: { landing: shown ? 'shown' : '' } } : null);

/** Keeps type legible over a picture. */
export const shadow = { textShadowColor: 'rgba(0, 0, 0, .35)', textShadowRadius: 18, textShadowOffset: { width: 0, height: 1 } };

const ui = StyleSheet.create({
  picture: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', transformOrigin: 'top' },
  edge: { position: 'absolute', left: 0, right: 0 },
  scroll: { flexGrow: 1 },
  grow: { flexGrow: 1 },
  head: { justifyContent: 'flex-end', paddingBottom: spacing.sm },
  tableHead: { paddingBottom: spacing.xl },
  beside: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  before: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  inside: { position: 'absolute', left: 1, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
  back: { position: 'absolute', left: -1, right: 0, top: 0, bottom: 0 },
  heading: { gap: spacing.md },
  underCover: { paddingBottom: spacing.sm },
  // A hair over the heading's foot, so no seam shows between the two.
  body: { marginTop: -1, paddingTop: spacing.sm },
  topBar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  barMiddle: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  // Only the space at its sides gives way: a name that shrank by a hair would lose its last letters.
  barSpace: { flexGrow: 1, flexShrink: 1 },
  barTitle: { flexShrink: 0, maxWidth: '100%', fontSize: 17, lineHeight: 22, fontWeight: '700' },
  topActions: { flexDirection: 'row', gap: spacing.sm },
  title: { fontFamily: fonts.display, fontSize: 42, lineHeight: 50, letterSpacing: -.6, textAlign: 'center' },
  longTitle: { fontSize: 34, lineHeight: 41 },
  tableTitle: { fontSize: 60, lineHeight: 66, letterSpacing: -1.2, textAlign: 'left' },
  longTableTitle: { fontSize: 44, lineHeight: 50, letterSpacing: -.8 },
  start: { textAlign: 'left', alignSelf: 'flex-start' },
  note: { textAlign: 'center', marginTop: -spacing.sm },
  subtitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, alignSelf: 'center', maxWidth: '100%', marginTop: -spacing.xs },
  subtitleText: { flexShrink: 1, fontWeight: '600' },
  meta: { textAlign: 'center', marginTop: -spacing.xs },
});
