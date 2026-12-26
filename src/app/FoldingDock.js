import React, { useEffect, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SearchField } from '../components/SearchField.js';
import { PlaybackDock } from '../playback/PlaybackDock.js';
import { glide } from '../components/glide.js';
import { GlassGroup, GlassSurface, useFolioTheme, useNativeGlass } from '../theme/appearance.js';
import { durations, spacing } from '../theme/tokens.js';
import { Arriving } from './Arriving.js';
import { dockShape, dockSizes } from './dockShape.js';
import { Navigation, SearchCircle, TabCircle, barHeight, pillTabs } from './Navigation.js';

const opening = { duration: 420, dampingRatio: 1 };
// Pieces of glass closer than this melt into each other, as they do while the dock folds and never at rest.
const melting = dockSizes.gap - 2;
// Under the field of Buscar and under the keyboard, where the mini player waits while something is being written.
const under = 160;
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
 * open tab, the mini player comes down beside it, smaller, and Buscar stays in its circle at the end. The open tab, or
 * scrolling up, brings it back. In Buscar the pill closes into the tab one comes from, which is the way back, and the circle
 * opens into the field; there it folds as well, and the circle gives the field back.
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
  useEffect(() => { open.set(reduceMotion ? Number(searching) : withSpring(Number(searching), opening)); }, [open, reduceMotion, searching]);
  const away = useDerivedValue(() => (reduceMotion ? Number(typing) : withTiming(Number(typing), { duration: durations.base })));

  const { back } = search;
  // On Buscar, and on a page opened from it, the pill closes into the tab one comes from.
  const index = Math.max(0, pillTabs.findIndex(item => item.id === (tab === 'search' ? back.id : tab)));
  const current = pillTabs[index];
  const wide = Math.max(row, width - row - dockSizes.gap);
  // That tab stays in sight while the pill closes over it.
  const center = spacing.xs + (wide - spacing.xs * 2) / pillTabs.length * (index + .5);
  const slide = (I18nManager.isRTL ? 1 : -1) * (center - dockSizes.folded / 2);

  // React Native turns `left` round in right-to-left layouts.
  const player = useAnimatedStyle(() => ({ ...dockShape(width, row, progress.get(), open.get()).player, transform: [{ translateY: away.get() * under }] }));
  const start = useAnimatedStyle(() => dockShape(width, row, progress.get(), open.get()).start);
  const end = useAnimatedStyle(() => dockShape(width, row, progress.get(), open.get()).end);
  const rounded = useDerivedValue(() => dockShape(width, row, progress.get(), 0).start.height / 2);
  const playerRounded = useDerivedValue(() => dockShape(width, row, progress.get(), 0).player.height / 2);
  const lift = useSharedValue(0);
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));
  const native = useNativeGlass();

  const closing = useAnimatedStyle(() => {
    const closed = Math.max(progress.get(), open.get());
    return {
      opacity: interpolate(closed, [0, .5], [1, 0], 'clamp'),
      transform: [{ translateX: slide * closed }, { translateY: (dockSizes.folded - row) / 2 * progress.get() }],
    };
  });
  const closedIn = useAnimatedStyle(() => ({ opacity: interpolate(Math.max(progress.get(), open.get()), [.4, .9], [0, 1], 'clamp') }));
  // The magnifier of the circle is where the field has its own: one becomes the other.
  const glass = useAnimatedStyle(() => {
    const size = dockShape(width, row, progress.get(), 0).start.height;
    return { width: size, opacity: interpolate(open.get() * (1 - progress.get()), [.3, .8], [1, 0], 'clamp') };
  });
  const words = useAnimatedStyle(() => ({ opacity: interpolate(open.get() * (1 - progress.get()), [.35, .9], [0, 1], 'clamp') }));

  const edge = highContrast && { borderWidth: 1, borderColor: color.faint };
  const closed = folded || searching;
  const fielded = searching && !folded;
  const unfold = () => fold.set(0);
  const playing = hasPlayer && !bar;
  return (
    <View pointerEvents="box-none" style={{ height: row + (bar || (playing && !typing) ? dockSizes.player + dockSizes.gap : 0) }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {native ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {playing ? <Animated.View key="player" style={[ui.piece, player]}>
          <Arriving style={ui.fill}><Animated.View style={[ui.fill, lifted]}><Bed radius={dockSizes.player / 2} /></Animated.View></Arriving>
        </Animated.View> : null}
        <Animated.View style={[ui.piece, ui.start, start]}><Bed radius={row / 2} /></Animated.View>
        <Animated.View style={[ui.piece, ui.end, end]}><Bed radius={row / 2} /></Animated.View>
      </View> : null}
      <GlassGroup style={StyleSheet.absoluteFill} spacing={melting}>
        {playing ? <Animated.View key="player" pointerEvents={typing ? 'none' : 'box-none'} {...(typing ? hidden : null)} style={[ui.piece, player]}>
          <Arriving style={ui.fill}>
            <PlaybackDock audio={audio} {...song} onOpenPlayer={onOpenPlayer} onOpenQueue={onOpenQueue} frame={frame} cover={cover} showTools={showTools} fold={progress} rounded={playerRounded} lift={lift} />
          </Arriving>
        </Animated.View> : null}
        {bar ? <Arriving key="bar" style={[ui.piece, ui.bar, { bottom: row + dockSizes.gap }]}>{bar}</Arriving> : null}
        <Animated.View collapsable={false} accessibilityRole={closed ? undefined : 'tablist'} style={[ui.piece, ui.start, { borderRadius: row / 2 }, edge, start]}>
          <GlassSurface role="floating" radius={row / 2} rounded={rounded} style={ui.fill}>
            <Animated.View pointerEvents={closed ? 'none' : 'auto'} {...(closed ? hidden : null)} style={[ui.tabs, { width: wide }, closing]}
              onLayout={event => setRow(Math.round(event.nativeEvent.layout.height))}>
              <Navigation tab={tab} onSelect={onSelectTab} />
            </Animated.View>
            <Animated.View pointerEvents={closed ? 'auto' : 'none'} {...(closed ? null : hidden)} style={[StyleSheet.absoluteFill, closedIn]}>
              {searching ? <TabCircle symbol={back.symbol} label={`Volver a ${back.label}`} onPress={search.onBack} />
                : <TabCircle symbol={current.symbol} selected={tab !== 'search'} onPress={unfold}
                  label={tab === 'search' ? 'Mostrar todas las pestañas' : `${current.label}. Mostrar todas las pestañas`} />}
            </Animated.View>
          </GlassSurface>
        </Animated.View>
        <Animated.View collapsable={false} style={[ui.piece, ui.end, { borderRadius: row / 2 }, edge, end]}>
          <GlassSurface role="floating" radius={row / 2} rounded={rounded} style={ui.fill}>
            <Animated.View pointerEvents={fielded ? 'none' : 'auto'} {...(fielded ? hidden : null)} style={[ui.glass, glass]}>
              {searching ? <TabCircle symbol="search" selected label="Mostrar el buscador" onPress={unfold} />
                : <SearchCircle selected={tab === 'search'} onSelect={onSelectTab} />}
            </Animated.View>
            <Animated.View pointerEvents={fielded ? 'auto' : 'none'} {...(fielded ? null : hidden)} style={[ui.words, { width: wide, height: row }, words]}>
              <SearchField bare query={search.query} kind={search.kind} onChange={search.onQuery} onSubmit={search.onSubmit} />
            </Animated.View>
          </GlassSurface>
        </Animated.View>
      </GlassGroup>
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
