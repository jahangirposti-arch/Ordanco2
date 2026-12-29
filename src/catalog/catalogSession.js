import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { onlineManager, focusManager, useQuery } from '@tanstack/react-query';
import { audiusProvider, getRemoteTracks } from './musicProvider.js';
import { remoteCatalogId } from './remoteCatalog.js';
import { hydrateLibrary, isYouTubeArtistId, isYouTubeCollectionId } from '../library/listeningLibrary.js';
import { youtubeMusicProvider } from './providers/youtubeMusic.js';

export function useCatalogConnection(client) {
  useEffect(() => {
    let active = true;
    let lastValidated;
    const update = state => {
      if (!active) return;
      // A connected Wi-Fi network can reach the provider even when it blocks the OS connectivity probe.
      const online = state.isConnected ?? state.isInternetReachable;
      if (typeof online === 'boolean') onlineManager.setOnline(online);
      if (lastValidated === false && state.isInternetReachable === true) {
        client.invalidateQueries({ type: 'active' });
      }
      lastValidated = state.isInternetReachable;
    };
    const connection = addNetworkStateListener(update);
    getNetworkStateAsync().then(update).catch(() => {});
    const focus = AppState.addEventListener('change', state => focusManager.setFocused(state === 'active'));
    return () => { active = false; connection.remove(); focus.remove(); };
  }, [client]);
}

async function fetchItems(ids, load, signal) {
  const results = [];
  let responses = 0;
  let failure;
  for (let i = 0; i < ids.length; i += 3) {
    const batch = await Promise.allSettled(ids.slice(i, i + 3).map(id => load(id, signal)));
    for (const item of batch) {
      if (item.status === 'rejected') failure = item.reason;
      else {
        responses++;
        if (item.value) results.push(item.value);
      }
    }
    if (signal.aborted) throw failure ?? new Error('Consulta cancelada');
  }
  if (!responses && failure) throw failure;
  return results;
}

export function useLibraryCatalog(library, setLibrary) {
  const trackIds = useMemo(() => [...new Set([...library.onlineTracks.map(t => t.id),
    ...library.history.map(e => e.track.id)].filter(id => {
    const provider = remoteCatalogId(id);
    // The songs of Deezer keep their details on the device.
    return provider && provider !== 'retired' && provider !== 'deezer';
  }))].sort(), [library.onlineTracks, library.history]);
  const artistIds = useMemo(() => library.followedArtists.map(a => a.id).filter(id => !id.startsWith('musicbrainz:') && !isYouTubeArtistId(id)).sort(), [library.followedArtists]);
  const albumIds = useMemo(() => library.savedAlbums.map(a => a.id).filter(id => !id.startsWith('musicbrainz:') && !isYouTubeCollectionId(id)).sort(), [library.savedAlbums]);
  // YouTube Music entries keep their details on the device; only ones saved before that are looked up again.
  const youtubeArtistIds = useMemo(() => library.followedArtists.filter(a => isYouTubeArtistId(a.id) && !a.name).map(a => a.id).sort(), [library.followedArtists]);
  const youtubeAlbumIds = useMemo(() => library.savedAlbums.filter(a => isYouTubeCollectionId(a.id) && !a.title).map(a => a.id).sort(), [library.savedAlbums]);
  const tracks = useQuery({queryKey:['saved-tracks', trackIds], enabled: !!trackIds.length,
    queryFn: ({signal}) => getRemoteTracks(trackIds, signal)});
  const artists = useQuery({queryKey:['followed-artists', artistIds], enabled: !!artistIds.length,
    queryFn: ({signal}) => fetchItems(artistIds, audiusProvider.getArtist, signal)});
  const albums = useQuery({queryKey:['saved-albums', albumIds], enabled: !!albumIds.length,
    queryFn: ({signal}) => fetchItems(albumIds, audiusProvider.getCollection, signal)});
  const youtubeArtists = useQuery({queryKey:['followed-youtube-artists', youtubeArtistIds], enabled: !!youtubeArtistIds.length,
    queryFn: ({signal}) => fetchItems(youtubeArtistIds, youtubeMusicProvider.getArtist, signal)});
  const youtubeAlbums = useQuery({queryKey:['saved-youtube-albums', youtubeAlbumIds], enabled: !!youtubeAlbumIds.length,
    queryFn: ({signal}) => fetchItems(youtubeAlbumIds, youtubeMusicProvider.getCollection, signal)});
  useEffect(() => {
    const artistList = [...(artists.data ?? []), ...(youtubeArtists.data ?? [])];
    const albumList = [...(albums.data ?? []), ...(youtubeAlbums.data ?? [])];
    if (tracks.data || artistList.length || albumList.length) setLibrary(previous =>
      hydrateLibrary(previous, {tracks:tracks.data, artists:artistList, collections:albumList}));
  }, [setLibrary, tracks.data, artists.data, albums.data, youtubeArtists.data, youtubeAlbums.data]);
  return tracks.data;
}
