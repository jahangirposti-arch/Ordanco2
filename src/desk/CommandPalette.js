import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useCatalogResults } from '../catalog/useCatalogResults.js';
import { Artwork, CreatorAvatar } from '../components/Artwork.js';
import { PlaylistCover } from '../library/PlaylistCover.js';
import { playbackRates } from '../playback/usePlayback.js';
import { uniqueRecordings } from '../playback/recordingIdentity.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, elevation } from '../theme/tokens.js';
import { albumCommand, artistCommand, bestOf, indexed, libraryCommands, nameToCreate, numberOrders, saysOrder, songCommand } from './commands.js';
import { DeskKey, inTitle, keyRadius } from './DeskKey.js';
import { musicLink } from './links.js';
import { deskOrders } from './orders.js';

const coverSize = 34;
// The catalogue is asked once one stops writing for this long.
const pause = 260;
const recentShown = 5;
/** The field over the page (DeskStrip), which this one opens over. */
export const askFieldId = 'desk-search';
export const askWords = 'Busca música o escribe una orden';

/** Where that field is, for the list to come out of it. Null in a window as narrow as a phone, which has none. */
function fieldPlace() {
  const at = document.getElementById(askFieldId)?.getBoundingClientRect();
  return at?.width ? { middle: at.x + at.width / 2, width: at.width } : null;
}
const none = [];

/** What was written, a moment after the last key. */
function useSettled(value, wait) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (value === settled) return undefined;
    const timeout = setTimeout(() => setSettled(value), wait);
    return () => clearTimeout(timeout);
  }, [settled, value, wait]);
  return settled;
}

/** The songs one has: the favourites, those of the playlists and those that were heard, each once. */
function ownSongs(library, tracksById) {
  const ids = new Set([...library.saved, ...library.lists.flatMap(list => list.ids)]);
  const known = [...ids].map(id => tracksById.get(id)).filter(entry => entry?.title);
  return uniqueRecordings([...known, ...library.history.map(entry => tracksById.get(entry.track.id) ?? entry.track).filter(entry => entry.title), ...library.imports]);
}

/** What can be done with a command, each with its key: the first one is what a click does. */
function deedsOf({ kind, run }) {
  if (run === 'searchFor') return [['Intro', 'buscar']];
  if (kind === 'song') return [['Intro', 'reproducir'], ['Mayús + Intro', 'a continuación'], ['Ctrl + Intro', 'a la cola']];
  if (kind === 'playlist' || kind === 'album' || kind === 'artist') return [['Intro', 'abrir'], ['Mayús + Intro', 'reproducir'], ['Ctrl + Intro', 'a la cola']];
  return [['Intro', kind === 'folder' ? 'abrir' : 'hacerlo']];
}

function CommandCover({ command, tracksById }) {
  const { color } = useFolioTheme();
  const { kind, entry, icon } = command;
  if (kind === 'playlist') return <PlaylistCover list={entry} tracksById={tracksById} size={coverSize} radius={5} />;
  if (kind === 'artist') return <CreatorAvatar creator={entry} size={coverSize} />;
  if (entry && kind !== 'folder') return <Artwork track={entry} size={coverSize} radius={5} />;
  return <View style={[ui.tile, { backgroundColor: alpha(color.ink, .07) }]}><Feather accessible={false} name={/** @type {any} */ (icon)} size={16} color={color.ink} /></View>;
}

const CommandRow = React.memo(function CommandRow({ command, at, chosen, tracksById, onPoint, onRun, onForget }) {
  const { color, styles } = useFolioTheme();
  const { title, detail, keys, recent } = command;
  return (
    <Pressable nativeID={`command-${at}`} accessibilityRole="menuitem" accessibilityLabel={[title, detail].filter(Boolean).join(', ')} aria-selected={chosen} tabIndex={-1}
      onHoverIn={() => onPoint(at)} onPress={event => onRun(command, event.nativeEvent)}
      style={({ pressed }) => [ui.row, chosen && { backgroundColor: alpha(color.ink, .1) }, pressed && styles.pressed]}>
      <CommandCover command={command} tracksById={tracksById} />
      <View style={styles.grow}>
        <Text numberOfLines={1} style={[ui.title, { color: color.ink }]}>{title}</Text>
        {detail ? <Text numberOfLines={1} style={[ui.detail, { color: color.soft }]}>{detail}</Text> : null}
      </View>
      {keys ? <Text style={[ui.keys, { color: color.soft, borderColor: color.lineStrong }]}>{keys}</Text> : null}
      {recent ? <DeskKey icon="x" iconSize={15} size={28} label={`Quitar «${title}» de tus búsquedas`} onPress={() => onForget(title)} /> : null}
    </Pressable>
  );
});

/**
 * All that is looked for or asked for in the window (Ctrl + K): it opens over the field that is over the page. Enter looks for what
 * was written, in a page with all there is; under it are, at once, what is in the library, the first of the catalogue, the sections
 * and the settings. It also does what it is told: «volumen 40», «temporizador 30», «crear Gimnasio», a link. The arrows
 * go over what it finds, and Enter, alone or with Ctrl or Shift, does it. `now` is how everything is (orders.js), `onOrder`
 * does one of them, and `does` is what can be done with a song or with what has songs. `first` is what is already written in it,
 * and `onForget` takes one of the last searches away.
 */
export function CommandPalette({ now, library, tracksById, duration, first = '', onOrder, onForget, does, onClose }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const { width, height } = useWindowDimensions();
  const [query, setQuery] = useState(first);
  const [chosen, setChosen] = useState(0);
  const [place] = useState(fieldPlace);
  const field = useRef(/** @type {TextInput | null} */ (null));
  const written = useRef(false);
  // The sheet it is in takes the keyboard for itself as it opens.
  useEffect(() => {
    const write = () => {
      const input = /** @type {any} */ (field.current);
      if (!input) return;
      if (document.activeElement !== input) input.focus();
      // What was looked for before is there to be written over.
      if (!written.current) input.select();
    };
    write();
    const again = [requestAnimationFrame(write), setTimeout(write, 80)];
    return () => {
      cancelAnimationFrame(/** @type {number} */ (again[0]));
      clearTimeout(again[1]);
    };
  }, []);
  // The pointer that is still where a list has just been drawn chooses nothing: it has to move.
  const pointed = useRef(false);
  const term = query.trim();
  const words = useDeferredValue(term);

  const orders = useMemo(() => deskOrders(now), [now]);
  const orderIndex = useMemo(() => indexed(orders), [orders]);
  const songs = useMemo(() => ownSongs(library, tracksById), [library, tracksById]);
  const ownIndex = useMemo(() => indexed(libraryCommands(library, songs)), [library, songs]);

  const link = useMemo(() => musicLink(words), [words]);
  const told = useMemo(() => numberOrders(words, { rates: playbackRates, duration }), [duration, words]);
  const wished = nameToCreate(words);
  const settled = useSettled(term, pause);
  // An order is not a song to look for, and neither is a link.
  const asks = settled.length > 1 && settled === term && !told.length && !wished && !/^https?:/i.test(settled);
  const foundSongs = useCatalogResults({ providerId: 'youtube', mode: 'songs', query: settled, enabled: asks });
  const foundArtists = useCatalogResults({ providerId: 'youtube', mode: 'artists', query: settled, enabled: asks });
  const foundAlbums = useCatalogResults({ providerId: 'youtube', mode: 'albums', query: settled, enabled: asks });
  const looking = term.length > 1 && !told.length && !wished && !/^https?:/i.test(term) && (settled !== term || foundSongs.request.isLoading);

  const groups = useMemo(() => {
    if (!words) return [
      { title: 'Búsquedas recientes', rows: library.searchHistory.slice(0, recentShown).map(title => ({ id: 'recent:' + title, kind: 'order', icon: 'clock', title, run: 'searchFor', values: [title], recent: true })) },
      { title: 'Órdenes', rows: orders.filter(entry => entry.usual) },
    ];
    if (link) return [{ title: 'Enlace', rows: [link.kind === 'song' ? { id: 'video', kind: 'order', icon: 'play', title: 'Reproducir esta canción', detail: words, run: 'video', values: [link.id] }
      : { id: 'link', kind: 'order', icon: 'download', title: 'Importar esta playlist', detail: words.slice(0, 160), run: 'link', values: [link.text] }] }];
    const asked = bestOf(orderIndex, words, 6);
    const own = bestOf(ownIndex, words, 7);
    const mine = new Set(own.map(({ command }) => command.id));
    const news = commands => commands.filter(command => !mine.has(command.id));
    const catalogue = asks && settled === words ? [
      ...news(foundArtists.entries.slice(0, 1).map(artistCommand)), ...news(foundSongs.entries.slice(0, 6).map(songCommand)), ...news(foundAlbums.entries.slice(0, 2).map(albumCommand)),
    ] : none;
    const wish = wished ? [{ id: 'create', kind: 'order', icon: 'plus', title: `Crear la playlist «${wished}»`, run: 'createCalled', values: [wished] }] : none;
    const does = { title: 'Órdenes', rows: [...told, ...wish, ...asked.map(({ command }) => command).filter(({ title }) => !told.some(same => same.title === title))] };
    const search = { title: 'Buscar', rows: [{ id: 'search', kind: 'order', icon: 'search', title: `Buscar «${words}»`, detail: 'Ver todos los resultados', run: 'searchFor', values: [words] }] };
    const found = [{ title: 'Tu música', rows: own.map(({ command }) => command) }, { title: 'En el catálogo', rows: catalogue }];
    return told.length || wish.length || saysOrder(words, asked[0]) ? [does, search, ...found] : [search, ...found, does];
  }, [asks, foundAlbums.entries, foundArtists.entries, foundSongs.entries, library.searchHistory, link, orderIndex, orders, ownIndex, settled, told, wished, words]);
  const shown = groups.filter(group => group.rows.length);
  const rows = shown.flatMap(group => /** @type {any[]} */ (group.rows));
  const at = Math.min(chosen, rows.length - 1);

  const reach = next => {
    pointed.current = false;
    setChosen(next);
    document.getElementById(`command-${next}`)?.scrollIntoView({ block: next === 0 ? 'end' : 'nearest' });
  };
  const run = (command, { ctrlKey = false, shiftKey = false } = {}) => {
    const { kind, entry } = command;
    onClose();
    if (kind === 'order') onOrder(command.run, command.values ?? none);
    else if (kind === 'song') (ctrlKey ? does.queue : shiftKey ? does.next : does.play)(entry);
    else if (kind !== 'folder' && ctrlKey) does.queueAll(entry);
    else if (kind !== 'folder' && shiftKey) does.playAll(entry);
    else does.open(kind, entry);
  };
  const onKeyDown = event => {
    const { key } = event;
    const many = rows.length;
    if (key === 'ArrowDown' && many) reach((at + 1) % many);
    else if (key === 'ArrowUp' && many) reach((at - 1 + many) % many);
    else if (key === 'PageDown' && many) reach(Math.min(many - 1, at + 6));
    else if (key === 'PageUp' && many) reach(Math.max(0, at - 6));
    else if (key === 'Enter' && many && !event.nativeEvent?.isComposing) run(rows[at], event);
    else return;
    event.preventDefault();
  };
  const wide = Math.min(Math.max(600, place?.width ?? 0), width - 24);
  const left = place ? Math.round(Math.max(12, Math.min(width - 12 - wide, place.middle - wide / 2))) : Math.round((width - wide) / 2);
  let count = -1;
  return (
    <Modal transparent visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" tabIndex={-1} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: alpha('#04100F', .3) }]} />
      <View pointerEvents="box-none" style={ui.place}>
        <View {...inTitle} style={[ui.card, elevation(2, color), { width: wide, marginLeft: left, maxHeight: Math.min(640, height - 24), backgroundColor: color.elevated, borderColor: color.lineStrong }]}>
          <View style={[ui.head, { borderBottomColor: color.line }]}>
            <Feather accessible={false} name="search" size={15} color={color.soft} />
            <TextInput ref={field} accessibilityLabel={askWords} value={query} onChangeText={next => { written.current = true; setQuery(next); setChosen(0); pointed.current = false; }} autoFocus maxLength={2000}
              autoCapitalize="none" autoCorrect={false} onKeyPress={onKeyDown} placeholder="Una canción, un artista, «volumen 40», «temporizador 30»…" placeholderTextColor={color.soft} style={[ui.field, { color: color.ink }]} />
            {looking ? <Text style={[ui.keys, ui.plain, { color: color.soft }]}>Buscando…</Text> : null}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={ui.scroll} contentContainerStyle={ui.list} {...{ onMouseMove: () => { pointed.current = true; } }}>
            {shown.map(group => (
              <View key={group.title}>
                {group.title === 'Buscar' ? null : <Text accessibilityRole="header" style={[ui.group, { color: color.soft }]}>{group.title}</Text>}
                {group.rows.map(command => {
                  count += 1;
                  return <CommandRow key={command.id} command={command} at={count} chosen={count === at} tracksById={tracksById} onForget={onForget} onPoint={index => { if (pointed.current) setChosen(index); }} onRun={run} />;
                })}
              </View>
            ))}
          </ScrollView>
          <View style={[ui.foot, { borderTopColor: color.line }]}>
            {rows[at] ? deedsOf(rows[at]).map(([keys, does]) => <Text key={keys} numberOfLines={1} style={[ui.deed, { color: color.soft }]}><Text style={[ui.deedKeys, { color: color.ink }]}>{keys}</Text>{`  ${does}`}</Text>) : null}
            <View style={styles.grow} />
            <Text numberOfLines={1} style={[ui.deed, { color: color.soft }]}><Text style={[ui.deedKeys, { color: color.ink }]}>Esc</Text>{'  cerrar'}</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const ui = StyleSheet.create({
  // Its field is just where the one of the window is.
  place: { ...StyleSheet.absoluteFill, alignItems: 'flex-start', paddingTop: 2 },
  card: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingHorizontal: 14, borderBottomWidth: 1 },
  field: { flex: 1, minWidth: 0, height: 38, padding: 0, fontSize: 14.5 },
  scroll: { flexShrink: 1 },
  list: { padding: 6 },
  group: { fontSize: 12, lineHeight: 16, fontWeight: '700', paddingHorizontal: 10, paddingTop: 10, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 44, paddingHorizontal: 10, borderRadius: keyRadius },
  tile: { width: coverSize, height: coverSize, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  detail: { fontSize: 12, lineHeight: 16 },
  keys: { fontSize: 11, lineHeight: 15, fontWeight: '600', borderWidth: 1, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1 },
  plain: { borderWidth: 0 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 18, height: 34, paddingHorizontal: 16, borderTopWidth: 1 },
  deed: { fontSize: 11.5, lineHeight: 16 },
  deedKeys: { fontWeight: '700' },
});
