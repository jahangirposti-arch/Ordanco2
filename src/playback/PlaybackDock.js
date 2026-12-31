import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, interpolate, useAnimatedRef, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, IconButton } from '../components/Controls.js';
import { GlideIcon, glide } from '../components/glide.js';
import { impact } from '../components/haptics.js';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';
import { curves, durations, touch } from '../theme/tokens.js';
import { AudioOutputControl } from './audioOutput.js';
import { CoverRing, miniCover } from './CoverRing.js';
import { LoadingRing } from './LoadingRing.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { useReelPan, useSongReel } from './SongReel.js';

const skipDistance = 72;
const skipVelocity = 650;
// The ring round the cover once the dock is folded.
const foldedRing = 38;
const appearing = FadeIn.duration(durations.emphasis).easing(curves.easeOut);

/**
 * One song of the mini player in its place of the reel (`at`): the whole of it goes by with `place`, fading as it leaves the
 * front, and its name comes a little behind its cover. Only the one that plays has the ring filled and `coverRef`.
 */
function MiniSong({ track, at, place, folded, folds, audio, coverRef, compact, lines }) {
  const { styles, reduceMotion } = useFolioTheme();
  const { disc, ring } = compact ? miniCover.compact : miniCover.full;
  const passing = useAnimatedStyle(() => {
    const away = at - place.get();
    return { opacity: Math.max(0, 1 - away * away), transform: [{ translateX: `${away * 100}%` }] };
  });
  const record = useAnimatedStyle(() => ({ transform: [{ scale: 1 - .22 * Math.min(1, Math.abs(at - place.get())) }] }));
  const names = useAnimatedStyle(() => ({ transform: [{ translateX: (at - place.get()) * 34 }] }));
  const artFrame = useAnimatedStyle(() => {
    const size = interpolate(folded.get(), [0, 1], [miniCover.full.ring, foldedRing]);
    return { width: size, height: size };
  });
  const artScale = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(folded.get(), [0, 1], [1, foldedRing / miniCover.full.ring]) }] }));
  const leaving = useAnimatedStyle(() => ({ opacity: interpolate(folded.get(), [0, .5], [1, 0], 'clamp'), maxHeight: interpolate(folded.get(), [0, 1], [34, 0]) }));
  const artist = <Animated.Text numberOfLines={lines} style={[styles.miniArtist, glide]}>{track.artist}</Animated.Text>;
  const art = (
    <Animated.View style={record}>
      <CoverRing audio={audio} size={ring}>
        <View ref={coverRef} collapsable={false}><Artwork track={track} size={disc} radius={disc / 2} /></View>
      </CoverRing>
    </Animated.View>
  );
  return (
    <Animated.View style={[audio ? ui.playing : ui.beside, passing]}>
      <Animated.View entering={reduceMotion ? undefined : appearing} style={ui.row}>
        {folds ? <Animated.View style={artFrame}><Animated.View style={[ui.artOrigin, artScale]}>{art}</Animated.View></Animated.View> : art}
        <Animated.View style={[styles.grow, names]}>
          <Animated.Text numberOfLines={lines} style={[styles.miniTitle, glide]}>{splitTitle(track.title).name}</Animated.Text>
          {folds ? <Animated.View style={[ui.clip, leaving]}>{artist}</Animated.View> : artist}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * The mini player: a capsule with the cover, round as a record inside the ring that tells how far the song is, its name,
 * where it sounds, play, and the next song. The songs before and after it are beside it: a swipe brings them in with the finger
 * (SongReel). To keep the song there are its menu and Now Playing.
 *
 * With `fold`, a shared value from 0 to 1, it fills the frame it is given and keeps only the cover, the title and the play
 * button as it folds; `rounded` is then the radius of its ends, and `lift` a shared value where it leaves how far a finger has
 * raised it. `showTools` is false where there is no room for more than that. `frame` and `cover` are refs to all of it and to its cover: the player comes out of
 * them, and goes back.
 */
export function PlaybackDock({ audio, saved = false, editable = true, onSave, onOpenPlayer, onOpenQueue, frame, cover: coverRef, showTools, compact = false, largeText = false, fold, rounded, lift: givenLift }) {
  const { color, styles, reduceMotion, bigControls } = useFolioTheme();
  const { track, session, status, playIcon, playLabel, canNext, skip, togglePlayback } = audio;
  const ownLift = useSharedValue(0);
  const offsetY = givenLift ?? ownLift;
  const reel = useSongReel(audio, reduceMotion);
  const { songs, place } = reel;
  const window = useAnimatedRef();
  const gesture = useReelPan(reel, { window, distance: skipDistance, flick: skipVelocity, lift: offsetY, onOpen: onOpenPlayer });
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: offsetY.get() }] }));

  const unfolded = useSharedValue(0);
  const folded = fold ?? unfolded;
  const closing = useAnimatedStyle(() => ({ opacity: interpolate(folded.get(), [0, .5], [1, 0], 'clamp'), width: interpolate(folded.get(), [0, 1], [touch.min, 0]) }));

  if (!track) return session.upNext.length ? <ActionButton icon="list" onPress={onOpenQueue}>Abrir cola</ActionButton> : null;
  const buttonSize = touch.min;
  const playSize = bigControls ? 30 : 26;
  const saveLabel = saved ? 'Quitar de favoritos' : 'Añadir a favoritos';
  const savable = Boolean(onSave) && !track.live;
  const aside = tool => (fold ? <Animated.View style={[ui.clip, closing]}>{tool}</Animated.View> : tool);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View ref={frame} collapsable={false} style={[fold && ui.fill, lift]}>
        <GlassSurface role="floating" radius={compact ? 25 : 30} rounded={rounded} style={[styles.mini, ui.capsule, compact && styles.miniCompact, fold && ui.folding]}>
          <Animated.View ref={window} collapsable={false} style={[styles.grow, ui.window]}>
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
              {songs.map(song => <MiniSong key={song.key} track={song.track} at={song.at} place={place} folded={folded} folds={Boolean(fold)}
                audio={song.current ? audio : undefined} coverRef={song.current ? coverRef : undefined} compact={compact} lines={largeText ? 2 : 1} />)}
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
  // The ring is as far from the round end as from the top. That is part of the window of the songs, which go under the round end.
  capsule: { paddingStart: 0, paddingEnd: 8, gap: 0 },
  window: { overflow: 'hidden' },
  playing: { flex: 1, minWidth: 0, justifyContent: 'center', paddingStart: 7 },
  beside: { ...StyleSheet.absoluteFill, justifyContent: 'center', paddingStart: 7 },
  folding: { flex: 1, minHeight: 0, paddingVertical: 0 },
  artOrigin: { width: miniCover.full.ring, height: miniCover.full.ring, transformOrigin: 'top left' },
  clip: { overflow: 'hidden' },
  // As tall as its lines: with large letters the capsule grows with them.
  row: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  foldingTap: { minHeight: 0, alignSelf: 'stretch' },
});
