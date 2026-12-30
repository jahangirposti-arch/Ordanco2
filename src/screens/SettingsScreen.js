import React, { useEffect, useState } from 'react';
import { Linking, Platform, Share, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { showAlert } from '../components/AppAlert.js';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import appConfig from '../../app.json';
import { brandMark, brandWordmark } from '../app/brandAssets.js';
import { appName } from '../app/branding.js';
import { windows } from '../app/windows.js';
import { musicBrainzConfigured } from '../catalog/providers/musicBrainz.js';
import { clearMusicBrainzCache } from '../services/musicBrainzService.js';
import { clearDeviceCatalogCache } from '../library/deviceLibrary.js';
import { ActionButton, GlassButton, ListGroup, SectionHeader, SettingRow } from '../components/Controls.js';
import { CrossfadeRow } from '../components/CrossfadeRow.js';
import { success } from '../components/haptics.js';
import { PressableScale, useClock } from '../components/motion.js';
import { ProfileAvatar } from '../components/ProfileAvatar.js';
import { TastePicker } from '../components/TastePicker.js';
import { ThemeCards } from '../components/ThemeCards.js';
import { DeskSettings, OutputSetting } from '../desk/index.js';
import {
  clearListeningData, clearSearchHistory, exportListeningData, isPrivateSession, librarySectionIds, setPrivateSession,
  toggleHiddenTrack, updatePreferences, updateProfile,
} from '../library/listeningLibrary.js';
import { saveLibraryBackup } from '../library/libraryBackup.js';
import { useBackupRestore } from '../library/useBackupRestore.js';
import { swipeActions } from '../library/swipeActions.js';
import { useTasteStage } from '../library/useTastes.js';
import { deleteProfilePhoto, localStorageUsage, pickProfilePhoto } from '../library/musicFiles.js';
import { hasIsland } from '../playback/dynamicIsland.js';
import { movesSystemVolume } from '../playback/systemVolume.js';
import { useFolioTheme } from '../theme/appearance.js';
import { useLayout } from '../theme/useLayout.js';
import { brand, corner, fonts, spacing, touch } from '../theme/tokens.js';
import { CatalogStatus } from './CatalogStatus.js';
import { SyncPage } from './SyncPage.js';

const sectionTitles = {
  account: 'Cuenta y perfil', appearance: 'Apariencia', playback: 'Reproducción', quality: 'Calidad de audio y datos',
  library: 'Biblioteca', privacy: 'Privacidad', accessibility: 'Accesibilidad', storage: 'Almacenamiento',
  sources: 'Fuentes de música', gestures: 'Gestos', desk: 'Ratón y teclado', windows: 'Windows', about: 'Acerca de',
  sync: windows ? 'Sincronizar con el móvil' : 'Sincronizar con el PC',
  tastes: 'Artistas que te gustan',
};
const qualities = [
  { id: 'best', icon: 'activity', label: 'Máxima', detail: 'La mejor que ofrece cada fuente' },
  { id: 'light', icon: 'feather', label: 'Ligera', detail: 'Gasta casi tres veces menos datos con el catálogo' },
];
const links = {
  youtube: 'https://www.youtube.com/t/terms', googlePrivacy: 'https://policies.google.com/privacy',
  audiusTerms: 'https://audius.co/legal/api-terms', audiusPrivacy: 'https://audius.co/legal/privacy-policy',
  youtubeMusic: 'https://music.youtube.com/', musicBrainz: 'https://musicbrainz.org/doc/MusicBrainz_API', deezer: 'https://developers.deezer.com/api',
  radio: 'https://www.radio-browser.info/', lyrics: 'https://lrclib.net/', coverArt: 'https://coverartarchive.org/', ccBy: 'https://creativecommons.org/licenses/by/4.0/',
};

function sizeLabel(bytes) {
  if (bytes == null) return '…';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2).replace('.', ',')} GB`;
}

function timeLabel(timestamp) {
  return new Date(timestamp).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}

function GroupTitle({ children }) {
  const { styles } = useFolioTheme();
  return <Text accessibilityRole="header" style={[styles.kicker, ui.groupTitle]}>{children}</Text>;
}

function useStorage(imports) {
  const [bytes, setBytes] = useState(null);
  useEffect(() => {
    let active = true;
    localStorageUsage().then(value => { if (active) setBytes(value); }).catch(() => { if (active) setBytes(0); });
    return () => { active = false; };
  }, [imports.length]);
  return bytes;
}

/** The head of each page of the settings: the way back, which a computer has over the page, and its title in one row, with what else it offers at the end. */
function SettingsHeader({ title, onBack, backLabel, children }) {
  const { styles } = useFolioTheme();
  const { desk } = useLayout();
  return (
    <View style={ui.header}>
      {desk ? null : <GlassButton icon="chevron-left" iconSize={24} label={backLabel} onPress={onBack} />}
      <Text accessibilityRole="header" style={[styles.title, styles.grow]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75}>{title}</Text>
      {children}
    </View>
  );
}

/** The groups of the first page, one under the other; on a computer each one is a piece of the two columns of the page. */
function Groups({ children }) {
  return Platform.OS === 'web' ? children : <View style={ui.groups}>{children}</View>;
}

/**
 * The settings at first sight: the theme as it looks, the ones of the sound and the private session, which are changed right
 * here, and a row for each of the other pages. The listener's own page is behind their photo, in the header; where there is
 * a sidebar it is in Perfil, which is always in sight. On a computer this page and the ones it opens are a click apart, so what
 * is here is not in them again, and the quality of the audio is only in its own.
 */
function SettingsHome({ library, setLibrary, setPreference, nav, imports, themeEnabled }) {
  const { color } = useFolioTheme();
  const now = useClock(true, 60_000);
  const bytes = useStorage(imports);
  const preferences = library.preferences;
  const privateActive = isPrivateSession(library, now);
  return (
    <>
      <SectionHeader first title="Tema" />
      <ThemeCards value={preferences.theme} night={preferences.nightTheme} onChange={nav.changeTheme} onNight={nightTheme => setPreference({ nightTheme })} disabled={!themeEnabled} />
      <SectionHeader title="Sonido" />
      <Groups>
        <ListGroup plain>
          {windows ? null : <SettingRow key="best" label="Audio en máxima calidad" detail="Con Wi‑Fi" toggle={preferences.audioQuality === 'best'}
            onToggle={best => setPreference({ audioQuality: best ? 'best' : 'light' })} />}
          <SettingRow key="autoplay" label="Seguir con música parecida" detail="Cuando se acaba la cola" toggle={preferences.autoplay}
            onToggle={autoplay => setPreference({ autoplay })} />
          <CrossfadeRow key="crossfade" value={preferences.crossfade ?? 0} onChange={crossfade => setPreference({ crossfade })} />
        </ListGroup>
        <ListGroup>
          <SettingRow key="private" icon="lock" accent label="Sesión privada" toggle={privateActive}
            detail={privateActive ? `Activa hasta las ${timeLabel(preferences.privateUntil)}` : 'Escucha sin dejar rastro durante 6 horas'}
            onToggle={on => setLibrary(current => setPrivateSession(current, on ? 6 : 0))} />
        </ListGroup>
        <ListGroup plain>
          {windows ? <SettingRow key="desk" icon="mouse-pointer" accent label="Ratón y teclado" detail="Los clics y todos los atajos" onPress={() => nav.openSettings('desk')} />
            : <SettingRow key="gestures" icon="chevrons-right" accent label="Gestos" onPress={() => nav.openSettings('gestures')} />}
          {windows ? <SettingRow key="windows" icon="monitor" accent label="Windows" detail="Inicio con el equipo y segundo plano" onPress={() => nav.openSettings('windows')} /> : null}
          <SettingRow key="sync" icon={windows ? 'smartphone' : 'monitor'} accent label={sectionTitles.sync} detail="La misma música en los dos" onPress={() => nav.openSettings('sync')} />
          <SettingRow key="tastes" icon="heart" accent label={sectionTitles.tastes} detail="Con ellos se hacen Inicio y «Tu onda»" onPress={() => nav.openSettings('tastes')} />
          <SettingRow key="library" icon="layers" accent label="Biblioteca" onPress={() => nav.openSettings('library')} />
          <SettingRow key="playback" icon="play-circle" accent label="Reproducción" onPress={() => nav.openSettings('playback')} />
          <SettingRow key="quality" icon="bar-chart-2" accent label="Calidad de audio y datos" onPress={() => nav.openSettings('quality')} />
          <SettingRow key="appearance" icon="droplet" accent label="Apariencia" onPress={() => nav.openSettings('appearance')} />
          <SettingRow key="sources" icon="radio" accent label="Fuentes de música" onPress={() => nav.openSettings('sources')} />
        </ListGroup>
        <ListGroup plain>
          <SettingRow key="privacy" icon="shield" accent label="Privacidad" onPress={() => nav.openSettings('privacy')} />
          <SettingRow key="accessibility" icon="eye" accent label="Accesibilidad" onPress={() => nav.openSettings('accessibility')} />
          <SettingRow key="storage" icon="hard-drive" accent label="Almacenamiento" value={sizeLabel(bytes)} onPress={() => nav.openSettings('storage')} />
          <SettingRow key="about" icon="info" accent label="Acerca de" value={appConfig.expo.version} onPress={() => nav.openSettings('about')} />
        </ListGroup>
      </Groups>
      {/* The lockup closes the page, small and quiet. */}
      <View accessible accessibilityLabel={`${appName}. Tu música, en onda.`} style={ui.signature}>
        <Image accessible={false} source={brandMark} tintColor={color.accent} contentFit="contain" style={ui.signatureMark} />
        <Text style={[ui.signatureLine, { color: color.faint }]}>Tu música, en onda.</Text>
      </View>
    </>
  );
}

const backupDate = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' });

function backupAge(at) {
  return at ? `Última copia: ${backupDate.format(new Date(at))}` : 'Aún no has guardado ninguna';
}

function AccountPage({ library, setLibrary, sync }) {
  const { styles, color, scheme } = useFolioTheme();
  const [name, setName] = useState(library.profile.name);
  const [message, setMessage] = useState('');

  async function choosePhoto() {
    try {
      const filename = await pickProfilePhoto();
      if (!filename) return;
      const previous = library.profile.photo;
      setLibrary(current => updateProfile(current, { photo: filename }));
      if (previous) deleteProfilePhoto(previous);
      success();
    } catch {
      setMessage('No se pudo usar esa imagen.');
    }
  }

  function removePhoto() {
    const previous = library.profile.photo;
    setLibrary(current => updateProfile(current, { photo: null }));
    if (previous) deleteProfilePhoto(previous);
  }

  async function exportData() {
    try {
      await Share.share({ title: 'Mis datos de ' + appName, message: JSON.stringify(exportListeningData(library), null, 2) });
    } catch {
      setMessage('No se pudieron exportar tus datos.');
    }
  }

  async function saveBackup() {
    setMessage('');
    try {
      const saved = await saveLibraryBackup(library);
      if (saved) {
        setLibrary(current => updatePreferences(current, { lastBackupAt: Date.now() }));
        success();
        setMessage((windows ? 'Copia guardada.' : 'Copia guardada. Guárdala fuera del móvil para no perderla.')
          + (saved.left ? ` ${saved.left === 1 ? 'Una imagen no cabía' : `${saved.left} imágenes no cabían`} en la copia.` : ''));
      }
    } catch {
      setMessage('No se pudo guardar la copia.');
    }
  }

  // What is not in the copy is not something the listener has taken away: the other device keeps it.
  const restoreLibrary = change => {
    sync.startOver();
    setLibrary(change);
  };
  const restoreBackup = useBackupRestore({ library, setLibrary: restoreLibrary, onMessage: setMessage, onRestored: restored => setName(restored.profile.name) });

  return (
    <>
      <View style={ui.accountHeader}>
        <ProfileAvatar profile={library.profile} size={112} />
        <View style={styles.inlineActions}>
          <ActionButton icon="image" onPress={choosePhoto}>{library.profile.photo ? 'Cambiar foto' : 'Elegir foto'}</ActionButton>
          {library.profile.photo ? <ActionButton icon="x" onPress={removePhoto}>Quitar</ActionButton> : null}
        </View>
      </View>
      <GroupTitle>Nombre</GroupTitle>
      <View style={[styles.search, ui.nameField]}>
        <TextInput accessibilityLabel="Nombre del perfil" value={name} onChangeText={setName} maxLength={60} placeholder="Tu nombre"
          placeholderTextColor={color.faint} selectionColor={color.accent} returnKeyType="done" keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
          onEndEditing={() => setLibrary(current => updateProfile(current, { name }))} style={styles.input} />
      </View>
      <Text style={[styles.faint, ui.footer]}>Se usa en el saludo de Inicio. Ondarco no tiene cuentas: tu perfil vive en este dispositivo y en el que sincronices con él.</Text>
      <GroupTitle>Tus datos</GroupTitle>
      <ListGroup footer="Tu biblioteca en un archivo: favoritos, playlists con sus portadas, álbumes, artistas, historial, ajustes y tu foto. Restaurarla no se conecta a nada. Tu música importada no entra en la copia: guarda aparte esos archivos.">
        <SettingRow key="backup" icon="download" label="Guardar copia de la biblioteca" detail={backupAge(library.preferences.lastBackupAt)} onPress={saveBackup} />
        <SettingRow key="restore" icon="upload" label="Restaurar una copia" onPress={restoreBackup} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Tus datos de escucha en formato JSON, para leerlos o guardarlos.">
        <SettingRow key="export" icon="file-text" label="Exportar mis datos" onPress={exportData} />
      </ListGroup>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
    </>
  );
}

function AppearancePage({ library, setPreference, nav, themeEnabled }) {
  const { styles } = useFolioTheme();
  const preferences = library.preferences;
  return (
    <>
      {windows ? null : <>
        <GroupTitle>Tema</GroupTitle>
        <ThemeCards value={preferences.theme} night={preferences.nightTheme} onChange={nav.changeTheme} onNight={nightTheme => setPreference({ nightTheme })} disabled={!themeEnabled} />
        <Text style={[styles.faint, ui.footer]}>AMOLED y Plata usan negro puro, que ahorra batería en pantallas OLED. Automático sigue el modo claro u oscuro del dispositivo, y tú eliges cuál es el oscuro.</Text>
        <GroupTitle>Reproductor</GroupTitle>
      </>}
      <ListGroup footer="Tiñe el reproductor con los colores de la portada que suena. Desactívalo para un fondo liso.">
        <SettingRow key="ambient" icon="droplet" label="Fondo según la portada" toggle={preferences.ambientPlayer}
          onToggle={ambientPlayer => setPreference({ ambientPlayer })} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer={windows ? 'La portada que suena se mueve con la música, y las demás cobran vida al pasar el ratón. No se mueven si está activado Reducir movimiento.'
        : 'La portada se mueve despacio mientras suena su canción. No se mueve si está activado Reducir movimiento.'}>
        <SettingRow key="living" icon="film" label="Portadas animadas" toggle={preferences.livingCovers !== false}
          onToggle={livingCovers => setPreference({ livingCovers })} />
      </ListGroup>
    </>
  );
}

function PlaybackPage({ library, setPreference, nav }) {
  const preferences = library.preferences;
  const island = hasIsland(useSafeAreaInsets());
  return (
    <>
      {windows ? <><OutputSetting /><View style={ui.gap} /></> : null}
      <ListGroup footer="Cuando quedan menos de dos canciones, añade a la cola la radio de la canción que suena, o éxitos del mismo artista y de artistas parecidos según Deezer.">
        <SettingRow key="radio" icon="radio" label="Recomendaciones en la cola" toggle={preferences.radio !== false}
          onToggle={radio => setPreference({ radio })} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Baja las canciones que suenan más fuerte que el resto, para que todas suenen parecido. Usa el volumen medido de cada canción.">
        <SettingRow key="normalize" icon="sliders" label="Normalizar volumen" toggle={preferences.normalizeVolume !== false}
          onToggle={normalizeVolume => setPreference({ normalizeVolume })} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer={movesSystemVolume
        ? 'Una barra de volumen en el reproductor y en el modo coche. Es el volumen del teléfono: mientras está a la vista, sigue a sus botones y el aviso del sistema no aparece.'
        : windows ? 'El volumen de Ondarco dentro del reproductor. En la barra de abajo está siempre.'
          : 'Un control de volumen propio de Ondarco, en el reproductor y en el modo coche. Se suma al del teléfono, que sigue cambiando con sus botones.'}>
        <SettingRow key="playerVolume" icon="volume-2" label="Volumen en el reproductor" toggle={preferences.playerVolume !== false}
          onToggle={playerVolume => setPreference(playerVolume || windows ? { playerVolume } : { playerVolume, volume: 1 })} />
      </ListGroup>
      {windows ? null : <>
        <View style={ui.gap} />
        <ListGroup footer="La canción que acaba baja mientras la siguiente empieza a sonar. Funciona con las canciones del catálogo, de Audius y tus archivos.">
          <CrossfadeRow key="crossfade" value={preferences.crossfade ?? 0} onChange={crossfade => setPreference({ crossfade })} />
        </ListGroup>
        <View style={ui.gap} />
        <ListGroup footer="Cuando se acaba la cola, la música no se para: siguen canciones como las que escuchabas.">
          <SettingRow key="autoplay" icon="fast-forward" label="Seguir con música parecida" toggle={preferences.autoplay}
            onToggle={autoplay => setPreference({ autoplay })} />
        </ListGroup>
        <View style={ui.gap} />
        <ListGroup footer="Con la app abierta y el móvil tumbado y cargando, a los pocos segundos se ve un reloj grande con la portada y los colores de la canción. Si tienes bloqueada la rotación, ábrelo desde aquí o desde las opciones de la canción.">
          <SettingRow key="nightstand" icon="moon" label="Modo mesilla al cargar" toggle={preferences.nightstand}
            onToggle={nightstand => setPreference({ nightstand })} />
          <SettingRow key="nightstandNow" icon="clock" label="Abrir el modo mesilla" onPress={nav.openNightstand} />
        </ListGroup>
      </>}
      {island ? <>
        <View style={ui.gap} />
        <ListGroup footer="Al salir, Ondarco entra en la isla dinámica, y al volver la isla se queda vacía. Activa esto solo si la canción sigue en la isla con Ondarco abierto: a cambio, al salir la app se cierra hacia su icono.">
          <SettingRow key="island" icon="minus-circle" label="Vaciar la isla a mano" toggle={preferences.emptyIsland === true}
            onToggle={emptyIsland => setPreference({ emptyIsland })} />
        </ListGroup>
      </> : null}
      <View style={ui.gap} />
      <ListGroup footer="Al abrir la app, recupera la cola y la posición donde lo dejaste. La repetición siempre empieza desactivada.">
        <SettingRow key="restore" icon="rotate-ccw" label="Reanudar al abrir" toggle={preferences.restoreSession}
          onToggle={restoreSession => setPreference({ restoreSession })} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Muestra las canciones que el catálogo ya no ofrece o que no se pueden confirmar, para quitarlas de tus listas.">
        <SettingRow key="unplayable" icon="slash" label="Mostrar canciones no disponibles" toggle={!preferences.hideUnplayable}
          onToggle={show => setPreference({ hideUnplayable: !show })} />
      </ListGroup>
    </>
  );
}

/** What the app does as a program of Windows. */
function WindowsPage() {
  const [options, setOptions] = useState(/** @type {import('../app/windows.js').WindowsOptions | null} */ (null));
  useEffect(() => {
    let active = true;
    windows?.options().then(value => { if (active) setOptions(value); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const change = (name, on) => windows?.setOption(name, on).then(() => windows.options()).then(setOptions).catch(() => {});
  return (
    <>
      <ListGroup footer="Se abre junto al reloj, sin su ventana, para tener la música a mano desde que enciendes el ordenador.">
        <SettingRow key="start" icon="power" label="Abrir Ondarco al iniciar Windows" toggle={options?.startsWithWindows ?? false} disabled={!options?.installed}
          detail={options && !options.installed ? 'Cuando esté instalada' : undefined} onToggle={on => change('startsWithWindows', on)} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Al cerrar la ventana, la música no se para y Ondarco se queda junto al reloj, como al minimizarla. Para salir del todo, haz clic derecho en su icono.">
        <SettingRow key="keep" icon="minimize-2" label="Seguir al cerrar la ventana" toggle={options?.keepRunning ?? true} disabled={!options}
          onToggle={on => change('keepRunning', on)} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Un disco redondo y pequeño que se queda por encima de los demás programas, con lo que suena. También sale con Ctrl + Mayús + D, y con doble clic vuelve la ventana.">
        <SettingRow key="disc" icon="disc" label="Dejar el disco flotante al minimizar" toggle={options?.discOnMinimize ?? false} disabled={!options}
          onToggle={on => change('discOnMinimize', on)} />
      </ListGroup>
    </>
  );
}

/** What dragging a song to each side does. */
function GesturesPage({ library, setPreference }) {
  const { swipeRight, swipeLeft } = library.preferences;
  const choices = (side, current) => swipeActions.map(action => (
    <SettingRow key={side + action.id} icon={action.icon} label={action.title} selected={current === action.id}
      onPress={() => setPreference({ [side]: action.id })} />
  ));
  return (
    <>
      <GroupTitle>Deslizar a la derecha</GroupTitle>
      <ListGroup>{choices('swipeRight', swipeRight)}</ListGroup>
      <GroupTitle>Deslizar a la izquierda</GroupTitle>
      <ListGroup footer="En cualquier lista de canciones. Todo esto también está en el menú de cada canción.">{choices('swipeLeft', swipeLeft)}</ListGroup>
    </>
  );
}

const catalogQuality = 'El catálogo suena en AAC: a 128 kb/s con la máxima y a unos 48 con la ligera, desde la próxima canción que se cargue. Audius (MP3 de hasta 320 kb/s) y la radio suenan igual con las dos, y tus archivos siempre como son: los FLAC y WAV, sin pérdida.';

function QualityPage({ library, setPreference, cellular }) {
  const { styles } = useFolioTheme();
  const preferences = library.preferences;
  const choices = (setting, disabled) => qualities.map(({ id, icon, label, detail }) => (
    <SettingRow key={id} icon={icon} label={label} detail={detail} selected={preferences[setting] === id} disabled={disabled} onPress={() => setPreference({ [setting]: id })} />
  ));
  return (
    <>
      {windows ? null : <Text style={[styles.muted, ui.lead]}>{cellular ? 'Ahora estás con datos móviles.' : 'Ahora estás con Wi‑Fi u otra conexión.'}</Text>}
      {windows ? null : <GroupTitle>Wi‑Fi</GroupTitle>}
      <ListGroup footer={windows ? catalogQuality : undefined}>{choices('audioQuality', Boolean(windows) && preferences.dataSaver)}</ListGroup>
      {windows ? null : <>
      <GroupTitle>Datos móviles</GroupTitle>
      <ListGroup footer={catalogQuality}>
        {choices('cellularQuality', preferences.dataSaver)}
      </ListGroup>
      </>}
      <View style={ui.gap} />
      <ListGroup footer={(windows ? 'Para cuando usas el internet del móvil' : 'Con datos móviles') + ': audio en calidad ligera, portadas en tamaño pequeño y sin cargar por adelantado la portada de la siguiente canción.'}>
        <SettingRow key="saver" icon="trending-down" label="Ahorro de datos" toggle={preferences.dataSaver}
          onToggle={dataSaver => setPreference({ dataSaver })} />
      </ListGroup>
    </>
  );
}

function LibraryPage({ library, setPreference }) {
  const preferences = library.preferences;
  const visible = preferences.librarySections;
  const toggle = id => setPreference({ librarySections: visible.includes(id) ? visible.filter(item => item !== id) : [...visible, id] });
  const icons = { Playlists: 'list', Canciones: 'music', Álbumes: 'disc', Artistas: 'mic', Archivos: 'folder' };
  return (
    <>
      <GroupTitle>Secciones visibles</GroupTitle>
      <ListGroup footer="Elige qué apartados aparecen en Biblioteca. Al menos uno debe quedar visible.">
        {librarySectionIds.map(id => (
          <SettingRow key={id} icon={icons[id]} label={id} toggle={visible.includes(id)}
            disabled={visible.length === 1 && visible.includes(id)} onToggle={() => toggle(id)} />
        ))}
      </ListGroup>
      <GroupTitle>Presentación</GroupTitle>
      <ListGroup>
        <SettingRow key="grid" icon="grid" label="Cuadrícula" selected={preferences.libraryView === 'grid'} onPress={() => setPreference({ libraryView: 'grid' })} />
        <SettingRow key="list" icon="list" label="Lista" selected={preferences.libraryView === 'list'} onPress={() => setPreference({ libraryView: 'list' })} />
      </ListGroup>
      <GroupTitle>Orden</GroupTitle>
      <ListGroup>
        <SettingRow key="recent" icon="clock" label="Añadidos recientemente" selected={preferences.librarySort === 'recent'}
          onPress={() => setPreference({ librarySort: 'recent' })} />
        <SettingRow key="alpha" icon="type" label="Alfabético" selected={preferences.librarySort === 'alpha'}
          onPress={() => setPreference({ librarySort: 'alpha' })} />
        <SettingRow key="plays" icon="trending-up" label="Más escuchadas" detail="En Canciones y Archivos" selected={preferences.librarySort === 'plays'}
          onPress={() => setPreference({ librarySort: 'plays' })} />
      </ListGroup>
    </>
  );
}

function PrivacyPage({ library, setLibrary, setPreference, trackFor, onClearSession, onEraseAll, nav }) {
  const { styles } = useFolioTheme();
  const [erasing, setErasing] = useState(false);
  const [message, setMessage] = useState('');
  const now = useClock(true, 30_000);
  const active = isPrivateSession(library, now);
  const hidden = library.hidden.map(id => trackFor(id));

  function confirmClear() {
    showAlert('¿Borrar historial y estadísticas?', 'Se borrarán las reproducciones y búsquedas guardadas en este dispositivo. Tus favoritos y playlists se conservan.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => { setLibrary(clearListeningData); onClearSession?.(); success(); } },
    ]);
  }

  async function eraseAll() {
    setMessage('');
    setErasing(true);
    // When it goes well the welcome takes the place of this page.
    if (await onEraseAll()) {
      success();
      return;
    }
    setErasing(false);
    setMessage('No se pudo borrar todo. Vuelve a intentarlo.');
  }

  // Twice, because nothing brings it back.
  function confirmEraseAll() {
    const { saved, lists, imports } = library;
    const gone = [[saved, 'favorito', 'favoritos'], [lists, 'playlist', 'playlists'], [imports, 'archivo importado', 'archivos importados']]
      .filter(([kept]) => kept.length).map(([kept, one, many]) => `${kept.length} ${kept.length === 1 ? one : many}, `).join('');
    showAlert('¿Borrar todos tus datos?',
      `Se borrarán ${gone}tu historial, tu perfil y tus ajustes. No se puede deshacer.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Guardar antes una copia', onPress: () => nav.openSettings('account') },
        { text: 'Continuar', style: 'destructive', onPress: () => showAlert('¿Seguro que quieres borrarlo todo?', 'La app se quedará como recién instalada.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Borrar todo', style: 'destructive', onPress: () => { eraseAll(); } },
        ]) },
      ]);
  }

  return (
    <>
      {windows ? null : <>
        <ListGroup footer={active ? `Activa hasta las ${timeLabel(library.preferences.privateUntil)}. Lo que escuches no se guarda en el historial ni cambia tus recomendaciones.`
          : 'Durante 6 horas, lo que escuches y busques no se guarda ni influye en tus recomendaciones.'}>
          <SettingRow key="private" icon="eye-off" label="Sesión privada" toggle={active}
            onToggle={on => setLibrary(current => setPrivateSession(current, on ? 6 : 0))} />
        </ListGroup>
        <View style={ui.gap} />
      </>}
      <ListGroup footer="Tu historial solo se guarda en este dispositivo, y en el que sincronices con él: Ondarco no tiene servidor ni cuentas. Para recomendarte música, buscar letras y completar fichas, la app consulta los catálogos con el nombre o el identificador de algunas canciones y artistas que escuchas.">
        <SettingRow key="history" icon="clock" label="Guardar historial" toggle={library.preferences.historyEnabled}
          onToggle={historyEnabled => setPreference({ historyEnabled })} />
      </ListGroup>
      <GroupTitle>Canciones ocultas</GroupTitle>
      {hidden.length ? (
        <ListGroup footer="No aparecen en tus mezclas ni en Para ti. Puedes ocultar una canción desde sus opciones.">
          {hidden.map(entry => (
            <SettingRow key={entry.id} icon="eye-off" label={entry.title ?? 'Canción del catálogo'} detail={entry.artist}
              value="Mostrar" onPress={() => setLibrary(current => toggleHiddenTrack(current, entry.id))} />
          ))}
        </ListGroup>
      ) : <Text style={[styles.faint, ui.footer]}>No has ocultado ninguna canción. Abre las opciones de una canción y elige No recomendar esta canción.</Text>}
      <GroupTitle>Borrar</GroupTitle>
      <ListGroup>
        <SettingRow key="searches" icon="search" label="Borrar historial de búsqueda" disabled={!library.searchHistory.length}
          onPress={() => { setLibrary(clearSearchHistory); success(); }} />
        <SettingRow key="clear" icon="trash-2" label="Borrar historial y estadísticas" destructive onPress={confirmClear} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Deja la app como recién instalada: sin favoritos, playlists, archivos importados, historial, perfil ni ajustes. Las copias que guardaste fuera de la app se quedan donde están.">
        <SettingRow key="everything" icon="alert-triangle" label={erasing ? 'Borrando…' : 'Borrar todos mis datos'} destructive disabled={erasing} onPress={confirmEraseAll} />
      </ListGroup>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
    </>
  );
}

function AccessibilityPage({ library, setPreference }) {
  const { systemReduceMotion, systemReduceTransparency, systemHighContrast, styles } = useFolioTheme();
  const preferences = library.preferences;
  /** One that the system may have on already: here it can only be added to it. */
  const following = (key, icon, label, system) => (
    <SettingRow key={key} icon={icon} label={label} detail={system ? 'Activado en los ajustes del sistema' : undefined}
      toggle={preferences[key] || system} disabled={system} onToggle={on => setPreference({ [key]: on })} />
  );
  const own = (key, icon, label) => (
    <SettingRow key={key} icon={icon} label={label} toggle={preferences[key]} onToggle={on => setPreference({ [key]: on })} />
  );
  return (
    <>
      <GroupTitle>Vista</GroupTitle>
      <ListGroup footer="Aumentar contraste oscurece los textos secundarios y marca los bordes. Reducir transparencia cambia el cristal y los fondos con portada por colores lisos.">
        {following('highContrast', 'sun', 'Aumentar contraste', systemHighContrast)}
        {following('reduceTransparency', 'layers', 'Reducir transparencia', systemReduceTransparency)}
        {own('largeLyrics', 'align-left', 'Letra de canciones más grande')}
      </ListGroup>
      <GroupTitle>Movimiento</GroupTitle>
      <ListGroup footer={'Sustituye deslizamientos y escalados por fundidos.' + (windows ? ' En Ondarco manda este ajuste, aunque Windows tenga apagadas sus animaciones.' : '')}>
        {following('reduceMotion', 'wind', 'Reducir movimiento', systemReduceMotion)}
      </ListGroup>
      <GroupTitle>{windows ? 'Controles' : 'Tacto'}</GroupTitle>
      <ListGroup footer={'Los botones del reproductor crecen' + (windows ? ' y los avisos con «Deshacer» duran el triple.' : ', los avisos con «Deshacer» duran el triple y la vibración acompaña los gestos y los cambios de pestaña.')}>
        {own('bigControls', 'maximize', 'Controles más grandes')}
        {own('longNotices', 'clock', 'Avisos más largos')}
        {windows ? null : own('haptics', 'smartphone', 'Vibración')}
      </ListGroup>
      <GroupTitle>Lector de pantalla</GroupTitle>
      <ListGroup footer={windows ? 'Con un lector de pantalla, dice el título y el artista cuando empieza otra canción.' : 'Con VoiceOver o TalkBack, dice el título y el artista cuando empieza otra canción. En las listas, cada canción tiene además sus acciones: a continuación, a la cola y favoritos. En iPhone, tocar dos veces con dos dedos pausa o reanuda.'}>
        {own('announceSongs', 'message-circle', 'Anunciar la canción que empieza')}
      </ListGroup>
      <Text style={[styles.faint, ui.footer]}>El tamaño del texto se cambia en los ajustes del sistema. Lo que tengas activado allí se aplica aquí siempre.</Text>
    </>
  );
}

function StoragePage({ nav, imports, playbackSession }) {
  const { styles } = useFolioTheme();
  const queryClient = useQueryClient();
  const bytes = useStorage(imports);
  const [message, setMessage] = useState('');

  async function clearCatalog() {
    try {
      const { current, history, heard, order, upNext } = playbackSession;
      const queueIds = [...new Set([current, ...history, ...heard, ...order, ...upNext].filter(Boolean).map(track => track.id))];
      await queryClient.cancelQueries();
      await clearDeviceCatalogCache(queueIds);
      clearMusicBrainzCache();
      queryClient.clear();
      await queryClient.invalidateQueries({ type: 'active' });
      success();
      setMessage('Los catálogos se volverán a consultar.');
    } catch {
      setMessage('No se pudo vaciar la caché del catálogo.');
    }
  }

  async function clearImages() {
    try {
      await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]);
      success();
      setMessage('Caché de imágenes vaciada.');
    } catch {
      setMessage('No se pudo vaciar la caché de imágenes.');
    }
  }

  return (
    <>
      <View style={[styles.menuGroup, ui.usage]}>
        <Text style={styles.statValue}>{sizeLabel(bytes)}</Text>
        <Text style={styles.muted}>{imports.length} {imports.length === 1 ? 'archivo importado' : 'archivos importados'} y portadas propias</Text>
      </View>
      <View style={ui.gap} />
      <ListGroup>
        <SettingRow key="files" icon="folder" label="Ver tus archivos" onPress={() => nav.openLibrarySection('Archivos')} />
        <SettingRow key="delete" icon="trash-2" label="Eliminar archivos importados" destructive disabled={!imports.length}
          onPress={nav.deleteAllImports} />
      </ListGroup>
      <GroupTitle>Caché</GroupTitle>
      <ListGroup footer="Liberan espacio sin borrar tu biblioteca. Las portadas y los resultados se vuelven a descargar cuando hacen falta.">
        <SettingRow key="images" icon="image" label="Vaciar caché de imágenes" onPress={clearImages} />
        <SettingRow key="catalog" icon="refresh-cw" label="Vaciar caché del catálogo" onPress={clearCatalog} />
      </ListGroup>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
    </>
  );
}

function SourcesPage() {
  const { styles } = useFolioTheme();
  const [failed, setFailed] = useState(false);
  const open = url => Linking.openURL(url).catch(() => setFailed(true));
  return (
    <>
      <CatalogStatus />
      <View style={ui.gap} />
      <ListGroup footer="Ondarco reúne estos catálogos para encontrar y reproducir tu música. Uso personal.">
        <SettingRow key="audius" icon="radio" label="Audius" detail="Canciones completas que sus artistas publican" value="Activo" role="link" onPress={() => open(links.audiusTerms)} />
        <SettingRow key="radio" icon="radio" label="Radio en directo" detail="Emisoras con licencia propia, vía Radio Browser" value="Activo" role="link" onPress={() => open(links.radio)} />
        <SettingRow key="musicbrainz" icon="database" label="MusicBrainz" detail="Fichas de canciones, artistas y álbumes"
          value={musicBrainzConfigured ? 'Activo' : 'No disponible'} role="link" onPress={() => open(links.musicBrainz)} />
        <SettingRow key="coverart" icon="image" label="Cover Art Archive" detail="Portadas de los álbumes de MusicBrainz" value="Activo" role="link"
          onPress={() => open(links.coverArt)} />
        <SettingRow key="deezer" icon="shuffle" label="Deezer" detail="Busca y recomienda cuando el catálogo no responde" value="Activo" role="link"
          onPress={() => open(links.deezer)} />
        <SettingRow key="lyrics" icon="align-left" label="LRCLIB" detail="Letras de canciones, sincronizadas cuando las hay" value="Activo" role="link"
          onPress={() => open(links.lyrics)} />
      </ListGroup>
      {failed ? <Text accessibilityLiveRegion="polite" style={styles.notice}>No se pudo abrir el enlace.</Text> : null}
    </>
  );
}

function AboutPage() {
  const { styles, color, scheme } = useFolioTheme();
  // As the icon of the app: cream by day.
  const [tile, mark] = scheme === 'light' ? [brand.cream, brand.teal] : [brand.teal, brand.cream];
  const [failed, setFailed] = useState(false);
  const open = url => Linking.openURL(url).catch(() => setFailed(true));
  return (
    <>
      {/* The lockup of the identity: the app tile, the wordmark and its line. */}
      <View accessible accessibilityLabel={`${appName}. Tu música, en onda.`} style={ui.lockup}>
        <View style={[ui.tile, { backgroundColor: tile, borderColor: color.lineStrong }]}>
          <Image accessible={false} source={brandMark} tintColor={mark} contentFit="contain" style={ui.tileMark} />
        </View>
        <Image accessible={false} source={brandWordmark} tintColor={color.ink} contentFit="contain" style={ui.wordmark} />
        <Text style={[ui.tagline, { color: color.soft }]}>Tu música, en onda.</Text>
      </View>
      <ListGroup>
        <SettingRow key="version" icon="tag" label="Versión" value={appConfig.expo.version} />
        <SettingRow key="platform" icon={Platform.OS === 'web' ? 'monitor' : 'smartphone'} label="Sistema" value={Platform.OS === 'ios' ? `iOS ${Platform.Version}` : Platform.OS === 'android' ? `Android ${Platform.Version}` : 'Windows'} />
      </ListGroup>
      <GroupTitle>Créditos</GroupTitle>
      <ListGroup footer="«Dream Culture», «Floating Cities» y «As I Figure», de Kevin MacLeod (Incompetech), con licencia Creative Commons Atribución 4.0.">
        <SettingRow key="cc" icon="award" label="Grabaciones incluidas" detail="Kevin MacLeod · CC BY 4.0" role="link" onPress={() => open(links.ccBy)} />
      </ListGroup>
      <GroupTitle>Legal</GroupTitle>
      <ListGroup>
        <SettingRow key="terms" icon="file-text" label="Condiciones de la API de Audius" role="link" onPress={() => open(links.audiusTerms)} />
        <SettingRow key="privacy" icon="shield" label="Privacidad de Audius" role="link" onPress={() => open(links.audiusPrivacy)} />
      </ListGroup>
      {failed ? <Text accessibilityLiveRegion="polite" style={styles.notice}>No se pudo abrir el enlace.</Text> : null}
    </>
  );
}

/** The bubbles of the welcome, for whoever wants more artists in their Inicio. Those picked are followed (useFollowTastes). Where there is room they are at the side of the words. */
function TastesPage({ library, setPreference, nav }) {
  const { styles } = useFolioTheme();
  const { height } = useWindowDimensions();
  const { contentWidth } = useLayout();
  const stage = useTasteStage(library.followedArtists);
  const beside = contentWidth >= 640;
  return (
    <View style={ui.tastes}>
      <TastePicker stage={stage} beside={beside} height={beside ? Math.max(260, Math.min(620, height - 230)) : Math.max(300, Math.min(520, height - 470))} action="Seguir a"
        head={<Text style={styles.muted}>Toca uno y saldrán otros parecidos. Mantén pulsado el que no te diga nada.</Text>}
        onDone={names => { setPreference({ tastes: [...library.preferences.tastes, ...names] }); nav.goBack(); }} />
    </View>
  );
}

export const settingsPages = Object.freeze({
  account: AccountPage, appearance: AppearancePage, playback: PlaybackPage, gestures: GesturesPage, desk: DeskSettings, windows: WindowsPage, quality: QualityPage, library: LibraryPage,
  privacy: PrivacyPage, accessibility: AccessibilityPage, storage: StoragePage, sources: SourcesPage, about: AboutPage, sync: SyncPage,
  tastes: TastesPage,
});

/** The first page of the settings, or the one of a `section`, with its head. */
export function SettingsScreen({ section, library, setLibrary, nav, imports, playbackSession, onClearSession, onEraseAll, trackFor, themeEnabled, cellular, sync }) {
  const { wide } = useLayout();
  const setPreference = patch => setLibrary(current => updatePreferences(current, patch));
  const props = { library, setLibrary, setPreference, nav, imports, playbackSession, onClearSession, onEraseAll, trackFor, themeEnabled, cellular, sync };
  const Page = settingsPages[section];
  return (
    <>
      <SettingsHeader title={Page ? sectionTitles[section] : 'Ajustes'} onBack={nav.goBack} backLabel={Page ? 'Ajustes' : 'Volver'}>
        {Page || wide ? null : <PressableScale accessibilityRole="button" accessibilityLabel={`Cuenta y perfil: ${library.profile.name || 'sin nombre'}`} hitSlop={4} style={ui.profile}
          onPress={() => nav.openSettings('account')}><ProfileAvatar profile={library.profile} size={touch.min} /></PressableScale>}
      </SettingsHeader>
      {/* A page of the settings is narrow: the window of a computer has room for two columns (desktop/bridge/surface.js). */}
      <View {...(Platform.OS === 'web' && section !== 'tastes' ? { dataSet: { columns: Page ? 'page' : 'home' } } : null)}>{Page ? <Page {...props} /> : <SettingsHome {...props} />}</View>
    </>
  );
}

const ui = StyleSheet.create({
  profile: { borderRadius: corner.round },
  lockup: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  tile: { width: 96, height: 96, borderRadius: 24, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, alignItems: 'center',
    justifyContent: 'center' },
  tileMark: { width: 58, height: 58 },
  wordmark: { width: 150, height: 29, marginTop: spacing.xs },
  tagline: { fontFamily: fonts.displayItalic, fontSize: 20, lineHeight: 24 },
  groupTitle: { marginTop: spacing.xl, marginBottom: spacing.sm, marginHorizontal: spacing.xs },
  footer: { marginTop: spacing.sm, marginHorizontal: 4 },
  // Of a margin nothing is left at the head of a column, where the settings go in two (desktop/bridge/surface.js).
  gap: { height: 0, marginTop: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.min, marginBottom: spacing.lg },
  groups: { gap: spacing.md },
  signature: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxl, marginBottom: spacing.md },
  signatureMark: { width: 28, height: 28 },
  signatureLine: { fontFamily: fonts.displayItalic, fontSize: 17, lineHeight: 21 },
  accountHeader: { alignItems: 'center', gap: spacing.lg, marginVertical: spacing.md },
  nameField: { marginTop: 2 },
  lead: { marginBottom: spacing.xs },
  tastes: { gap: spacing.md },
  usage: { padding: spacing.lg, gap: 2 },
});
