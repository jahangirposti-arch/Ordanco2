import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAudioPlayer } from 'expo-audio';
import { clipOf } from '../library/discoverFeed.js';
import { asHeard } from '../services/songVersions.js';
import { soundingVideoId } from '../services/youtubeData.js';
import { forgetAudioLink } from '../services/youtubePlayback.js';
import { chorusParts, replayedPart } from './chorusParts.js';
import { mayHaveLyrics } from './lyricLines.js';
import { lyricsOptions } from './LyricsView.js';
import { createPreviews } from './previewDecks.js';
import { mostReplayedQuery } from './useChorus.js';
import { normalizedGain, resolveSource } from './usePlayback.js';

const deck = { updateInterval: 250, downloadFirst: false };

/** What is to be heard of a song: its chorus, as the player marks it (useChorus), and with the same answers. */
async function findClip(client, track, duration) {
  const lyrics = mayHaveLyrics(track) ? await client.fetchQuery(lyricsOptions(track, duration || undefined)).catch(() => null) : null;
  const sung = chorusParts(lyrics?.lines ?? [], track.title);
  if (sung.length) return clipOf(sung, duration);
  const videoId = soundingVideoId(track);
  const moments = videoId ? await client.fetchQuery(mostReplayedQuery(videoId)).catch(() => null) : null;
  return clipOf(moments ? replayedPart(moments) : [], duration);
}

/**
 * The two players of Descubrir (previewDecks.js), for as long as its page is there. They play at the `volume` of the app and as it
 * is set to: `quality`, whether songs are brought to the same loudness (`even`), and `lean` when data are being saved.
 */
export function usePreviews({ volume, quality, even, lean }) {
  const client = useQueryClient();
  const one = useAudioPlayer(null, deck);
  const other = useAudioPlayer(null, deck);
  const [{ previews, setting }] = useState(() => {
    const setting = { quality, even };
    return { setting, previews: createPreviews({
      players: [one, other],
      resolve: (track, signal) => resolveSource(track, signal, { localTracks: [], audioQuality: setting.quality }),
      findClip: (track, duration) => findClip(client, asHeard(track), duration),
      gainOf: loudness => normalizedGain(loudness, setting.even),
      forget: forgetAudioLink,
    }) };
  });
  useEffect(() => { Object.assign(setting, { quality, even }); }, [even, quality, setting]);
  useEffect(() => previews.adjust({ volume, ahead: !lean }), [lean, previews, volume]);
  useEffect(() => () => previews.release(), [previews]);
  return previews;
}
