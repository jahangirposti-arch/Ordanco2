import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { splitTitle } from '../catalog/cleanTitle.js';
import { useCatalogResults } from '../catalog/useCatalogResults.js';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, EmptyState, Filters, IconButton, TextButton } from '../components/Controls.js';
import { SheetScroll, useSheetEnd } from '../components/GlassSheet.js';
import { impact, success } from '../components/haptics.js';
import { SavedCheck } from '../components/SavedCheck.js';
import { RowSkeleton } from '../components/Skeletons.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { recordingIndex, sameRecording } from '../playback/recordingIdentity.js';
import { useFolioTheme, useWell } from '../theme/appearance.js';
import { artworkRadius, spacing, touch } from '../theme/tokens.js';
import { useLayout } from '../theme/useLayout.js';
import { PlaylistCover } from './PlaylistCover.js';
import { songCount } from './playlistSeed.js';
import { suggestionSeeds, suggestionsQuery } from './PlaylistSuggestions.js';
import { playlistView } from './playlistView.js';

// How long after the last letter the catalog is asked, and how many of the listener's own songs come before its results.
const pause = 320;
const ownFirst = 4;

// Always the same one: the list would start again with another. In a window there is no sheet to pull.
const scroller = Platform.OS === 'web' ? undefined : props => <SheetScroll {...props} />;

/** The head of the window: which playlist the songs go to, how many it has and how many are new since it opened. */
export function SongPickerHead({ list, tracksById, onClose, style }) {
  const { styles, color } = useFolioTheme();
  const [before] = useState(list.ids.length);
  const added = Math.max(0, list.ids.length - before);
  return (
    <View style={[ui.head, style]}>
      <PlaylistCover list={list} tracksById={tracksById} size={48} />
      <View style={styles.grow}>
        <Text accessibilityRole="header" style={styles.trackTitle} numberOfLines={1}>Añadir a «{list.title}»</Text>
        <Text accessibilityLiveRegion="polite" style={styles.muted} numberOfLines={1}>
          {songCount(list.ids.length)}{added ? <Text style={{ color: color.accent, fontWeight: '600' }}>{` · ${added} ${added === 1 ? 'nueva' : 'nuevas'}`}</Text> : null}
        </Text>
      </View>
      <ActionButton strong onPress={onClose} style={ui.done}>Hecho</ActionButton>
    </View>
  );
}

/** A song to put in or take out: its cover plays it, to hear it first, and the rest of the row is the choice. */
const PickRow = React.memo(function PickRow({ entry, inside, current, playing, disabled, onToggle, onListen }) {
  const { styles } = useFolioTheme();
  const { name } = splitTitle(entry.title);
  return (
    <View style={styles.trackRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={current && playing ? `Pausar ${name}` : `Escuchar ${name}`} onPress={() => onListen(entry)}
        style={({ pressed }) => [ui.listen, pressed && styles.pressed]}>
        <Artwork track={entry} size={48} />
        <View style={[StyleSheet.absoluteFill, ui.veil, current && ui.veilOn]}>
          <Ionicons accessible={false} name={current && playing ? 'pause' : 'play'} size={18} color="#FFFFFF" style={current && playing ? undefined : ui.glyph} />
        </View>
      </Pressable>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={[name, entry.artist].filter(Boolean).join(', ')} accessibilityState={{ checked: inside, disabled }}
        accessibilityHint={inside ? 'La quita de la playlist' : 'La añade a la playlist'} disabled={disabled} onPress={() => onToggle(entry, !inside)}
        style={({ pressed }) => [styles.trackTap, pressed && styles.pressed]}>
        <View style={styles.grow}>
          <Text style={[styles.trackTitle, current && styles.activeTrackTitle]} numberOfLines={1}>{name}</Text>
          <Text style={styles.muted} numberOfLines={1}>{entry.artist}</Text>
        </View>
        <View style={ui.check}><SavedCheck saved={inside} size={26} /></View>
      </Pressable>
    </View>
  );
});

/** What the search says when it is not songs: a title over a group, a line of text or a request that failed. */
function PickNote({ title, text, action, onAction }) {
  const { styles } = useFolioTheme();
  if (title) return (
    <View style={ui.group}>
      <Text accessibilityRole="header" style={[styles.trackTitle, styles.grow, ui.groupTitle]}>{title}</Text>
      {action ? <TextButton onPress={onAction}>{action}</TextButton> : null}
    </View>
  );
  return (
    <View style={ui.note}>
      <Text accessibilityLiveRegion="polite" style={[styles.muted, ui.noteText]}>{text}</Text>
      {action ? <TextButton onPress={onAction}>{action}</TextButton> : null}
    </View>
  );
}

/**
 * "Añadir canciones": songs for a playlist without leaving it. At first it offers ones like those it has, the ones just
 * heard, the favourites and the rest of the library; what is written is looked for in the library and in YouTube Music at
 * once. A song goes in and out with a touch, and stays in its place with its check.
 */
export function SongPicker({ list, tracks, actions, seeds, nav }) {
  const { color, styles, scheme } = useFolioTheme();
  const well = useWell();
  const { gutter } = useLayout();
  const end = useSheetEnd();
  const now = use(NowPlaying);
  const { tracksById, editable } = actions;
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [allOwn, setAllOwn] = useState(false);
  const term = query.trim();
  const songs = useMemo(() => list.ids.map(id => tracksById.get(id) ?? { id }), [list.ids, tracksById]);
  const inside = useMemo(() => recordingIndex(songs), [songs]);

  // The suggestions start from the songs of the playlist or, while it has none, from what the listener plays and keeps.
  // They are chosen when a round starts: asking again for every song added would change the list under the finger.
  const known = songs.filter(song => song.title);
  const sources = known.length ? known.reverse() : seeds?.recent?.length ? seeds.recent : seeds?.favorites ?? [];
  const [picked, setPicked] = useState(() => ({ round: 0, seeds: suggestionSeeds(sources, 0), has: inside }));
  const nextRound = () => setPicked(({ round }) => ({ round: round + 1, seeds: suggestionSeeds(sources, round + 1), has: inside }));
  const recent = seeds?.recent ?? [];
  const favorites = seeds?.favorites ?? [];
  const sections = [
    picked.seeds.length && { id: 'suggested', label: 'Sugeridas' },
    recent.length && { id: 'recent', label: 'Recientes' },
    favorites.length && { id: 'favorites', label: 'Favoritas' },
    tracks.length && { id: 'library', label: 'Tu biblioteca' },
  ].filter(Boolean);
  const [chosen, setChosen] = useState(null);
  const section = chosen ?? sections[0]?.id;
  const suggestions = useQuery({ ...suggestionsQuery(list.id, picked.seeds), enabled: section === 'suggested' && !term && picked.seeds.length > 0 });

  const [asked, setAsked] = useState('');
  useEffect(() => {
    if (term === asked) return undefined;
    const timer = setTimeout(() => setAsked(term), term ? pause : 0);
    return () => clearTimeout(timer);
  }, [term, asked]);
  const catalog = useCatalogResults({ providerId: 'youtube', mode: 'songs', query: asked, enabled: Boolean(term) && asked === term });
  const { request } = catalog;
  const own = useMemo(() => (term ? playlistView(tracks, { query: term }) : []), [tracks, term]);
  const found = useMemo(() => {
    if (!term || asked !== term) return [];
    const mine = recordingIndex(own);
    return catalog.entries.filter(entry => !mine.find(entry));
  }, [term, asked, own, catalog.entries]);

  const searching = Boolean(term) && !request.isPaused && !request.isError && (asked !== term || request.isLoading);
  const ownShown = allOwn ? own : own.slice(0, ownFirst);
  const suggested = useMemo(() => (suggestions.data ?? []).filter(song => !picked.has.find(song)), [suggestions.data, picked.has]);
  const listed = term ? [...ownShown, ...found]
    : section === 'suggested' ? suggested : section === 'recent' ? recent : section === 'favorites' ? favorites : section === 'library' ? tracks : [];

  /** @type {any[]} */
  const items = [];
  const put = entries => { for (const entry of entries) items.push({ key: entry.id, entry }); };
  if (term) {
    if (own.length) {
      items.push({ key: ':own', title: 'En tu biblioteca', action: own.length > ownFirst ? (allOwn ? 'Ver menos' : `Ver las ${own.length}`) : null, onAction: () => setAllOwn(value => !value) });
      put(ownShown);
    }
    if (found.length || searching) items.push({ key: ':catalog', title: 'En el catálogo' });
    put(found);
    if (searching) items.push({ key: ':loading', loading: 'Buscando en el catálogo' });
    else if (request.isPaused) items.push({ key: ':offline', text: own.length ? 'Sin conexión: solo se ven las de tu biblioteca.' : 'Sin conexión, y ninguna de tus canciones coincide.' });
    else if (request.isError) items.push({ key: ':error', text: 'No se pudo buscar en el catálogo.', action: 'Reintentar', onAction: () => request.refetch() });
    else if (!own.length && !found.length) items.push({ key: ':none', text: `Nada coincide con «${term}».` });
  } else if (section === 'suggested') {
    if (suggestions.fetchStatus === 'paused') items.push({ key: ':offline', text: 'Las sugerencias llegan cuando haya conexión.' });
    else if (suggestions.isError) items.push({ key: ':error', text: 'No se pudieron buscar sugerencias.', action: 'Reintentar', onAction: () => suggestions.refetch() });
    else if (suggestions.isPending) items.push({ key: ':loading', loading: 'Buscando canciones parecidas' });
    else {
      put(suggested);
      items.push({ key: ':more', text: suggested.length ? '¿Ninguna te convence?' : 'No hay sugerencias nuevas.', action: 'Ver otras', onAction: nextRound });
    }
  } else put(listed);

  const toggle = useCallback((entry, include) => {
    if (include) success();
    else impact();
    actions.changeMembership(list.id, entry, include);
  }, [actions, list.id]);
  const listen = entry => {
    if (now?.track && sameRecording(now.track, entry)) now.toggle();
    else nav.play(entry, listed);
  };

  const renderItem = ({ item }) => {
    if (item.loading) return <RowSkeleton count={5} label={item.loading} />;
    if (!item.entry) return <PickNote title={item.title} text={item.text} action={item.action} onAction={item.onAction} />;
    const current = Boolean(now?.track && sameRecording(now.track, item.entry));
    return <PickRow entry={item.entry} inside={Boolean(inside.find(item.entry))} current={current} playing={current && Boolean(now?.playing)} disabled={!editable}
      onToggle={toggle} onListen={listen} />;
  };

  return (
    <View style={styles.grow}>
      <View style={[ui.controls, { paddingHorizontal: gutter }]}>
        <View style={[styles.search, well, focused && styles.searchFocused]}>
          <Feather accessible={false} name="search" size={18} color={color.soft} />
          <TextInput accessibilityLabel="Buscar canciones para añadir" placeholder="Buscar canciones o artistas" value={query} autoCorrect={false} autoCapitalize="none"
            onChangeText={text => { setQuery(text); setAllOwn(false); }} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            placeholderTextColor={color.faint} selectionColor={color.accent} keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
            returnKeyType="search" onSubmitEditing={() => setAsked(term)} style={styles.input} />
          {query ? <IconButton icon="x" iconSize={18} size={36} label="Borrar la búsqueda" tint={color.soft} onPress={() => setQuery('')} /> : null}
        </View>
        {term || sections.length < 2 ? null : <Filters items={sections} value={section} onChange={setChosen} />}
      </View>
      {!term && !sections.length ? (
        <EmptyState icon="search" title="Busca tu primera canción" text="Escribe un título o un artista: se busca en tu biblioteca y en todo el catálogo." />
      ) : (
        <FlashList key={term ? 'search' : section} data={items} renderItem={renderItem} extraData={[inside, now, editable]} keyExtractor={item => item.key}
          getItemType={item => (item.entry ? 'song' : item.loading ? 'loading' : 'note')} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          maintainVisibleContentPosition={{ disabled: true }} renderScrollComponent={scroller}
          onEndReached={() => { if (term && request.hasNextPage && !request.isFetching && !request.isError) request.fetchNextPage(); }} onEndReachedThreshold={.6}
          contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: spacing.xs, paddingBottom: end }} />
      )}
    </View>
  );
}

const ui = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  done: { minHeight: touch.min, paddingHorizontal: spacing.lg },
  controls: { gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  listen: { width: 48, height: 48, marginEnd: spacing.md, borderRadius: artworkRadius(48), overflow: 'hidden' },
  // Dark enough for the white glyph to be read over any cover.
  veil: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 0, 0, .28)' },
  veilOn: { backgroundColor: 'rgba(0, 0, 0, .5)' },
  glyph: { marginStart: 2 },
  check: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', marginEnd: -spacing.sm },
  group: { flexDirection: 'row', alignItems: 'center', minHeight: touch.min, paddingTop: spacing.sm },
  groupTitle: { fontWeight: '700' },
  note: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
  noteText: { textAlign: 'center' },
});
