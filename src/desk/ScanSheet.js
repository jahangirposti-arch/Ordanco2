import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { readCode } from './codes.js';
import { DeskKey } from './DeskKey.js';
import { DeskSheet } from './DeskSheet.js';

// Between one look at what the camera sees and the next.
const pause = 160;
const problems = {
  NotFoundError: 'Este ordenador no tiene cámara.',
  NotAllowedError: 'Windows no deja usar la cámara. Se permite en Configuración, Privacidad y seguridad, Cámara.',
  NotReadableError: 'Otro programa está usando la cámara.',
};
const pictures = /^image\//;

/** The camera, until what it returns is called. `onFrame` is given its picture over and over. */
function watchCamera(video, id, { onOpen, onFrame, onFail }) {
  let over = false;
  let timer = 0;
  /** @type {MediaStream | null} */
  let stream = null;
  const stop = () => { for (const track of stream?.getTracks() ?? []) track.stop(); };
  const look = async () => {
    if (over) return;
    await onFrame(video).catch(() => {});
    if (!over) timer = window.setTimeout(look, pause);
  };
  const open = async () => {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, ...(id ? { deviceId: { exact: id } } : null) } });
    if (over) { stop(); return; }
    video.srcObject = stream;
    await video.play();
    const devices = await navigator.mediaDevices.enumerateDevices();
    if (over) return;
    onOpen(devices.filter(device => device.kind === 'videoinput'), stream.getVideoTracks()[0]?.getSettings().deviceId ?? '');
    look();
  };
  open().catch(error => { if (!over) onFail(error); });
  return () => {
    over = true;
    clearTimeout(timer);
    stop();
  };
}

/**
 * Reads a QR code as a computer can: with its camera, from a picture that is chosen or let go on the window, or from one that was
 * copied, as a screenshot. `onCode` is given its text.
 */
export function ScanSheet({ onCode, onClose }) {
  const { color } = useFolioTheme();
  const video = useRef(/** @type {HTMLVideoElement | null} */ (null));
  const picker = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [camera, setCamera] = useState('');
  const [cameras, setCameras] = useState(/** @type {MediaDeviceInfo[]} */ ([]));
  const [current, setCurrent] = useState('');
  const [problem, setProblem] = useState('');
  const [watching, setWatching] = useState(false);
  const [said, setSaid] = useState('');

  const found = useEffectEvent(text => onCode(text));
  useEffect(() => watchCamera(video.current, camera, {
    onOpen: (list, id) => { setCameras(list); setCurrent(id); setProblem(''); setWatching(true); },
    onFrame: async source => { const text = await readCode(source); if (text) found(text); },
    onFail: error => { setWatching(false); setProblem(problems[error.name] ?? 'No se pudo abrir la cámara.'); },
  }), [camera]);

  const readPicture = async file => {
    setSaid('Leyendo la imagen…');
    const text = await readCode(file).catch(() => null);
    if (text) onCode(text);
    else setSaid('No se ve ningún código QR en esa imagen.');
  };
  const bring = useEffectEvent(file => { readPicture(file); });
  useEffect(() => {
    const paste = event => {
      const file = [...event.clipboardData?.files ?? []].find(entry => pictures.test(entry.type));
      const text = event.clipboardData?.getData('text/plain').trim();
      event.preventDefault();
      if (file) bring(file);
      else if (text) found(text);
      else setSaid('No hay ninguna imagen copiada.');
    };
    // What is let go anywhere while this is open is for it.
    const over = event => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    const drop = event => {
      event.preventDefault();
      const file = [...event.dataTransfer?.files ?? []].find(entry => pictures.test(entry.type));
      if (file) bring(file);
      else setSaid('Eso no es una imagen.');
    };
    window.addEventListener('paste', paste);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('paste', paste);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const nextCamera = () => {
    const at = cameras.findIndex(device => device.deviceId === current);
    setCamera(cameras[(at + 1) % cameras.length].deviceId);
  };
  return (
    <DeskSheet title="Leer un código QR" width={520} onClose={onClose}>
      <View style={[ui.view, { backgroundColor: '#0A1514' }]}>
        {/* As in a mirror, so that it is easy to put the code in front of it. */}
        <video ref={video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', opacity: watching ? 1 : 0, transition: 'opacity 240ms ease-out' }} />
        {watching ? <View pointerEvents="none" style={ui.middle}><View style={ui.frame} /></View> : <View style={ui.middle}>
          <Feather accessible={false} name={problem ? 'camera-off' : 'camera'} size={26} color="#F6F2EBB0" />
          <Text accessibilityLiveRegion="polite" style={ui.problem}>{problem || 'Abriendo la cámara…'}</Text>
        </View>}
      </View>
      <Text accessibilityLiveRegion="polite" style={[ui.note, { color: said ? color.ink : color.soft }]}>
        {said || (watching ? 'Pon el código del móvil delante de la cámara. También puedes soltar aquí una imagen, o pegarla con Ctrl + V.' : 'Elige una imagen con el código, suéltala aquí o pégala con Ctrl + V. Vale una captura de pantalla.')}
      </Text>
      <View style={ui.keys}>
        <DeskKey icon="image" size={36} text="Elegir una imagen" label="Elegir una imagen con el código" tint={color.ink} onPress={() => picker.current?.click()} style={{ backgroundColor: alpha(color.ink, .08) }} />
        {cameras.length > 1 ? <DeskKey icon="refresh-cw" size={36} text="Otra cámara" label="Usar otra cámara" tint={color.ink} onPress={nextCamera} style={{ backgroundColor: alpha(color.ink, .08) }} /> : null}
        <input ref={picker} type="file" accept="image/*" aria-hidden="true" tabIndex={-1} style={{ display: 'none' }} onChange={event => {
          const [file] = event.target.files ?? [];
          event.target.value = '';
          if (file) readPicture(file);
        }} />
      </View>
    </DeskSheet>
  );
}

const ui = StyleSheet.create({
  view: { marginHorizontal: 20, aspectRatio: 16 / 9, borderRadius: 10, overflow: 'hidden' },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 32 },
  frame: { height: '66%', aspectRatio: 1, borderRadius: 16, borderWidth: 3, borderColor: '#F6F2EBD0' },
  problem: { color: '#F6F2EB', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  note: { fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingTop: 12 },
  keys: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },
});
