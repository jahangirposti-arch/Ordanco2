import React, { useEffect, useState } from 'react';
import { Linking, Platform, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { showAlert } from '../components/AppAlert.js';
import { Image } from 'expo-image';
import Feather from '@expo/vector-icons/Feather';
import { useQueryClient } from '@tanstack/react-query';
import appConfig from '../../app.json';
import { brandMark, brandWordmark } from '../app/brandAssets.js';
import { appName } from '../app/branding.js';
import { musicBrainzConfigured } from '../catalog/providers/musicBrainz.js';
import { clearMusicBrainzCache } from '../services/musicBrainzService.js';
import { clearDeviceCatalogCache } from '../library/deviceLibrary.js';
import { ActionButton, BackButton, ListGroup, SettingRow } from '../components/Controls.js';
import { success } from '../components/haptics.js';
import { PressableScale, useClock } from '../components/motion.js';
import { ProfileAvatar } from '../components/ProfileAvatar.js';
import {
  clearListeningData, clearSearchHistory, exportListeningData, isPrivateSession, librarySectionIds, setPrivateSession,
  toggleHiddenTrack, updatePreferences, updateProfile,
} from '../library/listeningLibrary.js';
import { saveLibraryBackup } from '../library/libraryBackup.js';
import { useBackupRestore } from '../library/useBackupRestore.js';
import { swipeActions } from '../library/swipeActions.js';
import { deleteProfilePhoto, localStorageUsage, pickProfilePhoto } from '../library/musicFiles.js';
import { movesSystemVolume } from '../playback/systemVolume.js';
import { GlassGroup, GlassPressable, useFolioTheme, useNativeGlass } from '../theme/appearance.js';
import { brand, corner, fonts, spacing } from '../theme/tokens.js';

const sectionTitles = {
  account: 'Cuenta y perfil', appearance: 'Apariencia', playback: 'Reproducción', quality: 'Calidad de audio y datos',
  library: 'Biblioteca', privacy: 'Privacidad', accessibility: 'Accesibilidad', storage: 'Almacenamiento',
  sources: 'Fuentes de música', gestures: 'Gestos', about: 'Acerca de',
};
const themeLabels = { system: 'Sistema', light: 'Claro', dark: 'Oscuro', amoled: 'AMOLED' };
const qualityLabels = { lossless: 'Sin pérdida', standard: 'Estándar' };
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

/** The settings index: one row per area, each opening its own page, like the system Settings app. */
/** One of the three glance tiles at the top of Settings: what is set now, and the way into it. */
function GlanceTile({ icon, kicker, value, label, onPress }) {
  const { styles, color } = useFolioTheme();
  const native = useNativeGlass();
  const Button = native ? GlassPressable : PressableScale;
  const surface = native ? { radius: corner.lg, style: ui.glance, contentStyle: ui.glanceContent }
    : { style: [ui.glance, ui.glanceContent, ui.glanceEdge, { backgroundColor: color.listFill, borderColor: color.line }] };
  return (
    <Button accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} {...surface}>
      <Feather accessible={false} name={icon} size={18} color={color.accent} />
      <View style={ui.glanceCopy}>
        <Text style={styles.kicker} numberOfLines={1}>{kicker}</Text>
        <Text style={[ui.glanceValue, { color: color.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8}>{value}</Text>
      </View>
    </Button>
  );
}

/**
 * Settings, in the identity's voice: the serif title under a mono line, the profile as a card, three tiles with what
 * is set now (theme, quality, storage), then the groups under mono labels, and the lockup at the foot.
 */
function SettingsHome({ library, nav, imports, cellular }) {
  const { styles, color } = useFolioTheme();
  const now = useClock(true, 60_000);
  const bytes = useStorage(imports);
  const preferences = library.preferences;
  const privateActive = isPrivateSession(library, now);
  const quality = preferences.dataSaver && cellular ? 'Ahorro' : qualityLabels[cellular ? preferences.cellularQuality : preferences.audioQuality];
  return (
    <>
      <Text style={styles.kicker}>{appName} · {appConfig.expo.version}</Text>
      <Text accessibilityRole="header" style={styles.heading}>Ajustes</Text>
      <PressableScale accessibilityRole="button" accessibilityLabel={`Cuenta y perfil: ${library.profile.name || 'sin nombre'}`}
        onPress={() => nav.openSettings('account')} style={[ui.profileCard, { backgroundColor: color.listFill, borderColor: color.line }]}>
        <ProfileAvatar profile={library.profile} size={64} />
        <View style={styles.grow}>
          <Text style={styles.kicker}>Tu perfil</Text>
          <Text style={[ui.profileName, { color: color.ink }]} numberOfLines={1}>{library.profile.name || 'Sin nombre'}</Text>
          <Text style={[styles.muted, ui.profileDetail]} numberOfLines={1}>Solo en este dispositivo</Text>
        </View>
        <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
      </PressableScale>
      <GlassGroup spacing={spacing.xs} style={ui.glances}>
        <GlanceTile icon={{ light: 'sun', system: 'smartphone' }[preferences.theme] ?? 'moon'} kicker="Tema" value={themeLabels[preferences.theme]}
          label="Apariencia" onPress={() => nav.openSettings('appearance')} />
        <GlanceTile icon="bar-chart-2" kicker="Audio" value={quality} label="Calidad de audio y datos" onPress={() => nav.openSettings('quality')} />
        <GlanceTile icon="hard-drive" kicker="Espacio" value={sizeLabel(bytes) ?? '—'} label="Almacenamiento" onPress={() => nav.openSettings('storage')} />
      </GlassGroup>
      <GroupTitle>Escucha</GroupTitle>
      <ListGroup>
        <SettingRow key="playback" icon="play" tile label="Reproducción" detail="Reproducción automática, fundidos y temporizador"
          onPress={() => nav.openSettings('playback')} />
        <SettingRow key="gestures" icon="chevrons-right" tile label="Gestos" detail="Qué hace deslizar una canción a cada lado"
          onPress={() => nav.openSettings('gestures')} />
        <SettingRow key="appearance" icon="droplet" tile label="Apariencia" detail="Tema, fondos animados y movimiento"
          onPress={() => nav.openSettings('appearance')} />
        <SettingRow key="library" icon="layers" tile label="Biblioteca" detail="Secciones visibles, vista y orden" onPress={() => nav.openSettings('library')} />
        <SettingRow key="sources" icon="radio" tile label="Fuentes de música" onPress={() => nav.openSettings('sources')} />
      </ListGroup>
      <GroupTitle>Tú y tu dispositivo</GroupTitle>
      <ListGroup>
        <SettingRow key="privacy" icon="lock" tile label="Privacidad" value={privateActive ? 'Sesión privada' : undefined}
          onPress={() => nav.openSettings('privacy')} />
        <SettingRow key="accessibility" icon="eye" tile label="Accesibilidad" onPress={() => nav.openSettings('accessibility')} />
        <SettingRow key="storage" icon="hard-drive" tile label="Almacenamiento" value={sizeLabel(bytes)} onPress={() => nav.openSettings('storage')} />
      </ListGroup>
      <GroupTitle>{appName}</GroupTitle>
      <ListGroup>
        <SettingRow key="about" icon="info" tile label="Acerca de" value={appConfig.expo.version} onPress={() => nav.openSettings('about')} />
      </ListGroup>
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

function AccountPage({ library, setLibrary }) {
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

  async function shareData() {
    try {
      await Share.share({ title: 'Mis datos de ' + appName, message: JSON.stringify(exportListeningData(library), null, 2) });
    } catch {
      setMessage('No se pudo abrir el menú de compartir.');
    }
  }

  async function saveBackup() {
    setMessage('');
    try {
      const saved = await saveLibraryBackup(library);
      if (saved) {
        setLibrary(current => updatePreferences(current, { lastBackupAt: Date.now() }));
        success();
        setMessage('Copia guardada. Guárdala fuera del móvil para no perderla.'
          + (saved.left ? ` ${saved.left === 1 ? 'Una imagen no cabía' : `${saved.left} imágenes no cabían`} en la copia.` : ''));
      }
    } catch {
      setMessage('No se pudo guardar la copia.');
    }
  }

  const restoreBackup = useBackupRestore({ library, setLibrary, onMessage: setMessage, onRestored: restored => setName(restored.profile.name) });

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
      <Text style={[styles.faint, ui.footer]}>Se usa en el saludo de Inicio. Ondarco no tiene cuentas: tu perfil vive solo en este dispositivo.</Text>
      <GroupTitle>Tus datos</GroupTitle>
      <ListGroup footer="Tu biblioteca en un archivo: favoritos, playlists con sus portadas, álbumes, artistas, historial, ajustes y tu foto. Restaurarla no se conecta a nada. Tu música importada no entra en la copia: guarda aparte esos archivos.">
        <SettingRow key="backup" icon="download" label="Guardar copia de la biblioteca" detail={backupAge(library.preferences.lastBackupAt)} onPress={saveBackup} />
        <SettingRow key="restore" icon="upload" label="Restaurar una copia" onPress={restoreBackup} />
      </ListGroup>
      <ListGroup footer="Tus datos de escucha en formato JSON, para leerlos o compartirlos.">
        <SettingRow key="export" icon="share" label="Exportar mis datos" onPress={shareData} />
      </ListGroup>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
    </>
  );
}

function AppearancePage({ library, setPreference, nav, themeEnabled }) {
  const preferences = library.preferences;
  return (
    <>
      <GroupTitle>Tema</GroupTitle>
      <ListGroup footer="AMOLED usa negro puro para ahorrar batería en pantallas OLED. Sistema sigue el modo claro u oscuro del dispositivo.">
        {Object.entries(themeLabels).map(([id, label]) => (
          <SettingRow key={id} icon={id === 'system' ? 'smartphone' : id === 'light' ? 'sun' : id === 'dark' ? 'moon' : 'circle'}
            label={label} selected={preferences.theme === id} disabled={!themeEnabled} onPress={() => nav.changeTheme(id)} />
        ))}
      </ListGroup>
      <GroupTitle>Reproductor</GroupTitle>
      <ListGroup footer="Tiñe el reproductor con los colores de la portada que suena. Desactívalo para un fondo liso.">
        <SettingRow key="ambient" icon="droplet" label="Fondo según la portada" toggle={preferences.ambientPlayer}
          onToggle={ambientPlayer => setPreference({ ambientPlayer })} />
      </ListGroup>
    </>
  );
}

function PlaybackPage({ library, setPreference }) {
  const preferences = library.preferences;
  return (
    <>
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
        : 'Un control de volumen propio de Ondarco, en el reproductor y en el modo coche. Se suma al del teléfono, que sigue cambiando con sus botones.'}>
        <SettingRow key="playerVolume" icon="volume-2" label="Volumen en el reproductor" toggle={preferences.playerVolume !== false}
          onToggle={playerVolume => setPreference(playerVolume ? { playerVolume } : { playerVolume, volume: 1 })} />
      </ListGroup>
      <View style={ui.gap} />
      <GroupTitle>Fundido entre canciones</GroupTitle>
      <ListGroup footer="La canción que acaba baja mientras la siguiente empieza a sonar. Funciona con las canciones del catálogo, de Audius y tus archivos.">
        {[0, 3, 6, 9, 12].map(seconds => (
          <SettingRow key={'crossfade' + seconds} icon={seconds ? 'shuffle' : 'minus'} selected={(preferences.crossfade ?? 0) === seconds}
            label={seconds ? `${seconds} segundos` : 'Desactivado'} onPress={() => setPreference({ crossfade: seconds })} />
        ))}
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Cuando termina la cola, sigue con música parecida a la que escuchabas.">
        <SettingRow key="autoplay" icon="fast-forward" label="Reproducción automática" toggle={preferences.autoplay}
          onToggle={autoplay => setPreference({ autoplay })} />
      </ListGroup>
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

function QualityPage({ library, setPreference, cellular }) {
  const { styles } = useFolioTheme();
  const preferences = library.preferences;
  return (
    <>
      <Text style={[styles.muted, ui.lead]}>{cellular ? 'Ahora estás con datos móviles.' : 'Ahora estás con Wi‑Fi u otra conexión.'}</Text>
      <GroupTitle>Wi‑Fi</GroupTitle>
      <ListGroup>
        {Object.entries(qualityLabels).map(([id, label]) => (
          <SettingRow key={id} icon={id === 'lossless' ? 'activity' : 'music'} label={label} selected={preferences.audioQuality === id}
            onPress={() => setPreference({ audioQuality: id })} />
        ))}
      </ListGroup>
      <GroupTitle>Datos móviles</GroupTitle>
      <ListGroup footer="Sin pérdida reproduce tus archivos FLAC o WAV tal cual. El catálogo emite AAC de hasta 128 kb/s, Audius MP3 de hasta 320 kb/s y la radio la calidad de cada emisora.">
        {Object.entries(qualityLabels).map(([id, label]) => (
          <SettingRow key={id} icon={id === 'lossless' ? 'activity' : 'music'} label={label}
            selected={preferences.cellularQuality === id} disabled={preferences.dataSaver} onPress={() => setPreference({ cellularQuality: id })} />
        ))}
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Con datos móviles: calidad estándar, portadas en tamaño pequeño y sin cargar por adelantado la portada de la siguiente canción.">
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
      <ListGroup footer={active ? `Activa hasta las ${timeLabel(library.preferences.privateUntil)}. Lo que escuches no se guarda en el historial ni cambia tus recomendaciones.`
        : 'Durante 6 horas, lo que escuches y busques no se guarda ni influye en tus recomendaciones.'}>
        <SettingRow key="private" icon="eye-off" label="Sesión privada" toggle={active}
          onToggle={on => setLibrary(current => setPrivateSession(current, on ? 6 : 0))} />
      </ListGroup>
      <View style={ui.gap} />
      <ListGroup footer="Tu historial solo se guarda en este dispositivo: Ondarco no tiene servidor ni cuentas. Para recomendarte música, buscar letras y completar fichas, la app consulta los catálogos con el nombre o el identificador de algunas canciones y artistas que escuchas.">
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
      <ListGroup footer="Sustituye deslizamientos y escalados por fundidos.">
        {following('reduceMotion', 'wind', 'Reducir movimiento', systemReduceMotion)}
      </ListGroup>
      <GroupTitle>Tacto</GroupTitle>
      <ListGroup footer="Los botones del reproductor crecen, los avisos con «Deshacer» duran el triple y la vibración acompaña los gestos y los cambios de pestaña.">
        {own('bigControls', 'maximize', 'Controles más grandes')}
        {own('longNotices', 'clock', 'Avisos más largos')}
        {own('haptics', 'smartphone', 'Vibración')}
      </ListGroup>
      <GroupTitle>Lector de pantalla</GroupTitle>
      <ListGroup footer="Con VoiceOver o TalkBack, dice el título y el artista cuando empieza otra canción. En las listas, cada canción tiene además sus acciones: a continuación, a la cola y favoritos. En iPhone, tocar dos veces con dos dedos pausa o reanuda.">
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
      <ListGroup footer="Ondarco reúne estos catálogos para encontrar y reproducir tu música. Uso personal.">
        <SettingRow key="audius" icon="radio" label="Audius" detail="Canciones completas que sus artistas publican" value="Activo" role="link" onPress={() => open(links.audiusTerms)} />
        <SettingRow key="radio" icon="radio" label="Radio en directo" detail="Emisoras con licencia propia, vía Radio Browser" value="Activo" role="link" onPress={() => open(links.radio)} />
        <SettingRow key="musicbrainz" icon="database" label="MusicBrainz" detail="Fichas de canciones, artistas y álbumes"
          value={musicBrainzConfigured ? 'Activo' : 'No disponible'} role="link" onPress={() => open(links.musicBrainz)} />
        <SettingRow key="coverart" icon="image" label="Cover Art Archive" detail="Portadas de los álbumes de MusicBrainz" value="Activo" role="link"
          onPress={() => open(links.coverArt)} />
        <SettingRow key="deezer" icon="shuffle" label="Deezer" detail="Elige recomendaciones cuando el catálogo no responde" value="Activo" role="link"
          onPress={() => open(links.deezer)} />
        <SettingRow key="lyrics" icon="align-left" label="LRCLIB" detail="Letras de canciones, sincronizadas cuando las hay" value="Activo" role="link"
          onPress={() => open(links.lyrics)} />
      </ListGroup>
      {failed ? <Text accessibilityLiveRegion="polite" style={styles.notice}>No se pudo abrir el enlace.</Text> : null}
    </>
  );
}

function AboutPage() {
  const { styles, color } = useFolioTheme();
  const [failed, setFailed] = useState(false);
  const open = url => Linking.openURL(url).catch(() => setFailed(true));
  return (
    <>
      {/* The lockup of the identity: the app tile, the wordmark and its line. */}
      <View accessible accessibilityLabel={`${appName}. Tu música, en onda.`} style={ui.lockup}>
        <View style={[ui.tile, { borderColor: color.lineStrong }]}>
          <Image accessible={false} source={brandMark} tintColor={brand.cream} contentFit="contain" style={ui.tileMark} />
        </View>
        <Image accessible={false} source={brandWordmark} tintColor={color.ink} contentFit="contain" style={ui.wordmark} />
        <Text style={[ui.tagline, { color: color.soft }]}>Tu música, en onda.</Text>
      </View>
      <ListGroup>
        <SettingRow key="version" icon="tag" label="Versión" value={appConfig.expo.version} />
        <SettingRow key="platform" icon="smartphone" label="Sistema" value={Platform.OS === 'ios' ? `iOS ${Platform.Version}` : Platform.OS === 'android' ? `Android ${Platform.Version}` : Platform.OS} />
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

export function SettingsScreen({ section, library, setLibrary, nav, imports, playbackSession, onClearSession, onEraseAll, trackFor, themeEnabled, cellular }) {
  const { styles } = useFolioTheme();
  const setPreference = patch => setLibrary(current => updatePreferences(current, patch));
  const props = { library, setLibrary, setPreference, nav, imports, playbackSession, onClearSession, onEraseAll, trackFor, themeEnabled, cellular };
  const Page = { account: AccountPage, appearance: AppearancePage, playback: PlaybackPage, gestures: GesturesPage, quality: QualityPage, library: LibraryPage,
    privacy: PrivacyPage, accessibility: AccessibilityPage, storage: StoragePage, sources: SourcesPage, about: AboutPage }[section];
  return (
    <>
      <BackButton onPress={nav.goBack} label={section ? 'Ajustes' : 'Volver'} />
      {Page ? <>
        <Text accessibilityRole="header" style={styles.heading}>{sectionTitles[section]}</Text>
        <Page {...props} />
      </> : <SettingsHome {...props} />}
    </>
  );
}

const ui = StyleSheet.create({
  lockup: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  tile: { width: 96, height: 96, borderRadius: 24, borderCurve: 'continuous', backgroundColor: brand.teal, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center',
    justifyContent: 'center' },
  tileMark: { width: 58, height: 58 },
  wordmark: { width: 150, height: 29, marginTop: spacing.xs },
  tagline: { fontFamily: fonts.displayItalic, fontSize: 20, lineHeight: 24 },
  groupTitle: { marginTop: spacing.xl, marginBottom: spacing.sm, marginHorizontal: spacing.xs },
  footer: { marginTop: spacing.sm, marginHorizontal: 4 },
  gap: { height: spacing.xl },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: corner.xl,
    borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  profileName: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, fontWeight: 'normal', marginTop: 2 },
  profileDetail: { marginTop: 0 },
  glances: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  glance: { flex: 1, minWidth: 0 },
  glanceContent: { flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'flex-start', gap: spacing.md, padding: spacing.md },
  glanceEdge: { borderRadius: corner.lg, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  glanceCopy: { alignSelf: 'stretch', gap: 2 },
  glanceValue: { fontFamily: fonts.display, fontSize: 21, lineHeight: 25, fontWeight: 'normal' },
  signature: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxl, marginBottom: spacing.md },
  signatureMark: { width: 28, height: 28 },
  signatureLine: { fontFamily: fonts.displayItalic, fontSize: 17, lineHeight: 21 },
  accountHeader: { alignItems: 'center', gap: spacing.lg, marginVertical: spacing.md },
  nameField: { marginTop: 2 },
  lead: { marginBottom: spacing.xs },
  usage: { padding: spacing.lg, gap: 2 },
});
