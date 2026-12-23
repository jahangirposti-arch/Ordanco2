import React, { useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Keyframe, interpolate, useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { PlaybackDock } from '../playback/PlaybackDock.js';
import { GlideIcon } from '../components/glide.js';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';
import { curves, durations, spacing } from '../theme/tokens.js';
import { Navigation, tabs } from './Navigation.js';

const gap = spacing.sm;
const playerHeight = 60;
export const foldedHeight = 50;

const playerEnter = new Keyframe({
  0: { transform: [{ translateY: spacing.md }] },
  100: { transform: [{ translateY: 0 }], easing: curves.easeOut },
}).duration(durations.base);

/** A tab on its own, as a round button of glass. */
function TabCircle({ symbol, label, selected, onPress }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [StyleSheet.absoluteFill, ui.center, pressed && styles.pressed]}>
      <GlideIcon name={selected ? symbol : `${symbol}-outline`} size={22} color={selected ? color.accent : color.ink} />
    </Pressable>
  );
}

/**
 * The dock of Android phones. As the page scrolls down its two rows become one, as the tab bar of iOS 26 does: the bar
 * closes into the open tab, the mini player comes down beside it, and Search keeps a button of its own at the end. The
 * open tab, or scrolling up, brings it back. `progress` runs from 0 (in full) to 1 (folded) and `fold` is where it is
 * heading. The room it takes never changes, so the page under it does not move.
 */
export function FoldingDock({ audio, song, fold, progress, hasPlayer, tab, onSelectTab, onOpenPlayer, onOpenQueue, frame, cover, showTools }) {
  const { color, highContrast, reduceMotion } = useFolioTheme();
  const [width, setWidth] = useState(0);
  const [tabsHeight, setTabsHeight] = useState(58);
  // What can be touched and what is read aloud; the movement itself never waits for React.
  const [folded, setFolded] = useState(false);
  useAnimatedReaction(() => fold.get() === 1, (now, before) => {
    if (now !== before) scheduleOnRN(setFolded, now);
  });
  const index = Math.max(0, tabs.findIndex(item => item.id === tab));
  const current = tabs[index];
  const search = tabs.find(item => item.id === 'search');
  const searching = current === search;
  const aside = foldedHeight + gap;
  const playerWidth = Math.max(0, width - aside * (searching ? 1 : 2));
  // The open tab stays in sight while the bar closes over it.
  const center = spacing.xs + (width - spacing.xs * 2) / tabs.length * (index + .5);
  const slide = (I18nManager.isRTL ? 1 : -1) * (center - foldedHeight / 2);

  const player = useAnimatedStyle(() => ({
    // React Native turns `left` round in right-to-left layouts.
    left: interpolate(progress.get(), [0, 1], [0, aside]),
    bottom: interpolate(progress.get(), [0, 1], [tabsHeight + gap, 0]),
    width: interpolate(progress.get(), [0, 1], [width, playerWidth]),
    height: interpolate(progress.get(), [0, 1], [playerHeight, foldedHeight]),
  }));
  const bar = useAnimatedStyle(() => ({
    width: interpolate(progress.get(), [0, 1], [width, foldedHeight]),
    height: interpolate(progress.get(), [0, 1], [tabsHeight, foldedHeight]),
  }));
  const full = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, .6], [1, 0], 'clamp'),
    transform: [{ translateX: slide * progress.get() }, { translateY: (foldedHeight - tabsHeight) / 2 * progress.get() }],
  }));
  const open = useAnimatedStyle(() => ({ opacity: interpolate(progress.get(), [.4, 1], [0, 1], 'clamp') }));
  const end = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [.3, .9], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(progress.get(), [0, 1], [.6, 1]) }],
  }));
  const edge = highContrast && { borderWidth: 1, borderColor: color.faint };
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: /** @type {'no-hide-descendants'} */ ('no-hide-descendants') };

  return (
    <View pointerEvents="box-none" style={{ height: tabsHeight + (hasPlayer ? playerHeight + gap : 0) }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? <>
        {hasPlayer ? <Animated.View key="player" entering={reduceMotion ? undefined : playerEnter} style={[ui.piece, player]}>
          <PlaybackDock audio={audio} {...song} onOpenPlayer={onOpenPlayer} onOpenQueue={onOpenQueue} frame={frame} cover={cover} showTools={showTools} fold={progress} />
        </Animated.View> : null}
        <Animated.View collapsable={false} accessibilityRole={folded ? undefined : 'tablist'} style={[ui.piece, ui.bar, edge, bar]}>
          <GlassSurface role="floating" radius={31} style={ui.fill}>
            <Animated.View pointerEvents={folded ? 'none' : 'auto'} {...(folded ? hidden : null)} style={[ui.full, { width }, full]}
              onLayout={event => setTabsHeight(Math.round(event.nativeEvent.layout.height))}>
              <Navigation tab={tab} onSelect={onSelectTab} />
            </Animated.View>
            <Animated.View pointerEvents={folded ? 'auto' : 'none'} {...(folded ? null : hidden)} style={[StyleSheet.absoluteFill, open]}>
              <TabCircle symbol={current.symbol} selected label={`${current.label}. Mostrar todas las pestañas`} onPress={() => fold.set(0)} />
            </Animated.View>
          </GlassSurface>
        </Animated.View>
        {searching ? null : <Animated.View pointerEvents={folded ? 'auto' : 'none'} {...(folded ? null : hidden)} style={[ui.piece, ui.end, edge, end]}>
          <GlassSurface role="floating" radius={foldedHeight / 2} style={ui.fill}>
            <TabCircle symbol={search.symbol} label={search.label} onPress={() => onSelectTab(search.id)} />
          </GlassSurface>
        </Animated.View>}
      </> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute' },
  bar: { left: 0, bottom: 0, borderRadius: 31 },
  end: { right: 0, bottom: 0, width: foldedHeight, height: foldedHeight, borderRadius: foldedHeight / 2 },
  full: { position: 'absolute', top: 0, left: 0 },
});
