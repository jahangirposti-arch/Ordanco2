import React, { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, FadeOut, Keyframe, LinearTransition, useAnimatedScrollHandler, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { splitTitle } from '../catalog/cleanTitle.js';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, Chip, EmptyState, IconButton, SectionHeader, TextButton } from '../components/Controls.js';
import { DraggableList } from '../components/DraggableList.js';
import { selection } from '../components/haptics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, curves, durations, keyRadius, songRow, spacing, type } from '../theme/tokens.js';
import { LoadingRing } from './LoadingRing.js';
import { queueSections } from './playbackQueue.js';

const repeatLabels = { off: 'Repetir', all: 'Repetir todo', one: 'Repetir una' };
const trackKey = entry => entry.id;
const trackLabel = entry => entry.title ?? '';
const rowHeight = songRow.height;
// More rows than a phone shows: the rest of a long part are drawn once these are on the screen.
const firstRows = 10;

/** One of the two ways the order of the queue changes: filled while it is on. */
function OrderPill({ icon, label, hint, active, onPress }) {
  const { color, styles } = useFolioTheme();
  const tint = active ? color.paper : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ selected: active }} hitSlop={{ top: 4, bottom: 4 }}
      onPress={() => { selection(); onPress(); }} style={({ pressed }) => [ui.order, { backgroundColor: active ? color.ink : alpha(color.ink, .14) }, pressed && styles.pressed]}>
      <Ionicons accessible={false} name={icon} size={18} color={tint} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.orderText, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}

/** What the recommendations are doing, when the queue has nothing else to show. */
function RadioState({ radio, hasTrack }) {
  const { color, styles } = useFolioTheme();
  if (radio?.status === 'loading') {
    return <View accessibilityLiveRegion="polite" style={[styles.inlineActions, { alignItems: 'center' }]}>
      <ActivityIndicator color={color.accent} />
      <Text style={styles.muted}>Buscando canciones parecidas a lo que escuchas…</Text>
    </View>;
  }
  if (!hasTrack) return null;
  if (!radio?.enabled) return <Text style={styles.muted}>Activa Ajustes › Reproducción › Recomendaciones en la cola para que se añadan canciones parecidas.</Text>;
  if (radio.status === 'error') return <Text style={styles.muted}>No se pudieron cargar recomendaciones. Comprueba tu conexión.</Text>;
  if (radio.status === 'empty') return <Text style={styles.muted}>No hay recomendaciones nuevas para este artista.</Text>;
  return null;
}

const songs = count => `${count} ${count === 1 ? 'canción' : 'canciones'}`;

/** How long these songs last, "31 min" or "1 h 5 min"; nothing when some of them do not say. @param {{ duration?: number }[]} entries */
function lasting(entries) {
  const seconds = entries.reduce((total, entry) => total + (Number(entry.duration) || NaN), 0);
  if (!(seconds > 0)) return '';
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// The parts of the queue close up when one changes size, instead of jumping.
const reflow = LinearTransition.duration(durations.emphasis).easing(curves.easeOut);
const partOut = FadeOut.duration(durations.fast);
// The song that starts comes up into "Sonando ahora" from the queue below it.
const risesIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 28 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: curves.easeOut },
}).duration(durations.emphasis + 60);

/** The name of a part of the queue inside the player: small, as the songs are what one looks for. `children` are its actions. */
function PartTitle({ title, caption, children }) {
  const { color, styles } = useFolioTheme();
  return (
    <View style={ui.part}>
      <View style={styles.grow}>
        <Text accessibilityRole="header" style={[ui.partTitle, { color: color.ink }]} numberOfLines={1}>{title}</Text>
        {caption ? <Text style={[styles.muted, ui.count]} numberOfLines={1}>{caption}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/**
 * One part of the queue: its title and its songs, which are put in order by dragging within it. `start` is where it begins
 * in the queue. A long one draws its first rows at once and the others right after, so opening the queue never waits for
 * them. `scroll` dissolves its rows at the edges of the page.
 */
function QueuePart({ entries, start, dispatchQueue, marked = false, scroll, motion, title }) {
  const { color, styles } = useFolioTheme();
  const [whole, setWhole] = useState(entries.length <= firstRows);
  useEffect(() => { if (!whole) startTransition(() => setWhole(true)); }, [whole]);
  const move = useCallback((id, index) => dispatchQueue({ type: 'move-to', id, index: start + index }), [dispatchQueue, start]);
  const partTop = useSharedValue(0);
  const listTop = useSharedValue(0);
  const top = useDerivedValue(() => partTop.get() + listTop.get());
  const edge = useMemo(() => (scroll ? { ...scroll, top } : undefined), [scroll, top]);
  return (
    <Animated.View {...motion} onLayout={event => { partTop.set(event.nativeEvent.layout.y); }}>
      {title}
      <View style={{ minHeight: entries.length * rowHeight }} onLayout={event => { listTop.set(event.nativeEvent.layout.y); }}>
        <DraggableList data={whole ? entries : entries.slice(0, firstRows)} keyExtractor={trackKey} labelFor={trackLabel} rowHeight={rowHeight}
          onMove={move} edge={edge}
          renderRow={entry => (
            <View style={styles.trackRow}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Reproducir de la cola: ${entry.title}`}
                style={({ pressed }) => [styles.trackTap, pressed && styles.pressed]}
                onPress={() => dispatchQueue({ type: 'play-pending', id: entry.id })}>
                <Artwork track={entry} size={songRow.ranked} />
                <View style={styles.grow}>
                  <Text style={styles.trackTitle} numberOfLines={1}>{splitTitle(entry.title).name}</Text>
                  <Text style={styles.muted} numberOfLines={1}>
                    {marked && entry.recommended ? <Text style={styles.accent}>Recomendada · </Text> : null}{entry.artist}
                  </Text>
                </View>
              </Pressable>
              <IconButton icon="x" iconSize={18} label={`Quitar ${entry.title} de la cola`} tint={color.faint}
                onPress={() => dispatchQueue({ type: 'remove', id: entry.id })} />
            </View>
          )} />
      </View>
    </Animated.View>
  );
}

/**
 * What comes next, in the three parts it plays in (queueSections): the songs queued by hand, what follows of what was
 * put on, and the recommendations after it. `inside` the player, which already shows the song and its controls, it is only
 * shuffle, repeat and the list, and its first title says how much is left and carries its actions: a page of its own that scrolls, with `padding` at its sides, down
 * to `covered` points from the foot of the view, where the controls begin. In the panel of a computer it leaves
 * `foot` points free under the last song. `onNotice` says what was taken out, with a way back.
 */
export function QueueEditor({ audio, radio, onSave, onNotice, inside = false, padding = 0, covered = 0, foot = 0 }) {
  const { styles, reduceMotion } = useFolioTheme();
  const motion = reduceMotion ? {} : { layout: reflow, exiting: partOut };
  const { session, status, dispatchQueue, track, playIcon, playLabel, togglePlayback, cycleRepeat, toggleShuffle } = audio;
  const count = session.upNext.length;
  const { queued, next, recommended } = queueSections(session.upNext);
  /** Takes songs out all at once, and offers to put them back as they were. */
  const takeOut = (text, action) => {
    const { upNext, order } = session;
    action();
    selection();
    onNotice?.({ text, action: 'Deshacer', onAction: () => {
      dispatchQueue({ type: 'put-back', upNext, order });
      onNotice('');
    } });
  };
  const clearQueued = () => takeOut(queued.length === 1 ? 'Canción quitada de la cola.' : `${queued.length} canciones quitadas de la cola.`,
    () => queued.forEach(entry => dispatchQueue({ type: 'remove', id: entry.id })));
  // The first part shown carries the action that empties the whole queue.
  const emptyQueue = () => takeOut('Cola vaciada.', () => dispatchQueue({ type: 'clear-up-next' }));
  const clearAll = { action: 'Vaciar', onAction: emptyQueue, actionLabel: 'Vaciar toda la cola' };
  const heading = (title, entries, text, first, action) => {
    if (!inside) return <SectionHeader title={title} caption={`${songs(entries.length)} ${text}`} {...action} />;
    if (!first) return <PartTitle title={title} caption={songs(entries.length)} />;
    return <PartTitle title={title} caption={[songs(count), lasting(session.upNext)].filter(Boolean).join(' · ')}>
      {onSave ? <TextButton kicker label="Guardar la cola como playlist" onPress={onSave}>Guardar</TextButton> : null}
      <TextButton kicker label="Vaciar toda la cola" onPress={emptyQueue}>Vaciar</TextButton>
    </PartTitle>;
  };
  const offset = useSharedValue(0);
  const bottom = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(event => { offset.set(event.contentOffset.y); });
  const scroll = useMemo(() => (inside ? { offset, bottom } : undefined), [bottom, inside, offset]);
  const shared = { dispatchQueue, scroll, motion };

  const content = (
    <>
      {track && !inside ? <>
        <Text accessibilityRole="header" style={[styles.overline, { marginBottom: 8 }]}>Sonando ahora</Text>
        <Animated.View key={track.id} entering={reduceMotion ? FadeIn.duration(durations.fast) : risesIn} style={styles.trackRow}>
          <View style={styles.trackTap}>
            <Artwork track={track} size={52} />
            <View style={styles.grow}>
              <Text style={[styles.trackTitle, styles.activeTrackTitle]} numberOfLines={1}>{splitTitle(track.title).name}</Text>
              <Text style={styles.muted} numberOfLines={1}>{track.artist}</Text>
            </View>
          </View>
          <IconButton icon={playIcon} label={playLabel} busy={status.isBuffering} onPress={togglePlayback}>
            <LoadingRing active={status.isBuffering} size={40} />
          </IconButton>
        </Animated.View>
      </> : null}
      {inside ? track?.live ? null : <View style={ui.orders}>
        <OrderPill icon="shuffle" label="Aleatorio" active={session.shuffle} onPress={toggleShuffle} />
        <OrderPill icon="repeat" label={repeatLabels[session.repeat]} active={session.repeat !== 'off'} onPress={cycleRepeat}
          hint="Cambia entre sin repetición, repetir todo y repetir una" />
      </View> : <View style={[styles.inlineActions, styles.spaceAbove]}>
        <Chip icon="shuffle" label="Aleatorio" selected={session.shuffle} onPress={toggleShuffle} />
        <Chip icon="repeat" label={repeatLabels[session.repeat]} selected={session.repeat !== 'off'} onPress={cycleRepeat}
          accessibilityHint="Cambia entre sin repetición, repetir todo y repetir una" />
        {onSave && (track || count) ? <Chip icon="plus-square" label="Guardar cola" accessibilityLabel="Guardar la cola como playlist" selected={false} onPress={onSave} /> : null}
      </View>}
      {queued.length ? <QueuePart key="queued" {...shared} entries={queued} start={0}
        title={heading(inside && Platform.OS === 'web' ? 'Tu cola' : 'Siguiente en tu cola', queued, 'que has añadido · arrastra para reordenar', true,
          next.length || recommended.length ? { action: 'Quitar', onAction: clearQueued, actionLabel: 'Quitar las canciones que has añadido' } : clearAll)} /> : null}
      {next.length ? <QueuePart key="next" {...shared} entries={next} start={queued.length} marked
        title={heading(queued.length ? 'Después' : 'A continuación', next, 'de lo que has puesto · arrastra para reordenar',
          !queued.length, queued.length ? undefined : clearAll)} /> : null}
      {recommended.length ? <QueuePart key="recommended" {...shared} entries={recommended} start={queued.length + next.length}
        title={heading('Recomendadas', recommended, 'según lo que escuchas', !queued.length && !next.length, queued.length || next.length ? undefined : clearAll)} /> : null}
      {count || inside ? null : <SectionHeader title="A continuación" />}
      {count ? null : (
        <EmptyState icon="list" title="La cola está vacía"
          text={session.repeat === 'all' && track ? 'Con Repetir todo, la selección volverá a empezar al terminar.' : Platform.OS === 'web' ? 'Haz clic derecho en una canción para ponerla a continuación.' : 'Mantén pulsada una canción para ponerla a continuación.'} />
      )}
      <Animated.View style={styles.spaceAbove} layout={motion.layout}>
        {count ? <RadioState radio={radio?.status === 'loading' ? radio : null} hasTrack={false} /> : <RadioState radio={radio} hasTrack={!!track} />}
        {radio?.canAskMore && radio.status !== 'loading' ? <View style={styles.spaceAbove}>
          <ActionButton icon="radio" onPress={radio.more}>Añadir canciones parecidas</ActionButton>
        </View> : null}
      </Animated.View>
    </>
  );
  if (!inside) return content;
  // It goes on under the air above the controls, where its rows finish dissolving.
  return (
    <Animated.ScrollView style={[styles.grow, { marginBottom: Math.max(0, covered - spacing.lg) }]} contentContainerStyle={{ paddingHorizontal: padding, paddingBottom: spacing.xxl + foot }}
      onScroll={onScroll} scrollEventThrottle={16} onLayout={event => { bottom.set(event.nativeEvent.layout.height - Math.max(0, foot - spacing.lg)); }} showsVerticalScrollIndicator={false}>
      {content}
    </Animated.ScrollView>
  );
}

const ui = StyleSheet.create({
  orders: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  order: { flex: 1, height: keyRadius(38) < 19 ? 32 : 38, borderRadius: keyRadius(38), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 12 },
  orderText: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  part: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48, marginTop: spacing.xs },
  partTitle: { ...type.title3 },
  count: { marginTop: 0 },
});
