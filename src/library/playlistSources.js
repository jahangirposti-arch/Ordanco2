import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

// iPhone does not say when its scanner is closed without a code: the next scan forgets the one before.
let scanning = null;

/** The text of a QR code, read with the system's scanner; null when it is closed without one. */
export async function scanQr() {
  const { Camera, CameraView } = await import('expo-camera');
  if (!CameraView.isModernBarcodeScannerAvailable) throw new Error('Este dispositivo no puede escanear códigos. Abre el enlace de la playlist.');
  // Android's scanner belongs to Google Play and needs no permission.
  if (Platform.OS === 'ios' && !(await Camera.requestCameraPermissionsAsync()).granted) throw new Error('Permite usar la cámara en los ajustes del iPhone para escanear códigos.');
  return new Promise((resolve, reject) => {
    scanning?.remove();
    const listener = CameraView.onModernBarcodeScanned(({ data }) => {
      listener.remove();
      if (Platform.OS === 'ios') CameraView.dismissScanner().catch(() => {});
      resolve(data);
    });
    scanning = listener;
    CameraView.launchScanner({ barcodeTypes: ['qr'] }).catch(error => {
      listener.remove();
      // Android tells of a scanner that was closed as of one that failed.
      if (/SCANNING/.test(error?.code)) resolve(null);
      else reject(new Error('No se pudo abrir el escáner.'));
    });
  });
}

/** A file with a list of songs: `{ name, text }`, or null when none is chosen. */
export async function pickSongFile() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/*', 'application/csv', 'application/vnd.ms-excel', 'application/octet-stream'],
    // Android's picker grants access to the selected URI for the immediate copy.
    copyToCacheDirectory: Platform.OS !== 'android',
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  if (asset.size > 8_000_000) throw new Error('Ese archivo es demasiado grande para ser una lista de canciones.');
  const copy = FileSystem.cacheDirectory + 'song-list';
  try {
    await FileSystem.copyAsync({ from: asset.uri, to: copy });
    return { name: asset.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(), text: await FileSystem.readAsStringAsync(copy) };
  } catch {
    throw new Error('No se pudo leer ese archivo.');
  } finally {
    FileSystem.deleteAsync(copy, { idempotent: true }).catch(() => {});
  }
}
