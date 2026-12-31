import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import Feather from '@expo/vector-icons/Feather';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { matchLocalTracks, searchKey } from '../catalog/localSearch.js';
import { searchKinds } from '../catalog/searchKinds.js';
import { audiusGenres } from '../catalog/providers/audius.js';
import { radioGenres } from '../catalog/providers/radio.js';
import { closestKnownTerm, groupTracks, matchTrackGroups, mergeSearchSources } from '../catalog/searchEntries.js';
import { useCatalogResults } from '../catalog/useCatalogResults.js';
import { Artwork, ArtworkCollage } from '../components/Artwork.js';
import { getMoods } from '../services/youtubeMusic.js';
import { isBusy, isMusicBrainzConfigured, searchArtists as searchMusicBrainzArtists, searchRecordings, searchReleaseGroups } from '../services/musicBrainzService.js';
import { Columns } from '../components/Columns.js';
import { ActionButton, EmptyState, Filters, IconButton, SectionHeader, SegmentedControl, TextButton } from '../components/Controls.js';
import { RowSkeleton } from '../components/Skeletons.js';
import { CollectionRow, CreatorRow } from '../components/MusicRows.js';
import { GenreTiles, GenreTilesSkeleton } from '../components/GenreTiles.js';
import { MoodGrid } from '../components/MusicShelves.js';
import { SearchField } from '../components/SearchField.js';
import { longPress } from '../components/longPress.js';
import { clearSearchHistory, forgetSearch, isPrivateSession, searchSuggestions } from '../library/listeningLibrary.js';
import { useFolioTheme } from '../theme/appearance.js';
import { rememberMusicEntities } from '../library/deviceLibrary.js';
import { useChromeScroll } from '../app/chrome.js';
import { keyRadius, spacing, touch } from '../theme/tokens.js';

let searches = 0;
const nextSearch = () => ++searches;
const searchScrollPosition = Platform.OS === 'ios' ? { disabled: true } : undefined;
const musicBrainzSearch = { songs: searchRecordings, albums: searchReleaseGroups, artists: searchMusicBrainzArtists };
const artistTypes = { Person: 'Artista', Group: 'Grupo', Orchestra: 'Orquesta', Choir: 'Coro' };

const genreLabels = { Electronic: 'Electrónica', Latin: 'Latina', Alternative: 'Alternativa', 'Hip-Hop/Rap': 'Hip-hop y rap', 'R&B/Soul': 'R&B y soul' };

// What there is without looking for anything, on a computer.
const exploreKinds = [{ id: 'songs', label: 'Ánimos y géneros' }, { id: 'radio', label: 'Radio' }];

const catalogKinds = new Set(['songs', 'albums', 'artists', 'playlists']);

const pageEntries = page => page.tracks ?? page.collections ?? page.creators ?? [];

// The genres of the other catalogue, for when YouTube Music's do not come.
const otherGenres = audiusGenres.map(name => ({ id: name, title: genreLabels[name] ?? name }));

const plain = text => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The cover of what each recent search led to: the latest song of the history whose title or artist has every word of
 * it. A search that led nowhere gets one of the app's own drawings, always the same one.
 */
function searchCovers(searches, history) {
  const covers = new Map();
  if (!searches.length) return covers;
  const heard = history.map(entry => ({ track: entry.track, text: plain([entry.track?.title, entry.track?.artist].join(' ')) }));
  for (const search of searches) {
    const words = plain(search).split(/\s+/).filter(Boolean);
    const found = words.length ? heard.find(entry => entry.track?.title && words.every(word => entry.text.includes(word))) : null;
    covers.set(search, found?.track ?? { id: search });
  }
  return covers;
}

// Rows shaped like the results they stand in for; still, so nothing loops while the catalogue answers.
function ResultSkeleton({ round }) {
  const { styles, color } = useFolioTheme();
  return (
    <View accessible accessibilityLabel="Buscando" accessibilityLiveRegion="polite" style={ui.skeleton}>
      {[0, 1, 2, 3, 4].map(index => (
        <View key={index} style={ui.skeletonRow}>
          <View style={[styles.loadingCover, { width: 52, height: 52 }, round && { borderRadius: 26 }]} />
          <View style={ui.skeletonCopy}>
            <View style={[ui.skeletonLine, { width: `${72 - index * 7}%`, backgroundColor: color.wash }]} />
            <View style={[ui.skeletonLine, ui.skeletonShort, { backgroundColor: color.wash }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * `fieldBelow` is whether its field is at the foot of the screen (FoldingDock) and not over the results. In the window of a computer
 * it is over the page (DeskStrip), with the last searches: here are what there is to explore and, once something is looked for, the results.
 */
export const SearchScreen = React.memo(function SearchScreen({
  library, setLibrary, query, onQuery, kind, onKind, onRememberQuery, keyboardOpen, fieldBelow, deviceTracks, nav, frame, bottomInset, layout,
}) {
  const { color, styles } = useFolioTheme();
  const { onTable } = layout;
  const term = query.trim();
  const list = useRef(null);
  const scrollProps = useChromeScroll(list);
  const [submission, setSubmission] = useState(null);
  const submitted = submission?.term ?? '';
  const [radioTag, setRadioTag] = useState('');
  const enabled = !!term && submitted === term && submission?.kind === kind;
  const radioMode = kind === 'radio';
  // One search asks every catalog at once. YouTube Music leads the list and the others complete it.
  const catalogEnabled = enabled && catalogKinds.has(kind);
  const youtube = useCatalogResults({ providerId: 'youtube', mode: kind, query: submitted, enabled: catalogEnabled });
  const audius = useCatalogResults({ providerId: 'audius', mode: kind, query: submitted, enabled: catalogEnabled });
  const radio = useCatalogResults({ providerId: 'radio', mode: 'songs', query: submitted, enabled: enabled && radioMode });
  // Until YouTube Music answers (or fails once) the rest waits, so its results never push down ones already on screen.
  const waiting = catalogEnabled && youtube.request.isLoading && !youtube.request.failureCount;
  const searchMusicBrainz = musicBrainzSearch[kind] ?? searchRecordings;
  const musicBrainz = useInfiniteQuery({
    queryKey: ['musicbrainz-search', submission?.id, kind, submitted],
    // It allows one request per second, so it is asked once the first results are in. It may take a while when it is full: nothing waits for it.
    enabled: catalogEnabled && Boolean(musicBrainzSearch[kind]) && !waiting && isMusicBrainzConfigured(),
    queryFn: ({ signal, pageParam }) => searchMusicBrainz(submitted, signal, pageParam),
    initialPageParam: 0,
    getNextPageParam: page => page.nextOffset,
    gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false,
    retry: (count, error) => count < 1 && error?.status !== 404 && !isBusy(error),
    retryDelay: 1500,
  });
  const pages = musicBrainz.data?.pages;
  const canRemember = library.preferences.historyEnabled && !isPrivateSession(library);
  useEffect(() => {
    if (enabled && pages?.length && canRemember) {
      const page = pages.at(-1);
      rememberMusicEntities(pageEntries(page)).catch(() => {});
    }
  }, [enabled, pages, canRemember]);
  // Without a query the Radio tab lists popular stations nearby, or a genre the listener picked.
  const radioBrowse = useCatalogResults({ providerId: 'radio', mode: radioTag ? 'genre' : 'releases', query: radioTag, enabled: radioMode && !term });
  // What there is to explore also comes from YouTube Music, shared with Home; the other catalog's genres stand in for it.
  const moods = useQuery({ queryKey: ['ytm-moods'], enabled: !term && !radioMode, staleTime: 90 * 60_000, queryFn: ({ signal }) => getMoods({ signal }) });
  const groups = useMemo(() => kind === 'albums' || kind === 'artists' ? groupTracks(deviceTracks, kind, 'local') : [], [deviceTracks, kind]);
  const local = useMemo(() => {
    if (!term) return [];
    if (kind === 'songs') return matchLocalTracks(deviceTracks, term);
    if (kind === 'playlists') {
      const words = searchKey(term).split(' ');
      return library.lists.filter(item => words.every(word => searchKey(`${item.title} ${item.description ?? ''}`).includes(word)))
        .map(item => ({ id: 'library:' + item.id, playlistId: item.id, kind: 'playlist', title: item.title, providerId: 'library', ids: item.ids }));
    }
    if (kind === 'radio') return [];
    return matchTrackGroups(groups, term);
  }, [deviceTracks, groups, kind, term, library.lists]);
  const youtubePages = youtube.request.data?.pages;
  const audiusPages = audius.request.data?.pages;
  const loadingLead = youtube.request.isFetchingNextPage;
  const reserved = catalogEnabled && Boolean(youtubePages?.[0]?.reserve);
  const entries = useMemo(() => {
    if (radioMode) return term ? (enabled ? radio.entries : []) : radioBrowse.entries;
    if (!enabled || waiting) return [];
    const lead = (youtubePages ?? []).map(pageEntries);
    // A page of the others waits for YouTube Music's page above it.
    const rest = found => (loadingLead ? (found ?? []).slice(0, lead.length) : found ?? []).map(pageEntries);
    return mergeSearchSources(kind, [lead, [local], rest(audiusPages), rest(pages)]);
  }, [radioMode, radio.entries, radioBrowse.entries, enabled, waiting, kind, term, youtubePages, loadingLead, local, audiusPages, pages]);
  const playOrder = useMemo(() => kind === 'songs' || radioMode
    ? entries.filter(entry => entry.providerId !== 'musicbrainz') : [], [entries, kind, radioMode]);
  const recent = !term && !onTable ? searchSuggestions(library, '', 10) : [];
  // Ten searches against the history: cheap enough to work out on each render of the empty search.
  const covers = searchCovers(recent, library.history);
  const suggestions = term && !enabled && !onTable ? searchSuggestions(library, term, 4) : [];

  useEffect(() => {
    if (!term || enabled) return;
    const debounce = setTimeout(() => setSubmission({ term, kind, id: nextSearch() }), 320);
    return () => clearTimeout(debounce);
  }, [enabled, kind, term]);

  useEffect(() => {
    if (list.current?.getAbsoluteLastScrollOffset()) list.current.scrollToOffset({ offset: 0, animated: false });
  }, [kind, term]);

  function submit(value) {
    setSubmission({ term: value.trim(), kind, id: nextSearch() });
    onRememberQuery(value);
    Keyboard.dismiss();
  }

  function open(entry, action) {
    onRememberQuery(term);
    action(entry);
  }

  const prompt = radioMode ? (term ? (enabled ? [radio.request] : []) : [radioBrowse.request])
    : enabled ? [youtube.request, audius.request] : [];
  const requests = enabled && !radioMode ? [...prompt, musicBrainz] : prompt;
  const offline = requests.some(request => request.isPaused);
  const pending = (!!term && !enabled) || prompt.some(request => request.isLoading);
  const loadingMore = requests.some(request => request.isFetchingNextPage);
  const loading = pending || loadingMore;
  const failures = prompt.filter(request => request.isError && !request.isPaused);
  // A missing complement goes unsaid; what matters is the lead catalog, or having nothing to show.
  const failed = failures.length > 0 && !pending && (radioMode || !entries.length || youtube.request.isError);
  const more = waiting ? [] : requests.filter(request => request.hasNextPage && !request.isFetching && !request.isPaused && !request.isError);
  const emptyResults = !!term && !entries.length && !loading && !offline && !failures.length && !more.length;
  // Rare music is often only in the records, which are the last to answer.
  const searching = emptyResults && musicBrainz.isLoading;
  const correction = useMemo(() => emptyResults ? closestKnownTerm(term, [
    ...library.searchHistory, ...library.followedArtists.map(artist => artist.name),
    ...deviceTracks.map(entry => entry.artist), ...deviceTracks.map(entry => entry.title),
  ]) : null, [emptyResults, term, library.searchHistory, library.followedArtists, deviceTracks]);

  function renderEntry({ item }) {
    if (item.providerId === 'library') {
      const covers = item.ids.map(id => deviceTracks.find(entry => entry.id === id)).filter(Boolean);
      return (
        <Pressable accessibilityRole="button" accessibilityLabel={'Abrir tu playlist ' + item.title} onPress={() => open(item.playlistId, nav.openPlaylist)}
          {...longPress(() => { const list = library.lists.find(entry => entry.id === item.playlistId); if (list) nav.showEntryMenu(list); })}
          style={({ pressed }) => [styles.trackRow, styles.creatorRow, pressed && styles.pressed]}>
          {covers.length ? <ArtworkCollage tracks={covers} size={52} /> : (
            <View style={[styles.loadingCover, ui.libraryCover, { width: 52, height: 52 }]}>
              <Feather accessible={false} name="music" size={20} color={color.accent} />
            </View>
          )}
          <View style={styles.grow}>
            <Text style={styles.trackTitle} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.muted}>Tu playlist · {item.ids.length} {item.ids.length === 1 ? 'canción' : 'canciones'}</Text>
          </View>
          <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
        </Pressable>
      );
    }
    const musicBrainzEntry = item.providerId === 'musicbrainz';
    if (kind === 'artists') return <CreatorRow creator={item} caption={musicBrainzEntry
      ? [artistTypes[item.type] ?? 'Artista', item.area ?? item.country].filter(Boolean).join(' · ') : item.subscribers}
      onPress={() => open(item, musicBrainzEntry ? nav.openMusicBrainz : nav.openCreator)} onLongPress={() => nav.showEntryMenu(item)} />;
    if (kind === 'albums' || kind === 'playlists') return <CollectionRow collection={item}
      onPress={() => open(item, musicBrainzEntry ? nav.openMusicBrainz : nav.openCollection)} onLongPress={() => nav.showEntryMenu(item)} />;
    return nav.renderTracks([item], musicBrainzEntry ? [item] : playOrder);
  }

  const header = (
    <View style={[styles.searchHeader, layout.desk && { maxWidth: layout.contentWidth }]}>
      {keyboardOpen ? null : <Text accessibilityRole="header" style={[styles.heading, styles.searchHeading]}>{!onTable ? 'Buscar' : term ? 'Resultados' : 'Explorar'}</Text>}
      {fieldBelow || onTable ? null : <SearchField query={query} kind={kind} onChange={onQuery} onSubmit={submit} />}
      {/* What to look for is asked once there is something to look for. */}
      {onTable && !term ? <SegmentedControl items={exploreKinds} value={radioMode ? 'radio' : 'songs'} onChange={onKind} label="Qué explorar" />
        : keyboardOpen || term || kind !== 'songs' ? <SegmentedControl items={searchKinds} value={kind} onChange={onKind} label="Tipo de resultado" /> : null}
      {reserved ? <Text accessibilityLiveRegion="polite" style={styles.muted}>Ahora mismo puede haber menos resultados de lo normal.</Text> : null}
      {radioMode && !term ? <Filters value={radioTag} onChange={setRadioTag} items={[{ id: '', label: 'Populares' }, ...radioGenres]} /> : null}
      {suggestions.length ? (
        <View style={styles.inlineActions}>
          {suggestions.map(value => (
            <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Buscar ${value}`} onPress={() => { onQuery(value); submit(value); }}
              style={({ pressed }) => [ui.suggestion, pressed && styles.pressed]}>
              <Feather accessible={false} name="clock" size={14} color={color.faint} />
              <Text style={styles.buttonText}>{value}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  const empty = !term && !radioMode ? (
    <>
      {recent.length ? <>
        <SectionHeader title="Búsquedas recientes" action="Borrar" actionLabel="Borrar el historial de búsqueda"
          onAction={() => setLibrary(clearSearchHistory)} />
        <Columns layout={layout}>{recent.map(value => (
          <View key={value} style={styles.trackRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Buscar ${value}`} onPress={() => { onQuery(value); submit(value); }}
              style={({ pressed }) => [styles.trackTap, pressed && styles.pressed]}>
              <Artwork track={covers.get(value)} size={40} />
              <Text style={[styles.trackTitle, styles.grow]} numberOfLines={1}>{value}</Text>
            </Pressable>
            <IconButton icon="x" iconSize={17} label={`Quitar ${value} del historial`} tint={color.faint}
              onPress={() => setLibrary(previous => forgetSearch(previous, value))} />
          </View>
        ))}</Columns>
      </> : null}
      {moods.data?.length ? <MoodGrid whole={layout.desk} titled={!onTable} moods={moods.data} layout={layout} nav={nav} /> : <>
        {onTable ? null : <SectionHeader title={moods.isLoading ? 'Ánimos y géneros' : 'Explorar géneros'} caption={moods.isLoading ? 'Playlists para cada momento' : 'Lo más escuchado ahora'} />}
        {moods.isLoading ? <GenreTilesSkeleton layout={layout} count={layout.desk ? 24 : 8} />
          : <GenreTiles items={otherGenres} layout={layout} onOpen={at => nav.openGenre(audiusGenres[at], at)} />}
      </>}
    </>
  ) : null;

  return (
    <View style={[styles.grow, ui.column, { maxWidth: frame.maxWidth }]}>
    <FlashList {...scrollProps} data={entries} keyExtractor={entry => entry.id} renderItem={renderEntry}
      alwaysBounceVertical contentInsetAdjustmentBehavior="never" maintainVisibleContentPosition={searchScrollPosition}
      contentContainerStyle={{ paddingHorizontal: frame.paddingHorizontal, paddingTop: frame.paddingTop, paddingBottom: 32 + bottomInset }}
      scrollIndicatorInsets={{ bottom: bottomInset }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      ListHeaderComponent={header} ListEmptyComponent={empty}
      ListFooterComponent={
        <>
          {offline ? <Text accessibilityLiveRegion="polite" style={styles.intro}>Sin conexión. La búsqueda seguirá al reconectar.</Text>
            : pending && !entries.length ? <ResultSkeleton round={kind === 'artists'} />
              : loadingMore ? <RowSkeleton count={2} round={kind === 'artists'} label="Cargando más resultados" /> : null}
          {failed ? <>
            <Text accessibilityLiveRegion="polite" style={styles.intro}>
              {entries.length ? 'No se han podido cargar todos los resultados.' : 'No se pudo completar la búsqueda. Comprueba tu conexión.'}
            </Text>
            <ActionButton icon="refresh-cw" onPress={() => {
              for (const request of failures) {
                if (request.isFetchNextPageError) request.fetchNextPage({ cancelRefetch: false });
                else request.refetch();
              }
            }}>Reintentar</ActionButton>
          </> : null}
          {more.length ? <View style={styles.spaceAbove}>
            <ActionButton icon="chevron-down" onPress={() => {
              for (const request of more) request.fetchNextPage({ cancelRefetch: false });
            }}>Ver más resultados</ActionButton>
          </View> : null}
          {emptyResults ? (
            <EmptyState icon="search" title={searching ? `Nada aún para «${term}»` : `Sin resultados para «${term}»`}
              text={searching ? 'Sigo buscando en el resto del catálogo…' : 'Revisa la ortografía o prueba con otro tipo de resultado.'}>
              {correction ? <TextButton onPress={() => { onQuery(correction); submit(correction); }}>{`¿Querías decir «${correction}»?`}</TextButton> : null}
            </EmptyState>
          ) : null}
        </>
      } />
    </View>
  );
});

const ui = StyleSheet.create({
  column: { width: '100%', alignSelf: 'center' },
  skeleton: { gap: spacing.xs },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64 },
  skeletonCopy: { flex: 1, gap: 8 },
  skeletonLine: { height: 12, borderRadius: 6 },
  skeletonShort: { width: '38%' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touch.min, paddingHorizontal: 12, borderRadius: keyRadius(36) },
  libraryCover: { alignItems: 'center', justifyContent: 'center' },
});
