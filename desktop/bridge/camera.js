import { openStage } from '../../src/desk/stage.js';

/**
 * expo-camera, on Windows: only its scanner of codes, which is a sheet of the app (src/desk/ScanSheet.js) as on a phone it is one
 * of the system.
 */
const listeners = new Set();
const closed = () => Object.assign(new Error('Closed'), { code: 'ERR_SCANNING_CLOSED' });

export const CameraView = Object.freeze({
  isModernBarcodeScannerAvailable: true,
  onModernBarcodeScanned: listener => {
    listeners.add(listener);
    return { remove: () => { listeners.delete(listener); } };
  },
  /** It ends with a code, which is told apart, or with an error when it is closed without one. */
  launchScanner: () => new Promise((resolve, reject) => {
    openStage('scan', {
      onCode: data => {
        resolve(undefined);
        for (const listener of [...listeners]) listener({ data, type: 'qr' });
      },
      onLeave: () => reject(closed()),
    });
  }),
  dismissScanner: async () => {},
});
// Windows asks by itself, when the sheet opens the camera.
export const Camera = Object.freeze({ requestCameraPermissionsAsync: async () => ({ granted: true }) });
