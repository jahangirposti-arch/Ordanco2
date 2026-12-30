import React, { startTransition, useCallback, useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Dimensions, BackHandler, Keyboard, KeyboardAvoidingView, Linking, Platform, RefreshControl, ScrollView, Share, StatusBar, StyleSheet, Text, View } from 'react-native';
import { AlertHost, showAlert } from '../components/AppAlert.js';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { NetworkStateType, useNetworkState } from 'expo-network';
import { includedTracks, tracks as legacyTracks } from '../catalog/catalog.js';
import { useLibraryCatalog } from '../catalog/catalogSession.js';
import { albumOf, hasAlbumPage, playlistSongs } from '../catalog/collectionSongs.js';
import { remoteCatalogId } from '../catalog/remoteCatalog.js';
import { useCatalogResults } from '../catalog/useCatalogResults.js';
import { usePersonalTracks } from '../catalog/usePersonalTracks.js';
import { coverAddress, setArtworkDataSaver } from '../components/Artwork.js';
import { selection, setHapticsEnabled, success } from '../components/haptics.js';
import { SongRows, renderTracks } from '../components/MusicRows.js';
import { ActionButton, IconButton } from '../components/Controls.js';
import { MenuHost, closeMenu, showMenu } from '../components/GlassMenu.js';
import { notePress } from '../components/menuPlace.js';
import { takeLift } from '../components/coverLift.js';
import { ThemeToggle } from '../components/ThemeToggle.js';
import { isEdgeToEdge } from '../components/ImmersivePage.js';
import { EnterScreen, ThemeBackdrop } from '../components/motion.js';
import { forgetSearch, initialLibrary, isNewLibrary, isPrivateSession, listeningSummary, recordListening, recordSearch, removeHistoryEntry, setPrivateSession, toggleHiddenTrack, updatePreferences, updateProfile } from '../library/listeningLibrary.js';
import { playsOffline } from '../library/offline.js';
import { mayHaveLyrics } from '../playback/lyricLines.js';
import { WelcomeScreen } from '../screens/WelcomeScreen.js';
import { ErrorBoundary } from './ErrorBoundary.js';
import { eraseDeviceData } from './eraseData.js';
import { createListeningBuffer } from '../library/listeningBuffer.js';
import { useImportedTracks } from '../library/musicFiles.js';
import { PlaylistCover } from '../library/PlaylistCover.js';
import { PlaylistDialog } from '../library/PlaylistDialog.js';
import { parsePlaylistShare } from '../library/playlistLink.js';
import { pickSongFile, scanQr } from '../library/playlistSources.js';
import { importSource, importedBefore, newSongs, newTracks } from '../library/playlistUpdate.js';
import { buildRecommendations } from '../library/recommendations.js';
import { buildWave } from '../library/wave.js';
import { useImportJob } from '../library/useImportJob.js';
import { useLibraryActions } from '../library/useLibraryActions.js';
import { useFollowTastes } from '../library/useTastes.js';
import { DiscoverFeed } from '../playback/DiscoverFeed.js';
import { usePlaybackNotice } from '../playback/LoadingRing.js';
import { NightstandMode } from '../playback/NightstandMode.js';
import { dockPlace } from '../playback/playerCard.js';
import { PlayerModal } from '../playback/PlayerModal.js';
import { recordingIndex, sameRecording, uniqueRecordings } from '../playback/recordingIdentity.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { emptyIslandWhileOpen } from '../playback/dynamicIsland.js';
import { movesSystemVolume } from '../playback/systemVolume.js';
import { useShownPlayer } from '../playback/shownPlayer.js';
import { usePlayback } from '../playback/usePlayback.js';
import { usePrepareFirst } from '../playback/usePrepareFirst.js';
import { useRadio } from '../playback/useRadio.js';
import { longTime, resumePoint } from '../playback/resumePoint.js';
import { ArtistScreen } from '../screens/ArtistScreen.js';
import { CatalogDetailScreen, CollectionScreen } from '../screens/CatalogDetailScreen.js';
import { DiscoverScreen } from '../screens/DiscoverScreen.js';
import { FolderScreen } from '../screens/FolderScreen.js';
import { HistoryScreen } from '../screens/HistoryScreen.js';
import { LibraryScreen } from '../screens/LibraryScreen.js';
import { PlaylistScreen } from '../screens/PlaylistScreen.js';
import { ProfileScreen } from '../screens/ProfileScreen.js';
import { SearchScreen } from '../screens/SearchScreen.js';
import { SettingsScreen } from '../screens/SettingsScreen.js';
import { parseSyncLink } from '../sync/link.js';
import { useSync } from '../sync/useSync.js';
import { MusicBrainzScreen } from '../screens/MusicBrainzScreens.js';
import { FolioTheme, GlassTarget, GlassTargetContext, useFolioTheme } from '../theme/appearance.js';
import { PageThemeContext } from '../theme/context.js';
import { deskMargin, getDockMetrics, isTable, searchesBelow, shelfEdge } from '../theme/layout.js';
import { faceOfCover } from '../theme/playlistLetters.js';
import { PageEdge, useLayout } from '../theme/useLayout.js';
import { BottomDock } from './BottomDock.js';
import { RouteScreen } from './RouteScreen.js';
import { ChromeContext, useChromeController, useChromeScroll } from './chrome.js';
import { useLifelineNotice } from './useLifelineNotice.js';
import { useNightstand } from './useNightstand.js';
import { DeskPanel, DeskSidebar, DeskStrip, DeskTable, DeskTools, closeStage, deskStore, inOrder, movedIds, pick, songWithKeys, songsOfPage, toggleStage, useDesk, useDeskColour, useTrail } from '../desk/index.js';
import { Brand, Navigation, tabs } from './Navigation.js';
import { NativeTabs } from './NativeTabs.js';
import { SelectionBar } from './SelectionBar.js';
import { uncovered } from './covering.js';
import { alpha, corner, spacing } from '../theme/tokens.js';
import { rememberYouTubeTracks, youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { useAlbumCover } from '../library/useAlbumCover.js';
import { importFailure, parsePlaylistLink, readPlaylist, spotifyLimit } from '../services/playlistImport.js';
import { parseSongList } from '../services/songList.js';
import { lyricsQuery } from '../services/syncedLyrics.js';
import { getSongs } from '../services/youtubeMusic.js';
import { isYouTubeRecording, youtubeVideoId } from '../services/youtubeData.js';
import { prepareYouTubeAudio } from '../services/youtubePlayback.js';
import { TabScene } from './TabScene.js';
import { focusSearch, useDesktop, useLevel } from './useDesktop.js';
import { useEntryMenus } from './useEntryMenus.js';
import { useHandlers } from './useHandlers.js';
import { useKeyboardOpen } from './useKeyboardOpen.js';
import { windows } from './windows.js';

const legacyIds = new Set(legacyTracks.map(track => track.id));
const emptyStacks = Object.fromEntries(tabs.map(item => [item.id, []]));

// On phones and computers these fill the top of the page with their picture and take its colour.
const pictureRoutes = new Set(['creator', 'collection', 'mix', 'playlist', 'mb-album', 'mb-artist']);
// Of those, the ones that start with a square cover, which can be the one of the tile that opened them (RouteScreen).
const coverRoutes = new Set(['collection', 'mix', 'playlist', 'mb-album']);
/** Notes where a touch starts, for the menu it may open. It never takes the touch. */
function watchPress(event) {
  notePress(event.nativeEvent);
  return false;
}

// Each page opened is one of its own, also when it is the same one opened again.
let openedPages = 0;
const newPage = () => ++openedPages;

/**
 * A page tells here what colours it has, or null when it no longer has any (PictureTheme), and the dock over it takes them.
 */
function PageColours({ page, onTheme, children }) {
  const report = useCallback(theme => onTheme(page, theme), [onTheme, page]);
  return <PageThemeContext.Provider value={report}>{children}</PageThemeContext.Provider>;
}

/**
 * The songs behind what is imported, as `{ title, tracks, songs, link, shared }`: `tracks` are ready to play and `songs` have
 * to be looked for. `source` is a link of YouTube, Spotify or Ondarco, or the text of the file called `name`.
 */
async function readSource(source, name, onProgress) {
  const shared = parsePlaylistShare(source);
  const link = shared || name ? null : parsePlaylistLink(source);
  const { title, tracks = [], songs = [] } = shared ? { ...shared, tracks: await getSongs(shared.ids) }
    : name ? { title: name, songs: parseSongList(source) } : await readPlaylist(source, { onProgress });
  if (!tracks.length && !songs.length) throw new Error(name ? 'Ese archivo no tiene una lista de canciones.' : 'No se encontró ninguna de sus canciones.');
  return { title, tracks, songs, link, shared };
}

/** The songs of a radio: an artist's (`{ artistId }`), or that of a song, which is found on YouTube Music first when it comes from another catalog. */
async function radioSongs(source) {
  if (source.artistId) return youtubeMusicProvider.artistRadio(source.artistId);
  const song = youtubeVideoId(source) ? source : await youtubeMusicProvider.findSong(source);
  return song ? [song, ...await youtubeMusicProvider.radio(youtubeVideoId(song))] : [];
}

/** Songs in random order with one like them after every three, from the YouTube Music radio of two of them, marked "Recomendada" in the queue. */
async function smartOrder(entries) {
  const order = [...entries];
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [order[index], order[other]] = [order[other], order[index]];
  }
  const seeds = await Promise.all(order.slice(0, 2).map(async entry => (youtubeVideoId(entry) ? entry : youtubeMusicProvider.findSong(entry))));
  const radios = await Promise.all(seeds.filter(Boolean).map(seed => youtubeMusicProvider.radio(youtubeVideoId(seed)).catch(() => [])));
  const known = new Set(entries.map(entry => entry.id));
  const picks = radios.flat().filter((song, index, list) => !known.has(song.id) && list.findIndex(other => other.id === song.id) === index)
    .map(song => ({ ...song, recommended: true, blended: true }));
  return order.flatMap((entry, index) => ((index + 1) % 3 === 0 && picks.length ? [entry, picks.shift()] : [entry]));
}

/**
 * A page that may be out of sight: in a tab that is not open, under another page, or behind the player. There it is brought
 * up to date a moment later and in small steps, so that it never holds what is moving in front of it. Only what the page
 * draws waits: which one is open, and what goes back, are told outside of it at once.
 */
function Behind({ hidden, children }) {
  const later = useDeferredValue(children);
  return hidden ? later : children;
}

function routeKey(route) {
  return route.type + ':' + (route.id ?? route.entry?.id ?? route.genre ?? '');
}

// Bands of blur from the top edge down: where they overlap the blur adds up, so it is strongest under the clock and
// thins to nothing below it, a progressive blur without a mask.
const statusBands = [1, .74, .5, .28];

/**
 * Keeps the clock and battery legible over content that scrolls beneath the status bar: a clear blur of that content,
 * with no colour laid over it. At rest nothing is drawn, so the screen reaches the top edge; the blur appears once
 * content passes under the bar. iOS stacks its materials; Android 12+ blurs the content view and fades the bands.
 * Older Android, and Reduce Transparency, keep a light fade of the page colour.
 */
function StatusFade({ edge, height, top, target }) {
  const { color, scheme, reduceMotion, solidSurfaces } = useFolioTheme();
  const shown = useAnimatedStyle(() => ({ opacity: reduceMotion ? edge.get() : withTiming(edge.get(), { duration: 180 }) }));
  const ios = Platform.OS === 'ios';
  const android = Platform.OS === 'android' && Number(Platform.Version) >= 31;
  const tint = scheme === 'light' ? 'light' : 'dark';
  return (
    <Animated.View pointerEvents="none" style={[ui.statusFade, { height }, shown]}>
      {solidSurfaces || (!ios && !android) ? (
        <LinearGradient colors={[alpha(color.paper, .94), alpha(color.paper, .82), alpha(color.paper, 0)]}
          locations={[0, top / height, 1]} style={StyleSheet.absoluteFill} />
      ) : statusBands.map(share => (
        ios ? <BlurView key={share} intensity={9} tint="default" style={[ui.statusBand, { height: height * share }]} />
          : <View key={share} style={[ui.statusBand, ui.statusBandAndroid, { height: height * share }]}>
            <BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" blurReductionFactor={4} intensity={24} tint={tint}
              style={StyleSheet.absoluteFill} />
          </View>
      ))}
    </Animated.View>
  );
}

const inFront = () => AppState.currentState == null || AppState.currentState === 'active';

// What Home shows, asked again when it is pulled down.
const homeQueries = new Set(['ytm-home', 'ytm-releases', 'ytm-charts', 'ytm-moods', 'youtube-home-artists', 'youtube-home-radio', 'youtube-home-because']);

/**
 * A screen that scrolls as a whole. Long collections render their own virtualized list instead. `onRefresh` lets it be
 * pulled down to refresh. The first screen of a tab `fades` in; a page pushed over it has its own way in (RouteScreen).
 */
function ScreenScroll({ frame, bottomInset, onRefresh, fades = false, children }) {
  const { styles, color } = useFolioTheme();
  const scrollProps = useChromeScroll();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = onRefresh ? () => {
    setRefreshing(true);
    onRefresh().finally(() => setRefreshing(false));
  } : undefined;
  return (
    <ScrollView {...scrollProps} style={styles.grow} contentContainerStyle={[styles.content, frame, { paddingBottom: 32 + bottomInset }]}
      scrollIndicatorInsets={{ bottom: bottomInset }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      refreshControl={refresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.accent} colors={[color.accent]}
        progressBackgroundColor={color.elevated} progressViewOffset={frame.paddingTop} /> : undefined}>
      {fades ? <EnterScreen>{children}</EnterScreen> : children}
    </ScrollView>
  );
}

export function Listener({ library, setLibrary, ready, storageError, onRetryStorage }) {
  const theme = useFolioTheme();
  const { screenReaderEnabled } = theme;
  const { color, styles, scheme, solidSurfaces } = theme;
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const [dockHeight, setDockHeight] = useState(0);
  const [tab, setTab] = useState('discover');
  // The tab Buscar was opened from, which is the way back from it.
  const [cameFrom, setCameFrom] = useState('discover');
  const [tabTransition, setTabTransition] = useState(null);
  const [visited, setVisited] = useState(() => ['discover']);
  const [stacks, setStacks] = useState(emptyStacks);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('songs');
  const [section, setCollection] = useState(/** @type {string | null} */ (null));
  const [dialog, setDialog] = useState(null);
  const [feedback, setFeedback] = useState('');
  // Decided once, when the library is read: emptying it later does not bring the welcome back. Erasing everything does.
  const [welcome, setWelcome] = useState(null);
  if (ready && welcome === null) setWelcome(isNewLibrary(library));
  useFollowTastes({ tastes: library.preferences.tastes, ready: ready && !welcome, setLibrary,
    onFollowed: count => { if (count) setFeedback(count === 1 ? 'Ahora sigues a 1 artista.' : `Ahora sigues a ${count} artistas.`); } });
  // The themes of the open pages that have one of their own, by page: the dock wears the one of the page on screen.
  const [pageThemes, setPageThemes] = useState(() => new Map());
  const setPageTheme = useCallback((page, pageTheme) => setPageThemes(previous => {
    if ((previous.get(page) ?? null) === pageTheme) return previous;
    const next = new Map(previous);
    if (pageTheme) next.set(page, pageTheme);
    else next.delete(page);
    return next;
  }), []);
  // The page on its way out: the dock already wears the colours of the one under it.
  const [leavingPage, setLeavingPage] = useState(null);
  // Songs being chosen, on the page named by `scope`: going anywhere else ends it. `quiet` is one by one with a click, as the files
  // of a computer are: the rows then only light up, and the bar comes out with the second.
  const [chosen, setChosen] = useState(null);
  const showsChosen = Boolean(chosen) && (!chosen.quiet || chosen.tracks.size > 1);
  const [showPlayer, setShowPlayer] = useState(false);
  const [playerPage, setPlayerPage] = useState('player');
  const [origin, setOrigin] = useState(null);
  const [closing, setClosing] = useState(false);
  // Descubrir, over everything: what it is made of, as it was when it was opened, and whether it is on its way out.
  const [discover, setDiscover] = useState(/** @type {{ songs: any[], known: any[], hidden: string[], leaving?: boolean } | null} */ (null));
  const discovering = Boolean(discover) && !discover.leaving;
  // Modo mesilla: whether it came by itself, and the page of the player it was opened over, to go back to it.
  const [night, setNight] = useState(/** @type {{ auto: boolean, back: string | null } | null} */ (null));
  const covered = showPlayer || discovering || Boolean(night);
  const miniFrame = useRef(null);
  const miniCover = useRef(null);
  // When the last sheet was closed: see closePlayer.
  const sheetClosedAt = useRef(0);
  const glassTarget = useRef(null);
  const route = stacks[tab].at(-1);

  const imports = useImportedTracks(library.imports, ready, setLibrary);
  const deviceTracks = useMemo(() => [...includedTracks, ...imports], [imports]);
  // Legacy queue and playlist IDs still resolve to the original bundled recordings.
  const localTracks = useMemo(() => [...deviceTracks, ...legacyTracks], [deviceTracks]);
  const tracks = useMemo(() => [...localTracks, ...library.onlineTracks.filter(entry => entry.title)], [localTracks, library.onlineTracks]);
  const tracksById = useMemo(() => new Map(tracks.map(entry => [entry.id, entry])), [tracks]);
  const editable = ready;
  const actions = useLibraryActions({ setLibrary, tracksById, imports: library.imports, editable, ready });

  // Audius trends feed the local mixes (Hecho para ti) alongside your history.
  const trend = useCatalogResults({ mode: 'genre', query: '' });
  const discovered = useLibraryCatalog(library, setLibrary);
  const personalTracks = usePersonalTracks(library, ready && (tab === 'discover' || library.preferences.autoplay));
  const mixes = useMemo(() => buildRecommendations(library, [...trend.entries, ...(discovered ?? []), ...personalTracks]),
    [library, trend.entries, discovered, personalTracks]);
  const summary = useMemo(() => listeningSummary(library), [library]);
  // Listening progress reaches the library every 30 s rather than every 8 s; starts, skips and endings at once.
  const [listening] = useState(() => createListeningBuffer({ isActive: inFront }));
  useEffect(() => {
    listening.setCommit(events => {
      const record = () => setLibrary(previous => events.reduce((library, event) => recordListening(library, event), previous));
      // A song that starts is written down while its cover is still coming in: that, with the mixes and the figures that
      // follow from it, waits for what moves. Not when the app is on its way out, which may be the last chance.
      if (inFront()) startTransition(record);
      else record();
    });
  }, [listening, setLibrary]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') listening.flush(); });
    return () => {
      subscription.remove();
      listening.flush();
    };
  }, [listening]);
  const { privateUntil } = library.preferences;
  const isPrivate = useCallback((at = Date.now()) => (privateUntil ?? 0) > at, [privateUntil]);
  const onEvent = useCallback(event => listening.add({ ...event, private: isPrivate(event.at) }), [listening, isPrivate]);
  const recommendNext = useCallback(({ session }) =>
    uniqueRecordings([...mixes.similar, ...mixes.daily, ...mixes.weekly], session.heard)[0] ?? null, [mixes]);
  // Audio quality follows the network: Wi-Fi uses the main setting, mobile data its own, and Ahorro de datos asks for the light one.
  // A long song played again picks up where it was left, with a way to start it over (resumePoint.js).
  const startOver = useRef(null);
  const historyById = useMemo(() => new Map(library.history.map(entry => [entry.track.id, entry])), [library.history]);
  const resumeAt = useCallback(entry => resumePoint(historyById.get(entry.id), entry), [historyById]);
  const onResume = useCallback(seconds => {
    setFeedback({ text: `Sigue donde lo dejaste: ${longTime(seconds)}.`, action: 'Desde el principio', onAction: () => {
      startOver.current?.();
      setFeedback('');
    } });
  }, []);
  const network = useNetworkState();
  const cellular = network.type === NetworkStateType.CELLULAR;
  const { audioQuality, cellularQuality, dataSaver, haptics, hideUnplayable, restoreSession } = library.preferences;
  // A computer does not say whether its Wi-Fi is that of a phone: there it is on for as long as the listener has it on.
  const savingData = (cellular || Boolean(windows)) && dataSaver;
  const effectiveQuality = savingData ? 'light' : cellular ? cellularQuality : audioQuality;
  useEffect(() => { setHapticsEnabled(haptics); }, [haptics]);
  useEffect(() => { setArtworkDataSaver(savingData); }, [savingData]);
  const openVideo = useCallback(() => uncovered(() => {
    setOrigin(null);
    setClosing(false);
    setPlayerPage('player');
    setShowPlayer(true);
  }), []);
  // Where a song sounds when the main catalogue does not give it is said now and then, and not with each one.
  const toldReserve = useRef({ text: '', at: 0 });
  const onReserve = useCallback(({ name, excerpt }) => {
    const text = excerpt ? 'De esta canción solo hay un fragmento de 30 segundos ahora.' : `Suena desde ${name}: el catálogo principal no la da ahora.`;
    if (toldReserve.current.text === text && Date.now() - toldReserve.current.at < 5 * 60_000) return;
    toldReserve.current = { text, at: Date.now() };
    setFeedback(text);
  }, []);
  useLifelineNotice();
  const knownTracks = useMemo(() => [...library.history.map(entry => entry.track), ...library.onlineTracks], [library.history, library.onlineTracks]);
  const player = usePlayback({ localTracks, knownTracks, libraryReady: editable, onEvent, openVideo, autoplay: library.preferences.autoplay,
    audioQuality: effectiveQuality, recommendNext, restoreSession,
    normalizeVolume: library.preferences.normalizeVolume !== false, crossfade: library.preferences.crossfade ?? 0,
    // Where the bar moves the phone's volume, the app adds no level of its own: one chosen before would have no way back.
    volume: movesSystemVolume ? 1 : library.preferences.volume ?? 1, resumeAt, onResume, isPrivate, coverAddress, onReserve });
  const { emptyIsland } = library.preferences;
  useEffect(() => emptyIslandWhileOpen(emptyIsland), [emptyIsland]);
  const audio = useShownPlayer(player);
  const { track, session, play: playTrack, playShuffled, dispatchQueue, togglePlayback, clearSession } = audio;
  const playbackNotice = usePlaybackNotice(audio);
  useEffect(() => { startOver.current = () => dispatchQueue({ type: 'restart' }); }, [dispatchQueue]);
  // Recommendations keep the queue going with songs like the one playing now.
  const radio = useRadio({ session, dispatchQueue, enabled: editable && library.preferences.radio !== false, lean: savingData });
  const trackId = track?.id;
  const hasAccessory = Boolean(track || session.upNext.length || showsChosen);
  // On a computer what sounds is also beside the page, with what comes next or its lyrics, where there is room (DeskPanel).
  const { deskPanel } = library.preferences;
  const { side: deskSide, folded: sideFolded, click: clickDoes } = useDesk();
  const layout = useLayout(0, Boolean(track) && deskPanel !== 'off', deskSide, sideFolded);
  // The window of a computer is a table: the page and what sounds are pieces on it, under the bar of the window.
  const { onTable } = layout;
  // On a computer the playlists, the albums and the artists are always in sight, along the side: the library opens with the songs.
  const collection = section ?? (onTable ? 'Canciones' : 'Playlists');
  // What sounds, as it is seen on a computer: with the cover of its record, not with a still of its video.
  const shownTrack = useAlbumCover(track, session.upNext[0]);
  const shownAudio = useMemo(() => (shownTrack === track ? audio : { ...audio, track: shownTrack }), [audio, shownTrack, track]);
  const deskColour = useDeskColour(shownTrack);
  const panelPage = !layout.panelWidth ? null : deskPanel === 'lyrics' && mayHaveLyrics(track) ? 'lyrics' : 'queue';
  const dock = useMemo(() => getDockMetrics(layout, { keyboardOpen, hasAccessory, height: dockHeight }), [layout, keyboardOpen, hasAccessory, dockHeight]);
  // The tabs of iPhone are the system's, under the same dock as everywhere.
  const nativeTabs = layout.isIPhone;
  const { context: chromeContext, edge: scrollEdge, fold, scrollToTop } = useChromeController(`${tab}:${route ? routeKey(route) : ''}`);

  const savedIndex = useMemo(() => recordingIndex(library.saved.map(id => tracksById.get(id) ?? { id })), [library.saved, tracksById]);
  const savedTracks = useMemo(() => uniqueRecordings(library.saved.map(id => tracksById.get(id))), [library.saved, tracksById]);
  const pendingSaved = useMemo(() => library.saved.filter(id => !tracksById.has(id)), [library.saved, tracksById]);
  const recentTracks = useMemo(() => summary.recent.map(entry => tracksById.get(entry.track.id) ?? entry.track)
    .filter(entry => entry.title && remoteCatalogId(entry.id) !== 'retired'), [summary, tracksById]);
  const { current: playingTrack, upNext: queuedTracks } = session;
  // What a new playlist can start with: each pool is named by a source of playlistSeed.js.
  const playlistSeedTracks = useMemo(() => ({ favorites: savedTracks, recent: recentTracks, replay: mixes.replay ?? [],
    daily: mixes.daily ?? [], weekly: mixes.weekly ?? [], queue: [playingTrack, ...queuedTracks].filter(Boolean), device: deviceTracks }),
  [savedTracks, recentTracks, mixes, playingTrack, queuedTracks, deviceTracks]);
  const resume = summary.continueListening.find(entry => !['retired', 'radio'].includes(remoteCatalogId(entry.track.id)));
  const resumeTrack = audio.restored && track ? track : resume && trackId !== resume.track.id ? tracksById.get(resume.track.id) ?? resume.track : null;

  const upcomingArtwork = !savingData && audio.status.playing && !audio.status.isBuffering && session.upNext[0]?.thumbnailUrl;
  useEffect(() => {
    if (upcomingArtwork && onlineManager.isOnline()) Image.prefetch(upcomingArtwork, 'memory').catch(() => {});
  }, [upcomingArtwork]);

  /** Have a song's link ready before it is played (see usePrepareFirst). */
  const prepare = useCallback(entry => {
    if (savingData || !onlineManager.isOnline() || entry.live || entry.metadataPending || !isYouTubeRecording(entry)) return;
    prepareYouTubeAudio(entry).catch(() => {});
  }, [savingData]);
  // The song a restored session continues with is the likeliest to be played first.
  const resumable = audio.restored ? track : null;
  usePrepareFirst({ prepare }, resumable ?? undefined);

  // The page on screen, for it to play its way out.
  const topPage = useRef(/** @type {{ leave: () => boolean, isLeaving: () => boolean } | null} */ (null));
  /** Takes the page on screen off at once: what it showed is no longer there. */
  const dropPage = useCallback(() => {
    Keyboard.dismiss();
    setStacks(previous => ({ ...previous, [tab]: previous[tab].slice(0, -1) }));
  }, [tab]);
  /** A page that has left, whichever tab it was in: another one may have been chosen meanwhile. */
  const removePage = useCallback(page => setStacks(previous => Object.fromEntries(Object.entries(previous)
    .map(([id, stack]) => [id, stack.some(entry => entry.page === page) ? stack.filter(entry => entry.page !== page) : stack]))), []);
  const goBack = useCallback(() => {
    Keyboard.dismiss();
    if (!topPage.current?.leave()) dropPage();
  }, [dropPage]);

  const hasRoute = !!route;
  const edgeToEdge = isEdgeToEdge(layout, solidSurfaces);
  const ownColours = edgeToEdge && pictureRoutes.has(route?.type);
  useEffect(() => {
    if (!hasRoute) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => back.remove();
  }, [hasRoute, goBack]);

  const scope = `${tab}:${route ? routeKey(route) : collection}`;
  const picking = chosen?.scope === scope ? chosen : null;
  const stopPicking = useCallback(() => setChosen(null), []);
  /** Choose several songs of this page. `pool` is the whole list, where there is one. */
  const startPicking = useCallback((entry, pool) => {
    setChosen({ scope, tracks: new Map(entry ? [[entry.id, entry]] : []), pool });
  }, [scope]);
  const togglePicked = useCallback(entry => {
    selection();
    setChosen(previous => {
      if (!previous) return previous;
      const tracks = new Map(previous.tracks);
      if (!tracks.delete(entry.id)) tracks.set(entry.id, entry);
      return { ...previous, tracks };
    });
  }, []);
  /** On a computer: a click on a song with a key down, or any click where one chooses (src/desk/picking.js). */
  const choose = useCallback((entry, order, how) => setChosen(previous => {
    const at = previous?.scope === scope ? previous : null;
    const next = pick(at, entry, order, how);
    return next.tracks.size ? { ...next, scope, quiet: at ? at.quiet : clickDoes === 'choose' } : null;
  }), [clickDoes, scope]);
  const isPicking = Boolean(picking) && !picking.quiet;
  const hasChosen = Boolean(picking);
  useEffect(() => {
    if (!hasChosen) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      stopPicking();
      return true;
    });
    return () => back.remove();
  }, [hasChosen, stopPicking]);

  const { longNotices, announceSongs } = library.preferences;
  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(() => setFeedback(''), (typeof feedback === 'string' ? 2600 : 4500) * (longNotices ? 3 : 1));
    return () => clearTimeout(timeout);
  }, [feedback, longNotices]);

  // A screen reader says the song that starts, if asked to; not the one the app opens with.
  const announced = useRef(trackId);
  useEffect(() => {
    const before = announced.current;
    announced.current = trackId;
    if (!announceSongs || !screenReaderEnabled || !before || !trackId || before === trackId || AppState.currentState !== 'active') return;
    AccessibilityInfo.announceForAccessibility(`Suena ${track.title}${track.artist ? `, de ${track.artist}` : ''}`);
  }, [announceSongs, screenReaderEnabled, track, trackId]);

  const rememberQuery = useCallback(term => {
    if (term.trim() && library.preferences.historyEnabled) setLibrary(previous => recordSearch(previous, term));
  }, [library.preferences.historyEnabled, setLibrary]);

  const play = useCallback((next, from, seconds = 0) => {
    Keyboard.dismiss();
    if (tab === 'search') rememberQuery(query);
    // Without a connection a song of the device goes on with those that sound too; any other is tried, and said.
    if (!onlineManager.isOnline()) {
      if (playsOffline(next)) from = from?.filter(playsOffline);
      else setFeedback(next?.kind === 'station' ? 'Sin conexión: la radio necesita internet.' : 'Sin conexión: esta canción necesita internet.');
    }
    if (seconds > 0) dispatchQueue({ type: 'play', track: next, tracks: from, seconds, seed: Math.random() });
    else playTrack(next, from);
  }, [tab, query, rememberQuery, dispatchQueue, playTrack]);

  const playMusicBrainz = useCallback(recording => play(recording, [recording]), [play]);

  const shufflePlay = useCallback(entries => {
    if (!entries?.length) return;
    selection();
    const available = onlineManager.isOnline() ? [] : entries.filter(playsOffline);
    playShuffled(available.length ? available : entries);
  }, [playShuffled]);

  /** "Tu onda" (wave.js): music at one touch. `fresh` are new songs that Home has found, and `kind` how many of them go in it. */
  const playWave = useCallback((fresh = [], asked = '') => {
    // Not as the value of the parameter: the compiler leaves the whole component out for it.
    const kind = asked || library.preferences.wave;
    selection();
    const history = library.history.map(entry => ({ ...entry, track: tracksById.get(entry.track.id) ?? entry.track }));
    const here = onlineManager.isOnline() ? entries => entries : entries => entries.filter(playsOffline);
    const songs = buildWave({ saved: here(savedTracks), history: history.filter(entry => here([entry.track]).length), fresh: here(fresh), hidden: library.hidden, kind });
    if (songs.length) play(songs[0], songs);
    else setFeedback(onlineManager.isOnline() ? 'Tu onda aún no tiene canciones. Escucha o guarda alguna.' : 'Sin conexión: no hay canciones tuyas en el dispositivo.');
  }, [library.hidden, library.history, library.preferences.wave, play, savedTracks, tracksById]);

  /** Descubrir: `fresh` are the new songs that Home has found. */
  const openDiscover = useCallback(fresh => {
    Keyboard.dismiss();
    if (onlineManager.isOnline()) setDiscover({ songs: fresh, known: [...savedTracks, ...knownTracks], hidden: library.hidden });
    else setFeedback('Descubrir necesita conexión a internet.');
  }, [knownTracks, library.hidden, savedTracks]);

  /** Spotify's smart shuffle: the playlist in random order, with songs like its own in between (smartOrder). */
  const smartShuffle = useCallback(entries => {
    if (!entries?.length) return;
    selection();
    setFeedback('Preparando el aleatorio inteligente…');
    smartOrder(entries).then(mixed => {
      play(mixed[0], mixed);
      setFeedback('Aleatorio inteligente: tus canciones con recomendaciones parecidas.');
    }).catch(() => {
      playShuffled(entries);
      setFeedback('');
    });
  }, [play, playShuffled]);

  /** "Guardar como playlist" in the queue: what is playing and what comes next, as a new playlist. */
  function saveQueue() {
    const { current: playing, upNext } = session;
    const tracks = [playing, ...upNext].filter(Boolean);
    if (!tracks.length) return;
    const title = 'Cola del ' + new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(new Date());
    if (actions.createPlaylistFrom(title, tracks)) {
      success();
      setFeedback(`Cola guardada como «${title}».`);
    }
  }

  const enqueueAll = useCallback(entries => {
    if (!entries?.length) return;
    dispatchQueue({ type: 'enqueue-many', tracks: entries });
    success();
    setFeedback(entries.length === 1 ? 'Canción añadida a la cola.' : `${entries.length} canciones añadidas a la cola.`);
  }, [dispatchQueue]);

  /**
   * A song put in the queue by hand, from its menu or by dragging it (Ajustes › Gestos says what each side does), with a way
   * back. One that already sounded can be heard again, and one that was going to come later comes sooner.
   */
  const { upNext: waiting } = session;
  const queueSong = useCallback((entry, next) => {
    const already = waiting.find(item => sameRecording(item, entry));
    if (already?.queued && !next) { setFeedback('Ya estaba en la cola.'); return; }
    dispatchQueue({ type: next ? 'play-next' : 'enqueue', track: entry });
    success();
    const text = next ? 'Sonará a continuación.' : 'Añadida a la cola.';
    setFeedback(already ? text : { text, action: 'Deshacer', onAction: () => {
      dispatchQueue({ type: 'remove', id: entry.id });
      setFeedback('');
    } });
  }, [dispatchQueue, waiting]);
  const { toggleSaved } = actions;
  const saveSong = useCallback(entry => {
    const wasSaved = Boolean(savedIndex.find(entry));
    toggleSaved(entry);
    setFeedback({ text: wasSaved ? 'Quitada de favoritos.' : 'Añadida a favoritos.', action: 'Deshacer', onAction: () => {
      toggleSaved(entry);
      setFeedback('');
    } });
  }, [savedIndex, toggleSaved]);

  const importedById = useMemo(() => new Map(library.imports.map(entry => [entry.id, entry])), [library.imports]);
  const isImported = useCallback(entry => importedById.has(entry?.id), [importedById]);

  /** Take deleted files out of the queue; if one is playing, move on or stop. */
  const upNext = session.upNext;
  const forgetFromQueue = useCallback(ids => {
    const gone = new Set(ids);
    for (const entry of upNext) if (gone.has(entry.id)) dispatchQueue({ type: 'remove', id: entry.id });
    if (track && gone.has(track.id)) {
      if (upNext.some(entry => !gone.has(entry.id))) dispatchQueue({ type: 'next' });
      else clearSession();
    }
  }, [upNext, track, dispatchQueue, clearSession]);

  const sync = useSync({ library, setLibrary, ready, cellular, onGone: forgetFromQueue });

  const removeImported = useCallback(entries => {
    forgetFromQueue(entries.map(entry => entry.id));
    actions.removeImports(entries).then(() => {
      success();
      setFeedback(entries.length === 1 ? 'Archivo eliminado del dispositivo.' : `${entries.length} archivos eliminados del dispositivo.`);
    }).catch(() => setFeedback('No se pudieron eliminar todos los archivos.'));
  }, [actions, forgetFromQueue]);

  const deleteImported = useCallback(entry => {
    const stored = importedById.get(entry?.id);
    if (!stored) return;
    // iOS cannot present an alert while the options sheet is still closing.
    setTimeout(() => showAlert('¿Eliminar del dispositivo?',
      `«${entry.title}» se borrará de este dispositivo y de tus favoritos, playlists e historial.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => removeImported([stored]) },
      ]), Platform.OS === 'ios' ? 400 : 0);
  }, [importedById, removeImported]);

  const deleteAllImports = useCallback(() => {
    if (!library.imports.length) return;
    const count = library.imports.length;
    showAlert('¿Eliminar todos tus archivos?', `Se borrarán ${count === 1 ? 'el archivo importado' : `los ${count} archivos importados`} de este dispositivo. Las canciones incluidas en la app se conservan.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar todo', style: 'destructive', onPress: () => removeImported(library.imports) },
    ]);
  }, [library.imports, removeImported]);

  const historyIds = useMemo(() => new Set(library.history.map(entry => entry.track.id)), [library.history]);
  const hiddenIds = useMemo(() => new Set(library.hidden), [library.hidden]);
  const inHistory = useCallback(entry => historyIds.has(entry?.id), [historyIds]);
  const removeFromHistory = useCallback(entry => {
    setLibrary(previous => removeHistoryEntry(previous, entry.id));
    setFeedback('Quitada del historial.');
  }, [setLibrary]);
  // Only catalog recordings appear in mixes, so only they can be hidden from recommendations.
  const canHide = useCallback(entry => Boolean(remoteCatalogId(entry?.id)) && remoteCatalogId(entry.id) !== 'radio', []);
  const isHidden = useCallback(entry => hiddenIds.has(entry?.id), [hiddenIds]);
  const toggleHidden = useCallback(entry => {
    const hiding = !hiddenIds.has(entry.id);
    setLibrary(previous => toggleHiddenTrack(previous, entry.id));
    setFeedback(hiding ? 'No volverá a aparecer en tus recomendaciones.' : 'Volverá a aparecer en tus recomendaciones.');
  }, [hiddenIds, setLibrary]);
  const trackFor = useCallback(id => tracksById.get(id) ?? library.history.find(entry => entry.track.id === id)?.track ?? { id },
    [tracksById, library.history]);

  /** Tu resumen as text (ProfileScreen), which is all that is shared. */
  const shareText = useCallback((message, title) => {
    // On Windows it is copied, which nobody would notice.
    Share.share({ message, title }).then(result => { if (result?.action === 'copiedAction') setFeedback('Copiado. Pégalo donde quieras compartirlo.'); },
      () => setFeedback('No se pudo abrir el menú de compartir.'));
  }, []);

  const activateTab = useCallback(next => {
    if (next === tab) return;
    const from = tabs.findIndex(item => item.id === tab);
    const to = tabs.findIndex(item => item.id === next);
    setTabTransition({ from: tab, direction: Math.sign(to - from) });
    if (next === 'search') setCameFrom(tab);
    setTab(next);
  }, [tab]);

  const showPlaylist = useCallback(id => {
    setCollection(null);
    setVisited(previous => previous.includes('library') ? previous : [...previous, 'library']);
    const page = newPage();
    setStacks(previous => ({ ...previous, library: [{ type: 'playlist', id, page }] }));
    activateTab('library');
  }, [activateTab]);

  const importer = useImportJob({
    ready, lists: library.lists,
    onTracks: (listId, found) => actions.addTracks(listId, rememberYouTubeTracks(found)),
    onDone: job => {
      success();
      const count = `${job.found} ${job.found === 1 ? 'canción' : 'canciones'}`;
      if (!job.found && job.missing.length) setFeedback(`No se encontró ninguna canción de «${job.title}».`);
      else setFeedback(!job.update ? `«${job.title}» ya está completa: ${count}.` : job.found ? `«${job.title}» está al día: ${count} más.` : `«${job.title}» ya estaba al día.`);
    },
  });
  const { busy: importing, start: startImport, dismiss: dismissImport } = importer;
  const { lists } = library;

  /**
   * "Importar playlist": the songs behind a link of YouTube, Spotify or Ondarco, or in the text of a file (`name`), as a
   * new playlist that opens. Songs that have to be looked for go on arriving in it (see useImportJob). A playlist that
   * was imported before gets its new songs instead.
   */
  const importLinkedPlaylist = useCallback((source, name) => {
    setFeedback('Leyendo la playlist…');
    readSource(source, name, count => setFeedback(`Leyendo la playlist: ${count} canciones…`)).then(({ title, tracks: found, songs, link, shared }) => {
      if (songs.length && importing) {
        setFeedback('Ya hay una importación en marcha. Espera a que termine.');
        return;
      }
      const ready = rememberYouTubeTracks(found);
      const origin = importSource({ link, shared, name });
      /** Into a new playlist, or the new songs into `list`. */
      const keep = list => {
        const known = list ? list.ids.map(id => tracksById.get(id)).filter(Boolean) : [];
        const added = list ? newTracks(ready, known) : ready;
        const wanted = list ? newSongs(songs, known) : songs;
        const called = list?.title ?? title;
        if (list) {
          actions.addTracks(list.id, added);
          actions.updatePlaylist(list.id, { source: origin });
        }
        const id = list ? list.id : ready.length ? actions.createPlaylistFrom(title, ready, origin) : actions.createPlaylist(title.slice(0, 60), undefined, origin);
        if (!id) return;
        success();
        if (wanted.length) startImport(id, called, wanted, Boolean(list));
        const count = `${added.length} ${added.length === 1 ? 'canción' : 'canciones'}`;
        setFeedback(wanted.length ? `Buscando las canciones${list ? ' nuevas' : ''} de «${called}»…` : !list ? `Importada «${called}»: ${count}.`
          : added.length ? `«${called}» está al día: ${count} más.` : `«${called}» ya estaba al día.`);
        showPlaylist(id);
        if (link?.source === 'spotify' && songs.length >= spotifyLimit && !list) {
          showAlert('Puede que falten canciones', `Spotify solo enseña las ${spotifyLimit} primeras de cada playlist. Si la tuya tiene más, crea su archivo CSV en exportify.net e impórtalo con «Importar un archivo».`);
        }
      };
      const before = importedBefore(lists, origin, title);
      if (!before || before.certain) { keep(before?.list); return; }
      setFeedback('');
      showAlert('Ya tienes una playlist con ese nombre', `¿Añadir a «${before.list.title}» las canciones que le falten, o crear otra aparte?`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Crear otra', onPress: () => keep() },
        { text: 'Actualizar', onPress: () => keep(before.list) },
      ]);
    }).catch(error => setFeedback(importFailure(error)));
  }, [actions, importing, lists, showPlaylist, startImport, tracksById]);

  /** A playlist that comes from outside, by a link or a code, is only added once the listener agrees. */
  const offerPlaylist = useCallback(source => {
    const shared = parsePlaylistShare(source);
    if (!shared) return false;
    const count = shared.ids.length + shared.songs.length;
    showAlert('¿Añadir esta playlist?', `«${shared.title}», con ${count} ${count === 1 ? 'canción' : 'canciones'}, se guardará en tu biblioteca.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Añadir', onPress: () => importLinkedPlaylist(source) },
    ]);
    return true;
  }, [importLinkedPlaylist]);
  // The scanner and the file picker are presented once the sheet that asked for them has slid away.
  const afterSheet = useCallback(task => {
    setTimeout(() => task().catch(error => setFeedback(importFailure(error))), Platform.OS === 'ios' ? 600 : 250);
  }, []);
  /** What a code that was read says. */
  const openCode = useCallback(text => {
    if (offerPlaylist(text)) return;
    if (parsePlaylistLink(text)) importLinkedPlaylist(text);
    else if (!parseSyncLink(text)) setFeedback('Ese código no es de una playlist.');
    else setFeedback(windows ? 'Ese código es para el móvil: escanéalo con él, en Ajustes, Sincronizar con el PC.' : 'Ese código es el del PC. Escanéalo en Ajustes, en Sincronizar con el PC.');
  }, [importLinkedPlaylist, offerPlaylist]);
  const scanPlaylist = useCallback(() => afterSheet(async () => {
    const text = await scanQr();
    if (text) openCode(text);
  }), [afterSheet, openCode]);
  const importSongFile = useCallback(() => afterSheet(async () => {
    const file = await pickSongFile();
    if (file) importLinkedPlaylist(file.text, file.name || 'Playlist importada');
  }), [afterSheet, importLinkedPlaylist]);

  const selectTab = useCallback(next => {
    Keyboard.dismiss();
    if (next === tab) {
      // Tapping the active tab returns to its first screen, as in the system apps.
      setStacks(previous => previous[next].length ? { ...previous, [next]: [] } : previous);
      return;
    }
    selection();
    setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
    activateTab(next);
  }, [tab, activateTab]);

  // A repeated tap on the open tab goes back to its top, or to its first screen.
  const selectDockTab = useCallback(next => {
    if (next === tab && !hasRoute) scrollToTop();
    selectTab(next);
  }, [hasRoute, scrollToTop, selectTab, tab]);
  // Along the side of the window of a computer Buscar is what there is to explore: it opens without the words of the last search.
  const selectDeskTab = useCallback(next => {
    if (next === 'search') {
      setQuery('');
      setKind('songs');
    }
    selectDockTab(next);
  }, [selectDockTab]);

  const pushRoute = useCallback(next => {
    Keyboard.dismiss();
    const opened = { ...next, page: newPage(), lift: takeLift() };
    // One that was still on its way out makes room at once.
    const leaving = Boolean(topPage.current?.isLeaving());
    setStacks(previous => {
      const stack = leaving ? previous[tab].slice(0, -1) : previous[tab];
      const top = stack.at(-1);
      if (top && routeKey(top) === routeKey(next)) return previous;
      return { ...previous, [tab]: [...stack, opened] };
    });
    // Opening a page from the player's options leaves the player for that page: it goes back into the mini player over it.
    setClosing(true);
  }, [tab]);

  const browseOnline = useCallback(() => {
    setQuery('');
    setKind('songs');
    selectTab('search');
    // On a computer what one looks for is written over the page.
    if (onTable) toggleStage('commands');
  }, [onTable, selectTab]);
  const browseRadio = useCallback(() => {
    setQuery('');
    setKind('radio');
    selectTab('search');
  }, [selectTab]);

  const openLibrarySection = useCallback(section => {
    setCollection(section);
    selectTab('library');
  }, [selectTab]);

  // `nightTheme` is the dark one that is left for the light one, to come back to.
  const changeTheme = useCallback((theme, nightTheme) => {
    if (editable) setLibrary(previous => updatePreferences(previous, { theme, nightTheme }));
  }, [editable, setLibrary]);
  const setPreference = useCallback(patch => {
    if (editable) setLibrary(previous => updatePreferences(previous, patch));
  }, [editable, setLibrary]);
  const { playerVolume, volume: level = 1 } = library.preferences;
  const ownVolume = useMemo(() => ({ value: level, onChange: value => setPreference({ volume: value }) }), [level, setPreference]);
  const volume = playerVolume === false ? null : ownVolume;

  const openCreator = useCallback(entry => {
    pushRoute({ type: 'creator', entry, section: 'creator' });
  }, [pushRoute]);
  const openCollection = useCallback(entry => pushRoute({ type: 'collection', entry }), [pushRoute]);
  // A page of YouTube Music shelves, such as a mood or genre ("Calma", "Ejercicio") with its playlists.
  const openShelves = useCallback(page => pushRoute({ type: 'shelves', id: page.browseId + ':' + (page.params ?? ''), mood: page }), [pushRoute]);
  /** Spotify's radios: an artist's, or that of a song (radioSongs). */
  const playRadio = useCallback(source => {
    setFeedback(source.artistId ? `Preparando la radio de ${source.name ?? 'este artista'}…` : 'Preparando la radio de la canción…');
    const failed = () => setFeedback('No se pudo cargar la radio. Inténtalo de nuevo.');
    radioSongs(source).then(songs => {
      if (!songs.length) { failed(); return; }
      play(songs[0], songs);
      setFeedback('');
    }).catch(failed);
  }, [play]);
  const openMix = useCallback(entry => pushRoute({ type: 'mix', entry }), [pushRoute]);
  const openGenre = useCallback(name => pushRoute({ type: 'genre', genre: name, entry: { id: 'genre:' + name } }), [pushRoute]);
  const openPlaylist = useCallback(id => pushRoute({ type: 'playlist', id }), [pushRoute]);
  const queryClient = useQueryClient();
  /** The history has just been erased: what is playing stops, and what it had not written down yet is let go. */
  const forgetListening = useCallback(() => {
    clearSession();
    listening.forget();
  }, [clearSession, listening]);
  /** "Borrar todos mis datos". The app is then as new, and introduces itself again. Says whether it could erase everything. */
  const eraseAll = useCallback(async () => {
    forgetListening();
    dismissImport();
    // Before anything is erased: the other device keeps what it has.
    sync.forget().catch(() => {});
    setLibrary(() => initialLibrary);
    // An "undo" would bring part of it back.
    setFeedback('');
    if (!await eraseDeviceData(queryClient)) return false;
    setStacks(emptyStacks);
    setVisited(['discover']);
    setTab('discover');
    setCollection(null);
    setKind('songs');
    setQuery('');
    setWelcome(true);
    return true;
  }, [dismissImport, forgetListening, queryClient, setLibrary, sync]);
  const refreshHome = useCallback(() => queryClient.refetchQueries({ type: 'active', predicate: query => homeQueries.has(query.queryKey[0]) }), [queryClient]);
  const openFolder = useCallback(id => pushRoute({ type: 'folder', id }), [pushRoute]);
  const openHistory = useCallback(() => pushRoute({ type: 'history', entry: { id: 'history' } }), [pushRoute]);
  const openMusicBrainz = useCallback(entry => pushRoute({ type: entry.kind, entry }), [pushRoute]);
  const openSettings = useCallback(section => pushRoute({ type: 'settings', section, entry: { id: 'settings:' + (section ?? 'home') } }), [pushRoute]);
  /** The code of Ondarco for Windows, read with the camera of the phone: the two are only joined once the listener agrees. */
  const offerSync = useCallback(source => {
    const link = parseSyncLink(source);
    if (!link) return false;
    if (windows) {
      setFeedback('Ese código es para el móvil.');
      return true;
    }
    showAlert(`¿Sincronizar con «${link.name}»?`, 'Tus playlists, favoritos, historial y archivos importados serán los mismos en los dos. La primera vez se junta lo que hay en cada uno, sin borrar nada.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sincronizar', onPress: () => {
        openSettings('sync');
        sync.pair(link).then(joined => { if (joined) success(); }).catch(() => {});
      } },
    ]);
    return true;
  }, [openSettings, sync]);
  const onLink = useEffectEvent(url => { if (!offerSync(url)) offerPlaylist(url); });
  useEffect(() => {
    if (!ready) return undefined;
    Linking.getInitialURL().then(url => { if (url) onLink(url); }).catch(() => {});
    const links = Linking.addEventListener('url', ({ url }) => onLink(url));
    return () => links.remove();
  }, [ready]);
  const changeArtistSection = useCallback(section => setStacks(previous => {
    const stack = previous[tab];
    return { ...previous, [tab]: [...stack.slice(0, -1), { ...stack.at(-1), section }] };
  }), [tab]);

  const showDialog = useCallback((dialogKind, props) => {
    Keyboard.dismiss();
    setDialog({ kind: dialogKind, ...props });
  }, []);
  const closeDialog = useCallback(() => {
    Keyboard.dismiss();
    sheetClosedAt.current = Date.now();
    setDialog(null);
  }, []);
  const { showSongMenu, showEntryMenu, folderSheet, saveMix, playEntry } = useEntryMenus({ library, actions, savedIndex, setPreference, onFeedback: setFeedback, queueSong, saveSong, enqueueAll,
    play, shufflePlay, playRadio, showDialog, openCreator });
  const showTrackOptions = useCallback(entry => showSongMenu(entry), [showSongMenu]);
  // On a computer one goes back and forth among the pages, as in a browser.
  const trail = useTrail({ tab, stack: stacks[tab],
    alive: page => (page.type !== 'playlist' || library.lists.some(list => list.id === page.id)) && (page.type !== 'folder' || library.folders.some(folder => folder.id === page.id)),
    onGo: ({ tab: next, stack }) => {
      const open = stacks[tab];
      // The page under this one: it goes as with any way back.
      if (next === tab && stack.length === open.length - 1 && stack.every((entry, index) => entry.page === open[index].page)) { goBack(); return; }
      Keyboard.dismiss();
      setVisited(previous => previous.includes(next) ? previous : [...previous, next]);
      setStacks(previous => ({ ...previous, [next]: stack }));
      activateTab(next);
    } });
  const openList = route?.type === 'playlist' ? library.lists.find(item => item.id === route.id) : undefined;
  const showRowOptions = useCallback(entry => showSongMenu(entry, { canPick: true, list: openList }), [showSongMenu, openList]);
  const swipeTrack = useCallback((action, entry) => {
    if (action === 'queue' || action === 'next') queueSong(entry, action === 'next');
    else if (action === 'favorite') saveSong(entry);
    else if (action === 'playlist') showDialog('add', { track: entry, direct: true });
  }, [showDialog, queueSong, saveSong]);
  const { swipeRight, swipeLeft } = library.preferences;
  // What the rows of songs show, wherever they are (SongRows): the pages do not hear of it.
  /** A click on the row of a song, or Intro on it. */
  const pressRow = (entry, order, event) => {
    const { detail = 0, ctrlKey = false, shiftKey = false } = event?.nativeEvent ?? {};
    if (ctrlKey || shiftKey || isPicking) choose(entry, order, { many: ctrlKey || !shiftKey, range: shiftKey });
    else if (clickDoes === 'choose' && detail === 1) choose(entry, order);
    // The second click of two would start it again.
    else if (detail < 2 || clickDoes === 'choose') play(entry, order);
  };
  const rowHandlers = useHandlers({ onPlay: play, onSave: toggleSaved, onOptions: showRowOptions, onSwipe: swipeTrack, onPress: pressRow });
  const { largeText } = layout;
  // The rows of a computer have room for the album and for how long the song is.
  const roomy = isTable(layout);
  const mouse = Boolean(layout.desk);
  const manner = useMemo(() => ({ ...rowHandlers, roomy, mouse, onPick: isPicking ? togglePicked : null, expandedText: largeText, editable, hideUnplayable, swipeRight, swipeLeft }),
    [rowHandlers, roomy, mouse, isPicking, togglePicked, largeText, editable, hideUnplayable, swipeRight, swipeLeft]);
  const { playing: sounding } = audio.status;
  const picked = picking?.tracks;
  const songRows = useMemo(() => ({ currentId: trackId, playing: sounding, savedIndex, picked, manner }), [trackId, sounding, savedIndex, picked, manner]);

  /** Where the mini player is now, for the player to come out of it and go back into it: its frame and its cover's. */
  const locateDock = useCallback(done => {
    const frame = miniFrame.current;
    const cover = miniCover.current;
    if (!frame) { done(null); return; }
    let told = false;
    const tell = place => {
      if (told) return;
      told = true;
      clearTimeout(timeout);
      done(place);
    };
    const timeout = setTimeout(() => tell(null), 120);
    frame.measureInWindow((x, y, width, height) => {
      const place = (coverX, coverY, size, radius) => tell(dockPlace({ x, y, width, height }, { x: coverX, y: coverY, width: size }, Dimensions.get('window').height, radius));
      // The capsule of a computer leaves its cover out while the one of the panel is seen.
      if (cover) cover.measureInWindow((coverX, coverY, size) => place(coverX, coverY, size, size / 2));
      else place(0, 0, 0, (height - 12) / 2);
    });
  }, []);
  // The window of a computer has room for more than the song: the player opens with its lyrics or, without them, with the queue.
  const wholePlayer = layout.deskPlayer && !audio.videoMode;
  /** Open the player from the mini player: it grows out of it. */
  const presentPlayer = useCallback(() => {
    const known = track ? queryClient.getQueryData([lyricsQuery, track.id]) : null;
    setClosing(false);
    setPlayerPage(!wholePlayer || !track ? 'player' : mayHaveLyrics(track) && known !== null ? 'lyrics' : 'queue');
    locateDock(place => {
      setOrigin(place);
      setShowPlayer(true);
    });
  }, [locateDock, queryClient, track, wholePlayer]);

  // For every page that shows what plays or has a play button of its own (nowPlaying.js), a restored session included.
  const playingNow = audio.status.playing || audio.status.isBuffering;
  const { order: playingOrder } = session;
  const playingFrom = useMemo(() => ({ track, order: playingOrder, playing: playingNow, toggle: togglePlayback }), [track, playingOrder, playingNow, togglePlayback]);

  // The pages behind the player hear of a new song after it (Behind).
  const playingBehind = useDeferredValue(playingFrom);
  const rowsBehind = useDeferredValue(songRows);

  const showPlayerPage = useCallback(page => {
    setClosing(false);
    setOrigin(null);
    setPlayerPage(page);
    setShowPlayer(true);
  }, []);
  const openQueue = useCallback(() => showPlayerPage('queue'), [showPlayerPage]);
  // Modo sala, the page of the car on a computer, is asked for from anywhere: it goes back to the page of the player it was opened over, if there was one.
  const roomFrom = useRef(/** @type {string | null} */ (null));
  const backFromPlayer = useCallback(() => {
    if (closeMenu()) return;
    // Beside the song, the lyrics and the queue are not a page one comes back from.
    const beside = wholePlayer && (playerPage === 'lyrics' || playerPage === 'queue');
    const before = windows && playerPage === 'drive' ? roomFrom.current : 'player';
    if (trackId && before && playerPage !== 'player' && !beside) setPlayerPage(before);
    else setClosing(true);
  }, [trackId, playerPage, wholePlayer]);
  const openRoom = useCallback(() => {
    if (!trackId) return;
    if (showPlayer && !closing && playerPage === 'drive') { backFromPlayer(); return; }
    roomFrom.current = showPlayer && !closing ? playerPage : null;
    showPlayerPage('drive');
  }, [backFromPlayer, closing, playerPage, showPlayer, showPlayerPage, trackId]);
  const openNight = auto => {
    closeMenu();
    Keyboard.dismiss();
    setNight({ auto, back: showPlayer && !closing ? playerPage : null });
    if (showPlayer) setClosing(true);
  };
  const { nightstand, nightCover } = library.preferences;
  const refuseNight = useNightstand({ enabled: nightstand && !windows && !welcome, onOpen: () => openNight(true),
    free: !night && !discover && !dialog && !keyboardOpen && !audio.videoMode && (!showPlayer || (playerPage === 'player' && !closing)) });
  const closeNight = byHand => {
    if (byHand) refuseNight();
    if (night?.back) showPlayerPage(night.back);
    setNight(null);
  };
  const { openNightstand } = useHandlers({ openNightstand: () => openNight(false) });
  /** The record that floats over the other programs, in place of the window. */
  const openDisc = useCallback(() => {
    if (!trackId) return;
    if (showPlayer && playerPage === 'drive') setClosing(true);
    windows?.disc.open().catch(() => {});
  }, [playerPage, showPlayer, trackId]);
  const leavePlayer = useCallback(() => setClosing(true), []);
  /** The lyrics or the queue, by a key or by the bar: in the player when it is open, or else in the panel beside the page where it fits. The one that is open closes. */
  const turnPlayer = page => {
    if (!track || (page === 'lyrics' && !mayHaveLyrics(track))) return;
    if (showPlayer && !closing) setPlayerPage(playerPage === page ? 'player' : page);
    else if (layout.fitsPanel) setPreference({ deskPanel: panelPage === page ? 'off' : page });
    else showPlayerPage(page);
  };
  const uncover = () => { if (showPlayer) setClosing(true); };
  /** Buscar with these words already written. */
  const searchFor = text => {
    rememberQuery(text);
    setQuery(text);
    setKind(previous => (tab === 'search' && previous !== 'radio' ? previous : 'songs'));
    uncover();
    selectDockTab('search');
  };
  // What the page shows the results of. On a computer it stays written in the field that is over the page.
  const asked = tab === 'search' ? query.trim() : '';
  const ask = () => toggleStage('commands', { text: asked });
  const goTo = next => {
    uncover();
    if (onTable) { selectDeskTab(next); return; }
    if (next === 'search' && next === tab && !hasRoute) focusSearch();
    selectDockTab(next);
  };
  const sound = useLevel(audio, ownVolume);
  const newPlaylist = () => { if (editable) showDialog('create'); };
  const addFiles = () => {
    if (!editable) return;
    uncover();
    openLibrarySection('Archivos');
    actions.addMusic();
  };
  const undo = () => { if (feedback?.action === 'Deshacer') feedback.onAction(); };
  /** Says what has been done, with a way back. */
  const tellUndo = (text, onAction) => setFeedback({ text, action: 'Deshacer', onAction: () => { onAction(); setFeedback(''); } });
  const countOf = entries => (entries.length === 1 ? '1 canción' : `${entries.length} canciones`);
  /** Songs out of the playlist that is open. */
  const takeOut = entries => {
    const { id, ids } = openList;
    actions.removeTracks(id, entries);
    tellUndo(`${countOf(entries)} fuera de la playlist.`, () => actions.restoreTracks(id, ids, entries));
    stopPicking();
  };
  const chooseAll = () => {
    const order = picking?.pool ?? songsOfPage();
    if (showPlayer || !order?.length) return;
    setChosen({ scope, quiet: picking ? picking.quiet : clickDoes === 'choose', tracks: new Map(order.map(entry => [entry.id, entry])), pool: order, anchor: order[0].id });
  };
  const removeChosen = () => {
    const entries = picking?.tracks.size ? inOrder(picking) : [songWithKeys()?.track].filter(Boolean);
    if (openList && editable && !showPlayer && entries.length) takeOut(entries);
  };
  // What floats over a page takes its colours; in a window as narrow as a phone, its upper edge and the buttons of Windows do too.
  const dockPage = stacks[tab].findLast(entry => entry.page !== leavingPage);
  const dockTheme = (edgeToEdge && dockPage && pageThemes.get(dockPage.page)) || theme;
  const edgeTheme = onTable ? theme : dockTheme;
  // Now Playing is dark whatever the theme is, unless it has no picture behind (PlayerModal).
  const underPicture = showPlayer && theme.ambient !== false && !solidSurfaces;
  useDesktop({ audio, sound, covered, colours: { ink: underPicture || discovering ? '#F6F2EB' : edgeTheme.color.ink, paper: onTable ? deskColour : edgeTheme.color.paper, day: theme.scheme === 'light' }, does: {
    lyrics: () => turnPlayer('lyrics'), queue: () => turnPlayer('queue'), favorite: () => { if (track && editable && !track.live) saveSong(track); },
    search: () => (onTable ? ask() : goTo('search')), tab: goTo, refresh: () => { refreshHome(); }, shuffle: audio.toggleShuffle, repeat: audio.cycleRepeat,
    commands: ask, shortcuts: () => toggleStage('shortcuts'), within: type => closeStage(type === 'search' ? 'commands' : type), fold: () => deskStore.set({ folded: !sideFolded }),
    create: newPlaylist, files: addFiles, settings: () => openSettings(), undo, all: chooseAll, remove: removeChosen, disc: openDisc, room: openRoom,
  } });
  // With a keyboard at hand, Buscar is opened to write, where it has a field of its own.
  const searchOpen = !onTable && tab === 'search' && !hasRoute;
  useEffect(() => { if (searchOpen) focusSearch(); }, [searchOpen]);

  // iOS cannot take the player away while the sheet that was open over it is still sliding off.
  const closePlayer = useCallback(() => {
    const wait = Platform.OS === 'ios' ? sheetClosedAt.current + 650 - Date.now() : 0;
    if (wait > 0) setTimeout(() => setShowPlayer(false), wait);
    else setShowPlayer(false);
  }, []);
  // The options open over Now Playing itself. Only an option that goes somewhere else in the app closes the player.
  const playerOptions = useCallback(entry => {
    const onDrive = windows ? openRoom : () => showPlayerPage('drive');
    showMenu(`Opciones de ${entry.title}`, [
      { icon: 'add-circle-outline', label: 'Añadir a una playlist', disabled: !editable, onPress: () => showDialog('add', { track: entry, direct: true }) },
      hasAlbumPage(entry) && { icon: 'disc-outline', label: 'Ir al álbum', onPress: () => openCollection(albumOf(entry)) },
      entry.creatorId && { icon: 'person-outline', label: 'Ir al artista', onPress: () => openCreator({ id: entry.creatorId, name: entry.artist,
        handle: entry.creatorHandle, verified: entry.creatorVerified, providerId: entry.providerId }) },
      canHide(entry) && { icon: isHidden(entry) ? 'thumbs-down' : 'thumbs-down-outline', label: isHidden(entry) ? 'Volver a recomendar' : 'No recomendar', active: isHidden(entry),
        disabled: !editable, onPress: () => toggleHidden(entry) },
      windows ? { icon: 'tv-outline', label: 'Modo sala', onPress: onDrive } : { icon: 'car-sport-outline', label: 'Modo coche', onPress: onDrive },
      windows ? { icon: 'browsers-outline', label: 'Disco flotante', onPress: openDisc } : { icon: 'moon-outline', label: 'Modo mesilla', onPress: openNightstand },
      { icon: 'ellipsis-horizontal', label: 'Más opciones', onPress: () => showDialog('actions', { track: entry, onDrive }) },
    ]);
  }, [canHide, editable, isHidden, openCollection, openCreator, openDisc, openNightstand, openRoom, showDialog, showPlayerPage, toggleHidden]);

  function scheduleTrack(type, entry) {
    queueSong(entry, type === 'play-next');
    closeDialog();
  }

  /** A new playlist: the song it was opened from, then any songs it starts with; a description and a cover (an image file) if chosen. */
  function createPlaylist(title, entry, { description = '', tracks: seed = [], cover = null, pickSongs = false } = {}) {
    const id = seed.length ? actions.createPlaylistFrom(title, [entry, ...seed].filter(Boolean)) : actions.createPlaylist(title, entry);
    if (!id) return;
    // Its name goes in the letters of the cover it was given here.
    actions.updatePlaylist(id, { description, letters: faceOfCover(cover?.design) });
    if (cover) actions.applyCover(id, cover.uri, cover.extension, cover.bare).catch(() => setFeedback('La playlist está creada, pero no se pudo guardar su portada.'));
    success();
    showPlaylist(id);
    // Choosing songs one by one continues in the same sheet, on the new playlist.
    if (pickSongs) showDialog('edit', { playlistId: id });
    else closeDialog();
  }

  const resumePlayback = useCallback(() => {
    if (!resumeTrack) return;
    if (audio.restored && track) togglePlayback();
    else play(resumeTrack, [resumeTrack], resume?.position);
  }, [resumeTrack, audio.restored, track, togglePlayback, play, resume?.position]);

  // What the screens can do. It is the same object from beginning to end, so that nothing is drawn again because of it.
  const playerDoes = useHandlers({ onSaveQueue: saveQueue, onOptions: playerOptions, onBack: backFromPlayer });
  const does = useHandlers({
    play, shufflePlay, enqueueAll, shareText, openCreator, openCollection, openMix, openGenre, openPlaylist, openFolder, openHistory,
    openLibrarySection, browseOnline, browseRadio, searchFor, showDialog, showTrackOptions, showEntryMenu, playEntry, goBack, selectTab, selectDockTab, selectDeskTab, addFiles, changeTheme, setPreference,
    deleteImported, deleteAllImports, removeFromHistory, toggleHidden, openSettings,
    openMusicBrainz, playMusicBrainz, openShelves, playRadio, playWave, openPlayer: presentPlayer, smartShuffle, saveMix, folderSheet, importPlaylist: importLinkedPlaylist, scanPlaylist, importSongFile, startPicking, prepare, openDiscover, openNightstand,
    resume: resumePlayback,
    // Off a page at once, when what it showed is no longer there.
    leavePage: dropPage,
  });
  const nav = useMemo(() => ({ ...does, renderTracks }), [does]);
  // What the app knows of a song, for what shows it: it changes with the library.
  const about = useMemo(() => ({ isImported, inHistory, canHide, isHidden }), [isImported, inHistory, canHide, isHidden]);

  /** What "Tu música" offers in the car: the favourites and the playlists that have songs, the pinned ones first. */
  const driving = showPlayer && playerPage === 'drive';
  const { pinned } = library.preferences;
  const driveSources = useMemo(() => {
    if (!driving) return [];
    const count = songs => (songs.length === 1 ? '1 canción' : `${songs.length} canciones`);
    const order = list => (pinned.includes(list.id) ? pinned.indexOf(list.id) : pinned.length);
    const own = [...library.lists].sort((a, b) => order(a) - order(b)).map(list => ({ list, songs: playlistSongs(list, tracksById) })).filter(({ songs }) => songs.length);
    return [
      ...(windows ? [{ id: 'wave', title: 'Tu onda', detail: 'Lo que más te gusta, sin parar', icon: 'radio', onPlay: () => { playWave(); } }] : []),
      ...(savedTracks.length ? [{ id: 'saved', title: 'Favoritos', detail: count(savedTracks), icon: 'heart', onPlay: () => play(savedTracks[0], savedTracks) }] : []),
      ...own.map(({ list, songs }) => ({ id: list.id, title: list.title, detail: count(songs), cover: <PlaylistCover list={list} tracksById={tracksById} size={60} />,
        onPlay: () => play(songs[0], songs) })),
    ];
  }, [driving, library.lists, pinned, play, playWave, savedTracks, tracksById]);

  /** What can be done with the chosen songs: out of a playlist too, when they are being chosen there. */
  function selectionActions() {
    const tracks = mouse ? inOrder(picking) : [...picking.tracks.values()];
    return <SelectionBar count={tracks.length} editable={editable} onClose={stopPicking}
      onAll={picking.pool ? () => setChosen({ ...picking, tracks: new Map(picking.pool.map(entry => [entry.id, entry])) }) : undefined}
      onPlay={mouse ? () => { play(tracks[0], tracks); stopPicking(); } : undefined}
      onQueue={() => { enqueueAll(tracks); stopPicking(); }}
      onSave={() => { actions.saveTracks(tracks, true); success(); setFeedback(`${countOf(tracks)} en favoritos.`); stopPicking(); }}
      onAdd={() => showDialog('add', { tracks })}
      onRemove={openList ? () => takeOut(tracks) : null} removeLabel="Quitar de la playlist" />;
  }

  // Full screen: content and the cover light run under the status bar; each screen starts below it. On the table that is where
  // the page itself starts.
  const pageTop = onTable ? spacing.lg : insets.top + (layout.desk ? spacing.xs : spacing.sm);
  const { frameWidth, margin } = layout;
  const frame = useMemo(() => ({ maxWidth: frameWidth, paddingHorizontal: margin, paddingTop: pageTop }), [frameWidth, margin, pageTop]);
  // The iPhone has no room above its tabs for the storage warning of the other layouts: it goes over the bar.
  const storageNotice = nativeTabs && storageError ? { text: ready ? 'Quedan cambios por guardar.' : 'No se pudo abrir tu biblioteca.',
    action: 'Reintentar', onAction: onRetryStorage } : null;
  const notice = feedback || storageNotice || (!showPlayer && playbackNotice);
  const bottomInset = dock.bottomInset;
  const selectionBar = picking && showsChosen ? selectionActions() : null;
  const trackSaved = Boolean(track && savedIndex.find(track));
  const song = { saved: trackSaved, editable, onSave: actions.toggleSaved };
  const desk = { volume: ownVolume, panel: panelPage, onTurnQueue: () => turnPlayer('queue'), onTurnLyrics: () => turnPlayer('lyrics'), onOptions: nav.showTrackOptions };
  // On a phone held upright the field of Buscar takes the place of the tabs, on its first screen.
  const fieldBelow = searchesBelow(layout);
  const searching = fieldBelow && tab === 'search' && !dockPage;
  const fieldRow = useMemo(() => {
    return { query, kind, onQuery: setQuery, onSubmit: value => { rememberQuery(value); Keyboard.dismiss(); },
      back: tabs.find(item => item.id === cameFrom), onBack: () => selectTab(cameFrom) };
  }, [cameFrom, kind, query, rememberQuery, selectTab]);
  useEffect(() => {
    if (!searching) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      selectTab(cameFrom);
      return true;
    });
    return () => back.remove();
  }, [cameFrom, searching, selectTab]);
  const bottomDock = dock.visible || searching ? <FolioTheme.Provider value={dockTheme}>
    <BottomDock audio={shownAudio} song={song} dock={dock} layout={layout} tab={tab} onSelectTab={nav.selectDockTab} fold={fold} notice={notice} bar={selectionBar}
      search={fieldRow} searching={searching} keyboardOpen={keyboardOpen} onOpenPlayer={presentPlayer} onOpenQueue={openQueue} frame={miniFrame} cover={miniCover}
      desk={desk} onHeight={setDockHeight} firstAppearance={!dockHeight} />
  </FolioTheme.Provider> : null;
  // With the keyboard open the list of Buscar still ends over the dock, which goes up with it.
  const searchInset = Math.max(dockHeight, hasAccessory && !keyboardOpen ? 132 : 66);

  // What only the app can do of what is asked for in the window of a computer (DeskTools).
  const deskDoes = {
    uncover, goTo, turn: turnPlayer, disc: openDisc, room: openRoom, code: openCode, addFiles, queueSong, save: saveSong, saveQueue, tell: setFeedback, refresh: () => { refreshHome(); },
    offer: source => { if (!offerPlaylist(source)) importLinkedPlaylist(source); },
    playVideo: id => {
      setFeedback('Buscando la canción…');
      youtubeMusicProvider.getTrack('youtube:' + id).then(song => {
        if (song) play(song, [song]);
        setFeedback(song ? '' : 'Ese vídeo no se puede escuchar aquí.');
      }).catch(() => setFeedback('No se pudo abrir ese enlace. Comprueba tu conexión.'));
    },
    createCalled: title => { createPlaylist(title); },
    private: () => {
      const on = !isPrivateSession(library);
      setLibrary(previous => setPrivateSession(previous, on ? 6 : 0));
      setFeedback(on ? 'Sesión privada durante 6 horas: lo que escuches no deja rastro.' : 'Fuera de la sesión privada.');
    },
    choose,
    // The one that is taken brings the chosen ones with it, if it is one of them.
    carry: entry => (picking?.tracks.has(entry.id) ? inOrder(picking) : [entry]),
    wheel: entry => swipeTrack(deskStore.get().middle, entry),
    dropSongs: (aim, entries) => {
      const list = library.lists.find(item => item.id === (aim.list ?? aim.to.slice('playlist:'.length)));
      if (aim.to === 'queue') {
        if (entries.length === 1) queueSong(entries[0], false);
        else enqueueAll(entries);
      } else if (!editable) return;
      else if (aim.to === 'new') { showDialog('create', { tracks: entries }); return; }
      else if (aim.to === 'saved') {
        const fresh = entries.filter(entry => !savedIndex.find(entry));
        if (!fresh.length) setFeedback('Ya estaban en favoritos.');
        else {
          actions.saveTracks(fresh, true);
          tellUndo(`${countOf(fresh)} en favoritos.`, () => actions.saveTracks(fresh, false));
        }
      } else if (!list) return;
      else if (aim.list) {
        const ids = movedIds(list.ids, entries.map(entry => entry.id), aim.before);
        if (ids.every((id, index) => id === list.ids[index])) return;
        actions.setPlaylistSongs(list.id, ids);
        tellUndo('Orden cambiado.', () => actions.setPlaylistSongs(list.id, list.ids));
      } else {
        const fresh = newTracks(entries, list.ids.map(id => tracksById.get(id)).filter(Boolean));
        if (!fresh.length) setFeedback(`Ya ${entries.length === 1 ? 'estaba' : 'estaban'} en «${list.title}».`);
        else {
          actions.addTracks(list.id, fresh);
          tellUndo(`${countOf(fresh)} en «${list.title}».`, () => actions.removeTracks(list.id, fresh));
        }
      }
      stopPicking();
    },
    addMusicFiles: (assets, listId) => {
      const list = library.lists.find(item => item.id === listId);
      setFeedback(assets.length === 1 ? 'Añadiendo el archivo…' : `Añadiendo ${assets.length} archivos…`);
      actions.addFiles(assets, list?.id).then(({ count, repeated }) => {
        const placed = count + repeated;
        if (!placed) setFeedback('');
        else if (list) setFeedback(`${placed === 1 ? '1 canción' : `${placed} canciones`} en «${list.title}».`);
        else if (!count) setFeedback(repeated === 1 ? 'Ese archivo ya lo tenías.' : 'Esos archivos ya los tenías.');
        else setFeedback({ text: count === 1 ? 'Archivo añadido a tu biblioteca.' : `${count} archivos añadidos a tu biblioteca.`,
          action: 'Ver', onAction: () => { setFeedback(''); uncover(); openLibrarySection('Archivos'); } });
      });
    },
    setCover: (listId, uri, extension) => actions.applyCover(listId, uri, extension).then(done => { if (done) setFeedback('Portada guardada.'); }).catch(() => setFeedback('No se pudo usar esa imagen.')),
    importList: importLinkedPlaylist,
    searchFor,
    forgetSearch: term => setLibrary(previous => forgetSearch(previous, term)),
    open: (what, entry) => {
      if (what === 'playlist') openPlaylist(entry.id);
      else if (what === 'folder') openFolder(entry.id);
      else if (entry.kind === 'mb-album' || entry.kind === 'mb-artist') openMusicBrainz(entry);
      else if (what === 'album') openCollection(entry);
      else openCreator(entry);
    },
  };

  function renderRoot(id, inset = bottomInset) {
    if (id === 'search') return <SearchScreen library={library} setLibrary={setLibrary} query={query} onQuery={setQuery} kind={kind} onKind={setKind}
      onRememberQuery={rememberQuery} keyboardOpen={keyboardOpen} fieldBelow={fieldBelow} deviceTracks={deviceTracks} nav={nav}
      frame={frame} bottomInset={fieldBelow ? searchInset : inset} layout={layout} />;
    if (id === 'library') return <LibraryScreen library={library} layout={layout} collection={collection} onSection={setCollection}
      savedTracks={savedTracks} pendingSaved={pendingSaved} deviceTracks={deviceTracks}
      actions={actions} nav={nav} frame={frame} bottomInset={inset} />;
    if (id === 'profile') return <ScreenScroll fades frame={frame} bottomInset={inset}>
      <ProfileScreen library={library} summary={summary} layout={layout} nav={nav} recentTracks={recentTracks} savedTracks={savedTracks}
        tracksById={tracksById} />
    </ScreenScroll>;
    return <ScreenScroll fades frame={frame} bottomInset={inset} onRefresh={refreshHome}>
      <DiscoverScreen active={tab === 'discover' && !route && !covered} library={library} layout={layout} summary={summary}
        nav={nav} resume={resumeTrack} onResume={nav.resume} recentTracks={recentTracks} savedTracks={savedTracks} tracksById={tracksById} editable={editable} />
    </ScreenScroll>;
  }

  function renderRoute(current, inset = bottomInset) {
    if (current.type === 'playlist') {
      const list = library.lists.find(item => item.id === current.id);
      if (!list) return null;
      return <PlaylistScreen list={list} tracksById={tracksById} layout={layout} actions={actions} nav={nav}
        currentId={trackId} savedIndex={savedIndex} editable={editable} frame={frame} bottomInset={inset}
        onBack={nav.goBack} onDeleted={nav.leavePage} onFeedback={setFeedback} importer={importer} />;
    }
    if (current.type === 'folder') {
      const folder = library.folders.find(item => item.id === current.id);
      if (!folder) return null;
      return <ScreenScroll frame={frame} bottomInset={inset}>
        <FolderScreen folder={folder} lists={library.lists} tracksById={tracksById} nav={nav} editable={editable} layout={layout} onBack={nav.goBack} sheet={folderSheet(folder, nav.leavePage)} />
      </ScreenScroll>;
    }
    if (current.type === 'history') return <ScreenScroll frame={frame} bottomInset={inset}>
      <HistoryScreen library={library} tracksById={tracksById} nav={nav} onBack={nav.goBack} />
    </ScreenScroll>;
    if (edgeToEdge && (current.type === 'mb-album' || current.type === 'mb-artist')) return <MusicBrainzScreen key={current.entry.id} library={library} actions={actions} entry={current.entry}
      layout={layout} nav={nav} localTracks={localTracks} frame={frame} bottomInset={inset} />;
    if (current.type?.startsWith('mb-')) return <ScreenScroll frame={frame} bottomInset={inset}>
      <MusicBrainzScreen library={library} actions={actions} entry={current.entry} layout={layout} nav={nav} localTracks={localTracks} />
    </ScreenScroll>;
    if (current.type === 'settings') return <ScreenScroll frame={frame} bottomInset={inset}>
      <SettingsScreen section={current.section} library={library} setLibrary={setLibrary} nav={nav} imports={imports}
        playbackSession={session} onClearSession={forgetListening} onEraseAll={eraseAll} trackFor={trackFor} themeEnabled={editable} cellular={cellular} sync={sync} />
    </ScreenScroll>;
    if (current.type === 'creator') return <ArtistScreen entry={current.entry} section={current.section ?? 'creator'} onSection={changeArtistSection}
      library={library} summary={summary} layout={layout} nav={nav} actions={actions} frame={frame} bottomInset={inset} />;
    if (edgeToEdge && pictureRoutes.has(current.type)) return <CollectionScreen detail={current} library={library} layout={layout} nav={nav} actions={actions}
      frame={frame} bottomInset={inset} />;
    return <ScreenScroll frame={frame} bottomInset={inset}>
      <CatalogDetailScreen detail={current} library={library} layout={layout} nav={nav} actions={actions} />
    </ScreenScroll>;
  }

  /**
   * A tab's content: its first screen, with the screen pushed on it (if any) above. The screen under the top one stays
   * mounted, so dragging back uncovers the page one comes from, as it was left, and not the first one.
   */
  function renderTab(id, active, inset = bottomInset) {
    const stack = stacks[id];
    const top = stack.at(-1);
    // The page to be read and used, as soon as the one over it sets off.
    const reached = stack.findLast(entry => entry.page !== leavingPage);
    return <>
      <ChromeContext.Provider value={active && !top ? chromeContext : null}>
        <View style={styles.grow} accessibilityElementsHidden={!!reached} importantForAccessibility={reached ? 'no-hide-descendants' : 'auto'}>
          <ErrorBoundary><Behind hidden={!active || !!top || covered}>{renderRoot(id, inset)}</Behind></ErrorBoundary>
        </View>
      </ChromeContext.Provider>
      {stack.slice(-2).map(entry => {
        const onTop = entry === top;
        return (
          <ChromeContext.Provider key={entry.page} value={active && onTop ? chromeContext : null}>
            <View pointerEvents="box-none" style={ui.route} accessibilityElementsHidden={entry !== reached} importantForAccessibility={entry === reached ? 'auto' : 'no-hide-descendants'}>
              <RouteScreen onTop={onTop} onBack={() => removePage(entry.page)} onLeaving={() => setLeavingPage(entry.page)} handle={active && onTop ? topPage : undefined}
                lift={edgeToEdge && coverRoutes.has(entry.type) ? entry.lift : undefined}><PageColours page={entry.page} onTheme={setPageTheme}><ErrorBoundary onBack={nav.goBack}><Behind hidden={!active || !onTop || covered}>{renderRoute(entry, inset)}</Behind></ErrorBoundary></PageColours></RouteScreen>
            </View>
          </ChromeContext.Provider>
        );
      })}
    </>;
  }

  // iOS presents a modal only from the screen on top: while the player is open, its sheets are presented from the player.
  const dialogs = (
    <NowPlaying.Provider value={playingFrom}><PlaylistDialog dialog={dialog} lists={library.lists} folders={library.folders} tracks={tracks} legacyIds={legacyIds} seeds={playlistSeedTracks}
      actions={actions} nav={nav} about={about} savedIndex={savedIndex} onClose={closeDialog} onShow={showDialog} onCreate={createPlaylist} onSchedule={scheduleTrack}
      onAdded={(count, repeated = 0) => {
        success();
        const added = count === 1 ? 'Canción añadida a la playlist.' : `${count} canciones añadidas a la playlist.`;
        setFeedback(!count ? 'Ya estaban en la playlist.' : repeated ? `${added.slice(0, -1)} · ${repeated === 1 ? '1 ya estaba' : `${repeated} ya estaban`}.` : added);
        stopPicking();
        closeDialog();
      }} /></NowPlaying.Provider>
  );

  if (welcome) return (
    <>
      <StatusBar barStyle={scheme === 'light' ? 'dark-content' : 'light-content'} />
      <WelcomeScreen library={library} setLibrary={setLibrary} onDone={({ name, start, tastes }) => {
        setLibrary(previous => updatePreferences(name?.trim() ? updateProfile(previous, { name }) : previous, tastes ? { welcomed: true, tastes } : { welcomed: true }));
        setWelcome(false);
        if (start === 'search') browseOnline();
        else if (start === 'files') {
          openLibrarySection('Archivos');
          actions.addMusic();
        }
      }} />
      <AlertHost />
    </>
  );

  return (
    // To the edges of the glass, also on its side: it is what each page shows that keeps clear of the camera (getLayoutMetrics).
    <View style={styles.shell} onStartShouldSetResponderCapture={watchPress}>
      <ThemeBackdrop backgroundColor={color.paper} />
      {onTable ? <DeskTable colour={deskColour} /> : null}
      <StatusBar barStyle={scheme === 'light' ? 'dark-content' : 'light-content'} />
      <NowPlaying.Provider value={covered ? playingBehind : playingFrom}><SongRows.Provider value={covered ? rowsBehind : songRows}>
      <GlassTargetContext.Provider value={glassTarget}><PageEdge.Provider value={shelfEdge(layout)}>
      <View style={[styles.workspace, layout.wide && styles.workspaceWide, onTable && { paddingTop: insets.top }]} onMagicTap={track ? togglePlayback : undefined}>
        {!layout.wide ? null : layout.desk ? <DeskSidebar tab={asked ? null : tab} onSelect={nav.selectDeskTab} library={library} tracksById={tracksById} nav={nav}
          editable={editable} route={route} width={layout.sideNavWidth} folded={sideFolded} onTheme={nav.changeTheme} onPlay={nav.playEntry} /> : <View style={[styles.sidebar, { width: layout.sideNavWidth + insets.left, paddingLeft: insets.left + spacing.md, paddingTop: insets.top + spacing.xl }]}>
          <Brand /><Navigation tab={tab} onSelect={selectTab} side />
          <View style={styles.sidebarActions}><ThemeToggle tint={color.soft} onChange={changeTheme} disabled={!editable} />
            <IconButton icon="settings" iconSize={20} label="Ajustes" tint={color.soft} onPress={() => openSettings()} /></View>
        </View>}
        {nativeTabs ? <View style={styles.mainPane}>
          <View style={styles.grow}>
            <NativeTabs tab={tab} visited={visited} onSelect={nav.selectDockTab} renderTab={id => (
              <KeyboardAvoidingView style={styles.grow} behavior="padding">
                <TabScene active departing={false} direction={0} glow={id !== 'discover' && id !== 'profile' ? track : null}>{renderTab(id, id === tab)}</TabScene>
              </KeyboardAvoidingView>
            )} />
          </View>
          {bottomDock}
        </View> : <View style={[styles.mainPane, onTable && ui.sheet]}>
          <KeyboardAvoidingView style={styles.grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {storageError ? <View style={[styles.content, frame]}>
              <Text accessibilityRole="alert" style={styles.notice}>{ready ? 'Quedan cambios por guardar en este dispositivo.'
                : 'No se pudo abrir la biblioteca de este dispositivo.'}</Text>
              <ActionButton icon="refresh-cw" onPress={onRetryStorage}>{ready ? 'Reintentar guardado' : 'Volver a abrir la biblioteca'}</ActionButton>
            </View> : null}
            <GlassTarget targetRef={glassTarget} style={[styles.grow, { backgroundColor: color.paper }]}>
              {visited.map(id => {
                const active = id === tab;
                return (
                  <TabScene key={id} active={active} departing={tabTransition?.from === id} direction={tabTransition?.direction ?? 0}
                    glow={id !== 'discover' && id !== 'profile' ? track : null}>
                    {renderTab(id, active)}
                  </TabScene>
                );
              })}
            </GlassTarget>
          </KeyboardAvoidingView>
          {dock.bar ? null : bottomDock}
        </View>}
        {layout.panelWidth ? <DeskPanel audio={shownAudio} radio={radio} saved={trackSaved} editable={editable} onSave={actions.toggleSaved} page={panelPage} width={layout.panelWidth}
          foot={spacing.sm} onPage={page => setPreference({ deskPanel: page })} onClose={() => setPreference({ deskPanel: 'off' })} onOpenPlayer={presentPlayer}
          onOpenCreator={() => nav.openCreator({ id: track.creatorId, name: track.artist, handle: track.creatorHandle, verified: track.creatorVerified, providerId: track.providerId })}
          onOptions={nav.showTrackOptions} onSaveQueue={playerDoes.onSaveQueue} onNotice={setFeedback} /> : null}
        {/* On a computer the mini player floats over the page, between the library and what sounds. */}
        {dock.bar ? bottomDock : null}
      </View>
      </PageEdge.Provider></GlassTargetContext.Provider>
      </SongRows.Provider></NowPlaying.Provider>
      {/* Keeps the clock and battery legible over content that scrolls beneath the status bar, and ends before content at rest.
          A page in the colours of its picture draws its own. */}
      {ownColours || onTable ? null : <StatusFade edge={scrollEdge} height={insets.top + spacing.lg} top={insets.top} target={glassTarget} />}
      {layout.desk ? <FolioTheme.Provider value={edgeTheme}><DeskStrip height={insets.top} side={layout.sideNavWidth} wide={onTable} folded={sideFolded} canBack={trail.canBack} canForward={trail.canForward} hasTrack={Boolean(track)}
        asked={asked} onClear={() => nav.selectDeskTab('search')} onStep={trail.step} onFold={() => deskStore.set({ folded: !sideFolded })} onDisc={openDisc} onRoom={openRoom} /></FolioTheme.Provider> : null}
      {discover ? <DiscoverFeed songs={discover.songs} known={discover.known} hidden={discover.hidden} savedIndex={savedIndex} editable={editable} busy={Boolean(dialog) || showPlayer} notice={feedback}
        main={{ playing: playingNow, trackId, hush: () => { audio.beginPreview().catch(() => {}); }, resume: togglePlayback }}
        sound={{ volume: movesSystemVolume ? 1 : level, quality: effectiveQuality, even: library.preferences.normalizeVolume !== false, lean: savingData }}
        onSave={actions.toggleSaved} onAdd={entry => showDialog('add', { track: entry, direct: true })} onOpenCreator={nav.openCreator}
        onListen={(entry, seconds, open) => { play(entry, [entry], seconds); if (open) showPlayerPage('player'); }}
        onLeaving={() => setDiscover(previous => previous && { ...previous, leaving: true })} onClosed={() => setDiscover(null)} /> : null}
      {night ? <NightstandMode audio={audio} auto={night.auto} covered={nightCover} onCovered={cover => setPreference({ nightCover: cover })} onClosed={closeNight} /> : null}
      <PlayerModal onSaveQueue={playerDoes.onSaveQueue} visible={showPlayer} page={playerPage} audio={shownAudio} radio={radio} saved={trackSaved} editable={editable}
        onOptions={playerDoes.onOptions} crossfade={library.preferences.crossfade ?? 0} normalizeVolume={library.preferences.normalizeVolume !== false}
        onPreference={setPreference} volume={windows && playerPage === 'drive' ? ownVolume : volume} driveSources={driveSources} onSave={actions.toggleSaved} onOpenCreator={nav.openCreator} onPage={showPlayerPage} origin={origin}
        locateDock={locateDock} closing={closing} onLeaving={leavePlayer} onBack={playerDoes.onBack} onClosed={closePlayer} notice={feedback} onNotice={setFeedback} overlay={showPlayer ? <>{dialogs}<MenuHost /></> : null} />
      {showPlayer ? null : <FolioTheme.Provider value={dockTheme}>{dialogs}
        <GlassTargetContext.Provider value={glassTarget}><MenuHost dock={dockHeight} /></GlassTargetContext.Provider></FolioTheme.Provider>}
      {layout.desk ? <DeskTools audio={shownAudio} sound={sound} picked={picked} library={library} tracksById={tracksById} nav={nav} saved={trackSaved} editable={editable} does={deskDoes} /> : null}
      <FolioTheme.Provider value={dockTheme}><AlertHost /></FolioTheme.Provider>
    </View>
  );
}

const ui = StyleSheet.create({
  route: { ...StyleSheet.absoluteFill },
  sheet: { marginEnd: deskMargin, marginBottom: deskMargin, borderRadius: corner.lg - 2, overflow: 'hidden' },
  statusFade: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3 },
  statusBand: { position: 'absolute', top: 0, left: 0, right: 0 },
  statusBandAndroid: { opacity: .4, overflow: 'hidden' },
});
