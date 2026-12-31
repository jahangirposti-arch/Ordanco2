import React, { use, useEffect, useMemo, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SearchField, bareMagnifier } from '../components/SearchField.js';
import { PlaybackDock } from '../playback/PlaybackDock.js';
import { glide } from '../components/glide.js';
import { GlassGroup, GlassSurface, GlassTarget, GlassTargetContext, seenThrough, useFolioTheme, useNativeGlass } from '../theme/appearance.js';
import { durations, spacing, springs } from '../theme/tokens.js';
import { Arriving } from './Arriving.js';
import { dockClosed, dockShape, dockSizes } from './dockShape.js';
import { LitTabs, Navigation, SearchCircle, TabCircle, barHeight, pillTabs, tabIcon } from './Navigation.js';
import { TabLens, useTabLens } from './TabLens.js';

// Pieces of glass closer than this melt into each other, as they do while the dock folds and never at rest.
const melting = dockSizes.gap - 2;
// How closed the pill is when the round button takes the place of its row: the same icon is by then in the same place.
const shut = .995;
// Under the field of Buscar and under the keyboard, where the mini player waits while something is being written.
const under = 160;

/** How a piece of the dock is pulled out of its size: `swell` and `push` in points, whatever its size, and `hold` under a finger. */
function pulled(width, height, swell, push, hold) {
  'worklet';
  // As much one way as the other, and without a corner where it turns.
  const more = (Math.sqrt(swell * swell + .0009) - .03) * 14;
  const scale = 1 + hold * .08;
  return [{ scaleX: (1 + (more + push * 18) / width) * scale }, { scaleY: (1 + more / height) * scale }];
}

/** The dock itself, for the glass that is over it: the lens of the open tab and the menus. There is never more than one. */
export const dockTarget = Object.freeze({ name: 'dock', stages: ['dock'] });

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: /** @type {'no-hide-descendants'} */ ('no-hide-descendants') };

/**
 * What a piece of the dock has behind its native glass, in the colours of the page. The system leaves a small piece all but
 * clear, and now and then draws none: the icon of Buscar would be alone over the page. It goes under the group of the glass,
 * never in it, where it could cover it.
 */
function Bed({ radius }) {
  const { color } = useFolioTheme();
  return <Animated.View style={[StyleSheet.absoluteFill, ui.bed, { borderRadius: radius, backgroundColor: color.glassBed, borderColor: color.glassEdge }, glide]} />;
}

/**
 * The dock of phones held upright: the same one in every page of the app, which is never put away and only changes shape
 * (dockShape). As the page scrolls down its two rows become one, as the tab bar of iOS 26 does: the pill closes into the
 * open tab, whose icon takes the others in, the mini player comes down beside it, smaller, and Buscar stays in its circle at the
 * end. The open tab, or scrolling up, brings it back. In Buscar the pill closes into the tab one comes from, which is the way
 * back, and the circle opens into the field, whose magnifier is the one it had; there it folds as well, and the circle gives the
 * field back. No icon is ever changed for another one: it is always the same that travels.
 *
 * `progress` runs from 0 (in full) to 1 (folded), `aim` is where it is heading and `fold` what the page asks for. The room it
 * takes does not change as it folds, so the page under it does not move. `bar` takes the place of the mini player while songs
 * are being chosen. `search` is what the field needs, `searching` whether it is open and `typing` whether the keyboard is.
 * `room` is the width there is, to start from before it is measured.
 */
export function FoldingDock({ audio, song, fold, aim, progress, hasPlayer, bar, tab, onSelectTab, search, searching, typing, onOpenPlayer, onOpenQueue, frame, cover, showTools, room }) {
  const { color, highContrast, reduceMotion } = useFolioTheme();
  const [width, setWidth] = useState(room);
  const [row, setRow] = useState(barHeight.full);
  // What can be touched and what is read aloud; the movement itself never waits for React.
  const [folded, setFolded] = useState(false);
  useAnimatedReaction(() => aim.get() === 1, (now, before) => {
    if (now !== before) scheduleOnRN(setFolded, now);
  });
  const open = useSharedValue(searching ? 1 : 0);
  const openSlack = useSharedValue(searching ? 1 : 0);
  useEffect(() => {
    open.set(reduceMotion ? Number(searching) : withSpring(Number(searching), springs.settle));
    openSlack.set(reduceMotion ? Number(searching) : withSpring(Number(searching), springs.give));
  }, [open, openSlack, reduceMotion, searching]);
  // Every piece has some give: something that goes to the same place a little later, and past it, pulls at it. What is left
  // between the two is how much it is pulled, and at rest it is nothing.
  const foldSlack = useDerivedValue(() => (reduceMotion ? aim.get() : withSpring(aim.get(), springs.give)));
  const wobble = useDerivedValue(() => foldSlack.get() - progress.get());
  const push = useDerivedValue(() => openSlack.get() - open.get());
  const holdStart = useSharedValue(0);
  const holdEnd = useSharedValue(0);
  const away = useDerivedValue(() => (reduceMotion ? Number(typing) : withTiming(Number(typing), { duration: durations.base })));

  const { back } = search;
  // On Buscar, and on a page opened from it, the pill closes into the tab one comes from.
  const index = Math.max(0, pillTabs.findIndex(item => item.id === (tab === 'search' ? back.id : tab)));
  const current = pillTabs[index];
  const wide = Math.max(row, width - row - dockSizes.gap);
  // The icon of that tab goes from its place to the middle of the circle while the pill closes over it.
  const pitch = (wide - spacing.xs * 2) / pillTabs.length;
  const center = spacing.xs + pitch * (index + .5);
  const direction = I18nManager.isRTL ? -1 : 1;
  const closed = useDerivedValue(() => dockClosed(progress.get(), open.get()));
  const swing = useDerivedValue(() => wobble.get() + push.get());
  const gather = useMemo(() => ({ home: index, pitch, closed, wobble: swing }), [closed, index, pitch, swing]);
  const lens = useTabLens(index, !pillTabs.some(item => item.id === tab));

  // React Native turns `left` round in right-to-left layouts.
  const player = useAnimatedStyle(() => {
    const pull = wobble.get();
    // It lands a little too low, flatter and wider, and settles; going up, the other way round.
    return { ...dockShape(width, row, progress.get(), open.get()).player,
      transform: [{ translateY: away.get() * under + pull * 12 }, { scaleX: 1 + pull * .06 }, { scaleY: 1 - pull * .24 }] };
  });
  const start = useAnimatedStyle(() => {
    const shape = dockShape(width, row, progress.get(), open.get()).start;
    return { ...shape, transform: pulled(shape.width, shape.height, wobble.get(), -push.get(), holdStart.get()) };
  });
  const end = useAnimatedStyle(() => {
    const shape = dockShape(width, row, progress.get(), open.get()).end;
    return { ...shape, transform: pulled(shape.width, shape.height, wobble.get(), push.get(), holdEnd.get()) };
  });
  const rounded = useDerivedValue(() => dockShape(width, row, progress.get(), 0).start.height / 2);
  const playerRounded = useDerivedValue(() => dockShape(width, row, progress.get(), 0).player.height / 2);
  const lift = useSharedValue(0);
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));
  const native = useNativeGlass();
  const page = use(GlassTargetContext);
  const underLens = useMemo(() => seenThrough(page, dockTarget), [page]);

  const tall = useDerivedValue(() => dockShape(width, row, progress.get(), 0).start.height);
  const drawing = useAnimatedStyle(() => ({ transform: [{ translateX: direction * (tall.get() / 2 - center) * closed.get() }, { translateY: (tall.get() - row) / 2 }] }));
  const closing = useAnimatedStyle(() => ({ opacity: closed.get() < shut ? 1 : 0 }));
  // The open tab's own is over the lens (LitTabs), folded or not.
  const unlit = useAnimatedStyle(() => ({ opacity: reduceMotion || searching ? 1 : 1 - Math.min(1, Math.max(0, lens.present.get())) }));
  const closedIn = useAnimatedStyle(() => ({ opacity: closed.get() < shut ? 0 : 1 }));
  // The magnifier of the circle is where the field has its own, a little smaller: it swings on its way from one to the other.
  const field = useDerivedValue(() => open.get() * (1 - dockClosed(progress.get(), 0)));
  const glass = useAnimatedStyle(() => ({ width: dockShape(width, row, progress.get(), 0).start.height }));
  const magnifier = useAnimatedStyle(() => ({
    transform: [{ rotate: `${field.get() * (1 - field.get()) * -96}deg` }, { scale: interpolate(field.get(), [0, 1], [1, bareMagnifier / tabIcon.full]) }],
  }));
  const words = useAnimatedStyle(() => ({
    opacity: interpolate(field.get(), [.35, .9], [0, 1], 'clamp'), transform: [{ translateX: direction * (1 - field.get()) * 22 }],
  }));

  const edge = highContrast && { borderWidth: 1, borderColor: color.faint };
  const isClosed = folded || searching;
  const fielded = searching && !folded;
  const unfold = () => fold.set(0);
  const playing = hasPlayer && !bar;
  const out = row + dockSizes.gap;
  return (
    <View pointerEvents="box-none" style={{ height: row + (bar || (playing && !typing) ? dockSizes.player + dockSizes.gap : 0) }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {native ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {playing ? <Animated.View key="player" style={[ui.piece, player]}>
          <Arriving out={out} style={ui.fill}><Animated.View style={[ui.fill, lifted]}><Bed radius={dockSizes.player / 2} /></Animated.View></Arriving>
        </Animated.View> : null}
        <Animated.View style={[ui.piece, ui.start, start]}><Bed radius={row / 2} /></Animated.View>
        <Animated.View style={[ui.piece, ui.end, end]}><Bed radius={row / 2} /></Animated.View>
      </View> : null}
      <GlassTarget target={dockTarget} through style={StyleSheet.absoluteFill}><GlassGroup style={StyleSheet.absoluteFill} spacing={melting}>
        {playing ? <Animated.View key="player" pointerEvents={typing ? 'none' : 'box-none'} {...(typing ? hidden : null)} style={[ui.piece, player]}>
          <Arriving out={out} style={ui.fill}>
            <PlaybackDock audio={audio} {...song} onOpenPlayer={onOpenPlayer} onOpenQueue={onOpenQueue} frame={frame} cover={cover} showTools={showTools} fold={progress} rounded={playerRounded} lift={lift} />
          </Arriving>
        </Animated.View> : null}
        {bar ? <Arriving key="bar" out={out} style={[ui.piece, ui.bar, { bottom: out }]}>{bar}</Arriving> : null}
        <Animated.View collapsable={false} accessibilityRole={isClosed ? undefined : 'tablist'} style={[ui.piece, ui.start, { borderRadius: row / 2 }, edge, start]}>
          <GlassSurface role="floating" radius={row / 2} rounded={rounded} style={ui.fill}>
            <Animated.View pointerEvents={isClosed ? 'none' : 'auto'} {...(isClosed ? hidden : null)} style={[ui.tabs, { width: wide }, drawing, closing]}
              onLayout={event => setRow(Math.round(event.nativeEvent.layout.height))}>
              <Navigation tab={tab} onSelect={onSelectTab} lens={lens} gather={gather} />
            </Animated.View>
            <Animated.View pointerEvents={isClosed ? 'auto' : 'none'} {...(isClosed ? null : hidden)} style={[StyleSheet.absoluteFill, closedIn]}>
              {/* The same one in both, always with its style: it is let go of after it has turned into the other, and what an animated style
                  left in a piece that goes on is never taken back. */}
              {searching ? <TabCircle symbol={back.symbol} label={`Volver a ${back.label}`} hold={holdStart} iconStyle={unlit} onPress={search.onBack} />
                : <TabCircle symbol={current.symbol} selected={tab !== 'search'} hold={holdStart} iconStyle={unlit} onPress={unfold}
                  label={tab === 'search' ? 'Mostrar todas las pestañas' : `${current.label}. Mostrar todas las pestañas`} />}
            </Animated.View>
          </GlassSurface>
        </Animated.View>
        <Animated.View collapsable={false} style={[ui.piece, ui.end, { borderRadius: row / 2 }, edge, end]}>
          <GlassSurface role="floating" radius={row / 2} rounded={rounded} style={ui.fill}>
            <Animated.View pointerEvents={fielded ? 'none' : 'auto'} {...(fielded ? hidden : null)} style={[ui.glass, glass]}>
              <SearchCircle selected={searching || tab === 'search'} hold={holdEnd} iconStyle={magnifier} onSelect={onSelectTab} onField={searching ? unfold : undefined} />
            </Animated.View>
            <Animated.View pointerEvents={fielded ? 'auto' : 'none'} {...(fielded ? null : hidden)} style={[ui.words, { width: wide, height: row }, words]}>
              <SearchField bare query={search.query} kind={search.kind} onChange={search.onQuery} onSubmit={search.onSubmit} />
            </Animated.View>
          </GlassSurface>
        </Animated.View>
      </GlassGroup></GlassTarget>
      {reduceMotion ? null : <Animated.View pointerEvents="none" {...hidden} style={[ui.piece, ui.start, start]}>
        <GlassTargetContext.Provider value={underLens}><TabLens lens={lens} home={index} pitch={pitch} height={tall} closed={closed} /></GlassTargetContext.Provider>
        <Animated.View style={[ui.tabs, { width: wide }, drawing]}><LitTabs tab={tab} lens={lens} gather={gather} /></Animated.View>
      </Animated.View>}
    </View>
  );
}

const ui = StyleSheet.create({
  fill: { flex: 1 },
  piece: { position: 'absolute' },
  bed: { borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  bar: { left: 0, right: 0, height: dockSizes.player, justifyContent: 'center' },
  start: { left: 0, bottom: 0 },
  end: { right: 0, bottom: 0 },
  tabs: { position: 'absolute', top: 0, left: 0 },
  glass: { position: 'absolute', top: 0, bottom: 0, start: 0 },
  words: { position: 'absolute', top: 0, start: 0 },
});
