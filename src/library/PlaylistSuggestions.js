import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { FadeIn, FadeOut, Keyframe, LinearTransition } from 'react-native-reanimated';
import { useQuery } from '@tanstack/react-query';
import { splitTitle } from '../catalog/cleanTitle.js';
import { youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { Artwork } from '../components/Artwork.js';
import { SectionHeader } from '../components/Controls.js';
import { success } from '../components/haptics.js';
import { PressableScale } from '../components/motion.js';
import { RowSkeleton } from '../components/Skeletons.js';
import { recordingIndex } from '../playback/recordingIdentity.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, spacing, touch } from '../theme/tokens.js';

const shown = 10;
// An added song stays in the list this long, with its check, before it leaves for the playlist.
const lingerFor = 700;
const reflow = LinearTransition.duration(durations.emphasis).easing(curves.easeOut);
const leaves = FadeOut.duration(durations.base);
// The plus turns into a check that lands with a small bounce.
const checks = new Keyframe({
  0: { opacity: 0, transform: [{ scale: .5 }] },
  60: { opacity: 1, transform: [{ scale: 1.18 }], easing: curves.easeOut },
  100: { transform: [{ scale: 1 }], easing: curves.easeInOut },
}).duration(durations.emphasis + 60);

/** The songs a round of suggestions starts from: two of the playlist, other ones each time it is refreshed. */
export function suggestionSeeds(tracks, round) {
  if (!tracks.length) return [];
  const first = (round * 2) % tracks.length;
  return [...new Set([first, (first + 1) % tracks.length])].map(index => tracks[index]);
}

/** YouTube Music's radio of the seeds, without what the playlist already has. */
async function loadSuggestions(seeds, signal) {
  const songs = await Promise.all(seeds.map(async seed => {
    const song = youtubeVideoId(seed) ? seed : await youtubeMusicProvider.findSong(seed, { signal }).catch(() => null);
    return song ? youtubeMusicProvider.radio(youtubeVideoId(song), { signal }).catch(() => []) : [];
  }));
  const seen = new Set();
  // The radios take turns, so both seeds have their say in the first rows.
  const mixed = [];
  for (let index = 0; index < Math.max(...songs.map(list => list.length), 0); index++) {
    for (const list of songs) if (list[index] && !seen.has(list[index].id)) { seen.add(list[index].id); mixed.push(list[index]); }
  }
  return mixed;
}

/** The songs like some of a playlist's: asked once for the page and for the window that adds songs to it. */
export function suggestionsQuery(listId, seeds) {
  return {
    queryKey: ['playlist-suggestions', listId, seeds.map(seed => seed.id).join('|')], staleTime: 30 * 60_000, gcTime: 30 * 60_000, retry: false,
    queryFn: ({ signal }) => loadSuggestions(seeds, signal),
  };
}

/**
 * "Canciones recomendadas" at the foot of a playlist, as on Spotify: songs like its own, each added with its button. One
 * request per round, made when the playlist opens; "Otras" asks again from other songs of it.
 */
export function PlaylistSuggestions({ list, tracks, nav, actions, editable }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  // The seeds are chosen when a round starts, not again for every song added: that would ask again and lose the list.
  const [picked, setPicked] = useState(() => ({ round: 0, seeds: suggestionSeeds([...tracks].reverse(), 0) }));
  if (!picked.seeds.length && tracks.length) setPicked({ ...picked, seeds: suggestionSeeds([...tracks].reverse(), picked.round) });
  const { seeds } = picked;
  const nextRound = () => setPicked(({ round }) => ({ round: round + 1, seeds: suggestionSeeds([...tracks].reverse(), round + 1) }));
  // Songs just added, shown with their check for a moment.
  const [lingering, setLingering] = useState(() => new Set());
  useEffect(() => {
    if (!lingering.size) return undefined;
    const timer = setTimeout(() => setLingering(new Set()), lingerFor);
    return () => clearTimeout(timer);
  }, [lingering]);
  const request = useQuery({ ...suggestionsQuery(list.id, seeds), enabled: editable && seeds.length > 0 });
  const index = useMemo(() => recordingIndex(tracks), [tracks]);
  const songs = useMemo(() => (request.data ?? []).filter(song => lingering.has(song.id) || !index.find(song)).slice(0, shown), [request.data, index, lingering]);
  // Offline the request waits: nothing is promised until it can be made.
  if (!editable || !seeds.length || request.fetchStatus === 'paused' || request.isError) return null;
  const add = song => {
    if (lingering.has(song.id)) return;
    actions.addTracks(list.id, [song]);
    success();
    setLingering(previous => new Set(previous).add(song.id));
  };
  return (
    <View style={ui.block}>
      <SectionHeader title="Canciones recomendadas" caption={`Parecidas a las de «${list.title}»`}
        action={request.isFetching ? null : 'Otras'} actionLabel="Ver otras recomendaciones" onAction={nextRound} />
      {request.isPending ? <RowSkeleton count={3} label="Buscando canciones parecidas" />
        : !songs.length ? <Text style={styles.muted}>No hay más recomendaciones nuevas. Prueba con «Otras».</Text> : songs.map(song => {
        const added = lingering.has(song.id);
        return (
        <Animated.View key={song.id} style={styles.trackRow} layout={reduceMotion ? undefined : reflow} exiting={reduceMotion ? undefined : leaves}
          entering={reduceMotion ? undefined : FadeIn.duration(durations.base)}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Escuchar ${song.title}, de ${song.artist}`}
            onPress={() => nav.play(song, songs)} style={({ pressed }) => [styles.trackTap, pressed && styles.pressed]}>
            <Artwork track={song} size={44} />
            <View style={styles.grow}>
              <Text style={styles.trackTitle} numberOfLines={1}>{splitTitle(song.title).name}</Text>
              <Text style={styles.muted} numberOfLines={1}>{song.artist}</Text>
            </View>
          </Pressable>
          <PressableScale accessibilityRole="button" accessibilityLabel={added ? `${song.title} añadida a la playlist` : `Añadir ${song.title} a la playlist`}
            accessibilityState={{ disabled: added }} onPress={() => add(song)} scaleTo={.85} hitSlop={4} style={ui.add}>
            {added ? <Animated.View key="added" entering={reduceMotion ? FadeIn.duration(durations.fast) : checks}>
              <Feather accessible={false} name="check-circle" size={22} color={color.accent} />
            </Animated.View> : <Feather accessible={false} name="plus-circle" size={22} color={color.ink} />}
          </PressableScale>
        </Animated.View>
        );
      })}
    </View>
  );
}

const ui = StyleSheet.create({
  block: { marginTop: spacing.lg },
  add: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
});
