import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useKeyboardOpen } from '../app/useKeyboardOpen.js';
import { Artwork, ArtworkCollage, artworkTone } from '../components/Artwork.js';
import { ActionButton, Chip, IconButton, ListGroup, MenuAction, SegmentedControl } from '../components/Controls.js';
import { RecordingCredits } from '../components/MusicDetails.js';
import { PlaylistTitle } from '../components/PlaylistTitle.js';
import { SwipeHandle } from '../components/motion.js';
import Animated, { FadeIn, Keyframe } from 'react-native-reanimated';
import { usePictureTheme } from '../theme/pictureTone.js';
import { appLetters, faceOfCover } from '../theme/playlistLetters.js';
import { artworkRadius, curves, durations } from '../theme/tokens.js';
import { sameRecording } from '../playback/recordingIdentity.js';
import { SongCard } from '../playback/SongCard.js';
import { GlassSurface, GlassTargetContext, InsideGlassContext, useFolioTheme, useNativeGlass, useOnGlass } from '../theme/appearance.js';
import { modalOrientations } from '../theme/layout.js';
import { useLayout } from '../theme/useLayout.js';

import { parsePlaylistLink } from '../services/playlistImport.js';
import { fitsInQr, parsePlaylistShare, playlistLink } from './playlistLink.js';
import { playlistSorts } from './playlistView.js';
import { qrImage } from './qrImage.js';
import { buildPlaylistSeed, seedLimits, seedOrders, seedSources, songCount } from './playlistSeed.js';
import { folderOf } from './playlistFolders.js';
import { albumOf, hasAlbumPage } from '../catalog/collectionSongs.js';
import { PlaylistCover, playlistTone } from './PlaylistCover.js';
import { SongPicker, SongPickerHead } from './SongPicker.js';
import { coverFonts } from './coverDesign.js';
import { CoverDesigner } from './CoverDesigner.js';
import { FacePicker, Section } from './FacePicker.js';
import { pickCoverImage } from './musicFiles.js';

// As wide as a sheet gets (styles.sheet).
const sheetWidth = 720;
// The letters of the name of a playlist: those that come in a file and, before them, the ones that go with it and the ones of the app.
const drawnFaces = coverFonts.filter(font => font.group !== 'plain');
const ownLetters = [{ id: null, label: 'Automática' }, { id: appLetters, label: 'La de Ondarco' }];

const titles = {
  actions: 'Opciones', add: 'Añadir a una playlist', create: 'Nueva playlist', details: 'Editar playlist',
  rename: 'Editar playlist', edit: 'Añadir canciones', info: 'Grabación', playlist: 'Playlist', import: 'Importar playlist',
  share: 'Compartir playlist', sort: 'Ordenar por', missing: 'No se encontraron', card: 'Compartir como imagen', cover: 'Diseñar portada',
  move: 'Mover a una carpeta', folder: 'Carpeta', 'folder-create': 'Nueva carpeta', 'folder-add': 'Playlists de la carpeta',
  'folder-rename': 'Cambiar nombre',
};

function Field({ label, value, onChange, onSubmit, multiline = false, maxLength, autoFocus = false, placeholder }) {
  const { color, styles, scheme } = useFolioTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={ui.field}>
      <Text style={styles.overline}>{label}</Text>
      <View style={[styles.search, focused && styles.searchFocused, multiline && ui.multiline]}>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={maxLength} onSubmitEditing={onSubmit}
          multiline={multiline} autoFocus={autoFocus} placeholder={placeholder ?? (multiline ? 'Opcional' : 'Escribe un nombre')}
          autoCapitalize={placeholder ? 'none' : 'sentences'} autoCorrect={!placeholder}
          placeholderTextColor={color.faint} selectionColor={color.accent} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          keyboardAppearance={scheme === 'light' ? 'light' : 'dark'} returnKeyType={multiline ? 'default' : 'done'}
          style={[styles.input, multiline && ui.multilineInput]} />
      </View>
    </View>
  );
}

/** "Importar playlist": a link of YouTube, Spotify or Ondarco, a QR code or a file with a list of songs becomes one of your playlists. */
function Importer({ nav, onClose }) {
  const { styles } = useFolioTheme();
  const [link, setLink] = useState('');
  const valid = Boolean(parsePlaylistLink(link) ?? parsePlaylistShare(link));
  const submit = () => {
    if (!valid) return;
    nav.importPlaylist(link);
    onClose();
  };
  return (
    <>
      <Text style={styles.intro}>Pega el enlace de una playlist o un álbum, también de Spotify, o el que te han compartido desde Ondarco.</Text>
      <Field label="Enlace" value={link} onChange={setLink} onSubmit={submit} autoFocus placeholder="https://open.spotify.com/playlist/…" />
      {link.trim() && !valid ? <Text style={styles.notice}>Ese enlace no es de una playlist o un álbum compatible.</Text> : null}
      <View style={styles.spaceAbove}>
        <ActionButton icon="download" strong disabled={!valid} onPress={submit}>Importar</ActionButton>
      </View>
      <View style={styles.spaceAbove}>
        <MenuAction icon="maximize" title="Escanear un código QR" detail={Platform.OS === 'web' ? 'Con la cámara, o desde una imagen' : 'El que enseña otro móvil con Ondarco'} onPress={() => { onClose(); nav.scanPlaylist(); }} />
        <MenuAction icon="file-text" title="Importar un archivo" detail="Para listas de más de 100 canciones de Spotify: el CSV que crea exportify.net"
          onPress={() => { onClose(); nav.importSongFile(); }} />
      </View>
    </>
  );
}

/** "Compartir playlist": its QR code for the phone beside this one, or its link for any other. */
function SharePlaylist({ list, tracksById, nav, onText, onClose }) {
  const { styles } = useFolioTheme();
  const tracks = useMemo(() => list.ids.map(id => tracksById.get(id)).filter(Boolean), [list.ids, tracksById]);
  const link = useMemo(() => playlistLink(list.title, tracks), [list.title, tracks]);
  const code = useMemo(() => (link && fitsInQr(link.url) ? qrImage(link.url) : null), [link]);
  const left = list.ids.length - (link?.count ?? 0);
  const send = () => {
    onClose();
    nav.shareText(`Escucha «${list.title}» en Ondarco (${songCount(link.count)}):\n${link.url}\n\nSi no se abre al tocarlo, cópialo y pégalo en Biblioteca › Importar playlist.`, list.title);
  };
  return (
    <View style={styles.stacked}>
      {code ? <View style={ui.qr}>
        <Image accessibilityLabel={`Código QR de ${list.title}`} source={{ uri: code }} contentFit="contain" style={ui.qrImage} />
      </View> : null}
      <Text style={[styles.muted, ui.summary]}>
        {code ? (Platform.OS === 'web' ? 'En el móvil' : 'En el otro móvil') + ': Biblioteca › Importar playlist › Escanear un código QR.'
          : link ? 'Esta playlist es demasiado larga para un código QR: envía su enlace.' : 'Esta playlist aún no tiene canciones que se puedan compartir.'}
        {link && left > 0 ? ` ${left === 1 ? 'Una canción no se puede' : `${left} canciones no se pueden`} compartir.` : ''}
      </Text>
      <MenuAction icon="link" title="Enviar el enlace" detail="Se abre en otro móvil con Ondarco" disabled={!link} trailing={null} onPress={send} />
      <MenuAction icon="align-left" title="Enviar la lista como texto" detail="Para quien no tiene la app" trailing={null} onPress={() => { onClose(); onText(); }} />
    </View>
  );
}

/** One of the three actions in a row at the top of a song's options. */
function QuickAction({ icon, label, onPress, disabled = false }) {
  const { color, styles } = useFolioTheme();
  const onGlass = useOnGlass();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [ui.quickAction, { backgroundColor: onGlass ? color.listFill : color.wash }, pressed && styles.pressed, disabled && styles.disabled]}>
      <Feather accessible={false} name={icon} size={22} color={color.ink} />
      <Text style={[ui.quickLabel, { color: color.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.85}>{label}</Text>
    </Pressable>
  );
}

/** A row of a grouped list of options: an icon, what it does, and a chevron when it opens another page. */
function OptionRow({ icon, title, detail, onPress, disabled = false, destructive = false, active = false, chevron = false }) {
  const { color, styles } = useFolioTheme();
  const tint = destructive ? color.danger : active ? color.accent : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} accessibilityState={{ disabled, selected: active }}
      disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.menuRow, ui.option, pressed && { backgroundColor: color.listFill }, disabled && styles.disabled]}>
      <Feather accessible={false} name={icon} size={19} color={tint} />
      <View style={styles.grow}>
        <Text style={[styles.trackTitle, { color: destructive ? color.danger : color.ink }]}>{title}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      </View>
      {chevron ? <Feather accessible={false} name="chevron-right" size={18} color={color.faint} /> : null}
    </Pressable>
  );
}

function Choice({ title, detail, checked, onPress, disabled = false, role = 'radio' }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={title} accessibilityHint={detail} accessibilityState={{ checked, disabled }}
      disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.menuAction, pressed && styles.pressed, disabled && styles.disabled]}>
      <View style={styles.grow}>
        <Text style={styles.trackTitle}>{title}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      </View>
      <Feather accessible={false} name={checked ? 'check-circle' : 'circle'} size={22} color={checked ? color.accent : color.faint} />
    </Pressable>
  );
}

/** A playlist to add songs to, by its cover: already holding them, it is checked and cannot be chosen. */
function PlaylistChoice({ playlist, tracksById, detail, already, onPress }) {
  const { color, styles } = useFolioTheme();
  const count = playlist.ids.length;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={playlist.title} accessibilityHint={detail} accessibilityState={{ disabled: already }}
      disabled={already} onPress={onPress} style={({ pressed }) => [styles.menuAction, ui.choiceRow, pressed && styles.pressed, already && ui.already]}>
      <PlaylistCover list={playlist} tracksById={tracksById} size={48} />
      <View style={styles.grow}>
        <Text style={styles.trackTitle} numberOfLines={1}>{playlist.title}</Text>
        <Text style={[styles.muted, detail && already && { color: color.accent }]} numberOfLines={1}>
          {detail ?? `${count} ${count === 1 ? 'canción' : 'canciones'}`}
        </Text>
      </View>
      {already ? <Feather accessible={false} name="check-circle" size={22} color={color.accent} /> : <Feather accessible={false} name="plus" size={22} color={color.soft} />}
    </Pressable>
  );
}

/** A name for a folder, new (`onSave` creates it) or one to change. */
function FolderName({ initial = '', action, onSave, onClose }) {
  const { styles } = useFolioTheme();
  const [title, setTitle] = useState(initial);
  const committed = useRef(false);
  const commit = () => {
    if (committed.current || !title.trim()) return;
    committed.current = true;
    onSave(title);
    onClose();
  };
  return (
    <View style={styles.stacked}>
      <Field label="Nombre" value={title} onChange={setTitle} onSubmit={commit} maxLength={60} autoFocus placeholder="Gimnasio, Viajes, Estudio…" />
      <ActionButton strong icon="check" disabled={!title.trim()} onPress={commit}>{action}</ActionButton>
    </View>
  );
}

function Editor({ dialog, list, tracksById, onUpdate, onClose }) {
  const { styles } = useFolioTheme();
  const [title, setTitle] = useState(list?.title ?? '');
  const [description, setDescription] = useState(list?.description ?? '');
  const [letters, setLetters] = useState(list?.letters ?? null);
  const tracks = useMemo(() => (list?.ids ?? []).map(id => tracksById.get(id)).filter(track => track?.title), [list?.ids, tracksById]);
  const committed = useRef(false);

  function commit() {
    if (committed.current || !title.trim()) return;
    committed.current = true;
    onUpdate(list.id, { title, description, letters });
    onClose();
  }
  if (!list) return null;
  const shown = { id: list.id, title: title.trim() || list.title, letters };

  return (
    <View style={styles.stacked}>
      <Field label="Nombre" value={title} onChange={setTitle} onSubmit={commit} maxLength={60} />
      <Field label="Descripción" value={description} onChange={setDescription} multiline maxLength={300} />
      <Section title="Letra del nombre" value={(ownLetters.find(item => item.id === letters) ?? drawnFaces.find(face => face.id === letters))?.label}>
        <View style={ui.lettersShown}><PlaylistTitle list={shown} tracks={tracks} centered width={300} picture={playlistTone(list, tracksById)} plain={[styles.title, ui.lettersPlain]} lines={2} /></View>
        <FacePicker faces={drawnFaces} before={ownLetters} chosen={letters} onChoose={setLetters} />
      </Section>
      <ActionButton strong icon="check" disabled={!title.trim()} onPress={commit}>Guardar cambios</ActionButton>
    </View>
  );
}

/**
 * "Nueva playlist": a name and a description, a cover, and the songs it starts with, from any mix of the listener's
 * favourites, history, mixes, queue and files, with how many and in what order. The cover is the one it will have:
 * made of its songs, designed here (`designing` shows the designer in place of the form, which keeps what was
 * written) or an image of the device.
 */
function CreatePlaylist({ dialog, pools, designing, onDesigning, onCreate, onImport }) {
  const { color, styles } = useFolioTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sources, setSources] = useState([]);
  const [limit, setLimit] = useState('50');
  const [order, setOrder] = useState('original');
  // { uri, extension } of an image, with its `design` and itself without words (`bare`) when it was made here; null for the one made of its songs.
  const [cover, setCover] = useState(null);
  const [coverError, setCoverError] = useState('');
  const choosing = useRef(false);
  // The keyboard opens with the sheet, not again on the way back from the designer.
  const [visited, setVisited] = useState(false);
  const [pickSongs, setPickSongs] = useState(false);
  const committed = useRef(false);
  const seed = buildPlaylistSeed(pools, { sources, limit, order: order === 'shuffle' ? 'original' : order });
  const given = dialog.tracks ?? [];
  const preview = [dialog.track, ...given, ...seed].filter(Boolean);
  const total = new Set(preview.map(track => track.id)).size;
  const toggleSource = id => setSources(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);

  function commit() {
    if (committed.current || !title.trim()) return;
    committed.current = true;
    // Shuffled once, on creation: the preview does not reshuffle at every change.
    const tracks = order === 'shuffle' ? buildPlaylistSeed(pools, { sources, limit, order }) : seed;
    onCreate(title, dialog.track, { description, tracks: [...given, ...tracks], cover, pickSongs });
  }

  const openDesigner = () => {
    Keyboard.dismiss();
    setCoverError('');
    setVisited(true);
    onDesigning(true);
  };
  const chooseImage = () => {
    if (choosing.current) return;
    choosing.current = true;
    Keyboard.dismiss();
    setCoverError('');
    pickCoverImage().then(image => { if (image) setCover(image); })
      .catch(() => setCoverError('No se pudo usar esa imagen. Prueba con una JPG, PNG, WebP o HEIC.'))
      .finally(() => { choosing.current = false; });
  };

  if (designing) return (
    <CoverDesigner list={{ id: 'new-playlist', title: title.trim(), ids: preview.map(track => track.id) }}
      tracksById={new Map(preview.map(track => [track.id, track]))} initial={cover?.design}
      onSave={(uri, design, bare) => {
        setCover({ uri, design, bare });
        // Words written on the cover first name the playlist too.
        if (!title.trim()) setTitle(design.title.trim());
        onDesigning(false);
      }} />
  );

  return (
    <View style={styles.stacked}>
      <View style={ui.cover}>
        <Pressable accessibilityRole="button" accessibilityLabel="Diseñar la portada" accessibilityHint="Colores, texto, icono o tus carátulas"
          onPress={openDesigner} style={({ pressed }) => pressed && styles.pressed}>
          {cover ? <Image accessible={false} source={{ uri: cover.uri }} contentFit="cover" style={ui.coverImage} />
            : preview.length ? <ArtworkCollage tracks={preview} size={148} />
              : <Artwork track={{ id: 'new-playlist:' + title.trim(), title }} size={148} />}
        </Pressable>
        {/* Without icons the three fit in one row on any phone. */}
        <View style={[ui.chips, ui.coverChoices]}>
          <Chip label="Automática" selected={!cover} onPress={() => { setCover(null); setCoverError(''); }}
            accessibilityHint="Con las carátulas de sus canciones" />
          <Chip label="Diseñar" selected={Boolean(cover?.design)} onPress={openDesigner} accessibilityHint="Colores, texto, icono o tus carátulas" />
          <Chip label="Imagen" selected={Boolean(cover && !cover.design)} onPress={chooseImage} accessibilityHint="Una imagen de tu dispositivo" />
        </View>
        {coverError ? <Text accessibilityRole="alert" style={[styles.muted, ui.summary, { color: color.danger }]}>{coverError}</Text> : null}
      </View>
      <Field label="Nombre" value={title} onChange={setTitle} onSubmit={commit} maxLength={60} autoFocus={!visited} />
      <Field label="Descripción" value={description} onChange={setDescription} multiline maxLength={300} />

      <View style={ui.group}>
        <Text style={styles.overline}>{given.length ? 'Además de las elegidas, añadir' : dialog.track ? 'Además de esta canción, añadir' : 'Empezar con canciones de'}</Text>
        <View style={ui.chips}>
          {seedSources.map(source => {
            const count = new Set((pools?.[source.id] ?? []).map(track => track?.id)).size;
            return (
              <Chip key={source.id} icon={source.icon} label={count ? `${source.title} · ${count}` : source.title}
                selected={sources.includes(source.id)} disabled={!count} onPress={() => toggleSource(source.id)}
                accessibilityHint={count ? songCount(count) : 'Nada por ahora'} />
            );
          })}
        </View>
        <Text style={styles.muted}>Puedes combinar varias: cada canción entra una sola vez.</Text>
      </View>

      {sources.length ? <>
        <View style={ui.group}>
          <Text style={styles.overline}>Cuántas</Text>
          <SegmentedControl items={seedLimits} value={limit} onChange={setLimit} label="Cuántas canciones" />
        </View>
        <View style={ui.group}>
          <Text style={styles.overline}>Orden</Text>
          <SegmentedControl items={seedOrders} value={order} onChange={setOrder} label="Orden de las canciones" />
        </View>
      </> : null}

      <Choice role="checkbox" title="Elegir canciones una a una" detail="Al crearla se abre la lista de tus canciones"
        checked={pickSongs} onPress={() => setPickSongs(value => !value)} />

      <Text accessibilityLiveRegion="polite" style={[styles.muted, ui.summary]}>
        {!title.trim() ? 'Escribe un nombre para crearla.' : total ? `Empezará con ${songCount(total)}.` : 'Empezará vacía: podrás añadir canciones cuando quieras.'}
      </Text>
      <ActionButton strong icon="plus" style={ui.commit} disabled={!title.trim()} onPress={commit}>Crear playlist</ActionButton>
      {dialog.track || given.length ? null : (
        <MenuAction icon="download" title="Importar desde un enlace" detail="Una playlist o un álbum, también de Spotify" onPress={onImport} />
      )}
    </View>
  );
}

/** Lists and pickers open tall; menus and forms fit their content. */
function isCompact(kind) {
  return ['actions', 'details', 'rename', 'playlist', 'import', 'share', 'sort', 'move', 'folder', 'folder-create', 'folder-rename'].includes(kind);
}

// The song's cover comes forward as its options open, as a peek does: from a little smaller, settling at its size.
const peeks = new Keyframe({
  0: { opacity: 0, transform: [{ scale: .82 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: curves.easeOut },
}).duration(durations.emphasis + 40);

/** The cover at the head of a song's options, over a soft shadow in its own colour. */
function PeekArtwork({ track }) {
  const { reduceMotion } = useFolioTheme();
  const { theme } = usePictureTheme({ enabled: true, ...artworkTone(track) });
  return (
    <Animated.View entering={reduceMotion ? FadeIn.duration(durations.fast) : peeks}
      style={[ui.peek, { shadowColor: theme.color.accent }]}>
      <Artwork track={track} size={64} />
    </Animated.View>
  );
}

function DialogBody({ dialog, lists, folders = [], tracks, legacyIds, seeds, actions, nav, about, savedIndex, onClose, onShow, onCreate, onSchedule, onAdded,
  designing, onDesigning, native = false }) {
  const { styles, color } = useFolioTheme();
  const layout = useLayout();
  const { width } = useWindowDimensions();
  const glass = useNativeGlass();
  const { kind, track, tracks: chosen, playlistId } = dialog;
  const list = lists.find(item => item.id === playlistId);
  const folder = folders.find(item => item.id === dialog.folderId);
  const listFolder = list ? folderOf(folders, list.id) : null;
  const contains = (playlist, entry) => playlist.ids.some(id => sameRecording(actions.tracksById.get(id) ?? { id }, entry));
  // The designer takes the place of the form of a new playlist, and starts at the top as the form does on return.
  const designingNew = kind === 'create' && designing;
  const scroll = useRef(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [designingNew]);
  const compact = isCompact(kind);
  const height = compact ? undefined : '86%';
  // Over the keyboard there is no system bar to keep clear of, and Android may count the keyboard itself as one.
  const keyboardOpen = useKeyboardOpen();
  const edges = keyboardOpen && Platform.OS === 'android' ? ['left', 'right'] : ['bottom', 'left', 'right'];
  const folderPage = kind === 'folder-add' || kind === 'folder-rename';
  // Opened straight from the menu of a song, the list of playlists has nothing to go back to.
  const back = designingNew || (chosen ? kind === 'create' : track ? ['create', 'info', 'card'].includes(kind) || (kind === 'add' && !dialog.direct) : (kind === 'folder-create' && Boolean(list)) || folderPage
    || (kind === 'cover' && Boolean(list)));
  // The playlist's menu, with what it was opened with, from a page opened from it.
  const { kind: _shown, ...menu } = dialog;
  const onBack = () => {
    if (designingNew) onDesigning(false);
    else if (kind === 'cover') onShow('playlist', menu);
    else if (kind === 'folder-create') onShow('move', { playlistId, onMoved: dialog.onMoved });
    else if (folderPage) onShow('folder', { folderId: dialog.folderId, onDelete: dialog.onDelete });
    else onShow(kind === 'create' ? 'add' : 'actions', menu);
  };
  const saved = track && savedIndex ? !!savedIndex.find(track) : false;
  const imported = about.isImported(track);
  const heard = about.inHistory(track);
  const hidden = about.isHidden(track);
  const canHide = about.canHide(track);
  const link = track?.audiusUrl ?? track?.creditUrl ?? track?.youtubeUrl;
  const run = action => () => { onClose(); action?.(); };

  const picking = kind === 'edit' && list;
  // The options of a song are headed by the song itself, as in Apple Music, not by a title.
  const masthead = picking ? <SongPickerHead key={list.id} list={list} tracksById={actions.tracksById} onClose={onClose}
    style={[{ paddingHorizontal: layout.gutter }, native && ui.nativeMasthead]} /> : kind === 'actions' && track ? (
    <View style={[ui.songHead, { paddingHorizontal: layout.gutter }, native && ui.nativeMasthead]}>
      <PeekArtwork track={track} />
      <View style={styles.grow}>
        <Text accessibilityRole="header" style={styles.trackTitle} numberOfLines={2}>{track.title}</Text>
        <Text style={styles.muted} numberOfLines={1}>{track.artist}</Text>
      </View>
      <IconButton icon="x" label="Cerrar" tint={color.soft} style={[ui.close, { backgroundColor: color.listFill }]} size={32} iconSize={17} onPress={onClose} />
    </View>
  ) : (
    <View style={[styles.masthead, { paddingHorizontal: layout.gutter - 4 }, native && ui.nativeMasthead]}>
      {back ? <IconButton icon="chevron-left" label="Volver" onPress={onBack} /> : <View style={styles.iconButton} />}
      <Text accessibilityRole="header" style={[styles.screenTitle, styles.grow]}>{titles[designingNew ? 'cover' : kind]}</Text>
      <IconButton icon="x" label="Cerrar" tint={color.soft} onPress={onClose} />
    </View>
  );
  const body = (
      <SafeAreaView edges={edges} style={height ? styles.grow : ui.shrink}>
        {/* iOS sheets bring their own grabber and swipe to dismiss; the custom sheet draws them. */}
        {native ? masthead : <SwipeHandle direction="down" onSwipe={onClose}>
          <View style={styles.sheetHandle} />
          {masthead}
        </SwipeHandle>}
        {/* Compact sheets grow with their content and scroll once they reach the maximum height. */}
        {picking ? <SongPicker key={list.id} list={list} actions={actions} seeds={seeds} nav={nav}
          tracks={tracks.filter(entry => list.ids.includes(entry.id) || !legacyIds.has(entry.id))} /> : <ScrollView key={kind} ref={scroll} style={height ? styles.grow : ui.shrink} contentContainerStyle={[styles.content, styles.dialogContent, {
          paddingHorizontal: layout.gutter, paddingBottom: 20,
        }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {track && kind === 'add' ? (
            <View style={styles.optionTrack}>
              <Artwork track={track} size={56} />
              <View style={styles.grow}>
                <Text style={styles.trackTitle} numberOfLines={2}>{track.title}</Text>
                <Text style={styles.muted} numberOfLines={1}>{track.artist}</Text>
              </View>
            </View>
          ) : null}
          {kind === 'actions' && track ? <View style={ui.options}>
            <View style={ui.quick}>
              <QuickAction icon="corner-down-right" label="A continuación" onPress={() => onSchedule('play-next', track)} />
              <QuickAction icon="list" label="A la cola" onPress={() => onSchedule('enqueue', track)} />
              <QuickAction icon="plus-circle" label="A una playlist" disabled={!actions.editable} onPress={() => onShow('add', menu)} />
            </View>
            <ListGroup>
              <OptionRow key="save" icon="heart" title={saved ? 'Quitar de favoritos' : 'Añadir a favoritos'} active={saved} disabled={!actions.editable}
                onPress={run(() => actions.toggleSaved(track))} />
              {track.kind !== 'station' && !imported ? <OptionRow key="radio" icon="radio" title="Ir a la radio de la canción"
                onPress={run(() => nav.playRadio(track))} /> : null}
              {hasAlbumPage(track) ? <OptionRow key="album" icon="disc" title="Ir al álbum" chevron onPress={run(() => nav.openCollection(albumOf(track)))} /> : null}
              {track.creatorId ? <OptionRow key="artist" icon="user" title="Ir al artista" chevron onPress={run(() => nav.openCreator({
                id: track.creatorId, name: track.artist, handle: track.creatorHandle, verified: track.creatorVerified, providerId: track.providerId,
              }))} /> : null}
            </ListGroup>
            <ListGroup>
              {link ? <OptionRow key="share" icon="share" title="Compartir"
                onPress={run(() => nav.shareText(`${track.title} — ${track.artist ?? ''}\n${link}`, track.title))} /> : null}
              {track.kind !== 'station' && track.title ? <OptionRow key="card" icon="image" title="Compartir como imagen"
                chevron onPress={() => onShow('card', menu)} /> : null}
              <OptionRow key="info" icon="info" title={track.kind === 'station' ? 'Información de la emisora' : 'Información de la grabación'} chevron
                onPress={() => onShow('info', menu)} />
              {dialog.onDrive ? <OptionRow key="drive" icon={Platform.OS === 'web' ? 'tv' : 'navigation'} title={Platform.OS === 'web' ? 'Modo sala' : 'Modo coche'} chevron onPress={run(dialog.onDrive)} /> : null}
              {dialog.canPick ? <OptionRow key="pick" icon="check-square" title="Seleccionar varias" onPress={run(() => nav.startPicking(track))} /> : null}
            </ListGroup>
            {heard || canHide || imported ? <ListGroup>
              {heard ? <OptionRow key="history" icon="clock" title="Quitar del historial" onPress={run(() => nav.removeFromHistory(track))} /> : null}
              {canHide ? <OptionRow key="hide" icon={hidden ? 'eye' : 'eye-off'}
                title={hidden ? 'Volver a recomendar' : 'No recomendar esta canción'}
                detail={hidden ? undefined : 'No aparecerá en tus mezclas ni en Para ti'} onPress={run(() => nav.toggleHidden(track))} /> : null}
              {imported ? <OptionRow key="delete" icon="trash-2" title="Eliminar del dispositivo" detail="Borra el archivo importado"
                destructive disabled={!actions.editable} onPress={run(() => nav.deleteImported(track))} /> : null}
            </ListGroup> : null}
          </View> : null}
          {kind === 'playlist' && list ? <>
            <MenuAction icon="edit-2" title="Editar nombre, letra y descripción" disabled={!actions.editable} onPress={() => onShow('details', { playlistId })} />
            {parsePlaylistLink(list.source) ? <MenuAction icon="refresh-cw" title="Actualizar" detail="Añade las canciones nuevas de la playlist original"
              disabled={!actions.editable} trailing={null} onPress={run(() => nav.importPlaylist(list.source))} /> : null}
            <MenuAction icon="pen-tool" title="Diseñar portada" detail="Colores, texto, icono o tus carátulas"
              disabled={!actions.editable} onPress={() => onShow('cover', menu)} />
            <MenuAction icon="image" title={list.cover ? 'Cambiar portada' : 'Elegir portada'} detail="Una imagen de tu dispositivo"
              disabled={!actions.editable} trailing={null} onPress={run(dialog.onCover)} />
            {dialog.onRemoveCover ? <MenuAction icon="grid" title="Usar portada generada" detail="Con las carátulas de las canciones" trailing={null}
              onPress={run(dialog.onRemoveCover)} /> : null}
            {/* What needs the songs in sight is only offered on the playlist's own page. */}
            {dialog.onPick ? <MenuAction icon="check-square" title="Seleccionar canciones" disabled={!list.ids.length} trailing={null} onPress={run(dialog.onPick)} /> : null}
            {dialog.onReorder ? <MenuAction icon="move" title="Cambiar el orden a mano" disabled={!actions.editable || list.ids.length < 2} trailing={null}
              onPress={run(dialog.onReorder)} /> : null}
            <MenuAction icon="list" title="Añadir todo a la cola" disabled={!list.ids.length} trailing={null} onPress={run(dialog.onEnqueue)} />
            <MenuAction icon="folder" title="Mover a una carpeta" detail={listFolder ? `Ahora en «${listFolder.title}»` : undefined}
              disabled={!actions.editable} onPress={() => onShow('move', { playlistId, onMoved: dialog.onMoved })} />
            {dialog.onRemoveRepeats ? <MenuAction icon="scissors" title="Quitar canciones repetidas"
              detail={dialog.repeats === 1 ? 'Hay 1 canción repetida' : `Hay ${dialog.repeats} canciones repetidas`} disabled={!actions.editable} trailing={null}
              onPress={run(dialog.onRemoveRepeats)} /> : null}
            <MenuAction icon="copy" title="Duplicar" disabled={!actions.editable} trailing={null} onPress={run(dialog.onDuplicate)} />
            <MenuAction icon="share" title="Compartir" detail="Con un código QR o un enlace" disabled={!list.ids.length} onPress={() => onShow('share', { playlistId, onText: dialog.onShare })} />
            <MenuAction icon="trash-2" title="Eliminar playlist" destructive disabled={!actions.editable} trailing={null} onPress={run(dialog.onDelete)} />
          </> : null}
          {kind === 'info' && track ? <RecordingCredits track={track} /> : null}
          {kind === 'card' && track ? <SongCard track={track} link={link} nav={nav} /> : null}
          {kind === 'move' && list ? <>
            <MenuAction icon="folder-plus" title="Nueva carpeta" onPress={() => onShow('folder-create', { playlistId, onMoved: dialog.onMoved })} />
            {folders.map(item => (
              <MenuAction key={item.id} icon={item.id === listFolder?.id ? 'check' : 'folder'} title={item.title} trailing={null}
                detail={`${item.ids.length} ${item.ids.length === 1 ? 'playlist' : 'playlists'}`} disabled={item.id === listFolder?.id}
                onPress={run(() => { actions.moveToFolder(list.id, item.id); dialog.onMoved?.(item); })} />
            ))}
            {listFolder ? <MenuAction icon="corner-up-left" title="Sacar de la carpeta" detail={`Vuelve a la lista de playlists`} trailing={null}
              onPress={run(() => { actions.moveToFolder(list.id, null); dialog.onMoved?.(null); })} /> : null}
          </> : null}
          {kind === 'folder-create' ? <FolderName action="Crear carpeta" onClose={onClose}
            onSave={title => {
              const id = actions.createFolder(title, list ? [list.id] : []);
              if (id) (dialog.onCreated ?? dialog.onMoved)?.({ id, title });
            }} /> : null}
          {kind === 'folder-rename' && folder ? <FolderName initial={folder.title} action="Guardar" onClose={onClose}
            onSave={title => actions.renameFolder(folder.id, title)} /> : null}
          {kind === 'folder' && folder ? <>
            <MenuAction icon="plus" title="Añadir playlists" detail="Elige las que van en esta carpeta" disabled={!actions.editable}
              onPress={() => onShow('folder-add', { folderId: folder.id, onDelete: dialog.onDelete })} />
            <MenuAction icon="edit-2" title="Cambiar nombre" disabled={!actions.editable}
              onPress={() => onShow('folder-rename', { folderId: folder.id, onDelete: dialog.onDelete })} />
            <MenuAction icon="trash-2" title="Eliminar carpeta" detail="Sus playlists se quedan en tu biblioteca" destructive disabled={!actions.editable}
              trailing={null} onPress={run(dialog.onDelete)} />
          </> : null}
          {kind === 'folder-add' && folder ? lists.map(playlist => {
            const inside = folder.ids.includes(playlist.id);
            const elsewhere = inside ? null : folderOf(folders, playlist.id);
            return (
              <Choice key={playlist.id} role="checkbox" title={playlist.title} checked={inside} disabled={!actions.editable}
                detail={elsewhere ? `Ahora en «${elsewhere.title}»` : `${playlist.ids.length} ${playlist.ids.length === 1 ? 'canción' : 'canciones'}`}
                onPress={() => actions.moveToFolder(playlist.id, inside ? null : folder.id)} />
            );
          }) : null}
          {kind === 'folder-add' && folder && !lists.length ? <Text style={styles.intro}>Aún no tienes playlists.</Text> : null}
          {kind === 'import' ? <Importer nav={nav} onClose={onClose} /> : null}
          {kind === 'share' && list ? <SharePlaylist list={list} tracksById={actions.tracksById} nav={nav} onText={dialog.onText} onClose={onClose} /> : null}
          {kind === 'sort' ? playlistSorts.map(sort => (
            <MenuAction key={sort.id} icon={sort.icon} title={sort.title} trailing={sort.id === dialog.sort ? 'check' : null} onPress={run(() => dialog.onSort(sort.id))} />
          )) : null}
          {kind === 'missing' ? dialog.songs.map((song, index) => <Text key={index} selectable style={[styles.trackTitle, ui.missing]}>{song}</Text>) : null}
          {kind === 'add' && chosen ? (
            <View style={styles.optionTrack}>
              <ArtworkCollage tracks={chosen} size={56} />
              <View style={styles.grow}>
                <Text style={styles.trackTitle} numberOfLines={1}>{songCount(chosen.length)}</Text>
                <Text style={styles.muted} numberOfLines={2}>{chosen.slice(0, 3).map(entry => entry.title).join(', ')}{chosen.length > 3 ? '…' : ''}</Text>
              </View>
            </View>
          ) : null}
          {kind === 'add' && (track || chosen) ? <>
            <Pressable accessibilityRole="button" accessibilityLabel="Nueva playlist" onPress={() => onShow('create', menu)}
              style={({ pressed }) => [styles.menuAction, ui.choiceRow, pressed && styles.pressed]}>
              <View style={[ui.newCover, { backgroundColor: color.wash }]}><Feather accessible={false} name="plus" size={22} color={color.accent} /></View>
              <Text style={[styles.trackTitle, styles.grow]}>Nueva playlist</Text>
            </Pressable>
            {lists.map(playlist => {
              // A song already in the playlist is not added twice: it is said before, and counted after.
              const repeated = chosen ? chosen.filter(entry => contains(playlist, entry)).length : 0;
              const already = track ? contains(playlist, track) : chosen ? repeated === chosen.length : false;
              const detail = already ? (chosen && chosen.length > 1 ? 'Ya están todas en esta playlist' : 'Ya está en esta playlist')
                : repeated ? `${repeated === 1 ? '1 ya está' : `${repeated} ya están`} en esta playlist` : undefined;
              return (
                <PlaylistChoice key={playlist.id} playlist={playlist} tracksById={actions.tracksById} detail={detail} already={already} onPress={() => {
                  if (chosen) actions.addTracks(playlist.id, chosen);
                  else actions.changeMembership(playlist.id, track, true);
                  onAdded(chosen ? chosen.length - repeated : 1, repeated);
                }} />
              );
            })}
          </> : null}
          {kind === 'create' ? <CreatePlaylist dialog={dialog} pools={seeds} designing={designingNew} onDesigning={onDesigning} onCreate={onCreate} onImport={() => onShow('import')} /> : null}
          {kind === 'details' || kind === 'rename' ? <Editor key={kind + (playlistId ?? '')} dialog={dialog} list={list} tracksById={actions.tracksById}
            onUpdate={actions.updatePlaylist} onClose={onClose} /> : null}
          {kind === 'cover' && list ? <CoverDesigner key={list.id} list={list} tracksById={actions.tracksById} disabled={!actions.editable}
            onSave={async (uri, design, bare) => {
              if (!await actions.applyCover(list.id, uri, undefined, bare)) throw new Error('not saved');
              // Its name goes in the letters of its cover.
              actions.updatePlaylist(list.id, { letters: faceOfCover(design) });
              dialog.onCoverDesigned?.();
              onClose();
            }} /> : null}
        </ScrollView>}
      </SafeAreaView>
  );
  // A native sheet is a page of the system's own: nothing in it is glass.
  if (native) return <InsideGlassContext.Provider value="sheet">{body}</InsideGlassContext.Provider>;
  // On iOS 26 the sheet is clean Liquid Glass, with the page showing through it and through its groups; a material that
  // cannot blur what is behind as well gets the dense tint of a dialog.
  return (
    <GlassSurface radius={34} prominent={!glass} appear style={[styles.sheet, width > sheetWidth && ui.centered, { height, maxHeight: '90%', minHeight: layout.shortLandscape ? 170 : 240 }]}>
      {body}
    </GlassSurface>
  );
}

/**
 * iOS lists and forms that need room: the system page sheet, with its own presentation, swipe to dismiss and
 * the card behind it pulled back. It presents over whatever is on screen, the player included. Short menus stay
 * in the floating glass sheet below, which is the native glass material on iOS 26.
 */
function NativeSheetDialog({ dialog, onClose, ...props }) {
  const { styles, color } = useFolioTheme();
  return (
    <Modal visible={!!dialog} presentationStyle="pageSheet" animationType="slide" allowSwipeDismissal
      supportedOrientations={modalOrientations} onRequestClose={onClose}>
      {dialog ? (
        <GestureHandlerRootView style={[styles.grow, { backgroundColor: color.elevated }]}>
          <SafeAreaProvider style={styles.grow}>
            <DialogBody {...props} dialog={dialog} onClose={onClose} native />
          </SafeAreaProvider>
        </GestureHandlerRootView>
      ) : null}
    </Modal>
  );
}

export function PlaylistDialog({ dialog, onClose, ...props }) {
  const { styles, reduceMotion } = useFolioTheme();
  const glass = useNativeGlass();
  const ios = Platform.OS === 'ios';
  const tall = ios && !!dialog && !isCompact(dialog.kind);
  const compact = tall ? null : dialog;
  // A new playlist's cover being designed. Android's back button returns from it to the form.
  const [designing, setDesigning] = useState(false);
  if (designing && dialog?.kind !== 'create') setDesigning(false);
  const steps = { designing, onDesigning: setDesigning };
  // iOS cannot present a sheet while another is still sliding away: a list opened from a menu waits for it.
  const [compactShown, setCompactShown] = useState(false);
  if (ios && compact && !compactShown) setCompactShown(true);
  return (
    <>
      <Modal visible={!!compact} transparent animationType={reduceMotion ? 'fade' : 'slide'} supportedOrientations={modalOrientations}
        statusBarTranslucent navigationBarTranslucent onRequestClose={designing ? () => setDesigning(false) : onClose} onDismiss={() => setCompactShown(false)}>
        {compact ? (
          <GestureHandlerRootView style={styles.grow}>
            <SafeAreaProvider>
              <KeyboardAvoidingView behavior="padding" style={[styles.sheetBackdrop, glass && ui.lightBackdrop]} accessibilityViewIsModal>
                <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" style={StyleSheet.absoluteFill} onPress={onClose} />
                {/* The sheet lives in its own window, so it cannot sample the app content behind it. */}
                <GlassTargetContext.Provider value={null}>
                  <DialogBody {...props} {...steps} dialog={compact} onClose={onClose} />
                </GlassTargetContext.Provider>
              </KeyboardAvoidingView>
            </SafeAreaProvider>
          </GestureHandlerRootView>
        ) : null}
      </Modal>
      {ios ? <NativeSheetDialog {...props} {...steps} dialog={tall && !compactShown ? dialog : null} onClose={onClose} /> : null}
    </>
  );
}

const ui = StyleSheet.create({
  // Wider than a sheet grows, the screen has it in the middle.
  centered: { alignSelf: 'center', width: sheetWidth },
  field: { gap: 6 },
  // As tall as the letters may be, so that nothing moves when others are tried.
  lettersShown: { height: 92, justifyContent: 'center', overflow: 'hidden' },
  lettersPlain: { textAlign: 'center' },
  multiline: { alignItems: 'flex-start', paddingTop: 4 },
  multilineInput: { minHeight: 88, textAlignVertical: 'top' },
  note: { marginTop: 8 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  nativeMasthead: { paddingTop: 14 },
  // Glass needs something to show through it: the page behind is dimmed only enough to set it back.
  lightBackdrop: { backgroundColor: 'rgba(0, 0, 0, .2)' },
  cover: { alignSelf: 'center', alignItems: 'center', gap: 10, paddingTop: 4 },
  coverImage: { width: 148, height: 148, borderRadius: artworkRadius(148) },
  coverChoices: { justifyContent: 'center' },
  group: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  commit: { alignSelf: 'stretch', justifyContent: 'center' },
  summary: { textAlign: 'center' },
  qr: { alignSelf: 'center', width: '100%', maxWidth: 344, backgroundColor: '#FFFFFF', borderRadius: 20, borderCurve: 'continuous', padding: 6 },
  qrImage: { width: '100%', aspectRatio: 1 },
  missing: { paddingVertical: 10 },
  choiceRow: { gap: 12, minHeight: 64 },
  already: { opacity: .72 },
  newCover: { width: 48, height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  songHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 12, paddingBottom: 6 },
  peek: { borderRadius: 10, shadowOpacity: .45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  close: { borderRadius: 16 },
  options: { gap: 12 },
  option: { minHeight: 48, paddingVertical: 6 },
  quick: { flexDirection: 'row', gap: 8 },
  quickAction: { flex: 1, minHeight: 68, borderRadius: 16, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingHorizontal: 6 },
  quickLabel: { fontSize: 13, fontWeight: '600' },
});
