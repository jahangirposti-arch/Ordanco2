import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { WebView } from 'react-native-webview';
import { useNetworkState } from 'expo-network';
import { Artwork, artworkSource } from '../components/Artwork.js';
import { embedOrigin, rejectYouTubeVideo, resolveYouTubeRecording } from '../services/youtubePlayback.js';
import { useFolioTheme } from '../theme/appearance.js';
import { videoLayout } from '../theme/layout.js';
import { blur } from '../theme/tokens.js';
import { PlayerScreen } from './PlayerScreen.js';
import { youtubeDocument } from './youtubeEmbed.js';

// YouTube requires the embedded player to stay visible and at least 200 × 200 points.
const minimumPlayer = 200;
const unavailableErrors = [2, 5, 100, 101, 150];

function openExternal(url) {
  try {
    const { protocol } = new URL(url);
    if (protocol === 'https:') Linking.openURL(url).catch(() => {});
  } catch { /* Malformed links cannot leave the embed. */ }
}

function Embed({ ref, videoId, start, sample, suspend, fail, onReady }) {
  const webView = useRef(null);
  const [startPosition] = useState(start);
  const source = useMemo(() => ({ html: youtubeDocument(videoId, startPosition, embedOrigin), baseUrl: embedOrigin + '/' }), [videoId, startPosition]);
  const [ready, setReady] = useState(false);
  useImperativeHandle(ref, () => ({
    command(name, value) {
      const call = 'window.folioCommand && window.folioCommand(' + JSON.stringify(name) + ',' + JSON.stringify(value ?? null) + '); true;';
      webView.current?.injectJavaScript(call);
    },
  }), []);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => fail('El reproductor tardó demasiado en responder.'), 20000);
    return () => clearTimeout(timer);
  }, [ready, fail]);
  // The cover stays visible underneath until YouTube's player is ready.
  return <WebView ref={webView} style={ui.embed} containerStyle={[StyleSheet.absoluteFill, { opacity: ready ? 1 : 0 }]} source={source}
    originWhitelist={['https://*', 'about:blank']} allowsInlineMediaPlayback allowsFullscreenVideo={false} allowsPictureInPictureMediaPlayback={false}
    mediaPlaybackRequiresUserAction={false} javaScriptEnabled allowsBackForwardNavigationGestures={false}
    scrollEnabled={false} bounces={false} overScrollMode="never"
    onShouldStartLoadWithRequest={request => {
      if (request.isTopFrame === false || request.url === 'about:blank' || request.url === embedOrigin + '/' || request.url === embedOrigin) return true;
      if (/^https:\/\/www\.youtube\.com\/embed\//.test(request.url)) return true;
      openExternal(request.url);
      return false;
    }}
    onOpenWindow={event => openExternal(event.nativeEvent.targetUrl)}
    onError={() => fail('No se pudo abrir el reproductor. Comprueba tu conexión.')}
    onRenderProcessGone={() => fail('El reproductor se ha cerrado.')}
    onContentProcessDidTerminate={() => fail('El reproductor se ha cerrado.')}
    onMessage={event => {
      let data;
      try { data = JSON.parse(event.nativeEvent.data); } catch { return; }
      if (!data || data.videoId !== videoId) return;
      if (data.ready) { setReady(true); onReady(); }
      else if (data.otherVideo) suspend();
      else if (data.error) fail(data.error === 153 ? 'No se pudo identificar la aplicación.'
        : 'Esta canción no se puede reproducir aquí.', unavailableErrors.includes(data.error));
      else sample(data);
    }} />;
}

/** The cover fills the player area until YouTube plays, and again whenever the player is not on screen. */
function Stage({ track, width, height, loading, children }) {
  const { color, solidSurfaces } = useFolioTheme();
  const backdrop = solidSurfaces ? null : artworkSource(track, 120);
  return (
    <View style={[ui.stage, { width, height, backgroundColor: color.dark }]}>
      {backdrop ? <Image accessible={false} source={backdrop} contentFit="cover" cachePolicy="memory" style={ui.backdrop}
        blurRadius={Platform.OS === 'ios' ? blur.ambientIOS : blur.ambientAndroid} /> : null}
      <View style={[StyleSheet.absoluteFill, ui.centered, ui.veil]}>
        <Artwork track={track} size={height} highResolution radius={0} />
      </View>
      {loading ? <View style={[StyleSheet.absoluteFill, ui.centered]}>
        <ActivityIndicator accessibilityLabel="Cargando" size="large" color="#fff" />
      </View> : null}
      {children}
    </View>
  );
}

export function YouTubePlayer({ audio, layout: window, presented = true, ...screen }) {
  const layout = useMemo(() => videoLayout(window), [window]);
  const { track, session, sampleVideo, suspendVideo } = audio;
  const revision = session.revision;
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const [attempt, setAttempt] = useState(0);
  // Why the player is held off screen: 'background' after leaving the app, 'listener' after cancelling a load.
  const [held, setHeld] = useState(null);
  const [embedReady, setEmbedReady] = useState(null);
  const refused = useRef(0);
  const embed = useRef(null);
  const playingRef = useRef(false);
  const resumeOnReturn = useRef(false);
  useEffect(() => { playingRef.current = audio.status.playing; }, [audio.status.playing]);
  // The parent keys this surface by queue revision. Credits may improve during playback.
  const [initialTrack] = useState(track);
  const [response, setResponse] = useState(null);
  const result = response?.attempt === attempt ? response : null;

  // Leaving the app pauses YouTube, as its terms require; coming back resumes if it was playing.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      const visible = state !== 'background';
      setForeground(visible);
      if (!visible) {
        resumeOnReturn.current = playingRef.current;
        suspendVideo(revision);
        setHeld(reason => reason ?? 'background');
      } else if (resumeOnReturn.current) {
        resumeOnReturn.current = false;
        setHeld(null);
      }
    });
    return () => { subscription.remove(); suspendVideo(revision); };
  }, [revision, suspendVideo]);
  useEffect(() => {
    if (offline) suspendVideo(revision);
    if (!foreground || offline) return;
    const abort = new AbortController();
    resolveYouTubeRecording(initialTrack, abort.signal).then(videoId => {
      if (abort.signal.aborted) return;
      setResponse(videoId ? { videoId, attempt } : { attempt, error: refused.current
        ? 'Las versiones de esta canción no permiten reproducirse aquí.'
        : 'No encontramos esta canción con el mismo título, artista y duración.' });
    }).catch(error => {
      if (!abort.signal.aborted) setResponse({ attempt, error: /^(?:YouTube|Faltan? |No se pudo consultar YouTube)/.test(error?.message)
        ? error.message : 'No se pudo consultar el catálogo. Comprueba tu conexión e inténtalo de nuevo.' });
    });
    return () => abort.abort();
  }, [initialTrack, foreground, offline, revision, suspendVideo, attempt]);
  const videoId = result?.videoId;
  const fail = useCallback((message, unavailable = false) => {
    suspendVideo(revision);
    if (unavailable && videoId) {
      // Try the next matching upload before telling the listener.
      refused.current += 1;
      rejectYouTubeVideo(initialTrack, videoId).finally(() => setAttempt(n => n + 1));
      return;
    }
    setResponse({ attempt, error: message });
  }, [revision, suspendVideo, initialTrack, videoId, attempt]);
  const sample = useCallback(data => sampleVideo(revision, data), [revision, sampleVideo]);
  const suspend = useCallback(() => suspendVideo(revision), [revision, suspendVideo]);
  const markReady = useCallback(() => setEmbedReady(videoId), [videoId]);

  const fits = layout.playerWidth >= minimumPlayer;
  const paused = audio.videoSuspended || !!held;
  const showEmbed = presented && foreground && !offline && fits && !!videoId && !paused;
  const ready = showEmbed && embedReady === videoId;
  const searching = !result && !offline && foreground;
  const loading = (searching && !held) || (showEmbed && !ready);
  const playing = showEmbed && audio.status.playing;

  const togglePlayback = useCallback(() => {
    if (result?.error) { setAttempt(n => n + 1); return; }
    if (ready) { embed.current?.command(playing ? 'pause' : 'play'); return; }
    if (paused) {
      setHeld(null);
      if (audio.videoSuspended) audio.togglePlayback();
      return;
    }
    // Cancel a search or a player that has not started.
    if (loading) {
      suspendVideo(revision);
      setHeld('listener');
    }
  }, [result, ready, playing, paused, loading, audio, suspendVideo, revision]);
  const seekTo = useCallback((seconds, at) => {
    if (ready && (at === undefined || at === revision) && Number.isFinite(seconds)) embed.current?.command('seek', Math.max(0, seconds));
  }, [ready, revision]);

  const notice = offline ? 'Sin conexión. Esta canción necesita internet.'
    : result?.error ? result.error
      : !fits ? 'Amplía la ventana para reproducir esta canción.'
        : searching ? 'Buscando la canción…'
          : held === 'background' && !audio.videoSuspended ? 'El vídeo se pausa al salir de la app.'
            : audio.videoReason ? 'Suena el vídeo: el audio no está disponible ahora.' : '';
  const player = {
    ...audio,
    format: { label: 'Vídeo', lossless: false },
    canSeek: ready && audio.status.duration > 0,
    seekTo,
    togglePlayback,
    playIcon: result?.error ? 'rotate-ccw' : playing || loading ? 'pause' : 'play',
    playLabel: result?.error ? 'Reintentar' : loading ? 'Cancelar carga' : playing ? 'Pausar' : 'Reproducir',
    playbackNotice: notice,
    // Why the audio-only player handed over, for whoever asks: a failure can still be diagnosed.
    noticeDetail: notice && !offline && !result?.error ? audio.videoReason : '',
  };
  const renderStage = size => {
    const width = Math.min(layout.playerWidth, Math.max(minimumPlayer, size));
    const height = Math.max(minimumPlayer, Math.round(width * 9 / 16));
    return <Stage track={track} width={width} height={height} loading={loading}>
      {showEmbed ? <Embed key={videoId} ref={embed} videoId={videoId} start={audio.status.currentTime}
        sample={sample} suspend={suspend} fail={fail} onReady={markReady} /> : null}
    </Stage>;
  };
  return <PlayerScreen {...screen} audio={player} layout={layout} renderStage={renderStage} />;
}

const ui = StyleSheet.create({
  stage: { alignSelf: 'center', borderRadius: 12, overflow: 'hidden' },
  embed: { flex: 1, backgroundColor: '#000' },
  backdrop: { ...StyleSheet.absoluteFill, opacity: .7, transform: [{ scale: 1.3 }] },
  veil: { backgroundColor: 'rgba(0,0,0,.28)' },
  centered: { alignItems: 'center', justifyContent: 'center' },
});
