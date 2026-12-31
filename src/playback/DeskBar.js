import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, IconButton } from '../components/Controls.js';
import { GlideIcon, glide } from '../components/glide.js';
import { selection } from '../components/haptics.js';
import { GlassSurface, useFolioTheme } from '../theme/appearance.js';
import { alpha, elevation } from '../theme/tokens.js';
import { AudioOutputControl } from './audioOutput.js';
import { BarTimeline } from './BarTimeline.js';
import { CoverRing, miniCover } from './CoverRing.js';
import { LoadingRing } from './LoadingRing.js';
import { mayHaveLyrics } from './lyricLines.js';
import { PlaybackIcon } from './PlaybackIcon.js';
import { useSongReel } from './SongReel.js';
import { VolumeSlider } from './VolumeSlider.js';

/** How large it is: what it holds, and no more. */
export const deskBar = { width: 672, height: 60 };
// Without the song, which the panel beside the page has already.
const bareWidth = 520;
// What shuffle and repeat take of it, and from what width on there is room for them.
const ordersWidth = 72;
const ordersFrom = 600;
// How long the bar of the volume waits for the pointer that left it.
const patience = 260;
const repeatLabels = { off: 'Repetir', all: 'Repetir todo', one: 'Repetir una' };
// The songs that are let go on it go to the queue (src/desk/songDrag.js).
const queueDrop = { dataSet: { drop: 'queue' } };

/** What goes by with the reel (SongReel) in the bar: the record inside of its ring, or the names. `reach` is how much of itself it moves. */
function Passing({ song: { at, current }, place, reach, style, children }) {
  const passing = useAnimatedStyle(() => {
    const away = at - place.get();
    return { opacity: Math.max(0, 1 - away * away), transform: [{ translateX: `${away * reach}%` }] };
  });
  return <Animated.View pointerEvents={current ? 'auto' : 'none'} accessibilityElementsHidden={!current} style={[current ? null : StyleSheet.absoluteFill, style, passing]}>{children}</Animated.View>;
}

/** One of the small buttons of the bar. Its icon is in the accent while what it does is on. */
function Tool({ icon, set, label, active, disabled, size = 20, onPress }) {
  const { color } = useFolioTheme();
  return (
    <IconButton label={label} selected={active} disabled={disabled} size={34} onPress={() => { selection(); onPress(); }}>
      <GlideIcon set={set} name={icon} size={size} color={active ? color.accent : color.ink} />
    </IconButton>
  );
}

/** What comes out while the pointer is over something, and stays for as long as it is held: whether it is out, and what tells it so. */
function useReveal() {
  const [open, setOpen] = useState(false);
  const leaving = useRef(null);
  const held = useRef(false);
  const inside = useRef(false);
  const enter = () => {
    inside.current = true;
    clearTimeout(leaving.current);
    setOpen(true);
  };
  const leave = () => {
    inside.current = false;
    clearTimeout(leaving.current);
    if (!held.current) leaving.current = setTimeout(() => setOpen(false), patience);
  };
  useEffect(() => {
    if (!open) return undefined;
    const release = () => {
      held.current = false;
      if (!inside.current) setOpen(false);
    };
    globalThis.addEventListener('pointerup', release);
    return () => globalThis.removeEventListener('pointerup', release);
  }, [open]);
  useEffect(() => () => clearTimeout(leaving.current), []);
  return { open, over: { onMouseEnter: enter, onMouseLeave: leave }, hold: { onPointerDown: () => { held.current = true; } } };
}

/** The volume in the bar: its icon silences the music and brings it back, and the wheel of the mouse moves it. */
function useVolume(audio, { value, onChange }) {
  const { previewVolume } = audio;
  // What it goes back to when it is no longer silenced.
  const before = useRef(value || 1);
  useEffect(() => { if (value > 0) before.current = value; }, [value]);
  const change = next => {
    previewVolume(next);
    onChange(next);
  };
  const turn = event => change(Math.min(1, Math.max(0, Math.round((value + (event.deltaY < 0 ? .05 : -.05)) * 100) / 100)));
  return { turn, silence: () => change(value ? 0 : before.current) };
}

const volumeIcon = value => (value === 0 ? 'volume-mute' : value < .4 ? 'volume-low' : value < .8 ? 'volume-medium' : 'volume-high');

/**
 * The mini player of a computer, a capsule that floats over the foot of the page and is as wide as what it holds: the record,
 * which opens Now Playing, with the title over its timeline; the controls; and the lyrics, the queue and the volume. `width`
 * is what there is for it, and it leaves out what does not fit.
 * `panel` is what the panel beside the page shows, which those tools open and close (DeskPanel); without one they open the player.
 * While it is open it has the cover, the names, the heart, the lyrics and the queue, and the capsule is only what moves the music.
 * `frame` and `cover` are refs to all of it and to its cover: the player comes out of them, and goes back.
 */
export function DeskBar({ audio, saved = false, editable = true, onSave, volume, panel, width, onOpenPlayer, onOpenQueue, onTurnQueue, onTurnLyrics, onOptions, frame, cover }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const { track, session, status, playIcon, playLabel, canNext, skip, togglePlayback, toggleShuffle, cycleRepeat } = audio;
  const { songs, place } = useSongReel(audio, reduceMotion);
  const { turn: turnVolume, silence } = useVolume(audio, volume);
  const { open, over, hold } = useReveal();
  if (!track) return session.upNext.length ? <ActionButton icon="list" onPress={onOpenQueue}>Abrir cola</ActionButton> : null;
  const { disc, ring } = miniCover.full;
  const whole = !panel;
  // The queue in the panel has them already, larger.
  const orders = width >= ordersFrom && panel !== 'queue' && !track.live;
  const turn = delta => {
    selection();
    skip(delta);
  };
  return (
    <View ref={frame} collapsable={false} {...queueDrop} style={[ui.place, { maxWidth: (whole ? deskBar.width : bareWidth) - (orders ? 0 : ordersWidth) }, /** @type {any} */ ({ boxShadow: `0 0 0 1px ${color.lineStrong}, 0 12px 32px ${alpha(color.shadow, .36)}` })]}>
      <GlassSurface role="floating" radius={deskBar.height / 2} style={[ui.bar, !whole && ui.bare]}>
          {whole ? <Pressable accessibilityRole="button" accessibilityLabel={`Abrir reproductor: ${track.title}, ${track.artist ?? ''}`} onPress={onOpenPlayer}
            onLongPress={() => onOptions(track)} style={({ pressed }) => pressed && styles.pressed}>
            <CoverRing audio={audio} size={ring}>
              <View ref={cover} collapsable={false} style={[ui.disc, { width: disc, height: disc, borderRadius: disc / 2 }]}>
                {songs.map(song => <Passing key={song.key} song={song} place={place} reach={100}><Artwork track={song.track} size={disc} radius={0} /></Passing>)}
              </View>
            </CoverRing>
          </Pressable> : null}
          <View style={ui.song}>
            {/* The record already says what it does to who reads the screen by ear or goes with the keyboard. */}
            {whole ? <Pressable accessible={false} {...{ tabIndex: -1 }} onPress={onOpenPlayer} onLongPress={() => onOptions(track)} style={({ pressed }) => [ui.window, pressed && styles.pressed]}>
              {songs.map(song => <Passing key={song.key} song={song} place={place} reach={46} style={ui.names}>
                <Animated.Text numberOfLines={1} style={[styles.miniTitle, ui.title, glide]}>{splitTitle(song.track.title).name}</Animated.Text>
                {song.track.artist ? <Animated.Text numberOfLines={1} style={[styles.miniArtist, ui.artist, glide]}>{song.track.artist}</Animated.Text> : null}
              </Passing>)}
            </Pressable> : null}
            {track.live ? <Text style={[ui.live, { color: color.danger }]}>En directo</Text> : <BarTimeline key={session.revision} audio={audio} />}
          </View>
          {track.live || !whole ? null : <IconButton icon="heart" iconSize={19} size={36} selected={saved} tint={saved ? color.accent : undefined} disabled={!editable}
            label={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} onPress={() => onSave(track)} />}
          <View style={ui.buttons}>
            {orders ? <Tool icon="shuffle" label="Aleatorio" active={session.shuffle} size={19} onPress={toggleShuffle} /> : null}
            <Tool icon="play-back" label="Canción anterior" onPress={() => turn(-1)} />
            <IconButton label={playLabel} busy={status.isBuffering} size={40} onPress={togglePlayback} style={{ borderRadius: 20, backgroundColor: color.ink }}>
              <LoadingRing active={status.isBuffering} size={46} width={2} />
              <PlaybackIcon filled name={playIcon} size={22} color={color.paper} />
            </IconButton>
            <Tool icon="play-forward" label="Canción siguiente" disabled={!canNext} onPress={() => turn(1)} />
            {orders ? <Tool set={session.repeat === 'one' ? 'material' : undefined} icon={session.repeat === 'one' ? 'repeat-once' : 'repeat'} label={repeatLabels[session.repeat]}
              active={session.repeat !== 'off'} size={session.repeat === 'one' ? 21 : 19} onPress={cycleRepeat} /> : null}
          </View>
        <View style={ui.buttons}>
          {whole && mayHaveLyrics(track) ? <Tool icon="chatbox-ellipses-outline" label="Letra" onPress={onTurnLyrics} /> : null}
          {whole ? <Tool icon="list" label={session.upNext.length ? `Cola, ${session.upNext.length} canciones` : 'Cola'} size={22} onPress={onTurnQueue} /> : null}
          {audio.canSetVolume ? <View {...{ onWheel: turnVolume, ...over, dataSet: { told: '' } }}>
            <Tool icon={volumeIcon(volume.value)} label={volume.value ? 'Silenciar' : 'Quitar silencio'} onPress={silence} />
          </View> : null}
        </View>
      </GlassSurface>
      {/* Its bar comes out over the capsule, which cuts what is inside of it. */}
      {open ? <View {...{ onWheel: turnVolume, ...over, ...hold }} style={ui.over}>
        <View style={[ui.slider, elevation(2, color), { backgroundColor: color.elevated, borderColor: color.lineStrong }]}>
          <View style={ui.rail}><VolumeSlider plain value={volume.value} onPreview={audio.previewVolume} onChange={volume.onChange} /></View>
          <Text style={[ui.level, { color: color.soft }]}>{Math.round(volume.value * 100)}</Text>
          <AudioOutputControl iconSize={16} controlStyle={ui.output} />
        </View>
      </View> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  place: { alignSelf: 'center', width: '100%', borderRadius: deskBar.height / 2 },
  bar: { flexDirection: 'row', alignItems: 'center', height: deskBar.height, paddingStart: 7, paddingEnd: 12, gap: 10 },
  bare: { paddingStart: 20 },
  song: { flex: 1, minWidth: 0, gap: 1 },
  disc: { overflow: 'hidden' },
  window: { overflow: 'hidden' },
  names: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { flexShrink: 1, fontSize: 14, lineHeight: 19 },
  artist: { flexShrink: 0, maxWidth: '42%', fontSize: 13, lineHeight: 19 },
  live: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  // It touches the capsule, for the pointer to go from one to the other.
  over: { position: 'absolute', end: 0, bottom: '100%', paddingBottom: 8 },
  slider: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 228, height: 44, paddingStart: 16, paddingEnd: 7, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  rail: { flex: 1 },
  output: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  level: { width: 26, fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'right', fontVariant: ['tabular-nums'] },
});
