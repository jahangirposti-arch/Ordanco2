import { useEffect, useMemo, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, measure, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useHandlers } from '../app/useHandlers.js';
import { impact } from '../components/haptics.js';
import { springs } from '../theme/tokens.js';
import { firstReel, reelAfter, songsOnReel } from './reelPlace.js';
import { swipeTurn } from './swipeTurn.js';

// What a finger gets when there is no song on that side.
const stiff = .18;
// A song that was asked for and did not come: the reel goes back to the one that plays.
const patience = 900;

/**
 * The reel of songs (reelPlace.js) that the mini player and the player draw, each in its own way: `songs` are the ones on it,
 * each in its place (`at`), and `place`, a shared value, is the place in front. It runs by itself when the song changes, and a
 * finger moves it (`useReelPan`). Without motion there is only the song that plays, on a line of its own.
 */
export function useSongReel(audio, reduceMotion) {
  const { session, canNext, skip } = audio;
  const [reel, setReel] = useState(() => firstReel(session));
  const now = reelAfter(reel, session);
  if (now !== reel) setReel(now);
  const { line, at } = now;
  const place = useSharedValue(at);
  // Where the reel is going, whoever moved it.
  const goal = useRef(at);
  const waiting = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined));
  const { go, settle } = useHandlers({
    go(delta, arrives) {
      if (arrives) {
        goal.current = at + delta;
        clearTimeout(waiting.current);
        waiting.current = setTimeout(settle, patience);
      }
      impact();
      skip(delta);
    },
    settle() {
      if (goal.current === at) return;
      goal.current = at;
      place.set(reduceMotion ? at : withSpring(at, springs.reel));
    },
  });
  useEffect(() => { settle(); }, [at, settle]);
  useEffect(() => () => clearTimeout(waiting.current), []);
  const { current, history, upNext, order, repeat, shuffle } = session;
  const songs = useMemo(() => songsOnReel({ line, at }, { current, history, upNext, order, repeat, shuffle }, reduceMotion),
    [at, current, history, line, order, reduceMotion, repeat, shuffle, upNext]);
  const before = songs[0]?.at < at;
  const after = songs.at(-1)?.at > at;
  return useMemo(() => ({ songs, place, at, before, after, canNext, go, still: reduceMotion }), [after, at, before, canNext, go, place, reduceMotion, songs]);
}

/**
 * The finger over a reel: the song goes with it, and the one beside it comes in. `reach` is how far a finger goes from one song to
 * the next one, in points, or `window` the ref of the view they go by in, as wide as that. A slow drag changes the song from
 * `distance` on and a flick from `flick` points per second. With `lift`, a shared value, it also goes up, which is `onOpen`.
 */
export function useReelPan({ place, at, before, after, canNext, go, still }, { reach = 1, window, distance, flick, lift, onOpen }) {
  const held = useSharedValue(at);
  const width = useSharedValue(1);
  // Which way the finger went first, and where the reel goes when it lifts.
  const sideways = useSharedValue(false);
  const target = useSharedValue(at);
  // The functions of a gesture that does not begin and end in one expression are only known as worklets by saying so: without it they
  // run with the rest of the app, late, and read what they have just written as it was before.
  return useMemo(() => {
    const pan = Gesture.Pan().activeOffsetX([-14, 14]);
    if (lift) pan.activeOffsetY([-14, 14]);
    else pan.failOffsetY([-18, 18]);
    return pan.onStart(event => {
      'worklet';
      sideways.set(!lift || Math.abs(event.translationX) >= Math.abs(event.translationY));
      if (!sideways.get()) return;
      width.set(Math.max(1, (window ? measure(window)?.width : reach) ?? 1));
      target.set(at);
      // Caught on its way to another song, it stays under the finger.
      cancelAnimation(place);
      held.set(place.get());
    })
      .onUpdate(event => {
        'worklet';
        if (still) return;
        if (sideways.get()) {
          const free = event.translationX < 0 ? after : before;
          const moved = held.get() - event.translationX / width.get() * (free ? 1 : stiff);
          place.set(Math.max(at - 1, Math.min(at + 1, moved)));
        } else lift?.set(Math.max(-18, Math.min(0, event.translationY * .22)));
      })
      .onEnd(event => {
        'worklet';
        if (sideways.get()) {
          const turn = swipeTurn(event.translationX, event.velocityX, distance, flick);
          if (turn === 0 || (turn > 0 && !canNext)) return;
          const arrives = turn > 0 ? after : before;
          if (arrives) target.set(at + turn);
          scheduleOnRN(go, turn, arrives);
        } else if (onOpen && (event.translationY < -36 || event.velocityY < -520)) {
          scheduleOnRN(onOpen);
        }
      })
      // Also of a touch that never became a drag, which has nothing to let go of.
      .onFinalize(event => {
        'worklet';
        if (sideways.get()) {
          sideways.set(false);
          place.set(still ? target.get() : withSpring(target.get(), { ...springs.reel, velocity: -event.velocityX / width.get() }));
        }
        lift?.set(withSpring(0, { ...springs.sheet, velocity: event.velocityY * .22 }));
      });
  }, [after, at, before, canNext, distance, flick, go, held, lift, onOpen, place, reach, sideways, still, target, width, window]);
}
