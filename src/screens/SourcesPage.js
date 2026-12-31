import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useOnline } from '../app/useOnline.js';
import { windows } from '../app/windows.js';
import { IconButton, ListGroup, SettingRow } from '../components/Controls.js';
import { isMusicBrainzConfigured } from '../services/musicBrainzService.js';
import { checkCatalog, checkSources } from '../services/sourceCheck.js';
import { onSourceHealth, sourceState } from '../services/sourceHealth.js';
import { audioHealth, catalogHealth } from '../services/youtubeHealth.js';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';

/**
 * How the catalogue is now, by what it does for the listener: it is one, whoever answers behind it. What a row says has been asked: on
 * opening the page, the parts that have not answered for some minutes are asked for something small, in the way the app asks them. Each
 * one also says what it does not give.
 *
 * @typedef {import('../services/sourceHealth.js').SourceId} SourceId
 * @typedef {{ label: string, tone?: 'good' | 'bad' | 'quiet' }} Told what a row says of its part
 */

/** @type {readonly { id: SourceId, icon: string, label: string, detail: string, music?: boolean }[]} */
const parts = Object.freeze([
  { id: 'deezer', icon: 'shuffle', label: 'Recomendaciones', detail: 'Artistas y canciones parecidas a lo que escuchas.', music: true },
  { id: 'audius', icon: 'headphones', label: 'Artistas independientes', detail: 'Canciones enteras que publican ellos mismos.', music: true },
  { id: 'radio', icon: 'radio', label: 'Radio en directo', detail: 'Emisoras de todo el mundo. No se pueden adelantar.', music: true },
  { id: 'lrclib', icon: 'align-left', label: 'Letras', detail: 'Al ritmo de la canción, cuando las hay.' },
  { id: 'musicbrainz', icon: 'file-text', label: 'Fichas y créditos', detail: 'Quién toca, cuándo salió y en qué discos está.' },
  { id: 'coverart', icon: 'image', label: 'Portadas', detail: 'De los discos que no traen la suya.' },
]);

// Words that go with one thing and with several.
/** @type {Record<import('../services/sourceHealth.js').SourceState['state'], Told>} */
const states = {
  works: { label: 'En marcha', tone: 'good' },
  busy: { label: 'Con retraso', tone: 'bad' },
  down: { label: 'Sin respuesta', tone: 'bad' },
};
/** @type {Told} */
const checkingNow = { label: 'Comprobando…', tone: 'quiet' };
/** @type {Told} */
const unknown = { label: 'Sin comprobar', tone: 'quiet' };
// What another part is standing in for.
/** @type {Told} */
const spare = { label: 'En reserva', tone: 'bad' };
/** @type {Told} */
const offline = { label: 'Sin conexión', tone: 'quiet' };

// What answered this lately is not asked again when the page is opened.
const recently = 5 * 60_000;

// One word for each part, so that the page is only drawn again when something has changed.
const readParts = () => parts.map(({ id }) => {
  const known = sourceState(id);
  return known ? known.state + '@' + known.at : '';
}).join(' ');

/** @param {import('../services/youtubeHealth.js').Health} health */
const useCatalogState = health => useSyncExternalStore(health.subscribe, () => (health.failing ? 'down' : health.asked ? 'works' : ''));

const clock = at => new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
/** "Letras, portadas y radio en directo". @param {string[]} names */
function sentenceOf(names) {
  const text = names.join(', ').toLowerCase().replace(/, ([^,]+)$/, ' y $1');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** @param {{ library: any, setPreference: (patch: object) => void, nav: any, imports: readonly any[] }} props */
export function SourcesPage({ library, setPreference, nav, imports }) {
  const { styles, color } = useFolioTheme();
  const online = useOnline();
  const known = useSyncExternalStore(onSourceHealth, readParts);
  const search = useCatalogState(catalogHealth);
  const sound = useCatalogState(audioHealth);
  const [since, setSince] = useState(() => Date.now() - recently);
  const [checking, setChecking] = useState(/** @type {'' | 'some' | 'all'} */ ('some'));
  const [checkedAt, setCheckedAt] = useState(0);
  const inVideo = library.preferences.officialPlayer === true;

  useEffect(() => {
    if (!online) return;
    let active = true;
    // For its sound it is asked for a whole song, so only when nothing is known of it.
    Promise.all([checkSources(Date.now() - recently), catalogHealth.asked && audioHealth.asked ? null : checkCatalog()]).finally(() => {
      if (!active) return;
      setChecking('');
      setCheckedAt(Date.now());
    });
    return () => { active = false; };
  }, [online]);

  function check() {
    setSince(Date.now());
    setChecking('all');
    Promise.all([checkSources(), checkCatalog()]).finally(() => {
      setChecking('');
      setCheckedAt(Date.now());
    });
  }

  /** @returns {Told[]} */
  const told = useMemo(() => known.split(' ').map((entry, index) => {
    if (parts[index].id === 'musicbrainz' && !isMusicBrainzConfigured()) return { label: 'No disponible', tone: 'quiet' };
    if (!online) return offline;
    const [state, at] = entry.split('@');
    if (checking && !(Number(at) >= since)) return checkingNow;
    return state ? states[state] : unknown;
  }), [known, online, checking, since]);
  /** @param {string} state @returns {Told} */
  function ofCatalog(state) {
    if (!online) return offline;
    if (checking === 'all' || (checking && !state)) return checkingNow;
    return state === 'down' ? spare : state ? states.works : unknown;
  }
  const searchTold = ofCatalog(search);
  /** @type {Told} */
  const soundTold = inVideo ? { label: 'En vídeo', tone: 'quiet' } : ofCatalog(sound);

  const failing = [searchTold.tone === 'bad' ? 'búsqueda' : '', soundTold.tone === 'bad' ? 'sonido' : '',
    ...parts.filter((_, index) => told[index].tone === 'bad').map(part => part.label)].filter(Boolean);
  const title = !online ? 'Sin conexión' : checking ? 'Comprobando…' : failing.length ? 'Casi todo en marcha' : 'Todo en marcha';
  const summary = !online ? 'Suenan los archivos de este dispositivo. El resto vuelve con la conexión.'
    : checking ? 'Se le pregunta algo pequeño a cada parte.'
      : failing.length ? `${sentenceOf(failing)}: con problemas ahora. El resto sigue igual.` : `Comprobado a las ${clock(checkedAt)}.`;
  const rows = music => parts.map(({ id, icon, label, detail, music: plays = false }, index) => (plays === music ? (
    <SettingRow key={id} icon={icon} label={label} detail={detail} value={told[index].label} tone={told[index].tone} />
  ) : null)).filter(Boolean);

  return (
    <>
      <View style={[styles.menuGroup, ui.summary]}>
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${title}. ${summary}`} style={styles.grow}>
          <Text style={styles.statValue}>{title}</Text>
          <Text style={styles.muted}>{summary}</Text>
        </View>
        <IconButton icon="refresh-cw" iconSize={20} label="Comprobar ahora" tint={color.accent} disabled={Boolean(checking) || !online} onPress={check} />
      </View>

      <Text accessibilityRole="header" style={[styles.kicker, ui.title]}>Música</Text>
      <ListGroup>
        {[
          <SettingRow key="search" icon="search" label="Búsqueda" value={searchTold.label} tone={searchTold.tone}
            detail={search === 'down' ? 'Va por un camino de reserva: puede haber menos resultados.' : 'Canciones, álbumes, artistas y playlists.'} />,
          <SettingRow key="sound" icon="volume-2" label="Sonido" value={soundTold.label} tone={soundTold.tone}
            detail={inVideo ? 'Cada canción suena con su vídeo a la vista.' : sound === 'down'
              ? 'Algunas canciones suenan con su vídeo, o solo 30 segundos.' : 'Canciones enteras, también con la app cerrada.'} />,
          ...rows(true),
          <SettingRow key="files" icon="folder" label="Tus archivos" value={imports.length ? 'En marcha' : undefined} tone="good"
            detail={imports.length ? `${imports.length} ${imports.length === 1 ? 'canción' : 'canciones'}. Suenan también sin conexión.` : 'Aún no hay ninguno. Los que importes suenan también sin conexión.'}
            onPress={() => nav.openLibrarySection('Archivos')} />,
        ]}
      </ListGroup>

      <Text accessibilityRole="header" style={[styles.kicker, ui.title]}>Alrededor de la música</Text>
      <ListGroup>{rows(false)}</ListGroup>

      <Text accessibilityRole="header" style={[styles.kicker, ui.title]}>Cómo suena el catálogo</Text>
      <ListGroup footer={'Cada canción suena en su reproductor oficial, con el vídeo a la vista.'
        + (windows ? ' A cambio, no hay fundido entre canciones.' : ' A cambio, se para al salir de la app o apagar la pantalla, y no hay fundido.')
        + ' Tus archivos, la radio y los artistas independientes siguen igual.'}>
        <SettingRow key="official" icon="film" label="Reproducir siempre en vídeo" toggle={inVideo}
          onToggle={officialPlayer => setPreference({ officialPlayer })} />
      </ListGroup>
    </>
  );
}

const ui = {
  summary: { flexDirection: /** @type {'row'} */ ('row'), alignItems: /** @type {'center'} */ ('center'), gap: spacing.md, paddingVertical: spacing.lg, paddingStart: spacing.lg, paddingEnd: spacing.sm },
  title: { marginTop: spacing.xl, marginBottom: spacing.sm, marginHorizontal: spacing.xs },
};
