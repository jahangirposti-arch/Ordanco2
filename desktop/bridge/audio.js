import { useEffect, useState } from 'react';
import { Deck } from './deck.js';
import { describe, follow, leave, putOn } from './mediaSession.js';

/** expo-audio, on Windows: only what the app uses of it, with the same names. */
class AudioPlayer extends Deck {
  constructor(source, updateInterval) {
    super(updateInterval);
    if (source) this.replace(source);
  }

  report(extra) {
    super.report(extra);
    follow(this);
  }

  setActiveForLockScreen(active, metadata, options) { putOn(this, active, metadata, options); }

  updateLockScreenMetadata(metadata) { describe(metadata); }

  clearLockScreenControls() { leave(); }
}

export function useAudioPlayer(source = null, { updateInterval = 500 } = {}) {
  const [player] = useState(() => new AudioPlayer(source, updateInterval));
  useEffect(() => () => player.release(), [player]);
  return player;
}

/** A computer has no silent switch nor calls that cut the music. */
export async function setAudioModeAsync() {}
