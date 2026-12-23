import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Keyframe, LinearTransition, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { GlideGradient } from '../components/glide.js';
import { PlaybackDock } from '../playback/PlaybackDock.js';
import { GlassGroup, useFolioTheme } from '../theme/appearance.js';
import { alpha, curves, durations, spacing, springs } from '../theme/tokens.js';
import { NoticeHost } from './DockNotice.js';
import { FoldingDock, foldedHeight } from './FoldingDock.js';
import { TabBar } from './Navigation.js';

const reflow = LinearTransition.duration(durations.emphasis).easing(curves.easeOut);
const playerEnter = new Keyframe({
  0: { transform: [{ translateY: spacing.md }] },
  100: { transform: [{ translateY: 0 }], easing: curves.easeOut },
}).duration(durations.base);
const playerExit = new Keyframe({
  0: { transform: [{ translateY: 0 }] },
  100: { transform: [{ translateY: spacing.md }], easing: curves.easeOut },
}).duration(durations.fast);

// No overshoot: the dock follows a scroll, it is not thrown. It can turn round half way, at the speed it had.
const folding = { duration: 380, dampingRatio: 1 };

/**
 * `bar` takes the place of the mini player, while songs are being chosen. `fold` is whether the page asks for the dock
 * folded (see FoldingDock): on Android phones held upright, unless a screen reader needs every tab in its place.
 * `song` is what the mini player knows of the current song: whether it is saved, and how to save it.
 */
export function BottomDock({ audio, song, dock, layout, fold, notice, bar, onHeight, onOpenPlayer, onOpenQueue, frame, cover, tab, onSelectTab, firstAppearance }) {
  const { color, styles, reduceMotion, solidSurfaces, screenReaderEnabled } = useFolioTheme();
  // Full screen: the dock keeps clear of the home indicator and Android's navigation bar itself.
  const { bottom } = useSafeAreaInsets();
  const hasAccessory = Boolean(audio.track || audio.session.upNext.length);
  const floating = dock.floating;
  const transition = reduceMotion ? undefined : reflow;
  const entranceY = useSharedValue(floating && firstAppearance && !reduceMotion ? spacing.lg : 0);
  useEffect(() => {
    entranceY.set(reduceMotion ? 0 : withSpring(0, springs.sheet));
  }, [entranceY, reduceMotion]);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: entranceY.get() }] }));
  const folds = Platform.OS === 'android' && floating && !bar && !screenReaderEnabled && Boolean(audio.track || !hasAccessory);
  const progress = useDerivedValue(() => (reduceMotion ? fold.get() : withSpring(fold.get(), folding)));
  const rowsHeight = useSharedValue(0);
  // What is said over the dock comes down with it.
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: folds ? progress.get() * Math.max(0, rowsHeight.get() - foldedHeight) : 0 }] }));
  const navigation = !layout.wide ? (
    <Animated.View key="tabs" layout={transition}>
      <TabBar tab={tab} onSelect={onSelectTab} compact={dock.compact} largeText={layout.largeText}
        style={dock.inline && { width: Math.min(330, layout.contentWidth * .52) }} />
    </Animated.View>
  ) : null;
  return (
    <View testID="bottom-dock" collapsable={false} pointerEvents="box-none" style={[styles.dockLayer, floating && styles.floatingDock]}>
      {floating && !solidSurfaces ? <GlideGradient
        colors={[alpha(color.paper, 0), alpha(color.paper, .18), alpha(color.paper, .76)]} locations={[0, .42, 1]}
        style={styles.dockFade} /> : null}
      <Animated.View pointerEvents="box-none" onLayout={event => onHeight(event.nativeEvent.layout.height)}
        style={[styles.dock, { paddingHorizontal: layout.gutter - 4, paddingBottom: bottom + spacing.xs }, rise]}>
        <Animated.View pointerEvents="box-none" style={follow}><NoticeHost notice={notice} /></Animated.View>
        {folds ? <View pointerEvents="box-none" onLayout={event => rowsHeight.set(event.nativeEvent.layout.height)}>
          <FoldingDock audio={audio} song={song} fold={fold} progress={progress} hasPlayer={hasAccessory} tab={tab} onSelectTab={onSelectTab} onOpenPlayer={onOpenPlayer}
            onOpenQueue={onOpenQueue} frame={frame} cover={cover} showTools={dock.showTools} />
        </View> : <GlassGroup style={dock.inline ? styles.dockInline : styles.dockStack} spacing={spacing.sm}>
          {bar ? <View style={dock.inline && styles.grow}>{bar}</View> : hasAccessory ? <Animated.View key="player" layout={transition} pointerEvents="box-none" style={dock.inline && styles.grow}
            entering={reduceMotion ? undefined : playerEnter} exiting={reduceMotion ? undefined : playerExit}>
            <PlaybackDock audio={audio} {...song} onOpenPlayer={onOpenPlayer} onOpenQueue={onOpenQueue} frame={frame} cover={cover}
              showTools={dock.showTools} compact={dock.compact} largeText={layout.largeText} />
          </Animated.View> : null}
          {navigation}
        </GlassGroup>}
      </Animated.View>
    </View>
  );
}
