import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { pictureSource } from '../components/Artwork.js';
import { ActionButton, GlassButton, ListGroup, SettingRow } from '../components/Controls.js';
import { selection } from '../components/haptics.js';
import { RecordingCredits } from '../components/MusicDetails.js';
import Animated, {
  Easing, FadeIn, FadeInDown, cancelAnimation, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import { NoticeHost } from '../app/DockNotice.js';
import { notePress } from '../components/menuPlace.js';
import { SwipeHandle, useClock } from '../components/motion.js';
import { FolioTheme, GlassGroup, GlassTarget, GlassTargetContext, useFolioTheme } from '../theme/appearance.js';
import { deskColumns, deskControls, immersiveCoverHeight, modalOrientations, paneHeader } from '../theme/layout.js';
import { alpha, blur, curves, durations, fallbackHue, motion } from '../theme/tokens.js';
import { useLayout } from '../theme/useLayout.js';
import { DeskPlayer } from './DeskPlayer.js';
import { DriveMode } from './DriveMode.js';
import { mayHaveLyrics } from './lyricLines.js';
import { LyricsView } from './LyricsView.js';
import { PictureShade } from '../components/PictureShade.js';
import { CoverVeil, ImmersiveCover, coverRadius } from './PlayerArtwork.js';
import { fillsWindow, isImmersive } from './immersive.js';
import { PlayerScreen } from './PlayerScreen.js';
import { pausedCover } from './PlayerStage.js';
import { Grabber, LandingCover, PlayerSheet } from './PlayerSheet.js';
import { QueueEditor } from './QueueEditor.js';
import { SoundPage } from './SoundPage.js';
import { bigTransport } from './Transport.js';
import { useCoverAim } from './useCoverAim.js';
import { usePlayerTheme } from './usePlayerTheme.js';
import { volumeHeight } from './VolumeSlider.js';
import { WholeCover } from './WholeCover.js';
import { YouTubePlayer } from './YouTubePlayer.js';

// On a computer the page of the car is Modo sala (DriveMode.web.js): it has all of the screen, with keys of its own.
const wholeDrive = Platform.OS === 'web';
const pageTitles = { queue: 'Cola de reproducción', info: 'Información', sleep: 'Temporizador', lyrics: 'Letra', sound: 'Sonido', drive: 'Modo coche' };
// A page of the player rises into place from the bar that opens it; the player itself fades back in.
const pageEntry = FadeInDown.duration(durations.emphasis).easing(curves.easeOut);
const returnEntry = FadeIn.duration(durations.base);
const dissolve = { transitionProperty: 'opacity', transitionDuration: 240, transitionTimingFunction: motion.cssEaseOut };
// The edge-to-edge cover comes back once the small one is about to reach it (paneSpring), so that it is never seen twice.
const dissolveBack = { ...dissolve, transitionDelay: 170 };
// The picture is behind the page, which is what has the pointer (desktop/bridge/livingCover.js).
const picturePage = { dataSet: { picturePage: '' } };
const sleepOptions = [5, 15, 30, 45, 60, 90];

// A shadow from the lower corner, so that the page is not one flat colour: the cover's own light stays on the other side.
const cornerShadow = [alpha('#000000', .46), alpha('#000000', .16), alpha('#000000', 0)];

// How dark that shade is from the top to the foot. Light enough that the record's colours carry the page, dark enough at the
// bottom for the controls. The lyrics, large and bold, let more of the colours through than a page of small text.
// In the car the cover itself is seen, so it has the lightest one: there the text is on tiles of its own (DriveMode).
const shades = { cover: [.26, .5, .82], lyrics: [.46, .58, .8], text: [.6, .72, .88], drive: [.56, .22, .3] };

/**
 * The cover itself, heavily blurred, tints the whole player. In the dark themes a neutral black veil darkens it
 * without changing its hue, so the colour of the record survives and white text keeps its contrast even over a
 * white or very saturated cover (at least 4.5:1 where text sits, from the middle down). The light theme veils it
 * with paper instead. A song without a cover takes its own fallback colour. It steps aside when transparency is
 * reduced or the setting is off.
 *
 * `shade` names how deep the veil is (see shades): a page of text has a deeper one from the top, so every line keeps its
 * contrast, and one dissolves into the other. `edgeToEdge` is whether this song's cover goes edge to edge in the player; it is
 * seen while `immersive`, and stays behind the pages opened from there, so that going and coming back is a dissolve. `swipe`
 * moves it with the finger. In the window of a computer that cover fills it all (`whole`: what WholeCover needs), also with something open
 * beside the song.
 */
function AmbientBackground({ track, source, large, edgeToEdge = false, immersive = false, playing = false, shade = 'cover', swipe, whole = null }) {
  const { color, solidSurfaces, reduceMotion, ambient } = useFolioTheme();
  const { top, bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Its large picture is only asked for once it is to be seen.
  const [seen, setSeen] = useState(immersive);
  if (immersive && !seen) setSeen(true);
  const driving = shade === 'drive';
  const [driven, setDriven] = useState(driving);
  if (driving && !driven) setDriven(true);
  if (!track || solidSurfaces || ambient === false) return null;
  // The shade is the page's own paper, in the hue of the cover.
  const tone = color.paper;
  // An edge-to-edge cover lies under the shade, which dissolves its foot and then darkens the page for the controls.
  const coverHeight = immersiveCoverHeight(width, height, bottom);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.clip]}>
      {source ? <MovingCover source={source} still={reduceMotion} paused={!playing} />
        : <View style={[StyleSheet.absoluteFill, { backgroundColor: fallbackHue(track) }]} />}
      {/* For the car, the cover out of focus but still itself, and still: nothing moves behind what one glances at. */}
      {large && driven ? <Animated.View style={[StyleSheet.absoluteFill, { opacity: driving ? 1 : 0 }, dissolve]}>
        <Image accessible={false} source={large} contentFit="cover" cachePolicy="memory-disk" blurRadius={Platform.OS === 'ios' ? blur.driveIOS : blur.driveAndroid}
          transition={reduceMotion ? 0 : { duration: 500, effect: 'cross-dissolve' }} style={[StyleSheet.absoluteFill, ui.oversize]} />
      </Animated.View> : null}
      {edgeToEdge && seen ? <Animated.View style={[StyleSheet.absoluteFill, { opacity: immersive ? 1 : 0 }, immersive && !reduceMotion ? dissolveBack : dissolve]}>
        <LandingCover style={[ui.veil, { top: 0, height: coverHeight }]}>
          <ImmersiveCover track={track} playing={playing && immersive} swipe={swipe} />
        </LandingCover>
        <CoverVeil tone={tone} style={[ui.veil, { top: 0, height: coverHeight }]} />
        {/* The page under it is as solid where they meet, and starts a point higher so that no seam shows. It then lightens for the blurred cover to tint it. */}
        <LinearGradient colors={[1, .74, .84].map(value => alpha(tone, value))} locations={[0, .4, 1]}
          style={[ui.veil, { top: coverHeight - 1, bottom: 0 }]} />
        <LinearGradient colors={cornerShadow} locations={[0, .4, .8]} start={{ x: 0, y: 1 }} end={{ x: .9, y: .4 }} style={StyleSheet.absoluteFill} />
        <PictureShade top={top} />
      </Animated.View> : null}
      {Object.entries(shades).map(([name, depths]) => (
        <Animated.View key={name} style={[StyleSheet.absoluteFill, { opacity: name === shade && !immersive ? 1 : 0 }, immersive && !reduceMotion ? dissolveBack : dissolve]}>
          <LinearGradient colors={depths.map(value => alpha(tone, value))} locations={[0, .5, 1]} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ))}
      {whole ? <WholeCover track={track} playing={playing} swipe={swipe} {...whole} /> : null}
    </View>
  );
}

// One turn of the slow drift. Long enough that the motion is felt rather than watched.
const driftPeriod = 60_000;

/**
 * The blurred cover, alive: two layers of it turn and drift past each other, so the colours of the record flow slowly
 * across the player, as in Apple Music. Only transforms run, on the UI thread: the blur is computed once, from a small
 * image. With Reduce Motion it stands still.
 */
function MovingCover({ source, still, paused = false }) {
  const { width, height } = useWindowDimensions();
  // Square layers as large as the screen's diagonal never show a corner while they turn.
  const side = Math.ceil(Math.hypot(width, height));
  const place = { position: /** @type {'absolute'} */ ('absolute'), width: side, height: side, left: (width - side) / 2, top: (height - side) / 2 };
  const turn = useSharedValue(0);
  useEffect(() => {
    if (still) {
      cancelAnimation(turn);
      turn.set(0);
      return undefined;
    }
    // In pause the colours stop where they are, and go on from there: a turn that ends at 1 is where the next starts.
    if (paused) {
      cancelAnimation(turn);
      return undefined;
    }
    const from = turn.get() % 1;
    turn.set(withSequence(
      withTiming(1, { duration: (1 - from) * driftPeriod, easing: Easing.linear }),
      withRepeat(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: driftPeriod, easing: Easing.linear })), -1, false),
    ));
    return () => cancelAnimation(turn);
  }, [paused, still, turn]);
  const back = useAnimatedStyle(() => {
    const phase = turn.get() * Math.PI * 2;
    return { transform: [{ translateX: Math.cos(phase) * side * .06 }, { rotate: `${turn.get() * 360}deg` }, { scale: 1.25 + Math.sin(phase) * .06 }] };
  });
  const front = useAnimatedStyle(() => {
    const phase = turn.get() * Math.PI * 2;
    return { transform: [{ translateY: Math.sin(phase * 2) * side * .05 }, { rotate: `${90 - turn.get() * 360}deg` }, { scale: 1.6 + Math.cos(phase) * .08 }] };
  });
  const image = <Image accessible={false} source={source} contentFit="cover" cachePolicy="memory"
    blurRadius={Platform.OS === 'ios' ? blur.ambientIOS : blur.ambientAndroid}
    transition={still ? 0 : { duration: 600, effect: 'cross-dissolve' }} style={StyleSheet.absoluteFill} />;
  return <>
    <Animated.View style={[place, back]}>{image}</Animated.View>
    {still ? null : <Animated.View style={[place, ui.frontLayer, front]}>{image}</Animated.View>}
  </>;
}

function SleepTimer({ sleep, onChange }) {
  const { styles } = useFolioTheme();
  const now = useClock(sleep?.mode === 'time');
  const remaining = sleep?.mode === 'time' ? Math.max(1, Math.ceil((sleep.endsAt - now) / 60_000)) : null;
  const choose = option => { selection(); onChange(option); };
  return (
    <>
      <Text style={styles.intro}>
        {sleep?.mode === 'track' ? 'La música se detendrá al terminar esta canción.'
          : remaining ? `La música se detendrá dentro de ${remaining} min, con un fundido de volumen al final.`
            : 'Detén la música automáticamente. El volumen bajará poco a poco durante los últimos segundos.'}
      </Text>
      {/* The options float over the player's cover in Liquid Glass on iOS 26. */}
      <ListGroup glass variant="clear">
        {sleepOptions.map(minutes => (
          <SettingRow key={minutes} icon="clock" selected={sleep?.mode === 'time' && sleep.minutes === minutes}
            label={minutes < 60 ? `${minutes} minutos` : minutes === 60 ? '1 hora' : '1 hora y 30 minutos'} onPress={() => choose(minutes)} />
        ))}
        <SettingRow key="track" icon="disc" selected={sleep?.mode === 'track'} label="Al terminar la canción" onPress={() => choose('track')} />
      </ListGroup>
      {sleep ? <View style={styles.spaceAbove}><ActionButton icon="x" onPress={() => choose(null)}>Desactivar temporizador</ActionButton></View> : null}
    </>
  );
}

// The tab dock stays behind the player: "En reproducción" is a full-screen page of its own.
function PlayerPage({ audio, radio, page, saved, editable, onSaveQueue, onBack, onSave, onOpenCreator, onPage, onOptions, crossfade, volume,
  driveSources, notice, onNotice, normalizeVolume, onPreference, origin, locateDock, closing, onLeaving, onClosed, videoVisible }) {
  const { styles, color, scheme, solidSurfaces, ambient, reduceMotion, bigControls } = useFolioTheme();
  const layout = useLayout((volume ? volumeHeight : 0) + (bigControls ? bigTransport : 0));
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { track, canNext, skip } = audio;
  // The song whose lyrics are being turned into a picture.
  const [lyricsPicture, setLyricsPicture] = useState(null);
  const onLyrics = page === 'lyrics' && Boolean(track);
  const pickingLyrics = onLyrics && lyricsPicture === track.id;
  // On a phone the lyrics and the queue open inside the player, under its cover (PlayerScreen), and in the window of a computer
  // beside it (DeskPlayer); anywhere else they are pages.
  const desk = Boolean(track) && layout.deskPlayer && !audio.videoMode;
  const staged = Boolean(track) && !desk && layout.stagedPlayer && !audio.videoMode;
  const inside = (staged || desk) && !pickingLyrics && (page === 'lyrics' || page === 'queue');
  const pane = inside && (page === 'queue' || mayHaveLyrics(track)) ? page : null;
  const showingTrack = (page === 'player' || inside) && track;
  const returnsToPlayer = !!track && !showingTrack;
  // Station logos often have transparent backgrounds. Use the station color for those pages.
  const backdropSource = track && track.kind !== 'station' && !solidSurfaces && ambient !== false ? pictureSource(track, 120) : null;
  const driving = page === 'drive' && Boolean(track);
  const inRoom = driving && wholeDrive;
  const largeSource = driving && !inRoom && backdropSource ? pictureSource(track, 480) : null;
  const glassVariant = showingTrack && backdropSource ? 'clear' : 'regular';
  const edgeToEdge = isImmersive({ track, ambient, solidSurfaces, layout, videoMode: audio.videoMode });
  const immersive = !!showingTrack && !pane && edgeToEdge;
  // Lying down, a phone only just holds the controls: the header is then no more than the bar one drags.
  const lying = !!showingTrack && layout.shortLandscape && !audio.videoMode;
  const swipe = useSharedValue(0);
  // In the window of a computer the cover fills it, and makes room for what is open beside the song.
  const [queueBeside, setQueueBeside] = useState(true);
  const fills = desk && !!showingTrack && fillsWindow({ track, ambient, solidSurfaces, layout, videoMode: audio.videoMode });
  const aim = useCoverAim(fills ? track : null, width, height) ?? .5;
  const whole = useMemo(() => {
    if (!fills) return null;
    const lyrics = pane === 'lyrics';
    const { centre, lyricsAt } = deskColumns(layout, width, { lyrics, queue: pane === 'queue' || (lyrics && layout.deskQueueWidth > 0 && queueBeside) });
    return { controls: deskControls + (volume ? volumeHeight : 0) + (bigControls ? bigTransport : 0), beside: pane ? lyricsAt : null, shift: pane ? centre - width / 2 : 0 };
  }, [bigControls, fills, layout, pane, queueBeside, volume, width]);
  // The page the player opens on comes with the player; the ones opened from there have an entrance of their own.
  const place = showingTrack ? 'player' : page;
  const [visit, setVisit] = useState({ page: place, moved: false });
  if (visit.page !== place) setVisit({ page: place, moved: true });
  const entry = visit.moved && !reduceMotion ? showingTrack ? returnEntry : pageEntry : undefined;
  const backdrop = useRef(null);
  // Dragging down: how far, and how much of the page is above the top of its list.
  const pull = useSharedValue(0);
  const scrolled = useSharedValue(0);
  // A new one for every page: the drag learns of its list when the two are attached.
  const list = useMemo(() => Gesture.Native().shouldCancelWhenOutside(false).withTestId('player-' + page), [page]);
  const onScroll = useAnimatedScrollHandler(event => { scrolled.set(event.contentOffset.y); });
  useEffect(() => { scrolled.set(0); }, [page, scrolled]);
  // The cover that flies to the mini player: the square the edge-to-edge one is cut from, the framed one (smaller on pause)
  // or the small one beside the title of the lyrics and the queue.
  const [framedCover, setFramedCover] = useState(null);
  const coverHeight = immersiveCoverHeight(width, height, insets.bottom);
  const coverTrack = showingTrack && !audio.videoMode ? track : null;
  const smallLeft = insets.left + (width - insets.left - insets.right - layout.playerPanelWidth) / 2;
  const rest = audio.status.playing || audio.status.isBuffering || reduceMotion ? 1 : pausedCover;
  const flight = useMemo(() => (!coverTrack ? null
    : pane && !desk ? { track: coverTrack, size: paneHeader.cover, from: { x: smallLeft, y: insets.top + paneHeader.top, size: paneHeader.cover, radius: paneHeader.radius } }
      : fills ? pane ? null : { track: coverTrack, size: Math.max(width, height), from: { x: Math.min(0, (width - height) / 2), y: Math.min(0, height - width) * aim, size: Math.max(width, height), radius: 0 } }
      : immersive ? { track: coverTrack, size: coverHeight, from: { x: (width - coverHeight) / 2, y: 0, size: coverHeight, radius: 0 } }
        : { track: coverTrack, size: layout.playerArtSize, view: framedCover, radius: coverRadius, rest }),
  [aim, coverHeight, coverTrack, desk, fills, framedCover, height, immersive, insets.top, layout.playerArtSize, pane, rest, smallLeft, width]);
  const header = (
    /* Both header controls share one glass container, so iOS renders them with a single backdrop. */
    <GlassGroup spacing={0} style={[styles.masthead, styles.playerMasthead, layout.desk && ui.headerDesk, lying && ui.headerLying, { paddingHorizontal: layout.gutter - 4 }]}>
      {returnsToPlayer ? <GlassButton icon="chevron-left" iconSize={22} variant={glassVariant} label="Volver al reproductor" onPress={pickingLyrics ? () => setLyricsPicture(null) : onBack} />
        : lying ? null : layout.desk ? <GlassButton icon="chevron-down" iconSize={22} variant={glassVariant} label="Volver a la app" onPress={onLeaving} />
          : <View style={styles.iconButton} />}
      {/* The page names itself in the identity's mono label, as the covers' tags do. Over a cover, which often has words of its own, only for screen readers. */}
      {immersive || fills || lying ? <View accessible accessibilityRole="header" accessibilityLabel="En reproducción" style={ui.headerCopy} />
        : <Text accessibilityRole="header" style={[styles.screenTitle, styles.kickerTitle, ui.headerCopy, !returnsToPlayer && ui.headerUnderBar]}>
          {showingTrack ? 'En reproducción' : pageTitles[page] ?? 'Cola de reproducción'}
        </Text>}
      {/* The song's options sit beside its title; only the video player keeps them up here. */}
      {showingTrack && audio.videoMode ? <GlassButton icon="more-horizontal" iconSize={22} variant={glassVariant} label="Opciones de canción"
        onPress={() => onOptions(track)} /> : onLyrics ? <GlassButton icon={pickingLyrics ? 'align-left' : 'image'} iconSize={20} variant={glassVariant}
        label={pickingLyrics ? 'Volver a la letra' : 'Compartir la letra como imagen'} onPress={() => setLyricsPicture(pickingLyrics ? null : track.id)} />
        : lying ? null : <View style={styles.iconButton} />}
    </GlassGroup>
  );
  // The whole page can be dragged down. Over a video, a web page with touches of its own, only its header; over the lyrics or
  // the queue, which scroll, the row of the small cover; and a page opened from the player goes back to it.
  const handle = returnsToPlayer ? 0 : desk ? insets.top + 64 : pane ? insets.top + paneHeader.top + paneHeader.cover + 8 : showingTrack && !audio.videoMode ? height * 2 : insets.top + 64;
  return (
    <GlassTargetContext.Provider value={backdrop}>
    <PlayerSheet origin={origin} locate={locateDock} closing={closing} onLeaving={onLeaving} onClosed={onClosed} pull={pull} handle={handle}
      scroll={{ gesture: list, offset: scrolled }} flight={flight}>
    <View {...(fills ? picturePage : null)} style={styles.grow} onAccessibilityEscape={onBack} onMagicTap={audio.togglePlayback}>
      <StatusBar barStyle={scheme === 'light' ? 'dark-content' : 'light-content'} />
      {/* The ambient artwork is what the player's glass controls sample. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <GlassTarget targetRef={backdrop} style={[StyleSheet.absoluteFill, { backgroundColor: color.paper }]}>
          <AmbientBackground track={track} source={backdropSource} large={largeSource} edgeToEdge={edgeToEdge} immersive={immersive} playing={audio.status.playing}
            shade={inRoom ? 'lyrics' : driving ? 'drive' : onLyrics && !pickingLyrics ? 'lyrics' : pane || !showingTrack ? 'text' : 'cover'} swipe={swipe} whole={whole} />
        </GlassTarget>
      </View>
      <SafeAreaView style={styles.grow}>
        {inRoom ? null : returnsToPlayer ? <SwipeHandle direction="down" onSwipe={onBack}>{header}</SwipeHandle>
          : staged && showingTrack ? <View accessible accessibilityRole="header" accessibilityLabel="En reproducción" />
            : <View>{header}<Grabber pull={pull} onPress={onBack} /></View>}
        <Animated.View key={place} entering={entry} style={styles.grow}>
        {/* YouTube plays as audio; its visible player appears only when YouTube withholds the audio. */}
        {showingTrack && audio.videoMode ? (
          <YouTubePlayer key={audio.session.revision} audio={audio} layout={layout} presented={videoVisible} saved={saved} editable={editable}
            onSave={onSave} onPage={onPage} glassVariant={glassVariant} />
        ) : showingTrack && desk ? (
          <DeskPlayer pane={pane} whole={fills} swipe={swipe} queueBeside={queueBeside} onQueueBeside={setQueueBeside}
            renderQueue={(padding, covered) => <QueueEditor inside padding={padding} covered={covered} audio={audio} radio={radio} onSave={editable ? onSaveQueue : undefined} onNotice={onNotice} />}
            volume={volume} audio={audio} layout={layout} saved={saved} editable={editable} onSave={onSave} onPage={onPage} coverRef={setFramedCover} onOptions={onOptions} crossfade={crossfade}
            onOpenCreator={() => onOpenCreator({ id: track.creatorId, name: track.artist, handle: track.creatorHandle, verified: track.creatorVerified, providerId: track.providerId })} />
        ) : showingTrack ? (
          <PlayerScreen staged={staged} pane={pane} onShareLyrics={() => setLyricsPicture(track.id)}
            renderQueue={(padding, covered) => <QueueEditor inside padding={padding} covered={covered} audio={audio} radio={radio} onSave={editable ? onSaveQueue : undefined} onNotice={onNotice} />}
            volume={volume} notice={notice} immersive={edgeToEdge} audio={audio} layout={layout} saved={saved} editable={editable} onSave={onSave} glassVariant={glassVariant}
            onOpenCreator={() => onOpenCreator({ id: track.creatorId, name: track.artist, handle: track.creatorHandle, verified: track.creatorVerified, providerId: track.providerId })}
            onPage={onPage} coverRef={setFramedCover} onOptions={onOptions} crossfade={crossfade} swipe={swipe} list={list} onScroll={onScroll} />
        ) : page === 'drive' && track ? (
          <DriveMode audio={audio} saved={saved} editable={editable} onSave={onSave} padding={layout.gutter} sources={driveSources} volume={volume} onPicture={Boolean(backdropSource)} onBack={onBack} />
        ) : page === 'lyrics' && track ? (
          <View style={styles.grow}>
            <LyricsView key={track.id} track={track} audio={audio} padding={layout.gutter} picking={pickingLyrics} />
          </View>
        ) : (
          <ScrollView style={styles.grow} contentContainerStyle={[styles.playerContent, { paddingHorizontal: layout.gutter }]}>
            {page === 'info' && track ? <RecordingCredits track={track} playbackFormat={audio.format} />
              : page === 'sleep' ? <SleepTimer sleep={audio.sleep} onChange={option => { audio.setSleepTimer(option); onPage('player'); }} />
                : page === 'sound' ? <SoundPage audio={audio} crossfade={crossfade} normalizeVolume={normalizeVolume} editable={editable} onPreference={onPreference} />
                : <>
                  {!track && canNext ? <View style={ui.queueStart}>
                    <ActionButton icon="play" strong onPress={() => skip(1)}>Reproducir cola</ActionButton>
                  </View> : null}
                  <QueueEditor audio={audio} radio={radio} onSave={editable ? onSaveQueue : undefined} onNotice={onNotice} />
                </>}
          </ScrollView>
        )}
        </Animated.View>
        {/* On a phone the page itself knows where its notices do not cover anything (PlayerScreen). */}
        {staged && showingTrack ? null : <View pointerEvents="box-none" style={[ui.notice, inRoom && ui.noticeHigh]}><NoticeHost notice={notice} /></View>}
        {/* Over the page, whose cover goes up to the top. With the small cover there, it leaves the row under it free. */}
        {staged && showingTrack ? <Grabber pull={pull} onPress={onLeaving} short={Boolean(pane)} /> : null}
      </SafeAreaView>
    </View>
    </PlayerSheet>
    </GlassTargetContext.Provider>
  );
}

/** Notes where a touch starts, for the menu it may open (GlassMenu). It never takes the touch. */
function watchPress(event) {
  notePress(event.nativeEvent);
  return false;
}

/** The player comes and goes as a card (PlayerSheet): the modal under it only appears, without a movement of its own. */
export function PlayerModal({ visible, onBack, onDismiss, origin, overlay, ...props }) {
  const theme = usePlayerTheme(props.audio.track);
  const { styles } = theme;
  // Known before the player opens, so that its cover is there from the start.
  useCoverAim(props.audio.track, 2, 1);
  const [presented, setPresented] = useState(false);
  if (!visible && presented) setPresented(false);
  return (
    <Modal visible={visible} transparent animationType="none" supportedOrientations={modalOrientations}
      statusBarTranslucent navigationBarTranslucent onRequestClose={onBack} onShow={() => setPresented(true)} onDismiss={onDismiss}>
      {visible ? (
        <GestureHandlerRootView style={styles.grow}>
          <View style={styles.grow} onStartShouldSetResponderCapture={watchPress}><SafeAreaProvider><FolioTheme.Provider value={theme}>
            <PlayerPage {...props} videoVisible={presented} origin={origin} onBack={onBack} />
          </FolioTheme.Provider></SafeAreaProvider></View>
          {/* Sheets opened from the player (song options, add to playlist) present over it, in its colours. */}
          <FolioTheme.Provider value={theme}>{overlay}</FolioTheme.Provider>
        </GestureHandlerRootView>
      ) : null}
    </Modal>
  );
}

const ui = StyleSheet.create({
  veil: { position: 'absolute', left: 0, right: 0 },
  frontLayer: { opacity: .55 },
  clip: { overflow: 'hidden' },
  headerCopy: { flex: 1, minWidth: 0, paddingVertical: 4 },
  headerLying: { minHeight: 24 },
  headerDesk: { maxWidth: '100%' },
  // Centred under the bar one drags the player down with.
  headerUnderBar: { textAlign: 'center', paddingTop: 10, paddingBottom: 0 },
  queueStart: { marginBottom: 16 },
  notice: { position: 'absolute', left: 0, right: 0, bottom: 16, alignItems: 'center' },
  noticeHigh: { bottom: 124 },
  // Its edges, which the blur makes see-through, stay out of sight.
  oversize: { transform: [{ scale: 1.14 }] },
});
