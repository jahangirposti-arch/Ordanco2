import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, IconButton } from '../components/Controls.js';
import { GlideIcon, glide } from '../components/glide.js';
import { impact } from '../components/haptics.js';
import { useTrackEntrance } from '../components/motion.js';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';
import { springs, touch } from '../theme/tokens.js';
import { AudioOutputControl } from './audioOutput.js';
import { CoverRing, miniCover } from './CoverRing.js';
import { LoadingRing } from './LoadingRing.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { swipeTurn } from './swipeTurn.js';

const skipDistance = 72;
const skipVelocity = 650;
// The ring round the cover once the dock is folded.
const foldedRing = 38;

/**
 * The mini player: a capsule with the cover, round as a record inside the ring that tells how far the song is, its name,
 * where it sounds, play, and the next song, which is a swipe away too. To keep the song there are its menu and Now Playing.
 *
 * With `fold`, a shared value from 0 to 1, it fills the frame it is given and keeps only the cover, the title and the play
 * button as it folds; `rounded` is then the radius of its ends, and `lift` a shared value where it leaves how far a finger has
 * raised it. `showTools` is false where there is no room for more than that. `frame` and `cover` are refs to all of it and to its cover: the player comes out of
 * them, and goes back.
 */
export function PlaybackDock({ audio, saved = false, editable = true, onSave, onOpenPlayer, onOpenQueue, frame, cover: coverRef, showTools, compact = false, largeText = false, fold, rounded, lift: givenLift }) {
  const { color, styles, reduceMotion, bigControls } = useFolioTheme();
  const { track, session, status, playIcon, playLabel, canNext, skip, togglePlayback } = audio;
  const offsetX = useSharedValue(0);
  const ownLift = useSharedValue(0);
  const offsetY = givenLift ?? ownLift;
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
    const size = interpolate(folded.get(), [0, 1], [miniCover.full.ring, foldedRing]);
    return { width: size, height: size };
  });
  const artScale = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(folded.get(), [0, 1], [1, foldedRing / miniCover.full.ring]) }] }));
  const leaving = useAnimatedStyle(() => ({ opacity: interpolate(folded.get(), [0, .5], [1, 0], 'clamp'), maxHeight: interpolate(folded.get(), [0, 1], [34, 0]) }));
  const closing = useAnimatedStyle(() => ({ opacity: interpolate(folded.get(), [0, .5], [1, 0], 'clamp'), width: interpolate(folded.get(), [0, 1], [touch.min, 0]) }));

  if (!track) return session.upNext.length ? <ActionButton icon="list" onPress={onOpenQueue}>Abrir cola</ActionButton> : null;
  const { disc, ring } = compact ? miniCover.compact : miniCover.full;
  const lines = largeText ? 2 : 1;
  const buttonSize = touch.min;
  const playSize = bigControls ? 30 : 26;
  const artist = <Animated.Text numberOfLines={lines} style={[styles.miniArtist, glide]}>{track.artist}</Animated.Text>;
  const saveLabel = saved ? 'Quitar de favoritos' : 'Añadir a favoritos';
  const savable = Boolean(onSave) && !track.live;
  const aside = tool => (fold ? <Animated.View style={[ui.clip, closing]}>{tool}</Animated.View> : tool);
  const art = (
    <CoverRing audio={audio} size={ring}>
      <View ref={coverRef} collapsable={false}><Artwork track={track} size={disc} radius={disc / 2} /></View>
    </CoverRing>
  );

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View ref={frame} collapsable={false} style={[fold && ui.fill, lift]}>
        <GlassSurface role="floating" radius={compact ? 25 : 30} rounded={rounded} style={[styles.mini, ui.capsule, compact && styles.miniCompact, fold && ui.folding]}>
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
              onPress={onOpenPlayer} style={({ pressed }) => [styles.trackTap, fold && ui.foldingTap, pressed && styles.pressed]}>
              <Animated.View key={track.id} entering={entering} style={ui.row}>
                {fold ? <Animated.View style={artFrame}><Animated.View style={[ui.artOrigin, artScale]}>{art}</Animated.View></Animated.View> : art}
                <View style={styles.grow}>
                  <Animated.Text numberOfLines={lines} style={[styles.miniTitle, glide]}>{splitTitle(track.title).name}</Animated.Text>
                  {fold ? <Animated.View style={[ui.clip, leaving]}>{artist}</Animated.View> : artist}
                </View>
              </Animated.View>
            </Pressable>
          </Animated.View>
          {showTools ? aside(<AudioOutputControl iconSize={22} controlStyle={{ width: buttonSize, height: buttonSize }} />) : null}
          <IconButton label={playLabel} busy={status.isBuffering} onPress={togglePlayback} size={buttonSize}>
            <LoadingRing active={status.isBuffering} size={buttonSize - 4} width={2} />
            <PlaybackIcon filled name={playIcon} size={playSize} color={color.ink} />
          </IconButton>
          {showTools ? aside(<IconButton label="Canción siguiente" disabled={!canNext} size={buttonSize} onPress={() => { impact(); skip(1); }}>
            <GlideIcon name="play-forward" size={23} color={color.ink} />
          </IconButton>) : null}
        </GlassSurface>
      </Animated.View>
    </GestureDetector>
  );
}

const ui = StyleSheet.create({
  fill: { flex: 1 },
  // The ring is as far from the round end as from the top.
  capsule: { paddingStart: 7, paddingEnd: 8, gap: 0 },
  folding: { flex: 1, minHeight: 0, paddingVertical: 0 },
  artOrigin: { width: miniCover.full.ring, height: miniCover.full.ring, transformOrigin: 'top left' },
  clip: { overflow: 'hidden' },
  row: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  foldingTap: { minHeight: 0, alignSelf: 'stretch' },
});
