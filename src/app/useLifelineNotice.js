import { useEffect } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { showAlert } from '../components/AppAlert.js';
import { lifeline, onLifeline, refreshLifeline } from '../services/lifeline.js';
import { appName } from './branding.js';

const lastKey = 'folio.lifeline.notice';
const halfDay = 12 * 3600_000;

/** Says once what the file of the app has to say to everybody (services/lifeline.js), and looks at the file again when one comes back to the app. */
export function useLifelineNotice() {
  useEffect(() => {
    let active = true;
    async function tell() {
      const { notice } = lifeline();
      if (!notice) return;
      const last = await AsyncStorage.getItem(lastKey).catch(() => null);
      if (!active || last === notice.id) return;
      await AsyncStorage.setItem(lastKey, notice.id).catch(() => {});
      if (active) showAlert(appName, notice.text);
    }
    tell();
    const stop = onLifeline(tell);
    const back = AppState.addEventListener('change', state => { if (state === 'active') refreshLifeline({ every: halfDay }); });
    return () => {
      active = false;
      stop();
      back.remove();
    };
  }, []);
}
