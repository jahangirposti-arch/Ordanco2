import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { Artwork, ArtworkCollage } from '../components/Artwork.js';
import { ActionButton, Chip, IconButton, MenuAction, SegmentedControl } from '../components/Controls.js';
import { GlassDialog, useLingering } from '../components/GlassDialog.js';
import { GlassSheet, SheetHead, SheetScroll, useSheetEnd } from '../components/GlassSheet.js';
import { PlaylistTitle } from '../components/PlaylistTitle.js';
import { appLetters, faceOfCover } from '../theme/playlistLetters.js';
import { artworkRadius } from '../theme/tokens.js';
import { sameRecording } from '../playback/recordingIdentity.js';
import { useFolioTheme, useWell } from '../theme/appearance.js';
import { useLayout } from '../theme/useLayout.js';

import { parsePlaylistLink } from '../services/playlistImport.js';
import { parsePlaylistShare } from './playlistLink.js';
import { buildPlaylistSeed, seedLimits, seedOrders, seedSources, songCount } from './playlistSeed.js';
import { folderOf } from './playlistFolders.js';
import { PlaylistCover, playlistTone } from './PlaylistCover.js';
import { SongPicker, SongPickerHead } from './SongPicker.js';
import { coverFonts } from './coverDesign.js';
import { CoverDesigner } from './CoverDesigner.js';
import { FacePicker, Section } from './FacePicker.js';
import { pickCoverImage } from './musicFiles.js';

// In the window of a computer it is a dialog in the middle: a form is narrower than a list, which is no taller than this.
const pane = Platform.OS === 'web' ? { form: 480, list: 640, tallest: 780, edge: 36 } : null;
// The letters of the name of a playlist: those that come in a file and, before them, the ones that go with it and the ones of the app.
const drawnFaces = coverFonts.filter(font => font.group !== 'plain');
const ownLetters = [{ id: null, label: 'Automática' }, { id: appLetters, label: 'La de Ondarco' }];

// What the sheet is for: forms and lists to choose from. The options of a song or a playlist are not one of them, but a menu (useEntryMenus.js).
const titles = {
  add: 'Añadir a una playlist', create: 'Nueva playlist', details: 'Editar playlist', edit: 'Añadir canciones',
  import: 'Importar playlist', missing: 'No se encontraron', cover: 'Diseñar portada',
  'folder-create': 'Nueva carpeta', 'folder-add': 'Playlists de la carpeta', 'folder-rename': 'Cambiar nombre',
};

function Field({ label, value, onChange, onSubmit, multiline = false, maxLength, autoFocus = false, placeholder }) {
  const { color, styles, scheme } = useFolioTheme();
  const well = useWell();
  const [focused, setFocused] = useState(false);
  return (
    <View style={ui.field}>
      <Text style={styles.overline}>{label}</Text>
      <View style={[styles.search, well, focused && styles.searchFocused, multiline && ui.multiline]}>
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
      <Text style={styles.intro}>Pega el enlace de una playlist o un álbum, también de otra app de música.</Text>
      <Field label="Enlace" value={link} onChange={setLink} onSubmit={submit} autoFocus placeholder="https://…" />
      {link.trim() && !valid ? <Text style={styles.notice}>Ese enlace no es de una playlist o un álbum compatible.</Text> : null}
      <View style={styles.spaceAbove}>
        <ActionButton icon="download" strong disabled={!valid} onPress={submit}>Importar</ActionButton>
      </View>
      <View style={styles.spaceAbove}>
        <MenuAction icon="maximize" title="Escanear un código QR" detail={Platform.OS === 'web' ? 'Con la cámara, o desde una imagen' : 'Uno que lleve el enlace de una playlist'} onPress={() => { onClose(); nav.scanPlaylist(); }} />
        <MenuAction icon="file-text" title="Importar un archivo" detail="Una lista de canciones en CSV, M3U o TXT. La mejor forma de traer más de 100 de otra app"
          onPress={() => { onClose(); nav.importSongFile(); }} />
      </View>
    </>
  );
}

function Choice({ title, detail, checked, onPress, disabled = false, role = 'radio' }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={title} accessibilityHint={detail} accessibilityState={{ checked, disabled }}
      disabled={disabled} onPress={onPress} style={({ pressed }) => [ui.choice, pressed && styles.pressed, disabled && styles.disabled]}>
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
      disabled={already} onPress={onPress} style={({ pressed }) => [ui.choice, pressed && styles.pressed, already && ui.already]}>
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
        <MenuAction icon="download" title="Importar desde un enlace" detail="Una playlist o un álbum, también de otra app" onPress={onImport} />
      )}
    </View>
  );
}

/** Lists and pickers open tall; forms fit their content. */
function isCompact(kind) {
  return ['details', 'import', 'folder-create', 'folder-rename'].includes(kind);
}

function DialogBody({ dialog, lists, folders = [], tracks, legacyIds, seeds, actions, nav, onClose, onShow, onCreate, onAdded, designing, onDesigning }) {
  const { styles, color } = useFolioTheme();
  const layout = useLayout();
  const end = useSheetEnd();
  const { kind, track, tracks: chosen, playlistId } = dialog;
  const list = lists.find(item => item.id === playlistId);
  const folder = folders.find(item => item.id === dialog.folderId);
  const contains = (playlist, entry) => playlist.ids.some(id => sameRecording(actions.tracksById.get(id) ?? { id }, entry));
  // The designer takes the place of the form of a new playlist, and starts at the top as the form does on return.
  const designingNew = kind === 'create' && designing;
  const scroll = useRef(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [designingNew]);
  // A form is as tall as what it holds, and is scrolled once it is as tall as it gets.
  const size = isCompact(kind) ? ui.shrink : styles.grow;
  // A new playlist for the songs that were being added goes back to the list of them.
  const back = designingNew || (kind === 'create' && Boolean(track || chosen));
  const { kind: _shown, ...asked } = dialog;
  const onBack = () => (designingNew ? onDesigning(false) : onShow('add', asked));

  const picking = kind === 'edit' && list;
  const masthead = picking ? <SongPickerHead key={list.id} list={list} tracksById={actions.tracksById} onClose={onClose} style={{ paddingHorizontal: layout.gutter }} /> : (
    <View style={[styles.masthead, { paddingHorizontal: layout.gutter - 4 }]}>
      {back ? <IconButton icon="chevron-left" label="Volver" onPress={onBack} /> : <View style={styles.iconButton} />}
      <Text accessibilityRole="header" style={[styles.screenTitle, styles.grow]}>{titles[designingNew ? 'cover' : kind]}</Text>
      <IconButton icon="x" label="Cerrar" tint={color.soft} onPress={onClose} />
    </View>
  );
  return (
      <View style={size}>
        {pane ? masthead : <SheetHead>{masthead}</SheetHead>}
        {picking ? <SongPicker key={list.id} list={list} actions={actions} seeds={seeds} nav={nav}
          tracks={tracks.filter(entry => list.ids.includes(entry.id) || !legacyIds.has(entry.id))} /> : <SheetScroll key={kind} ref={scroll} style={size} contentContainerStyle={[styles.content, styles.dialogContent, {
          paddingHorizontal: layout.gutter, paddingBottom: end,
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
          {kind === 'folder-create' ? <FolderName action="Crear carpeta" onClose={onClose}
            onSave={title => {
              const id = actions.createFolder(title, list ? [list.id] : []);
              if (id) (dialog.onCreated ?? dialog.onMoved)?.({ id, title });
            }} /> : null}
          {kind === 'folder-rename' && folder ? <FolderName initial={folder.title} action="Guardar" onClose={onClose}
            onSave={title => actions.renameFolder(folder.id, title)} /> : null}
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
            <Pressable accessibilityRole="button" accessibilityLabel="Nueva playlist" onPress={() => onShow('create', asked)}
              style={({ pressed }) => [ui.choice, pressed && styles.pressed]}>
              <View style={[ui.newCover, { backgroundColor: color.accentSoft }]}><Feather accessible={false} name="plus" size={22} color={color.accent} /></View>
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
          {kind === 'details' ? <Editor key={playlistId ?? ''} dialog={dialog} list={list} tracksById={actions.tracksById}
            onUpdate={actions.updatePlaylist} onClose={onClose} /> : null}
          {kind === 'cover' && list ? <CoverDesigner key={list.id} list={list} tracksById={actions.tracksById} disabled={!actions.editable}
            onSave={async (uri, design, bare) => {
              if (!await actions.applyCover(list.id, uri, undefined, bare)) throw new Error('not saved');
              // Its name goes in the letters of its cover.
              actions.updatePlaylist(list.id, { letters: faceOfCover(design) });
              dialog.onCoverDesigned?.();
              onClose();
            }} /> : null}
        </SheetScroll>}
      </View>
  );
}

/**
 * What a list of songs is made and changed with: a sheet of glass at the foot of a phone, the same on iOS and Android, and a dialog of glass in
 * the middle of a window. `dialog` says what it is for (`kind`) and about what, and is null when there is none.
 */
export function PlaylistDialog({ dialog, onClose, ...props }) {
  const window = useWindowDimensions();
  // A new playlist's cover being designed. The way back returns from it to the form.
  const [designing, setDesigning] = useState(false);
  const { what: asked, open, id, gone } = useLingering(dialog);
  if (designing && asked?.kind !== 'create') setDesigning(false);
  if (!asked) return null;
  const compact = isCompact(asked.kind);
  const steps = { open, back: designing ? () => setDesigning(false) : undefined, onLeft: onClose, onClosed: gone };
  const body = <DialogBody {...props} dialog={asked} designing={designing} onDesigning={setDesigning} onClose={onClose} />;
  if (!pane) return <GlassSheet key={id} {...steps} tall={!compact}>{body}</GlassSheet>;
  const most = window.height - pane.edge * 2;
  return (
    <GlassDialog key={id} {...steps} style={{ width: Math.min(compact ? pane.form : pane.list, window.width - 32), height: compact ? undefined : Math.min(most, pane.tallest), maxHeight: most }}>
      {() => body}
    </GlassDialog>
  );
}

const ui = StyleSheet.create({
  field: { gap: 6 },
  // As tall as the letters may be, so that nothing moves when others are tried.
  lettersShown: { height: 92, justifyContent: 'center', overflow: 'hidden' },
  lettersPlain: { textAlign: 'center' },
  multiline: { alignItems: 'flex-start', paddingTop: 4 },
  multilineInput: { minHeight: 88, textAlignVertical: 'top' },
  note: { marginTop: 8 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  cover: { alignSelf: 'center', alignItems: 'center', gap: 10, paddingTop: 4 },
  coverImage: { width: 148, height: 148, borderRadius: artworkRadius(148) },
  coverChoices: { justifyContent: 'center' },
  group: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  commit: { alignSelf: 'stretch', justifyContent: 'center' },
  summary: { textAlign: 'center' },
  missing: { paddingVertical: 10 },
  // On the sheet itself, as the songs are on a page: a list of boxes would hide it.
  choice: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  already: { opacity: .72 },
  newCover: { width: 48, height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
