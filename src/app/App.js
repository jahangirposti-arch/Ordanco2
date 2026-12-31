import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { useCatalogConnection } from '../catalog/catalogSession.js';
import { initialLibrary } from '../library/listeningLibrary.js';
import { setLivingCovers } from '../components/LivingCover.js';
import { loadDeviceLibrary, saveDeviceLibrary } from '../library/deviceLibrary.js';
import { readAhead } from '../library/readAhead.js';
import { FolioTheme, palettes, useAppearance } from '../theme/appearance.js';
import { stylesFor, themedStyles } from '../theme/styles.js';
import { fonts, strongPalette } from '../theme/tokens.js';
import { startYouTubeSession } from '../services/youtubeSession.js';
import { ErrorBoundary } from './ErrorBoundary.js';
import { Listener } from './Listener.js';
import { revealTheme } from './themeFade.js';
import { useOpening } from './useOpening.js';
import { keepQueries, restoreQueries } from './queryPersistence.js';

// The brand faces, bundled with the app (SIL Open Font License, see assets/fonts), and the icons that are everywhere: an icon whose
// letters are not there yet is an empty place for a moment.
const displayFonts = {
  ...Feather.font,
  ...Ionicons.font,
  [fonts.display]: require('../../assets/fonts/InstrumentSerif-Regular.ttf'),
  [fonts.displayItalic]: require('../../assets/fonts/InstrumentSerif-Italic.ttf'),
  [fonts.mono]: require('../../assets/fonts/IBMPlexMono-Medium.ttf'),
};

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 120000, gcTime: 900000, retry: 1 } } });
// The library is read while the rest gets ready. A read that fails is told by the app, which can try again.
const storedLibrary = readAhead(loadDeviceLibrary);
// What YouTube Music answered last time, and the YouTube identity and links, are read back before anything asks
// YouTube again, and the app opens with its library, its theme and the song you left. A slow read never holds it for more than
// a moment.
const restored = Promise.race([
  Promise.all([restoreQueries(queryClient), startYouTubeSession(), storedLibrary.ready]),
  new Promise(resolve => setTimeout(resolve, 1500)),
]);

export default function App() {
  useCatalogConnection(queryClient);
  const [cacheReady, setCacheReady] = useState(false);
  useEffect(() => {
    let active = true;
    restored.finally(() => { if (active) setCacheReady(true); });
    const stop = keepQueries(queryClient);
    return () => {
      active = false;
      stop();
    };
  }, []);
  // Bundled files load in a few milliseconds; if one fails the app continues with the platform face.
  const [fontsLoaded, fontError] = useFonts(displayFonts);
  const [library, setLibrary] = useState(initialLibrary);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retryStorage = useCallback(() => setAttempt(previous => previous + 1), []);
  const updateLibrary = useCallback(update => {
    if (ready) setLibrary(update);
  }, [ready]);
  const { preferences } = library;
  const { scheme, reduceMotion, systemReduceMotion, systemReduceTransparency, systemHighContrast, solidSurfaces, highContrast, screenReaderEnabled } = useAppearance(preferences.theme, preferences);
  const ambient = preferences.ambientPlayer !== false;
  const { bigControls = false, largeLyrics = false, livingCovers = true, nightTheme = 'dark' } = preferences;
  useOpening(ready, preferences.theme, nightTheme);
  useEffect(() => { revealTheme(); }, [scheme]);
  useEffect(() => { setLivingCovers(livingCovers && !reduceMotion); }, [livingCovers, reduceMotion]);
  const theme = useMemo(() => {
    const color = highContrast ? strongPalette(palettes[scheme]) : palettes[scheme];
    return {
      scheme, appScheme: scheme, reduceMotion, systemReduceMotion, systemReduceTransparency, systemHighContrast, solidSurfaces, highContrast, screenReaderEnabled, ambient,
      bigControls, largeLyrics, livingCovers, nightTheme, color, styles: highContrast ? stylesFor(color) : themedStyles[scheme],
    };
  }, [scheme, reduceMotion, systemReduceMotion, systemReduceTransparency, systemHighContrast, solidSurfaces, highContrast, screenReaderEnabled, ambient, bigControls, largeLyrics, livingCovers, nightTheme]);
  useEffect(() => {
    if (ready) return;
    const controller = new AbortController();
    storedLibrary.take().then(stored => {
      if (controller.signal.aborted) return;
      setLibrary(stored);
      setStorageError(false);
      setReady(true);
    }).catch(() => { if (!controller.signal.aborted) setStorageError(true); });
    return () => controller.abort();
  }, [attempt, ready]);
  useEffect(() => {
    if (!ready) return;
    let current = true;
    saveDeviceLibrary(library).then(
      () => { if (current) setStorageError(false); },
      () => { if (current) setStorageError(true); },
    );
    return () => { current = false; };
  }, [attempt, ready, library]);
  if ((!fontsLoaded && !fontError) || !cacheReady) return null;
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><QueryClientProvider client={queryClient}>
    <FolioTheme.Provider value={theme}><ErrorBoundary><Listener library={library} setLibrary={updateLibrary} ready={ready}
      storageError={storageError} onRetryStorage={retryStorage} /></ErrorBoundary></FolioTheme.Provider>
  </QueryClientProvider></SafeAreaProvider></GestureHandlerRootView>;
}
