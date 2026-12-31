import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { windows } from '../app/windows.js';
import { showAlert } from '../components/AppAlert.js';
import { ActionButton, ListGroup, SettingRow } from '../components/Controls.js';
import { success } from '../components/haptics.js';
import { useClock } from '../components/motion.js';
import { scanQr } from '../library/playlistSources.js';
import { qrImage } from '../library/qrImage.js';
import { clashText } from '../sync/clash.js';
import { parseSyncLink, syncLink } from '../sync/link.js';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, fonts, spacing } from '../theme/tokens.js';

const dayFormat = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' });
const hourFormat = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });

/** When the two were last put together, in a few words. */
export function lastTime(at, now) {
  if (!at) return 'Aún no se ha sincronizado';
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return 'Al día';
  if (minutes < 60) return `Al día hace ${minutes} min`;
  const date = new Date(at);
  return date.toDateString() === new Date(now).toDateString() ? `Al día a las ${hourFormat.format(date)}` : `Al día el ${dayFormat.format(date)}`;
}

const troubles = {
  away: 'No lo encuentra. Se pondrá al día cuando Ondarco esté abierta en el PC y los dos estén en la misma Wi‑Fi.',
  busy: 'El PC está ocupado. Vuelve a probar en un momento.',
  space: 'No queda sitio en el móvil para la música que falta.',
  key: 'El PC ya no reconoce este móvil. Escanea el código que se ve ahora en él.',
  old: 'Ese código ya no vale. Escanea el que se ve ahora en el PC.',
  vault: 'Este móvil no ha podido guardar la llave en su almacén seguro, y en otro sitio no se guarda. Reinícialo y vuelve a escanear el código.',
  shut: 'Ahora mismo Windows no deja que el móvil llegue hasta aquí. Lo volverá a intentar en unos segundos.',
  unseen: 'No se encontró el PC. Comprueba que los dos están en la misma Wi‑Fi, que en Windows pulsaste «Permitir» y que Ondarco tiene permiso para usar la red local en los ajustes del móvil.',
};

/** What is happening with the computer, in one line. */
export function phaseOf({ state, step, at, trouble }, now) {
  if (state === 'pairing') return 'Buscando el PC… Si el móvil pregunta por la red local, pulsa Permitir.';
  if (state === 'working') return step ? `Pasando música: ${step.done + 1} de ${step.total}` : 'Sincronizando…';
  if (state === 'away' || state === 'lost') return troubles[trouble] ?? 'Algo falló. Lo volverá a intentar.';
  return lastTime(at, now);
}

/** What to do, in order. */
function Steps({ steps }) {
  const { color, styles } = useFolioTheme();
  return (
    <ListGroup plain>
      {steps.map((step, index) => (
        <View key={step} style={styles.menuRow}>
          <Text accessible={false} style={[ui.number, { color: color.accent }]}>{index + 1}</Text>
          <Text style={[styles.muted, styles.grow, ui.step, { color: color.ink }]}>{step}</Text>
        </View>
      ))}
    </ListGroup>
  );
}

/** On the phone: it reads the code of the computer, and from then on it is told here how it goes. */
function PhoneSync({ sync }) {
  const { styles } = useFolioTheme();
  const status = useSyncExternalStore(sync.subscribe, sync.get);
  const now = useClock(true, 30_000);
  const [message, setMessage] = useState('');
  const { state, name, trouble, clashes } = status;

  async function scan() {
    setMessage('');
    let text;
    try {
      text = await scanQr();
    } catch (error) {
      setMessage(error.message);
      return;
    }
    if (!text) return;
    const link = parseSyncLink(text);
    if (!link) setMessage('Ese código no es el del PC. Está en Ondarco para Windows, en Ajustes › Sincronizar con el móvil.');
    else if (await sync.pair(link)) success();
  }
  function leave() {
    showAlert('¿Dejar de sincronizar?', `El móvil y «${name}» se quedan con lo que tienen ahora y cada uno sigue por su lado.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Dejar de sincronizar', style: 'destructive', onPress: () => { sync.forget().catch(() => {}); } },
    ]);
  }

  if (state === 'off') {
    const said = message || troubles[trouble];
    return (
      <>
        <Text style={[styles.muted, ui.lead]}>Las mismas playlists, favoritos y archivos en el móvil y en el PC.</Text>
        <Steps steps={['Abre Ondarco en el PC y entra en Ajustes › Sincronizar con el móvil.', 'Conecta los dos a la misma Wi‑Fi.', 'Escanea el código que aparece en su pantalla.']} />
        <View style={ui.action}><ActionButton icon="maximize" strong onPress={scan}>Escanear el código</ActionButton></View>
        {said ? <Text accessibilityLiveRegion="polite" style={[styles.notice, ui.said]}>{said}</Text> : null}
        <Text style={[styles.faint, ui.footer]}>La primera vez se junta lo que hay en los dos, sin borrar nada. Va directo del uno al otro por tu Wi‑Fi, cifrado y sin pasar por internet.</Text>
      </>
    );
  }
  const busy = state === 'pairing' || state === 'working';
  return (
    <>
      <ListGroup footer="Se pone al día solo mientras Ondarco está abierta en los dos y en la misma Wi‑Fi. Lo que cambies, borres o importes en uno cambia también en el otro. Los ajustes son de cada uno.">
        <SettingRow key="computer" icon="monitor" accent label={name} detail={phaseOf(status, now)} />
        {state === 'pairing' ? null : state === 'lost' ? <SettingRow key="scan" icon="maximize" label="Escanear el código" onPress={scan} />
          : <SettingRow key="now" icon="refresh-cw" label="Sincronizar ahora" disabled={busy} onPress={() => { sync.syncNow().catch(() => {}); }} />}
      </ListGroup>
      <View style={ui.gap} />
      {clashes.length ? (
        <View>
          <ListGroup footer="Eran distintos en el móvil y en el PC, y solo puede quedar uno. Todo lo demás se ha juntado.">
            {clashes.map(clash => {
              const { label, detail } = clashText(clash);
              return <SettingRow key={label + detail} icon="git-merge" label={label} detail={detail} />;
            })}
            <SettingRow key="read" icon="check" accent label="Entendido" onPress={sync.readClashes} />
          </ListGroup>
          <View style={ui.gap} />
        </View>
      ) : null}
      <ListGroup>
        <SettingRow key="leave" icon="x-circle" label={state === 'pairing' ? 'Cancelar' : 'Dejar de sincronizar'} destructive
          onPress={state === 'pairing' ? () => { sync.cancel().catch(() => {}); } : leave} />
      </ListGroup>
      {message ? <Text accessibilityLiveRegion="polite" style={[styles.notice, ui.said]}>{message}</Text> : null}
    </>
  );
}

/** On the computer: the code to read, or the phones that have read it. */
function ComputerSync({ sync }) {
  const { styles, color } = useFolioTheme();
  const status = useSyncExternalStore(sync.subscribe, sync.get);
  const now = useClock(true, 30_000);
  const [another, setAnother] = useState(false);
  useEffect(() => sync.open(), [sync]);
  const { on, failed, key, port, hosts, name, devices } = status;
  const code = useMemo(() => (on && key && hosts.length ? qrImage(syncLink({ key, port, hosts, name })) : null), [on, key, port, hosts, name]);
  const count = devices.length;
  // The phone that has just come takes the place of the code.
  const [known, setKnown] = useState(count);
  if (count !== known) {
    setKnown(count);
    setAnother(false);
  }

  function remove(device) {
    showAlert(`¿Quitar «${device.name}»?`, 'Dejará de sincronizarse con este PC, y los demás siguen igual. Cada uno se queda con lo que tiene ahora.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => { sync.remove(device.id).catch(() => {}); } },
    ]);
  }
  function leave() {
    showAlert('¿Dejar de sincronizar?', 'El PC y el móvil se quedan con lo que tienen ahora y cada uno sigue por su lado. Para volver a unirlos, escanea el código nuevo.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Dejar de sincronizar', style: 'destructive', onPress: () => { sync.forget().catch(() => {}); } },
    ]);
  }

  return (
    <>
      {count ? (
        <View>
          <ListGroup footer="Se pone al día solo mientras Ondarco está abierta en los dos y en la misma Wi‑Fi: aquí basta con que esté junto al reloj. Lo que cambies, borres o importes en uno cambia también en el otro. Los ajustes son de cada uno.">
            {devices.map(device => (
              <SettingRow key={device.id} icon="smartphone" accent label={device.name} detail={lastTime(device.at, now)} onPress={count > 1 ? () => remove(device) : undefined} />
            ))}
            {another ? null : <SettingRow key="another" icon="plus" label="Añadir otro móvil" onPress={() => setAnother(true)} />}
          </ListGroup>
          {failed ? <Text accessibilityLiveRegion="polite" style={[styles.notice, ui.said]}>{troubles.shut}</Text> : null}
          <View style={ui.gap} />
          <ListGroup><SettingRow key="leave" icon="x-circle" label="Dejar de sincronizar" destructive onPress={leave} /></ListGroup>
        </View>
      ) : null}
      {!count || another ? (
        <View style={[ui.code, count > 0 && ui.below]}>
          <View style={ui.tile}>
            {code ? <Image accessibilityLabel="Código QR para sincronizar el móvil" source={{ uri: code }} contentFit="contain" style={ui.picture} /> : <View style={ui.picture} />}
          </View>
          <Text style={[styles.trackTitle, ui.name]}>{name}</Text>
          <Text style={[styles.muted, ui.centred]}>{failed ? troubles.shut
            : on && !hosts.length ? 'Este PC no está en ninguna red. Conéctalo a la Wi‑Fi del móvil.' : 'Sirve para un solo móvil y cambia cada cinco minutos. No lo compartas: abre tu biblioteca.'}</Text>
        </View>
      ) : null}
      {!count || another ? (
        <View>
          <Steps steps={['Si Windows pregunta por la red, pulsa Permitir.', 'Conecta el móvil a la misma Wi‑Fi que este PC.', 'En el móvil, abre Ondarco y entra en Ajustes › Sincronizar con el PC.', 'Pulsa Escanear el código y apunta a la pantalla.']} />
          <Text style={[styles.faint, ui.footer, { color: color.faint }]}>La primera vez se junta lo que hay en los dos, sin borrar nada. Va directo del uno al otro por tu Wi‑Fi, cifrado y sin pasar por internet.</Text>
        </View>
      ) : null}
    </>
  );
}

/** "Sincronizar": the same library on the phone and on the computer, by a code one shows and the other reads (src/sync). */
export function SyncPage({ sync }) {
  return windows ? <ComputerSync sync={sync} /> : <PhoneSync sync={sync} />;
}

const ui = StyleSheet.create({
  lead: { marginBottom: spacing.lg },
  number: { width: 20, textAlign: 'center', fontFamily: fonts.mono, fontSize: 15, lineHeight: 20 },
  step: { marginTop: 0, lineHeight: 19 },
  action: { marginTop: spacing.xl },
  said: { marginTop: spacing.sm },
  footer: { marginTop: spacing.lg, marginHorizontal: spacing.xs },
  gap: { height: spacing.xl },
  code: { alignItems: 'center', paddingBottom: spacing.xl },
  below: { paddingTop: spacing.xxl },
  // White, whatever the theme is: it is read by a camera.
  tile: { width: '100%', maxWidth: 296, backgroundColor: '#FFFFFF', borderRadius: corner.xl, borderCurve: 'continuous', padding: spacing.sm },
  picture: { width: '100%', aspectRatio: 1 },
  name: { marginTop: spacing.lg, textAlign: 'center' },
  centred: { textAlign: 'center', maxWidth: 296 },
});
