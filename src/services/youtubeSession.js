import AsyncStorage from '@react-native-async-storage/async-storage';
import { getIpAddressAsync, getNetworkStateAsync } from 'expo-network';
import { attachLifeline, detachLifeline } from './lifeline.js';
import { attachVersions, forgetVersions } from './songVersions.js';
import { attachAudioSession, learnVisitorIdentity, onVisitorIdentity, resetAudioState, warmYouTube } from './youtubeAudio.js';

/**
 * What the YouTube services need from the device, plugged in once when the app opens: the visitor identity kept
 * from the last launch (YouTube sees the same device coming back, as a browser keeps its cookie), the identity of
 * the current connection (stream links only play from the connection they were issued to) and storage for links, and which
 * recording is heard of the songs that come by their videos (songVersions.js). And what the app reads from its repository to be
 * put right without a new version (lifeline.js), which says who it is for YouTube.
 */
const identityKey = 'folio.youtube.visitor.v1';
const networkMemo = 5000;
let network = { at: 0, value: '' };

async function networkIdentity() {
  if (Date.now() - network.at < networkMemo) return network.value;
  const [state, address] = await Promise.all([getNetworkStateAsync(), getIpAddressAsync()]);
  const value = state?.type && address && address !== '0.0.0.0' ? state.type + ':' + address : '';
  network = { at: Date.now(), value };
  return value;
}

let started = null;

export function startYouTubeSession() {
  started ??= (async () => {
    attachVersions({ storage: AsyncStorage });
    await attachLifeline({ storage: AsyncStorage });
    const kept = await AsyncStorage.getItem(identityKey).catch(() => null);
    if (kept) learnVisitorIdentity(kept);
    onVisitorIdentity(value => { AsyncStorage.setItem(identityKey, value).catch(() => {}); });
    await attachAudioSession({ networkIdentity, storage: AsyncStorage });
    // Not waited for: it only saves the first song the time to connect.
    warmYouTube().catch(() => {});
  })().catch(() => {});
  return started;
}

/** Forget the links and who the app was for YouTube. What is stored is erased apart; then, `startYouTubeSession` begins again. */
export function forgetYouTubeSession() {
  resetAudioState();
  forgetVersions();
  detachLifeline();
  started = null;
}
