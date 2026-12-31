import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { LinearTransition, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { DeskBar, deskBar } from '../playback/DeskBar.js';
import { PlaybackDock } from '../playback/PlaybackDock.js';
import { EdgeMist, GlassGroup, NATIVE_GLASS, useFolioTheme } from '../theme/appearance.js';
import { deskMargin, dockStand } from '../theme/layout.js';
import { curves, durations, spacing, springs } from '../theme/tokens.js';
import { Arriving } from './Arriving.js';
import { NoticeHost } from './DockNotice.js';
import { dockSizes } from './dockShape.js';
import { FoldingDock } from './FoldingDock.js';
import { TabBar, barHeight } from './Navigation.js';

const reflow = LinearTransition.duration(durations.emphasis).easing(curves.easeOut);

// The dock of a phone on its side and of a tablet is no wider than this.
const widest = 664;

/**
 * The tabs, the mini player and the field of Buscar, on every phone and in every page. Held upright it is one dock that
 * changes shape (FoldingDock) and floats over the page, with nothing behind but the page itself; on its side it floats too, in
 * one row where nothing folds; with large text and on a tablet it has a place of its own under the page. In the window of a
 * computer it is the mini player alone (DeskBar), a capsule in the middle of the page and no wider than it needs, and `desk` is
 * what only that one shows.
 *
 * `bar` takes the place of the mini player, while songs are being chosen. `fold` is whether the page asks for the dock folded:
 * not while something is written or chosen, nor when a screen reader needs every tab in its place. `song` is what the mini
 * player knows of the current song: whether it is saved, and how to save it. `search` is what the field of Buscar needs, and
 * `searching` whether it is open: the dock then goes up with the keyboard, which leaves no room for the mini player.
 */
export function BottomDock({ audio, song, dock, layout, fold, notice, bar, search, searching = false, keyboardOpen = false, onHeight, onOpenPlayer, onOpenQueue, frame, cover, tab, onSelectTab, desk, firstAppearance = false }) {
  const { styles, reduceMotion, screenReaderEnabled } = useFolioTheme();
  // Full screen: the dock keeps clear of the home indicator and Android's navigation bar itself.
  const { bottom } = useSafeAreaInsets();
  const typing = searching && keyboardOpen;
  const hasPlayer = Boolean(audio.track || audio.session.upNext.length);
  const floating = dock.floating || searching;
  // Over the page, which goes on under it.
  const over = dock.over || searching;
  const transition = reduceMotion ? undefined : reflow;
  const entranceY = useSharedValue(floating && firstAppearance && !reduceMotion ? spacing.lg : 0);
  useEffect(() => {
    entranceY.set(reduceMotion ? 0 : withSpring(0, springs.sheet));
  }, [entranceY, reduceMotion]);
  const stand = dockStand(bottom, layout.gutter, NATIVE_GLASS && floating);
  const { foot, side } = dock.bar ? { foot: spacing.md + deskMargin, side: spacing.md } : stand;
  // Over the keyboard there is no home indicator to keep clear of.
  const lowered = typing ? foot - spacing.sm : 0;
  // An animation is a value of its own: a style that added a number to it would give the phone neither.
  const loweredY = useDerivedValue(() => (reduceMotion ? lowered : withTiming(lowered, { duration: durations.base })));
  const placed = useAnimatedStyle(() => ({ transform: [{ translateY: entranceY.get() + loweredY.get() }] }));
  const folds = floating && !bar && !typing && !screenReaderEnabled && Boolean(audio.track || !hasPlayer);
  const aim = useDerivedValue(() => (folds ? fold.get() : 0));
  // The dock follows a scroll and can turn round half way, at the speed it had. What gives a little at the end is its pieces
  // (FoldingDock), never where they are going.
  const progress = useDerivedValue(() => (reduceMotion ? aim.get() : withSpring(aim.get(), springs.settle)));
  const rowsHeight = useSharedValue(0);
  // What is said over the dock comes down with it.
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: floating ? progress.get() * Math.max(0, rowsHeight.get() - dockSizes.folded) : 0 }] }));
  // The mini player has a row of its own over the tabs, and what is seen between the two goes out of focus as well: the mist
  // reaches the top of both, and comes down with the dock.
  const second = bar || (hasPlayer && !typing) ? dockSizes.gap + dockSizes.player : 0;
  const settling = useAnimatedStyle(() => ({ transform: [{ translateY: progress.get() * second }] }));
  const room = dock.bar ? Math.min(deskBar.width + side * 2, layout.windowWidth - layout.sideNavWidth - layout.sheetEnd) : layout.contentWidth + (layout.gutter - side) * 2;
  return (
    // Only Buscar goes up with the keyboard. The rest of the time this does nothing, but stays: the dock is then the same one
    // on the way to Buscar and back.
    <KeyboardAvoidingView enabled={searching} behavior="padding" pointerEvents="box-none" style={[over && ui.over, dock.bar && { left: layout.sideNavWidth, right: layout.sheetEnd }]}>
    {/* What passes under the dock goes out of sight before the edge of the screen, and no line of text is left between the two. */}
    {Platform.OS === 'android' && floating && over ? <Animated.View pointerEvents="none" style={[ui.foot, { height: foot + barHeight.full + second }, settling]}>
      <EdgeMist foot strength={second ? .9 : .7} />
    </Animated.View> : null}
    <View testID="bottom-dock" collapsable={false} pointerEvents="box-none" style={styles.dockLayer}>
      <Animated.View pointerEvents="box-none" onLayout={event => onHeight(event.nativeEvent.layout.height)}
        style={[styles.dock, { paddingHorizontal: side, paddingBottom: foot }, { maxWidth: dock.bar ? room : Math.min(widest, room + side * 2) }, placed]}>
        <Animated.View pointerEvents="box-none" style={follow}><NoticeHost notice={notice} /></Animated.View>
        {floating ? <View pointerEvents="box-none" onLayout={event => rowsHeight.set(event.nativeEvent.layout.height)}>
          <FoldingDock audio={audio} song={song} fold={fold} aim={aim} progress={progress} hasPlayer={hasPlayer} bar={bar} tab={tab} onSelectTab={onSelectTab}
            search={search} searching={searching} typing={typing} onOpenPlayer={onOpenPlayer} onOpenQueue={onOpenQueue} frame={frame} cover={cover} showTools={dock.showTools} room={room} />
        </View> : <GlassGroup style={dock.inline ? styles.dockInline : ui.stack} spacing={dockSizes.gap}>
          {bar ? <Arriving key="bar" style={dock.inline && styles.grow}>{bar}</Arriving> : hasPlayer ? <Arriving key="player" style={dock.inline && styles.grow}>
            {dock.bar ? <DeskBar audio={audio} {...song} {...desk} width={room - side * 2} onOpenPlayer={onOpenPlayer} onOpenQueue={onOpenQueue} frame={frame} cover={cover} />
              : <PlaybackDock audio={audio} {...song} onOpenPlayer={onOpenPlayer} onOpenQueue={onOpenQueue} frame={frame} cover={cover}
                showTools={dock.showTools} compact={dock.compact} largeText={layout.largeText} />}
          </Arriving> : null}
          {layout.wide ? null : <Animated.View key="tabs" layout={transition}>
            <TabBar tab={tab} onSelect={onSelectTab} compact={dock.compact} largeText={layout.largeText}
              style={dock.inline && { width: Math.min(330, layout.contentWidth * .52) }} />
          </Animated.View>}
        </GlassGroup>}
      </Animated.View>
    </View>
    </KeyboardAvoidingView>
  );
}

const ui = StyleSheet.create({
  stack: { gap: dockSizes.gap },
  over: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', zIndex: 2 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
