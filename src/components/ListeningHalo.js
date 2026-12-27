import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { listeningTime } from '../library/historyDays.js';
import { listeningPeriods } from '../library/listeningStats.js';
import { toneOn } from '../theme/coverTone.js';
import { useFolioTheme } from '../theme/appearance.js';
import { usePictureTone } from '../theme/pictureTone.js';
import { curves, elevation, fonts, spacing, touch, type } from '../theme/tokens.js';
import { artworkTone } from './Artwork.js';
import { showMenu } from './GlassMenu.js';
import { selection } from './haptics.js';
import { haloCounts, haloMeasures, latestHeard, onRays, rayAngle, rayAt, rayLength, rayName } from './haloShape.js';
import { PressableScale } from './motion.js';
import { ProfileAvatar } from './ProfileAvatar.js';

/** @type {Record<import('./haloShape.js').HaloUnit, { span: string, label: string, icon: string }>} */
const units = {
  day: { span: 'Últimos 60 días', label: 'Días', icon: 'today-outline' },
  week: { span: 'Últimas 52 semanas', label: 'Semanas', icon: 'calendar-outline' },
  month: { span: 'Últimos 12 meses', label: 'Meses', icon: 'calendar-number-outline' },
};
const whole = new Intl.NumberFormat('es');
const web = Platform.OS === 'web';
// The rays come out one after another, from the oldest to today: each takes `ofRay` of the time there is for all of them.
const unfolding = { duration: 1100, easing: curves.linear };
const ofRay = .4;
// How much of its colour the oldest ray has: they come out of the past.
const oldest = .5;
// How long a finger rests on the rays before it goes from one to another, instead of moving the page.
const holding = 170;

/** @param {number} plays */
const listens = plays => `${whole.format(plays)} ${plays === 1 ? 'escucha' : 'escuchas'}`;

/** One of the rays, which grows out of the photo. `shown` goes from 0 to 1 for all of them. */
const Ray = React.memo(function Ray({ place, angle, inner, length, thick, tint, opacity, shown }) {
  const grown = useAnimatedStyle(() => {
    const past = Math.min(1, Math.max(0, (shown.get() - place * (1 - ofRay)) / ofRay));
    const part = Math.max(.01, 1 - (1 - past) ** 3);
    // Its foot stays where it is: a view is scaled from its middle.
    return { opacity: opacity * Math.min(1, past * 3), transform: [{ rotate: `${angle}deg` }, { translateY: -(inner + part * length / 2) }, { scaleY: part }] };
  });
  return <Animated.View style={[ui.ray, { width: thick, height: length, marginLeft: -thick / 2, marginTop: -length / 2, borderRadius: thick / 2, backgroundColor: tint }, grown]} />;
});

/**
 * Who the listener is and what they have been hearing: their photo inside a ring of rays, one for each of the last days, weeks or
 * months, in the colour of the song they play most (`track`). A touch on a ray, or a finger that rests on them and goes round, tells
 * how much was heard then; in the window of a computer the pointer does. The photo opens their profile to be edited.
 * With large text the words go under it. Without any music it is a ring of dots.
 * @param {{ size: number, profile: any, days: Record<string, { seconds: number, plays: number }> | undefined, now: number, track?: any, wordsBelow?: boolean, onEdit: () => void }} props
 */
export function ListeningHalo({ size, profile, days, now, track, wordsBelow = false, onEdit }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const [unit, setUnit] = useState(/** @type {import('./haloShape.js').HaloUnit} */ ('day'));
  const [picked, setPicked] = useState(/** @type {number | null} */ (null));
  const [under, setUnder] = useState(/** @type {number | null} */ (null));
  const count = haloCounts[unit];
  const rows = useMemo(() => listeningPeriods(days, unit, now, count).reverse(), [count, days, now, unit]);
  const measures = useMemo(() => haloMeasures(size, count), [count, size]);
  const { photo, inner, thick } = measures;
  const peak = Math.max(...rows.map(row => row.seconds));
  const heard = rows.some(row => row.seconds > 0 || row.plays > 0);
  const chosen = under ?? picked ?? latestHeard(rows);
  const told = rows[chosen];
  const cover = track ? artworkTone(track) : null;
  const tint = toneOn(usePictureTone({ enabled: Boolean(cover), urls: cover?.urls ?? [], fallback: cover?.fallback }), color.paper, color.accent);

  const shown = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => { shown.set(reduceMotion ? 1 : withTiming(1, unfolding)); }, [reduceMotion, shown, unit]);
  const passing = useSharedValue(-1);
  const gesture = useMemo(() => {
    const pick = index => {
      selection();
      setPicked(index);
    };
    const middle = size / 2;
    const go = event => {
      'worklet';
      const index = rayAt(event.x - middle, event.y - middle, count);
      if (index === passing.get()) return;
      passing.set(index);
      scheduleOnRN(pick, index);
    };
    const scrub = Gesture.Pan().enabled(heard).maxPointers(1).activateAfterLongPress(holding).onStart(go).onUpdate(go).onFinalize(() => { passing.set(-1); });
    const tap = Gesture.Tap().enabled(heard).maxDistance(10).onEnd((event, finished) => {
      if (finished && onRays(event.x - middle, event.y - middle, inner, middle)) scheduleOnRN(pick, rayAt(event.x - middle, event.y - middle, count));
    });
    return Gesture.Race(scrub, tap);
  }, [count, heard, inner, passing, size]);
  // A pointer reads them without a press.
  const pointer = web && heard ? {
    onPointerMove: ({ nativeEvent }) => {
      const [x, y] = [nativeEvent.offsetX - size / 2, nativeEvent.offsetY - size / 2];
      setUnder(onRays(x, y, inner, size / 2) ? rayAt(x, y, count) : null);
    },
    onPointerLeave: () => setUnder(null),
  } : null;

  const change = next => {
    if (next === unit) return;
    if (!reduceMotion) shown.set(0);
    setPicked(null);
    setUnder(null);
    setUnit(next);
  };
  const choose = () => showMenu('Qué cuenta cada rayo', Object.entries(units).map(([id, item]) => ({ icon: item.icon, label: item.span, active: id === unit, onPress: () => change(id) })));
  const step = by => setPicked(Math.max(0, Math.min(count - 1, chosen + by)));
  const name = rayName(unit, told.at, count - 1 - chosen);
  // A song that has just started has no time yet, only that it was played.
  const timed = told.seconds > 0 || !told.plays;
  const time = !timed ? listens(told.plays) : told.seconds >= 30 ? listeningTime(told.seconds) : told.seconds > 0 ? '< 1 min' : 'Sin música';
  const detail = timed && told.plays ? `${name} · ${listens(told.plays)}` : name;

  const words = heard ? (
    <View pointerEvents="box-none" style={wordsBelow ? [ui.below, { marginTop: -Math.round(size * .12) }] : [ui.within, { top: size / 2 + photo / 2 + 10, paddingHorizontal: size * .2 }]}>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={ui.told}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} maxFontSizeMultiplier={wordsBelow ? 1.6 : 1.1}
          style={[ui.time, { color: color.ink, fontSize: Math.round(size * .092), lineHeight: Math.round(size * .106) }]}>{time}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} maxFontSizeMultiplier={wordsBelow ? 1.8 : 1.1} style={[styles.muted, ui.detail]}>{detail}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${units[unit].span}. Cambiar a días, semanas o meses`} onPress={choose}
        hitSlop={{ top: 4, bottom: (touch.min - 26) / 2 + 5, left: spacing.lg, right: spacing.lg }} style={({ pressed }) => [ui.span, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={wordsBelow ? 1.6 : 1.1} style={[ui.spanText, { color: color.soft }]}>{units[unit].span}</Text>
        <Feather accessible={false} name="chevron-down" size={13} color={color.soft} />
      </Pressable>
    </View>
  ) : null;

  return (
    <View style={[ui.whole, { width: wordsBelow ? '100%' : size }]}>
      <View style={{ width: size, height: size }}>
        <GestureDetector gesture={gesture} touchAction="pan-y">
          <View collapsable={false} style={StyleSheet.absoluteFill} {...pointer}
            accessible={heard} accessibilityRole="adjustable" accessibilityLabel={`Tu actividad, ${units[unit].span.toLowerCase()}`}
            accessibilityHint="Recorre lo que has escuchado" accessibilityValue={{ min: 0, max: count - 1, now: chosen, text: `${name}: ${time}${timed && told.plays ? ', ' + listens(told.plays) : ''}` }}
            accessibilityActions={[{ name: 'increment', label: 'Siguiente' }, { name: 'decrement', label: 'Anterior' }]}
            onAccessibilityAction={event => {
              if (event.nativeEvent.actionName === 'increment') step(1);
              else if (event.nativeEvent.actionName === 'decrement') step(-1);
            }}>
            <View pointerEvents="none" style={ui.centre}>
              {rows.map((row, index) => {
                const active = heard && index === chosen;
                return <Ray key={unit + index} place={index / (count - 1)} angle={rayAngle(index, count)} inner={inner} length={rayLength(row.seconds, peak, measures)} thick={thick} shown={shown}
                  tint={active ? color.ink : row.seconds > 0 ? tint : color.lineStrong} opacity={active ? 1 : oldest + (1 - oldest) * index / (count - 1)} />;
              })}
            </View>
          </View>
        </GestureDetector>
        <PressableScale accessibilityRole="button" accessibilityLabel="Editar perfil" onPress={onEdit}
          style={[ui.photo, { left: (size - photo) / 2, top: (size - photo) / 2, width: photo, height: photo }]}>
          {/* An opaque disc under the photo, so the light of the cover does not show through its tint. */}
          <View style={[elevation(1, color), { borderRadius: photo / 2, backgroundColor: color.dark }]}><ProfileAvatar profile={profile} size={photo} /></View>
          <View style={[ui.pencil, { backgroundColor: color.ink, borderColor: color.paper }]}><Feather accessible={false} name="edit-2" size={12} color={color.paper} /></View>
        </PressableScale>
        {wordsBelow ? null : words}
      </View>
      {wordsBelow ? words : null}
    </View>
  );
}

const ui = StyleSheet.create({
  whole: { alignItems: 'center' },
  centre: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  ray: { position: 'absolute', left: 0, top: 0 },
  photo: { position: 'absolute' },
  // At its foot, where there are no rays.
  pencil: { position: 'absolute', alignSelf: 'center', bottom: -8, width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  within: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  // As near as the ends of the rays let it be.
  below: { alignItems: 'center' },
  told: { alignItems: 'center', alignSelf: 'stretch' },
  time: { fontFamily: fonts.display, fontWeight: 'normal', letterSpacing: -.3, textAlign: 'center', fontVariant: ['tabular-nums'] },
  detail: { marginTop: 0, textAlign: 'center' },
  span: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 26, paddingHorizontal: spacing.xs },
  spanText: { ...type.kicker, letterSpacing: 1 },
});
