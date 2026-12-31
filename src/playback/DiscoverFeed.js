import React, { useCallback, useEffect, useEffectEvent, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, BackHandler, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { onlineManager } from '@tanstack/react-query';
import Animated, { useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { NoticeHost } from '../app/DockNotice.js';
import { useHandlers } from '../app/useHandlers.js';
import { youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { SystemBars } from '../components/SystemBars.js';
import { GlassButton } from '../components/Controls.js';
import { selection, success } from '../components/haptics.js';
import { inTitle } from '../desk/DeskKey.js';
import { buildFeed, withMore, withSimilar } from '../library/discoverFeed.js';
import { keepDiscoverMemory, readDiscoverMemory } from '../library/discoverMemory.js';
import { youtubeVideoId } from '../services/youtubeData.js';
import { useFolioTheme } from '../theme/appearance.js';
import { OnDark } from '../theme/OnDark.js';
import { curves, spacing } from '../theme/tokens.js';
import { DiscoverCard } from './DiscoverCard.js';
import { takeKeys } from './discoverKeys.js';
import { usePreviews } from './usePreviews.js';

const desk = Platform.OS === 'web';
const slide = 340;
// More songs are asked for when this many are left.
const few = 5;
// A phone that is left alone does not go on from song to song for ever.
const alone = 12;
const mostFailures = 3;
// A song that cannot be heard gives way to the next one after this long, enough to read it.
const failedRest = 1300;
// The player of the app takes a while to have the song: this one sounds until then, and no longer than this.
const handover = 6000;
// What that takes, more or less, so that the song goes on where it was.
const catchUp = .5;
// On an iPhone the first song can be pulled down to leave.
const pulledAway = 84;

const keyOf = card => card.track.id;
const empty = { feed: /** @type {import('../library/discoverFeed.js').Card[] | null} */ (null), at: 0 };

/** The songs of the page and which one it is on. */
function feedReducer(state, action) {
  const { feed, at } = state;
  if (action.type === 'start') return { feed: action.feed, at: 0 };
  if (!feed) return state;
  if (action.type === 'at') return action.at === at || !feed[action.at] ? state : { feed, at: action.at };
  const next = action.type === 'similar' ? withSimilar(feed, at, action.liked, action.songs, action.from) : withMore(feed, action.songs, action.from);
  return next === feed ? state : { feed: next, at };
}

/** Mounted, it keeps the screen on. */
function StayAwake() {
  useKeepAwake();
  return null;
}

/** On a computer its button is in the edge the window is moved by. */
const headPlace = desk ? inTitle : null;

/**
 * Descubrir, over the whole app: new songs, one on each screen (DiscoverCard), that one goes through with the thumb. Each starts at its
 * chorus when it is known, and gives way to the next when that piece is over; one that is liked goes on whole, and brings others like it.
 *
 * `songs` is what it is made of, `known` what the listener already has and `hidden` what they do not want to hear of. The player of the
 * app, `main`, waits meanwhile: `playing` whether it sounds, `trackId` what it has, and `hush` and `resume` stop it and bring it back.
 * `sound` is how songs are to be heard (usePreviews), `busy` says that something is open over the page, and `notice` what the app has to say.
 *
 * `onListen` gives a song to the player of the app at a moment of it, and `open` whether to show it there. `onLeaving` is told as the page starts to go, and
 * `onClosed` when there is nothing left of it.
 */
export function DiscoverFeed(props) {
  return <OnDark><Feed {...props} /></OnDark>;
}

function Feed({ songs, known, hidden, savedIndex, editable, main, sound, busy, notice, onSave, onAdd, onListen, onOpenCreator, onLeaving, onClosed }) {
  const { color, reduceMotion, screenReaderEnabled } = useFolioTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const previews = usePreviews(sound);
  const { id: heardId, stage, paused } = useSyncExternalStore(previews.subscribe, previews.get, previews.get);
  const [size, setSize] = useState({ width: window.width, height: window.height });
  const [{ feed, at }, change] = useReducer(feedReducer, empty);
  const memory = useRef(/** @type {import('../library/discoverMemory.js').Memory} */ ({ seen: [], taught: true }));
  const [taught, setTaught] = useState(true);
  // Along with a song, which goes on in the player of the app, or back to what there was.
  const [leaving, setLeaving] = useState(/** @type {{ with?: string } | null} */ (null));
  const list = useRef(/** @type {any} */ (null));
  const aim = useRef(0);
  const byHand = useRef(false);
  const alongside = useRef(0);
  const failures = useRef(0);
  const asking = useRef(false);
  const liked = useRef(/** @type {any} */ (null));
  const wasPlaying = useRef(false);
  const { height } = size;
  const card = feed?.[at] ?? null;
  const following = feed?.[at + 1] ?? null;
  const { playing, trackId } = main;

  /** Songs like one, for the feed. */
  const bring = (track, type) => {
    const videoId = youtubeVideoId(track);
    if (!videoId || !onlineManager.isOnline()) return Promise.resolve();
    return youtubeMusicProvider.radio(videoId).then(found => {
      change({ type, songs: found, liked: track.title, from: { known, hidden, seen: memory.current.seen } });
    }).catch(() => {});
  };

  /** Goes `delta` songs further, or back. */
  const step = delta => {
    if (!feed || leaving) return;
    const target = Math.max(0, Math.min(feed.length - 1, aim.current + delta));
    if (target === aim.current) return;
    aim.current = target;
    byHand.current = false;
    list.current?.scrollToIndex({ index: target, animated: !reduceMotion });
    if (reduceMotion) change({ type: 'at', at: target });
  };
  const touched = () => { alongside.current = 0; };

  const leave = (withSong, open = false) => {
    if (leaving) return;
    const { track, seconds, sounding } = previews.current();
    if (track && (withSong || (sounding && previews.get().whole))) {
      onListen(track, seconds + (sounding ? catchUp : 0), open);
      setLeaving({ with: track.id });
    } else {
      previews.stop();
      if (wasPlaying.current && !playing) main.resume();
      setLeaving({});
    }
    onLeaving();
  };
  const like = track => {
    success();
    previews.keep(track.id, true);
    if (liked.current?.id === track.id) return;
    liked.current = track;
    bring(track, 'similar');
  };
  const does = useHandlers({
    step: delta => { touched(); step(delta); },
    toggle: () => {
      touched();
      selection();
      if (stage === 'failed' && card) { failures.current = 0; previews.show(card.track, following?.track); return; }
      // The headphones or the lock screen may have started the other one.
      if (playing) main.hush();
      previews.toggle();
    },
    love: track => {
      touched();
      if (editable && !savedIndex.find(track)) onSave(track);
      like(track);
    },
    favorite: track => {
      touched();
      const saved = Boolean(savedIndex.find(track));
      onSave(track);
      if (saved) { selection(); previews.keep(track.id, false); } else like(track);
    },
    heart: () => { if (card && editable) does.favorite(card.track); },
    add: track => { touched(); onAdd(track); },
    listen: () => { selection(); leave(true, true); },
    artist: track => {
      leave(false);
      onOpenCreator({ id: track.creatorId, name: track.artist, handle: track.creatorHandle, verified: track.creatorVerified, providerId: track.providerId });
    },
    leave: () => leave(false),
  });

  const start = useEffectEvent(kept => {
    memory.current = kept;
    setTaught(kept.taught);
    change({ type: 'start', feed: buildFeed({ fresh: songs, known, hidden, seen: kept.seen }) });
  });
  const hush = useEffectEvent(() => {
    wasPlaying.current = playing;
    main.hush();
  });
  useEffect(() => {
    let here = true;
    hush();
    readDiscoverMemory().then(kept => { if (here) start(kept); });
    return () => { here = false; };
  }, []);

  // The song of the page sounds, and the next one gets ready.
  const shown = card?.track;
  const next = following?.track;
  const going = Boolean(leaving);
  useEffect(() => {
    if (shown && !going) previews.show(shown, next ?? null);
  }, [going, next, previews, shown]);

  const arrive = useEffectEvent(track => {
    if (byHand.current) aim.current = at;
    if (screenReaderEnabled) AccessibilityInfo.announceForAccessibility(`${track.title}${track.artist ? `, de ${track.artist}` : ''}`);
    const { seen, taught: knows } = memory.current;
    memory.current = { seen: [...seen.filter(id => id !== track.id), track.id], taught: knows || at > 0 };
    keepDiscoverMemory(memory.current);
    if (!feed || asking.current || feed.length - at > few) return;
    asking.current = true;
    bring(liked.current ?? track, 'more').finally(() => { asking.current = false; });
  });
  useEffect(() => { if (shown) arrive(shown); }, [shown]);

  const over = useEffectEvent(() => {
    if (!feed || busy || at >= feed.length - 1 || screenReaderEnabled) { previews.replay(); return; }
    // It waits for a touch, with the button to go on in sight.
    if (++alongside.current > alone) return;
    step(1);
  });
  useEffect(() => { previews.whenOver(() => over()); }, [previews]);

  const failed = Boolean(shown) && heardId === shown.id && stage === 'failed';
  const working = stage === 'ready';
  useEffect(() => { if (working) failures.current = 0; }, [working]);
  const goOn = useEffectEvent(() => { if (!busy && ++failures.current < mostFailures) step(1); });
  useEffect(() => {
    if (!failed) return undefined;
    const timer = setTimeout(() => goOn(), failedRest);
    return () => clearTimeout(timer);
  }, [failed]);

  // Nothing of it sounds while the app is not in front: a song that is liked goes on in the player of the app, which has the lock screen.
  const away = useEffectEvent(state => {
    if (state === 'active') { previews.hold(false); return; }
    if (state !== 'background' || leaving) return;
    if (previews.get().whole && previews.current().sounding) leave(true);
    else previews.hold(true);
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => away(state));
    return () => subscription.remove();
  }, []);
  // The player of the app was started from the lock screen or the headphones.
  const other = useEffectEvent(() => { if (!leaving && !previews.get().paused) previews.toggle(); });
  const played = useRef(playing);
  useEffect(() => {
    const started = playing && !played.current;
    played.current = playing;
    if (started) other();
  }, [playing]);

  // The page rises over the app and goes back down.
  const lifted = useSharedValue(0);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!going) lifted.set(withTiming(1, { duration: slide, easing: curves.easeSheet }));
    else lifted.set(withTiming(0, { duration: slide * .8, easing: curves.easeSheet }, () => { scheduleOnRN(setGone, true); }));
  }, [going, lifted]);
  const place = useAnimatedStyle(() => (reduceMotion ? { opacity: lifted.get() } : { transform: [{ translateY: (1 - lifted.get()) * height }] }));
  // A song that goes on elsewhere sounds here until it is heard there.
  const along = leaving?.with;
  const heardThere = Boolean(along) && playing && trackId === along;
  const [handed, setHanded] = useState(false);
  useEffect(() => {
    if (!along) return undefined;
    const timer = setTimeout(() => {
      previews.stop(500);
      setTimeout(setHanded, 560, true);
    }, heardThere ? 0 : handover);
    return () => clearTimeout(timer);
  }, [along, heardThere, previews]);
  const finished = gone && (!along || handed);
  const close = useEffectEvent(() => onClosed());
  useEffect(() => { if (finished) close(); }, [finished]);

  useEffect(() => {
    if (going) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { does.leave(); return true; });
    const letGo = takeKeys({ step: does.step, leave: does.leave, take: type => {
      if (type === 'louder' || type === 'quieter' || type === 'mute') return false;
      if (type === 'toggle') does.toggle();
      else if (type === 'next') does.step(1);
      else if (type === 'previous') does.step(-1);
      else if (type === 'favorite') does.heart();
      return true;
    } });
    return () => {
      back.remove();
      letGo();
    };
  }, [does, going]);

  const scroll = useSharedValue(0);
  const arriveAt = useCallback(index => change({ type: 'at', at: index }), []);
  const onScroll = useAnimatedScrollHandler(event => { scroll.set(event.contentOffset.y); });
  useAnimatedReaction(() => (height > 0 ? Math.max(0, Math.round(scroll.get() / height)) : 0), (now, before) => {
    if (before !== null && now !== before) scheduleOnRN(arriveAt, now);
  }, [height]);
  // On its side the pages are of another height: it stays on the same song.
  const settle = useEffectEvent(tall => { if (at > 0) list.current?.scrollToOffset({ offset: at * tall, animated: false }); });
  useEffect(() => { settle(height); }, [height]);

  const steps = desk || screenReaderEnabled;
  const count = feed?.length ?? 0;
  return (
    <Animated.View accessibilityViewIsModal={!going} aria-modal={!going} pointerEvents={going ? 'none' : 'auto'} accessibilityElementsHidden={going} importantForAccessibility={going ? 'no-hide-descendants' : 'auto'}
      onAccessibilityEscape={does.leave} onMagicTap={does.toggle} testID="discover-feed"
      onLayout={({ nativeEvent: { layout } }) => setSize(previous => (previous.width === layout.width && previous.height === layout.height ? previous : { width: layout.width, height: layout.height }))}
      style={[ui.over, { backgroundColor: color.paper }, place]}>
      {going ? null : <SystemBars light />}
      {!going && !paused && stage === 'ready' ? <StayAwake /> : null}
      {feed?.length ? <Animated.FlatList ref={list} data={feed} keyExtractor={keyOf} pagingEnabled showsVerticalScrollIndicator={false} scrollsToTop={false}
        getItemLayout={(_, index) => ({ length: height, offset: height * index, index })} initialNumToRender={1} maxToRenderPerBatch={1} windowSize={3}
        onScroll={onScroll} scrollEventThrottle={16} onScrollBeginDrag={() => { byHand.current = true; touched(); }}
        onScrollEndDrag={({ nativeEvent }) => { if (Platform.OS === 'ios' && nativeEvent.contentOffset.y < -pulledAway) does.leave(); }}
        onMomentumScrollEnd={({ nativeEvent }) => { aim.current = Math.round(nativeEvent.contentOffset.y / height); }}
        renderItem={({ item, index }) => (
          <DiscoverCard card={item} index={index} size={size} scroll={scroll} current={index === at} first={index === 0} last={index === count - 1} saved={Boolean(savedIndex.find(item.track))}
            editable={editable} hint={!taught && index === 0} steps={steps} previews={previews} does={does} />
        )} /> : feed ? <View style={ui.none}><Text style={[ui.noneText, { color: color.soft }]}>No hay canciones nuevas ahora mismo. Vuelve dentro de un rato.</Text></View> : null}
      <View {...headPlace} pointerEvents="box-none" style={[ui.head, { top: insets.top + spacing.xs, left: insets.left + spacing.md }]}>
        <GlassButton icon="x" iconSize={22} variant="clear" label="Cerrar Descubrir" onPress={does.leave} />
      </View>
      <View pointerEvents="box-none" style={[ui.notice, { top: insets.top + spacing.xs }]}><NoticeHost notice={going ? '' : notice} /></View>
    </Animated.View>
  );
}

const ui = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, zIndex: 6, overflow: 'hidden' },
  head: { position: 'absolute' },
  notice: { position: 'absolute', left: 60, right: 60, alignItems: 'center' },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxxl },
  noneText: { fontSize: 17, lineHeight: 24, textAlign: 'center' },
});
