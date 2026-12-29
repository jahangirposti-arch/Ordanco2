import React, { useState, useSyncExternalStore } from 'react';
import { Platform, Text } from 'react-native';
import { ListGroup, SettingRow } from '../components/Controls.js';
import { refreshLifeline } from '../services/lifeline.js';
import { getYouTubeAudio } from '../services/youtubeAudio.js';
import { audioHealth, catalogHealth, forgiveYouTube } from '../services/youtubeHealth.js';
import { searchMusic } from '../services/youtubeMusic.js';
import { useFolioTheme } from '../theme/appearance.js';

const useFailing = health => useSyncExternalStore(health.subscribe, () => health.failing);
const stateOf = failing => (failing ? 'En reserva' : 'Activo');

/** Asks the main catalogue for a search and for the audio of what it finds, and remembers what it answered. */
async function tryCatalog() {
  forgiveYouTube();
  await refreshLifeline({ every: 0 });
  const started = Date.now();
  const song = await searchMusic('éxitos', 'songs').then(page => page.entries[0], () => null);
  if (song) catalogHealth.answered();
  else catalogHealth.failed(0);
  const heard = song ? await getYouTubeAudio(song.externalId, { platform: Platform.OS }).then(() => true, () => false) : false;
  if (heard) audioHealth.answered();
  else if (song) audioHealth.failed(0);
  return { found: Boolean(song), heard, took: Date.now() - started };
}

/** Whether the main catalogue answers or the reserve does its work, and a way to look again now. */
export function CatalogStatus() {
  const { styles } = useFolioTheme();
  const search = useFailing(catalogHealth);
  const audio = useFailing(audioHealth);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  function check() {
    setChecking(true);
    setMessage('');
    tryCatalog().then(({ found, heard }) => {
      setMessage(found && heard ? 'El catálogo principal responde.' : found ? 'Encuentra canciones, pero no da su sonido: se busca en otros sitios.'
        : 'El catálogo principal no responde. Mientras, se busca en Deezer.');
    }).finally(() => setChecking(false));
  }
  return (
    <>
      <ListGroup footer="Si falla, la app busca en Deezer y encuentra el sonido en tus archivos, en Audius o en el reproductor de vídeo; si no hay nada más, suena un fragmento de 30 segundos. Vuelve sola en cuanto responde, sin instalar nada.">
        <SettingRow key="search" icon="search" label="Búsqueda del catálogo principal" value={stateOf(search)} />
        <SettingRow key="audio" icon="volume-2" label="Sonido del catálogo principal" value={stateOf(audio)} />
        <SettingRow key="check" icon="refresh-cw" label={checking ? 'Comprobando…' : 'Comprobar ahora'} disabled={checking} onPress={check} />
      </ListGroup>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
    </>
  );
}
