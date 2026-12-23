import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, IconButton } from '../components/Controls.js';
import { glide } from '../components/glide.js';
import { impact } from '../components/haptics.js';
import { useTrackEntrance } from '../components/motion.js';
import { SavedCheck } from '../components/SavedCheck.js';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';
import { alpha, springs, touch } from '../theme/tokens.js';
import { AudioOutputControl } from './audioOutput.js';
import { lineClimb, lineReach } from './dockLine.js';
import { LoadingRing } from './LoadingRing.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { swipeTurn } from './swipeTurn.js';
import { usePlaybackProgress } from './usePlaybackTime.js';

const skipDistance = 72;
const skipVelocity = 650;
const cover = { full: 44, folded: 34, compact: 38, bare: 36, slim: 28 };

/**
 * How far into the song, along the edge of the capsule: down one round end, along its foot and up the other. It is the
 * outline of the capsule, of which only the foot is let through, and of that as much as has been played. Two clips that
 * move apart do it, in parts of their own size, so that it is right at every step of the dock's folding.
 */
function DockProgress({ audio }) {
  const { color } = useFolioTheme();
  const fraction = usePlaybackProgress(audio);
  const size = useSharedValue({ width: 0, height: 0 });
  const covered = useDerivedValue(() => lineReach(fraction.get(), size.get().width, size.get().height) * 100);
  const played = useAnimatedStyle(() => ({ transform: [{ translateX: `${covered.get() - 100}%` }] }));
  const outline = useAnimatedStyle(() => ({ transform: [{ translateX: `${100 - covered.get()}%` }] }));
  if (audio.track.live) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.clip, ui.foot]}
      onLayout={({ nativeEvent: { layout } }) => size.set({ width: layout.width, height: layout.height })}>
      <View style={[StyleSheet.absoluteFill, ui.whole]}>
        <Animated.View style={[ui.line, { borderColor: alpha(color.ink, .16) }, glide]} />
        <Animated.View style={[StyleSheet.absoluteFill, ui.clip, played]}>
          <Animated.View style={[StyleSheet.absoluteFill, outline]}><Animated.View style={[ui.line, { borderColor: color.ink }, glide]} /></Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

/**
 * The mini player: a capsule with the cover, round as a record, the song, where it sounds, whether it is saved, play, and
 * a line along its edge that tells how far it is. The next song is a swipe away.
 *
 * On its own it is a glass bar (GlassSurface). `bare` draws only its content, for the bottom accessory of iOS 26's tab
 * bar, whose glass the system provides: glass never goes on glass. With `fold`, a shared value from 0 to 1, it fills the
 * frame it is given and keeps only the cover, the title and the play button as it folds. `showTools` is false where there
 * is no room for more than that. `frame` and `cover` are refs to all of it and to its cover: the player comes out of
 * them, and goes back.
 */
export function PlaybackDock({ audio, saved = false, editable = true, onSave, onOpenPlayer, onOpenQueue, frame, cover: coverRef, showTools, compact = false, largeText = false,
  bare = false, fold }) {
  const { color, styles, reduceMotion, bigControls } = useFolioTheme();
  const { track, session, status, playIcon, playLabel, canNext, skip, togglePlayback } = audio;
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const [entering, markSwipe] = useTrackEntrance(session.revision);

  const gesture = useMemo(() => {
    const go = delta => {
      markSwipe(delta);
      impact();
      skip(delta);
    };
    return Gesture.Pan().activeOffsetX([-14, 14]).activeOffsetY([-14, 14])
      .onUpdate(event => {
        if (Math.abs(event.translationX) >= Math.abs(event.translationY)) {
          // Rubber-band when there is no next recording to move to.
          const blocked = event.translationX < 0 && !canNext;
          offsetX.set(reduceMotion ? 0 : event.translationX * (blocked ? .18 : .55));
          offsetY.set(0);
        } else {
          offsetY.set(reduceMotion ? 0 : Math.max(-18, Math.min(0, event.translationY * .22)));
          offsetX.set(0);
        }
      })
      .onEnd(event => {
        const horizontal = Math.abs(event.translationX) >= Math.abs(event.translationY);
        if (horizontal) {
          const turn = swipeTurn(event.translationX, event.velocityX, skipDistance, skipVelocity);
          if (turn < 0 || (turn > 0 && canNext)) scheduleOnRN(go, turn);
        } else if (event.translationY < -36 || event.velocityY < -520) {
          scheduleOnRN(onOpenPlayer);
        }
      })
      .onFinalize(event => {
        offsetX.set(withSpring(0, { ...springs.snap, velocity: event.velocityX * .3 }));
        offsetY.set(withSpring(0, { ...springs.sheet, velocity: event.velocityY * .22 }));
      });
  }, [canNext, markSwipe, offsetX, offsetY, onOpenPlayer, reduceMotion, skip]);

  const content = useAnimatedStyle(() => ({ transform: [{ translateX: offsetX.get() }], opacity: 1 - Math.min(.5, Math.abs(offsetX.get()) / 260) }));
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: offsetY.get() }] }));

  const unfolded = useSharedValue(0);
  const folded = fold ?? unfolded;
  const artFrame = useAnimatedStyle(() => {
    const size = interpolate(folded.get(), [0, 1], [cover.full, cover.folded]);
    return { width: size, height: size };
  });
  const artScale = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(folded.get(), [0, 1], [1, cover.folded / cover.full]) }] }));
  const leaving = useAnimatedStyle(() => ({ opacity: interpolate(folded.get(), [0, .5], [1, 0], 'clamp'), maxHeight: interpolate(folded.get(), [0, 1], [34, 0]) }));
  const closing = useAnimatedStyle(() => ({ opacity: interpolate(folded.get(), [0, .5], [1, 0], 'clamp'), width: interpolate(folded.get(), [0, 1], [touch.min * 2, 0]) }));

  if (!track) return session.upNext.length ? <ActionButton icon="list" onPress={onOpenQueue}>Abrir cola</ActionButton> : null;
  // In the system's capsule everything is sized to it, as Apple Music's own: with the tab bar in full the capsule is
  // tall enough for a cover, two lines and 40 pt buttons; minimized beside the bar, a small cover and the title.
  const slim = bare && compact;
  const artSize = slim ? cover.slim : bare ? cover.bare : compact ? cover.compact : cover.full;
  const lines = largeText && !bare ? 2 : 1;
  const buttonSize = slim ? 36 : bare ? 40 : touch.min;
  const playSize = (slim ? 20 : bare ? 24 : 26) + (bigControls && !slim ? 4 : 0);
  const Surface = bare ? View : GlassSurface;
  const surface = bare ? { style: [styles.mini, ui.bare, compact && ui.bareInline] }
    : { role: 'floating', radius: compact ? 25 : 30, style: [styles.mini, ui.capsule, compact && styles.miniCompact, fold && ui.folding] };
  const artist = <Animated.Text numberOfLines={lines} style={[styles.miniArtist, bare && ui.bareArtist, glide]}>{track.artist}</Animated.Text>;
  const saveLabel = saved ? 'Quitar de favoritos' : 'Añadir a favoritos';
  const savable = Boolean(onSave) && !track.live;
  const tools = showTools ? (
    <View style={ui.tools}>
      <AudioOutputControl tint={color.accent} iconSize={bare ? 20 : 22} controlStyle={{ width: buttonSize, height: buttonSize }} />
      {savable ? <IconButton label={saveLabel} selected={saved} disabled={!editable} size={buttonSize} onPress={() => { impact(); onSave(track); }}>
        <SavedCheck saved={saved} size={bare ? 25 : 27} />
      </IconButton> : null}
    </View>
  ) : null;

  const dock = (
    <GestureDetector gesture={gesture}>
      {/* In the tab bar's accessory the dock fills the system's capsule, which gives it its size. */}
      <Animated.View ref={frame} collapsable={false} style={[(bare || fold) && ui.fill, lift]}>
        <Surface {...surface}>
          <Animated.View style={[styles.grow, content]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Abrir reproductor: ${track.title}, ${track.artist ?? ''}`}
              accessibilityHint="Desliza a los lados para cambiar de canción"
              accessibilityActions={[{ name: 'magicTap', label: playLabel }, { name: 'increment', label: 'Canción siguiente' }, { name: 'decrement', label: 'Canción anterior' },
                ...(savable && editable ? [{ name: 'save', label: saveLabel }] : [])]}
              onAccessibilityAction={event => {
                const action = event.nativeEvent.actionName;
                if (action === 'magicTap') togglePlayback();
                else if (action === 'increment' && canNext) skip(1);
                else if (action === 'decrement') skip(-1);
                else if (action === 'save') onSave(track);
              }}
              onPress={onOpenPlayer} style={({ pressed }) => [styles.trackTap, (bare || fold) && ui.bareTap, pressed && styles.pressed]}>
              <Animated.View key={track.id} entering={entering} style={ui.row}>
                <Animated.View ref={coverRef} collapsable={false}>
                  {fold ? <Animated.View style={artFrame}><Animated.View style={[ui.artOrigin, artScale]}><Artwork track={track} size={artSize} radius={artSize / 2} /></Animated.View></Animated.View>
                    : <Artwork track={track} size={artSize} radius={artSize / 2} />}
                </Animated.View>
                <View style={styles.grow}>
                  <Animated.Text numberOfLines={lines} style={[styles.miniTitle, bare && ui.bareTitle, glide]}>{splitTitle(track.title).name}</Animated.Text>
                  {slim ? null : fold ? <Animated.View style={[ui.clip, leaving]}>{artist}</Animated.View> : artist}
                </View>
              </Animated.View>
            </Pressable>
          </Animated.View>
          {fold && tools ? <Animated.View style={[ui.clip, ui.closing, closing]}>{tools}</Animated.View> : tools}
          <IconButton label={playLabel} busy={status.isBuffering} onPress={togglePlayback} size={buttonSize}>
            <LoadingRing active={status.isBuffering} size={buttonSize - (slim ? 2 : 4)} width={2} />
            <PlaybackIcon filled name={playIcon} size={playSize} color={color.ink} />
          </IconButton>
          {slim ? null : <DockProgress audio={audio} />}
        </Surface>
      </Animated.View>
    </GestureDetector>
  );
  // The system moves the accessory into the tab bar, outside the app's gesture root: it needs a root of its own.
  return bare ? <GestureHandlerRootView style={ui.fill}>{dock}</GestureHandlerRootView> : dock;
}

const ui = StyleSheet.create({
  fill: { flex: 1 },
  // The cover is as far from the round end as from the top.
  capsule: { paddingStart: 8, paddingEnd: 8, gap: 0 },
  folding: { flex: 1, minHeight: 0, paddingVertical: 0 },
  artOrigin: { width: cover.full, height: cover.full, transformOrigin: 'top left' },
  clip: { overflow: 'hidden' },
  tools: { flexDirection: 'row', alignItems: 'center' },
  closing: { alignItems: 'flex-end' },
  row: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bare: { flex: 1, minHeight: 0, paddingVertical: 0, paddingStart: 6, paddingEnd: 6, gap: 0, backgroundColor: 'transparent' },
  bareInline: { paddingStart: 6, paddingEnd: 4 },
  bareTitle: { fontSize: 16, lineHeight: 20 },
  bareArtist: { fontSize: 14, lineHeight: 18, marginTop: 0 },
  // The capsule is shorter than a free-standing dock; the whole capsule stays the target.
  bareTap: { minHeight: 0, alignSelf: 'stretch' },
  foot: { transform: [{ translateY: `${100 * (1 - lineClimb)}%` }] },
  whole: { transform: [{ translateY: `-${100 * (1 - lineClimb)}%` }] },
  // Round enough for any height: it is cut to half of it.
  line: { ...StyleSheet.absoluteFill, borderWidth: 2, borderRadius: 999 },
});
