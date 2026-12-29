import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { splitTitle } from '../catalog/cleanTitle.js';
import { showAlert } from '../components/AppAlert.js';
import { Artwork } from '../components/Artwork.js';
import { GlassButton } from '../components/Controls.js';
import { selection } from '../components/haptics.js';
import { useTrackEntrance } from '../components/motion.js';
import { GlassGroup, useFolioTheme } from '../theme/appearance.js';
import { immersiveCoverHeight, paneHeader, playerHeader, playerSpaces } from '../theme/layout.js';
import { curves, durations, spacing } from '../theme/tokens.js';
import { mayHaveLyrics } from './lyricLines.js';
import { LyricsView, useLyrics } from './LyricsView.js';
import { CoverVeil, coverRadius } from './PlayerArtwork.js';
import { ArtworkStage, ImmersiveStage, pausedCover } from './PlayerStage.js';
import { NoticeHost } from '../app/DockNotice.js';
import { usePlaybackNotice } from './LoadingRing.js';
import { LandingCover } from './PlayerSheet.js';
import { PlayerTools } from './PlayerTools.js';
import { paneCoverFrame, paneSpring, restingCover } from './playerPane.js';
import { SongTitle, SoundChip, TrackActions, actionGap, actionSize } from './SongHeading.js';
import { Transport } from './Transport.js';
import { VolumeControl } from './VolumeSlider.js';

const paneTop = paneHeader.top + paneHeader.cover + paneHeader.gap;
const paneIn = FadeIn.duration(durations.base).easing(curves.easeOut);

/** The timeline, the controls, the volume, what the player has to say and the tools: the same in every layout. */
export function Controls({ audio, layout, compact, crossfade, volume, pane, withQueue, onPage }) {
  const { styles } = useFolioTheme();
  const { track } = audio;
  const notice = usePlaybackNotice(audio);
  return (
    <View style={[ui.panel, compact && ui.panelCompact]}>
      <Transport audio={audio} compact={layout.compactControls} crossfade={crossfade} />
      {volume && audio.canSetVolume && !layout.shortLandscape
        ? <VolumeControl volume={volume} onPreview={audio.previewVolume} /> : null}
      {/* What goes wrong is said here, under the controls, so it never shifts the cover and the buttons. */}
      <View style={[ui.statusSlot, layout.shortLandscape && ui.statusSlotLying]}>
        {notice ? <Text accessibilityLiveRegion="polite" numberOfLines={2} accessibilityHint={audio.noticeDetail ? 'Toca para saber por qué' : undefined}
          onPress={audio.noticeDetail ? () => showAlert('Por qué suena el vídeo', audio.noticeDetail) : undefined} style={[styles.notice, ui.centered]}>{notice}</Text> : null}
      </View>
      <PlayerTools audio={audio} pane={pane} withQueue={withQueue} hasLyrics={mayHaveLyrics(track)} onPage={onPage} />
    </View>
  );
}

/** The title leaves with the finger that changes the song, and the next one comes in from the side it was called from. */
function useFollowing(swipe) {
  const still = useSharedValue(0);
  const pull = swipe ?? still;
  const following = useAnimatedStyle(() => ({ opacity: 1 - Math.min(.6, Math.abs(pull.get()) / 300), transform: [{ translateX: pull.get() * .4 }] }));
  return [pull, following];
}

/**
 * Where the player does not fit whole or has a video in it: tablets, lying down, large text. The cover and the controls
 * are a page that scrolls, and the lyrics and the queue open as pages of their own (PlayerModal).
 */
function ScrollingPlayer({ audio, layout, saved, editable, onSave, onOpenCreator, onPage, coverRef, renderStage, immersive, onOptions, crossfade,
  volume, swipe, list, onScroll }) {
  const { styles } = useFolioTheme();
  const { track, session } = audio;
  const { splitPlayer, playerPanelWidth, largeText } = layout;
  const compact = immersive || renderStage ? layout.compactPlayer : layout.compactFramedPlayer;
  const [entering, markSwipe] = useTrackEntrance(session.revision);
  const [pull, following] = useFollowing(swipe);
  const content = (
    <Animated.ScrollView style={styles.grow} contentContainerStyle={[
      styles.playerStage, compact && styles.playerStageCompact, immersive && ui.immersiveContent, { paddingHorizontal: layout.gutter },
    ]} showsVerticalScrollIndicator={false} bounces={!list} overScrollMode={list ? 'never' : 'auto'} onScroll={onScroll} scrollEventThrottle={16}>
      <View style={[styles.playerDeck, splitPlayer && styles.playerDeckSplit,
        compact && !splitPlayer && styles.playerDeckCompact, { maxWidth: layout.playerWidth }]}>
        {/* A video is as wide as the controls: it is never as tall as a cover. */}
        {renderStage ? renderStage(splitPlayer ? layout.playerArtSize : playerPanelWidth)
          : immersive ? <ImmersiveStage audio={audio} swipe={pull} markSwipe={markSwipe} compact={compact} scrolling />
          : <ArtworkStage audio={audio} size={layout.playerArtSize} coverRef={coverRef} entering={entering} markSwipe={markSwipe} />}
        <View style={[ui.panel, compact && ui.panelCompact, { width: playerPanelWidth }]}>
          <SoundChip audio={audio} onPress={() => onPage('sound')} />
          <View style={[ui.titleRow, compact && ui.titleRowCompact]}>
            <Animated.View style={[ui.titleCopy, following]}>
              <Animated.View key={track.id} entering={entering} style={ui.titleText}>
                <SongTitle track={track} compact={compact} largeText={largeText} onOpenCreator={onOpenCreator} />
              </Animated.View>
            </Animated.View>
            <TrackActions track={track} saved={saved} editable={editable} onSave={onSave} onOptions={onOptions} />
          </View>
          <Controls audio={audio} layout={layout} compact={compact} crossfade={crossfade} volume={volume} onPage={onPage} />
        </View>
      </View>
    </Animated.ScrollView>
  );
  return <View style={styles.playerBody}>{list ? <GestureDetector gesture={list}>{content}</GestureDetector> : content}</View>;
}

/** Where a view is laid out in its parent, kept only when it changes. */
function useFrame() {
  const [frame, setFrame] = useState(/** @type {{ x: number, y: number, width: number, height: number } | null} */ (null));
  const onLayout = ({ nativeEvent: { layout: next } }) => setFrame(before => (before && before.x === next.x && before.y === next.y
    && before.width === next.width && before.height === next.height ? before : next));
  return /** @type {const} */ ([frame, onLayout]);
}

/**
 * Now Playing on a phone held upright, where everything has a place of its own and nothing scrolls. `pane` opens the lyrics
 * or the queue inside it: the cover flies to a small one at the top, the title goes beside it, and the controls stay where
 * they are. Tapping the small cover, or the tool again, brings the large one back.
 *
 * The buttons beside the title go up with it, and the controls slide away when the lyrics take the whole screen. Glass is
 * never drawn under a view that is fading, so the buttons of the lyrics, which are made of it, only move.
 */
function StagedPlayer({ audio, layout, saved, editable, onSave, onOpenCreator, onPage, coverRef, immersive, onOptions, crossfade, volume,
  notice, swipe, pane, renderQueue, onShareLyrics }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { track, session, status } = audio;
  const width = layout.playerPanelWidth;
  const compact = immersive ? layout.compactPlayer : layout.compactFramedPlayer;
  const spaces = playerSpaces(compact);
  const [entering, markSwipe] = useTrackEntrance(session.revision);
  const [pull, following] = useFollowing(swipe);

  const [box, onBox] = useFrame();
  const [area, onArea] = useFrame();
  const [heading, onHeading] = useFrame();
  const [foot, onFoot] = useFrame();

  const open = useSharedValue(pane ? 1 : 0);
  // What was open stays until the cover is back in its place.
  const [shown, setShown] = useState(pane);
  if (pane && pane !== shown) setShown(pane);
  const lyrics = useLyrics(track, audio, shown === 'lyrics');
  const timed = Boolean(lyrics.data?.lines.length);
  const [full, setFull] = useState(false);
  if (full && (pane !== 'lyrics' || !timed)) setFull(false);
  const away = useSharedValue(0);
  useEffect(() => {
    const target = pane ? 1 : 0;
    const arrived = finished => {
      'worklet';
      if (finished && target === 0) scheduleOnRN(setShown, null);
    };
    open.set(reduceMotion ? withTiming(target, { duration: durations.fast }, arrived) : withSpring(target, paneSpring, arrived));
  }, [open, pane, reduceMotion]);
  useEffect(() => { away.set(reduceMotion ? Number(full) : withSpring(Number(full), paneSpring)); }, [away, full, reduceMotion]);

  // Everything the cover needs to travel, in the points of this page, which starts under the status bar.
  const artSize = Math.floor(Math.min(layout.playerArtSize, area?.height ?? layout.playerArtSize));
  const coverHeight = immersiveCoverHeight(window.width, window.height, insets.bottom);
  const left = ((box?.width ?? 0) - width) / 2;
  const small = { x: left, y: paneHeader.top, size: paneHeader.cover, radius: paneHeader.radius };
  const drawn = immersive ? coverHeight : artSize;
  const resting = status.playing || status.isBuffering || reduceMotion ? 1 : pausedCover;
  const large = immersive ? { x: (window.width - coverHeight) / 2 - insets.left, y: -insets.top, size: coverHeight, radius: 0 }
    : area ? restingCover(area, artSize, resting, coverRadius) : null;
  const flying = useAnimatedStyle(() => {
    const progress = open.get();
    if (reduceMotion || !large || progress <= 0 || progress >= 1) return { opacity: 0 };
    const at = paneCoverFrame(progress, large, small, drawn);
    return { opacity: Math.min(1, progress / .06), borderRadius: at.radius, transform: [{ translateX: at.x }, { translateY: at.y }, { scale: at.scale }] };
  });
  // Near its place an edge-to-edge cover has the foot it has there, faded into the page.
  const landing = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), [0, .45], [1, 0], 'clamp') }));
  const largeCover = useAnimatedStyle(() => ({ opacity: reduceMotion ? 1 - open.get() : open.get() < .07 ? 1 : 0 }));
  const smallCover = useAnimatedStyle(() => ({ opacity: reduceMotion ? open.get() : interpolate(open.get(), [.9, .99], [0, 1], 'clamp') }));
  const largeTitle = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), [0, .4], [1, 0], 'clamp'), transform: [{ translateY: reduceMotion ? 0 : -28 * open.get() }] }));
  // Not before the cover has made room for it.
  const smallTitle = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), reduceMotion ? [0, 1] : [.84, .98], [0, 1], 'clamp'), transform: [{ translateY: reduceMotion ? 0 : 14 * (1 - open.get()) }] }));
  const rise = heading ? heading.y + heading.height / 2 - (paneHeader.top + paneHeader.cover / 2) : 0;
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: -rise * (reduceMotion ? Math.round(open.get()) : open.get()) }] }));
  const paneArrives = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), reduceMotion ? [0, 1] : [.5, .95], [0, 1], 'clamp'), transform: [{ translateY: reduceMotion ? 0 : 30 * (1 - open.get()) }] }));
  // The controls leave by the foot of the screen; the buttons of the lyrics follow them down to where they were.
  const below = box && foot ? box.height - foot.y : 0;
  const controlsLeave = useAnimatedStyle(() => ({ transform: [{ translateY: away.get() * (below + insets.bottom) }] }));
  const lyricsTools = useAnimatedStyle(() => ({ transform: [{ translateX: reduceMotion ? 0 : 140 * (1 - open.get()) }, { translateY: away.get() * (below - spaces.bottom) }] }));

  const covered = below + insets.bottom;
  const { name } = splitTitle(track.title);
  return (
    <View style={styles.grow} onLayout={onBox}>
      {shown ? (
        <Animated.View pointerEvents={pane ? 'auto' : 'none'} style={[ui.pane, { bottom: -insets.bottom }, paneArrives]}>
          <Animated.View key={shown + track.id} entering={paneIn} style={styles.grow}>
            {shown === 'lyrics' ? <LyricsView track={track} audio={audio} padding={left} covered={covered} away={away} full={full} bottomInset={insets.bottom} />
              : renderQueue(left, covered)}
          </Animated.View>
        </Animated.View>
      ) : null}

      {/* Over the lyrics and under the title and the buttons, which it would hide on its way back. */}
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[ui.flying, { width: drawn, height: drawn }, flying]}>
        <Artwork track={track} size={drawn} radius={0} highResolution />
        {immersive ? <Animated.View style={[StyleSheet.absoluteFill, landing]}><CoverVeil tone={color.paper} style={StyleSheet.absoluteFill} /></Animated.View> : null}
      </Animated.View>

      <View pointerEvents="box-none" style={[ui.column, { paddingTop: playerHeader + spaces.top, paddingBottom: spaces.bottom }]}>
        <Animated.View pointerEvents={pane ? 'none' : 'auto'} onLayout={onArea} style={[ui.area, immersive ? null : largeCover]}>
          {immersive ? <ImmersiveStage audio={audio} swipe={pull} markSwipe={markSwipe} compact={compact} />
            : <ArtworkStage audio={audio} size={artSize} coverRef={coverRef} entering={entering} markSwipe={markSwipe} idle={Boolean(pane)} />}
        </Animated.View>
        <Animated.View pointerEvents={pane || notice ? 'none' : 'auto'} accessibilityElementsHidden={Boolean(pane)} importantForAccessibility={pane ? 'no-hide-descendants' : 'auto'}
          style={[{ width, marginTop: immersive ? 0 : spaces.gap, marginBottom: compact ? 8 : 12 }, largeTitle]}>
          {/* It gives its place to what is said over the title. */}
          <Animated.View style={[ui.giveWay, { opacity: notice ? 0 : 1 }]}><SoundChip audio={audio} onPress={() => onPage('sound')} /></Animated.View>
        </Animated.View>
        <View pointerEvents="box-none" onLayout={onHeading} style={[ui.titleRow, { width }]}>
          <Animated.View pointerEvents={pane ? 'none' : 'auto'} accessibilityElementsHidden={Boolean(pane)} importantForAccessibility={pane ? 'no-hide-descendants' : 'auto'}
            style={[ui.titleCopy, largeTitle]}>
            <Animated.View style={following}>
              <Animated.View key={track.id} entering={entering} style={ui.titleText}>
                <SongTitle track={track} compact={compact} onOpenCreator={onOpenCreator} />
              </Animated.View>
            </Animated.View>
          </Animated.View>
          <Animated.View style={lifted}>
            <TrackActions track={track} saved={saved} editable={editable} onSave={onSave} onOptions={onOptions} />
          </Animated.View>
        </View>
        <Animated.View pointerEvents={full ? 'none' : 'auto'} accessibilityElementsHidden={full} importantForAccessibility={full ? 'no-hide-descendants' : 'auto'}
          onLayout={onFoot} style={[{ width, paddingTop: compact ? 8 : 20 }, controlsLeave]}>
          <Controls audio={audio} layout={layout} compact={compact} crossfade={crossfade} volume={volume} pane={pane} onPage={onPage} />
        </Animated.View>
      </View>

      {/* Only while there is something open: the small cover has nothing to do over the large one. */}
      {box && shown ? <View pointerEvents={pane ? 'auto' : 'none'} accessibilityElementsHidden={!pane} importantForAccessibility={pane ? 'auto' : 'no-hide-descendants'}
        style={[ui.paneHeader, { left, width: width - 2 * actionSize - actionGap - spacing.md }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Volver a la portada: ${track.title}, ${track.artist ?? ''}`}
          onPress={() => { selection(); onPage('player'); }} style={({ pressed }) => [ui.paneSong, pressed && styles.pressed]}>
          {/* Two views: the entrance of a new song ends fully opaque, and in one with `smallCover` it would undo it. */}
          <Animated.View style={smallCover}>
            <LandingCover>
              <Animated.View key={track.id} entering={entering}><Artwork track={track} size={paneHeader.cover} radius={paneHeader.radius} /></Animated.View>
            </LandingCover>
          </Animated.View>
          <Animated.View style={[styles.grow, smallTitle]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.paneTitle, { color: color.ink }]}>{name}</Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.paneArtist, { color: color.soft }]}>{track.artist}</Text>
          </Animated.View>
        </Pressable>
      </View> : null}

      {/* What was just done is said over the title, or over the controls when the queue is open. */}
      {box && foot && heading ? <View pointerEvents="box-none" style={[ui.notice, { bottom: box.height - (pane ? foot.y : heading.y) + spacing.sm }]}>
        <NoticeHost notice={notice} />
      </View> : null}

      {shown === 'lyrics' && lyrics.data && foot ? (
        <Animated.View pointerEvents="box-none" style={[ui.lyricsTools, { top: foot.y - actionSize - 2, right: left }, lyricsTools]}>
          <GlassGroup spacing={8} style={ui.glassTools}>
            <GlassButton icon="image" iconSize={17} size={actionSize} label="Compartir la letra como imagen" onPress={onShareLyrics} />
            {timed ? <GlassButton icon={full ? 'minimize-2' : 'maximize-2'} iconSize={17} size={actionSize} label={full ? 'Mostrar los controles' : 'Letra a pantalla completa'}
              hint={full ? undefined : 'Esconde los controles y deja la pantalla encendida'} onPress={() => { selection(); setFull(!full); }} /> : null}
          </GlassGroup>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * The body of "En reproducción". `renderStage(size)` replaces the cover, as the YouTube player does; everything else stays
 * the same. `onOptions` adds its button beside the title; `crossfade` (seconds) shows the "MIX" badge; `swipe` is the shared
 * value that moves an edge-to-edge cover. `volume` (`{ value, onChange }`) adds the slider of the app's own level. `coverRef` finds the framed cover. `staged` is the phone's layout, where `pane`
 * ('lyrics' or 'queue') opens inside, and `renderQueue(padding, covered)` draws the queue. In the other one `list` is the native gesture of the page's
 * own scroll and `onScroll` follows it: dragging down from its top takes the whole player along (PlayerSheet).
 */
export function PlayerScreen({ staged = false, immersive = false, crossfade = 0, ...props }) {
  const Layout = staged ? StagedPlayer : ScrollingPlayer;
  return <Layout {...props} immersive={immersive} crossfade={crossfade} />;
}

const ui = StyleSheet.create({
  // The controls rest at the foot of the page; the space above them shows the cover.
  immersiveContent: { justifyContent: 'flex-end' },
  panel: { gap: 8 },
  panelCompact: { gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // The name of the chorus rises a little over the timeline, and must not touch the artist's.
  titleRowCompact: { paddingBottom: 6 },
  titleCopy: { flex: 1, minWidth: 0 },
  titleText: { gap: 2 },
  glassTools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusSlot: { minHeight: 20, justifyContent: 'center' },
  // Lying down there is no room to spare: the notice is written over the gap between the controls and the bar.
  statusSlotLying: { height: 0, minHeight: 0 },
  centered: { textAlign: 'center' },
  giveWay: { transitionProperty: 'opacity', transitionDuration: durations.fast },
  column: { ...StyleSheet.absoluteFill, alignItems: 'center' },
  area: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  flying: { position: 'absolute', top: 0, left: 0, overflow: 'hidden', borderCurve: 'continuous', transformOrigin: 'top left' },
  pane: { position: 'absolute', top: paneTop, left: 0, right: 0 },
  paneHeader: { position: 'absolute', top: paneHeader.top, height: paneHeader.cover },
  paneSong: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  paneTitle: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -.2 },
  paneArtist: { fontSize: 15, lineHeight: 20 },
  lyricsTools: { position: 'absolute' },
  notice: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
