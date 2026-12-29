import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { showAlert } from '../components/AppAlert.js';
import Feather from '@expo/vector-icons/Feather';
import Animated from 'react-native-reanimated';
import { AliveCover } from '../components/AliveCover.js';
import { AmbientLight } from '../components/AmbientLight.js';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, BackButton, EmptyState, GlassButton, IconButton, RoundAction } from '../components/Controls.js';
import { DraggableList } from '../components/DraggableList.js';
import { glide } from '../components/glide.js';
import { CoverHeading, CoverPage, PictureTheme, TopActions, useEdgeToEdge } from '../components/ImmersivePage.js';
import { PendingReference } from '../components/MusicRows.js';
import { PageAction, PageActions, SmartShuffle } from '../components/PageActions.js';
import { PageScrollView } from '../components/pageScroll.js';
import { PlaylistTitle } from '../components/PlaylistTitle.js';
import { SlidingList } from '../components/SlidingList.js';
import { ImportProgress } from '../library/ImportProgress.js';
import { repeatedPositions } from '../library/playlistDuplicates.js';
import { PlaylistSuggestions } from '../library/PlaylistSuggestions.js';
import { PlaylistCover, playlistArt, playlistTone } from '../library/PlaylistCover.js';
import { withoutWords } from '../library/playlistPictures.js';
import { heroSize } from './heroSize.js';
import { shareMessage, totalDuration } from '../library/playlistText.js';
import { placeInList, playlistView, sortTitle } from '../library/playlistView.js';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { usePrepareFirst } from '../playback/usePrepareFirst.js';
import { useFolioTheme } from '../theme/appearance.js';
import { ChromeContext, useChromeScroll } from '../app/chrome.js';
import { SongColumns } from '../desk/index.js';
import { isTable } from '../theme/layout.js';
import { keyRadius, songRow, spacing } from '../theme/tokens.js';

const trackKey = track => track.id;
const trackLabel = track => track.title ?? '';

/** From this many songs on, a playlist can be searched and sorted. */
const searchable = 6;

/** The search field of a playlist, and the order of its songs. On a computer, where there is a field over the page already, it only comes when it is asked for (`asks`). */
function ListTools({ query, onQuery, onFocused, sort, onSort, asks }) {
  const [open, setOpen] = useState(false);
  const field = !asks || open || Boolean(query);
  const words = asks ? 'Filtrar la playlist' : 'Buscar en la playlist';
  const { color, styles, scheme } = useFolioTheme();
  const input = useRef(null);
  // Android closes its keyboard without leaving the field.
  useEffect(() => {
    const closed = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => closed.remove();
  }, []);
  return (
    <View style={ui.tools}>
      {field ? <Animated.View style={[styles.search, styles.grow, ui.search, glide]}>
        <Feather accessible={false} name="search" size={18} color={color.soft} />
        <TextInput ref={input} autoFocus={asks} accessibilityLabel={words} value={query} onChangeText={onQuery} onFocus={() => onFocused(true)} onBlur={() => { onFocused(false); setOpen(false); }} placeholder={words} autoCorrect={false}
          placeholderTextColor={color.faint} selectionColor={color.accent} keyboardAppearance={scheme === 'light' ? 'light' : 'dark'} returnKeyType="search"
          style={[styles.input, ui.input]} />
        {query ? <IconButton icon="x" iconSize={18} size={36} label="Borrar la búsqueda" tint={color.soft} onPress={() => { onQuery(''); if (asks) { setOpen(true); input.current?.focus(); } }} /> : null}
      </Animated.View> : <>
        <View style={styles.grow} />
        <RoundAction icon="search" label={words} onPress={() => setOpen(true)} />
      </>}
      <RoundAction icon="sliders" label={`Ordenar: ${sortTitle(sort)}`} selected={sort !== 'added'} onPress={onSort} />
    </View>
  );
}

/** A playlist of the listener's: edge to edge in the colours of its cover on phones and computers, with a plain header elsewhere. */
export function PlaylistScreen(props) {
  const immersive = useEdgeToEdge(props.layout);
  return (
    <PictureTheme enabled={immersive} {...playlistTone(props.list, props.tracksById)}>
      <PlaylistPage {...props} immersive={immersive} />
    </PictureTheme>
  );
}

function PlaylistPage({ list, tracksById, layout, actions, nav, editable, frame, bottomInset, onBack, onDeleted, onFeedback, importer, immersive }) {
  const { styles, color } = useFolioTheme();
  const scrollProps = useChromeScroll();
  const [reordering, setReordering] = useState(false);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  // Where there is a keyboard of its own the cover does not have to make room for it.
  const searching = !layout.onTable && !reordering && (focused || Boolean(query));
  const onScreen = Boolean(use(ChromeContext));
  // The way back leaves the search first.
  useEffect(() => {
    if (!query || !onScreen) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setQuery(''); return true; });
    return () => subscription.remove();
  }, [onScreen, query]);
  const ordered = useMemo(() => uniqueRecordings(list.ids.map(id => tracksById.get(id)).filter(entry => entry?.title)), [list.ids, tracksById]);
  const pending = useMemo(() => list.ids.filter(id => !tracksById.get(id)?.title), [list.ids, tracksById]);
  const sort = reordering ? 'added' : list.sort ?? 'added';
  const tracks = useMemo(() => playlistView(ordered, { query: reordering ? '' : query, sort }), [ordered, query, reordering, sort]);
  usePrepareFirst(nav, tracks[0]);
  const duration = totalDuration(ordered);
  const beside = layout.desk && layout.wide;
  const coverSize = heroSize(layout, 240);
  // Its name is written over the foot of the picture: one with words of its own would say it twice.
  const pictured = immersive ? withoutWords(list) : list;
  const art = playlistArt(pictured, tracksById);
  const count = list.ids.length;
  const meta = [`${count} ${count === 1 ? 'canción' : 'canciones'}`, duration].filter(Boolean).join(' · ');
  // The same song twice is shown once: the menu offers to take the copies out.
  const repeats = useMemo(() => repeatedPositions(list.ids, id => tracksById.get(id) ?? { id }).length, [list.ids, tracksById]);

  const confirmDelete = useCallback(() => {
    showAlert('¿Eliminar la playlist?', `«${list.title}» se eliminará de este dispositivo.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => { actions.deletePlaylist(list.id); onDeleted(); } },
    ]);
  }, [actions, list.id, list.title, onDeleted]);

  const move = useCallback((id, index) => actions.reorderPlaylist(list.id, id, placeInList(list.ids, tracks, id, index)), [actions, list.id, list.ids, tracks]);

  // What its sheet of options can do here and nowhere else, besides what it does from any cover (useEntryMenus.js).
  const sheet = {
    onShare: () => nav.shareText(shareMessage(list.title, ordered, list.description), list.title),
    onEnqueue: () => nav.enqueueAll(tracks),
    onPick: () => nav.startPicking(null, tracks),
    onDuplicate: () => {
      const copy = actions.duplicatePlaylist(list.id);
      if (copy) onFeedback('Playlist duplicada.');
    },
    repeats,
    onMoved: folder => onFeedback(folder ? `«${list.title}» está ahora en «${folder.title}».` : `«${list.title}» ya no está en ninguna carpeta.`),
    onRemoveRepeats: repeats ? () => {
      const before = list.ids;
      actions.removeRepeats(list.id);
      onFeedback({ text: repeats === 1 ? 'Quitada 1 canción repetida.' : `Quitadas ${repeats} canciones repetidas.`, action: 'Deshacer',
        onAction: () => { actions.setPlaylistSongs(list.id, before); onFeedback(''); } });
    } : null,
    onReorder: () => setReordering(true),
    onDelete: confirmDelete,
    onCover: () => actions.chooseCover(list.id).catch(() => onFeedback('No se pudo usar esa imagen.')),
    onRemoveCover: list.cover ? () => actions.removeCover(list.id) : null,
    onCoverDesigned: () => onFeedback('Portada guardada.'),
  };
  const openMenu = () => nav.showEntryMenu(list, { page: true, songs: tracks, sheet, more: [
    { icon: 'create-outline', label: 'Editar nombre, letra y descripción', disabled: !editable, onPress: () => nav.showDialog('details', { playlistId: list.id }) },
    { icon: 'color-palette-outline', label: 'Diseñar portada', disabled: !editable, onPress: () => nav.showDialog('cover', { playlistId: list.id, ...sheet }) },
    { icon: 'checkmark-done-outline', label: 'Seleccionar canciones', disabled: !tracks.length, onPress: () => nav.startPicking(null, tracks) },
  ] });
  const options = <GlassButton icon="more-horizontal" label="Más opciones de la playlist" onPress={openMenu} />;
  const buttons = (
    <PageActions of="la playlist" tracks={tracks} nav={nav} plain={layout.wide ? 'start' : immersive ? undefined : 'center'}>
      <SmartShuffle tracks={tracks} nav={nav} />
      <PageAction icon="add" label="Añadir canciones" disabled={!editable} onPress={() => nav.showDialog('edit', { playlistId: list.id })} />
    </PageActions>
  );

  const reorderBar = reordering ? (
    <View style={[styles.sectionRow, ui.reorderBar]}>
      <Text style={[styles.muted, styles.grow]}>Arrastra el asa para cambiar el orden.</Text>
      <ActionButton strong icon="check" onPress={() => setReordering(false)}>Hecho</ActionButton>
    </View>
  ) : null;
  const importing = importer?.job?.listId === list.id
    ? <ImportProgress importer={importer} onMissing={() => nav.showDialog('missing', { songs: importer.job.missing })} /> : null;
  const onSort = next => actions.updatePlaylist(list.id, { sort: next });
  const tools = !reordering && ordered.length >= searchable ? <ListTools query={query} onQuery={setQuery} onFocused={setFocused} sort={sort} asks={layout.onTable}
    onSort={() => nav.showDialog('sort', { sort, onSort })} /> : null;
  const columns = !reordering && tracks.length > 1 && isTable(layout) ? <SongColumns sort={sort} natural="added" onSort={onSort} /> : null;
  // In its own order, its songs are moved by dragging them with the mouse (src/desk/songDrag.js).
  const sortable = layout.desk && editable && sort === 'added' && !query ? { dataSet: { reorder: list.id } } : null;
  const header = (
    <>
      {beside ? <AmbientLight track={art.track ?? art.tracks?.[0]} layout={layout} /> : null}
      <View style={ui.bar}><BackButton onPress={onBack} label="Biblioteca" />{options}</View>
      <View style={[ui.hero, layout.wide && ui.heroWide]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cambiar la portada" accessibilityHint="Elige una imagen de tu dispositivo"
          disabled={!editable} onPress={() => actions.chooseCover(list.id).catch(() => onFeedback('No se pudo usar esa imagen.'))}
          style={({ pressed }) => [pressed && styles.pressed]}>
          <AliveCover {...art} size={coverSize}><PlaylistCover list={list} tracksById={tracksById} size={coverSize} /></AliveCover>
        </Pressable>
        <View style={[ui.heroCopy, layout.wide && ui.heroCopyWide]}>
          <Text style={styles.overline}>Playlist</Text>
          <PlaylistTitle list={list} tracks={ordered} centered={!layout.wide} width={Math.min(560, layout.contentWidth * (layout.wide ? .6 : 1))} picture={playlistTone(list, tracksById)}
            plain={[styles.title, !layout.wide && ui.centered]} lines={4} />
          {list.description ? <Text style={[styles.intro, ui.description, !layout.wide && ui.centered]}>{list.description}</Text> : null}
          <Text style={[styles.muted, !layout.wide && ui.centered]}>{meta}</Text>
          {beside ? <View style={ui.actionsBeside}>{buttons}</View> : null}
        </View>
      </View>
      {beside ? <View style={ui.after} /> : <View style={ui.actions}>{buttons}</View>}
      {importing}
      {tools}
      {reorderBar}
      {columns}
    </>
  );
  const sorter = reordering ? (
    <DraggableList data={tracks} keyExtractor={trackKey} labelFor={trackLabel} rowHeight={songRow.height} onMove={move}
      renderRow={entry => (
        <View style={styles.trackRow}>
          <View style={styles.trackTap}>
            <Artwork track={entry} size={44} />
            <View style={styles.grow}>
              <Text style={styles.trackTitle} numberOfLines={1}>{entry.title}</Text>
              <Text style={styles.muted} numberOfLines={1}>{entry.artist}</Text>
            </View>
          </View>
          <IconButton icon="minus-circle" iconSize={19} tint={color.danger} label={`Quitar ${entry.title} de la playlist`}
            onPress={() => actions.changeMembership(list.id, entry, false)} />
        </View>
      )} />
  ) : null;
  const empty = query && ordered.length ? <Text style={styles.intro}>Ninguna canción de esta playlist coincide con «{query.trim()}».</Text>
    : importing ? <Text style={styles.intro}>Las canciones aparecerán aquí según se encuentren. Puedes seguir usando la app.</Text> : !pending.length ? (
    <EmptyState icon="music" title="Playlist vacía" text="Añade canciones aquí o desde el menú de cualquier canción.">
      <ActionButton icon="plus" strong disabled={!editable} onPress={() => nav.showDialog('edit', { playlistId: list.id })}>Añadir canciones</ActionButton>
    </EmptyState>
  ) : null;
  const suggestions = !query && !reordering && ordered.length
    ? <PlaylistSuggestions list={list} tracks={ordered} nav={nav} actions={actions} editable={editable} /> : null;
  const footer = (pending.length && !query) || suggestions ? <>
    {query ? null : pending.map(id => <PendingReference key={id} id={id} kind="Canción" onRemove={() => actions.changeMembership(list.id, { id }, false)} />)}
    {suggestions}
  </> : null;
  const renderItem = ({ item }) => nav.renderTracks([item], tracks);

  if (immersive) {
    return (
      <View {...sortable} style={styles.grow}>
      <CoverPage layout={layout} alive={art} onBack={query ? () => setQuery('') : onBack} backLabel={query ? 'Dejar de buscar' : 'Biblioteca'} compact={searching} frame={frame} bottomInset={bottomInset}
        title={list.title}
        cover={size => <PlaylistCover list={pictured} tracksById={tracksById} size={size} radius={0} />}
        heading={<CoverHeading title={list.title} playlist={{ list, tracks: ordered }} meta={['Playlist', meta].join(' · ')}>
          {list.description && layout.onTable ? <Text style={[styles.intro, ui.description]} numberOfLines={3}>{list.description}</Text> : null}{buttons}</CoverHeading>}
        actions={<TopActions>{options}</TopActions>}
        list={reordering ? undefined : { data: tracks, view: query, keyExtractor: trackKey, renderItem, empty, footer }}>
        {list.description && !searching && !layout.onTable ? <Text style={styles.intro}>{list.description}</Text> : null}
        {searching ? null : importing}
        {tools}
        {reorderBar}
        {columns}
        {sorter}
      </CoverPage>
      </View>
    );
  }

  if (reordering) {
    return (
      <PageScrollView {...scrollProps} style={styles.grow}
        contentContainerStyle={[styles.content, frame, { paddingBottom: 32 + bottomInset }]}>
        {header}
        {sorter}
      </PageScrollView>
    );
  }

  return (
    <View {...sortable} style={[styles.grow, ui.column, { maxWidth: frame.maxWidth }]}>
      <SlidingList {...scrollProps} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" data={tracks} view={query} keyExtractor={trackKey}
        renderItem={renderItem}
        contentContainerStyle={{ paddingHorizontal: frame.paddingHorizontal, paddingTop: frame.paddingTop, paddingBottom: 32 + bottomInset }}
        scrollIndicatorInsets={{ bottom: bottomInset }} ListHeaderComponent={header}
        ListEmptyComponent={empty} footer={footer} />
    </View>
  );
}

const ui = StyleSheet.create({
  column: { width: '100%', alignSelf: 'center' },
  hero: { alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  heroWide: { flexDirection: 'row', alignItems: 'flex-end' },
  heroCopy: { alignItems: 'center', gap: spacing.xs, maxWidth: 560 },
  heroCopyWide: { alignItems: 'flex-start', flex: 1 },
  description: { marginVertical: 0 },
  centered: { textAlign: 'center' },
  actions: { marginTop: spacing.lg, marginBottom: spacing.lg },
  actionsBeside: { marginTop: spacing.md, alignSelf: 'stretch' },
  after: { height: spacing.lg },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  tools: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  search: { minHeight: 44, borderRadius: keyRadius(44) },
  input: { minHeight: 42, fontSize: 16, paddingVertical: 0 },
  reorderBar: { marginBottom: spacing.sm, gap: spacing.md },
});
