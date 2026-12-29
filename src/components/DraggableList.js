import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeOut, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, springs } from '../theme/tokens.js';
import { moveSlot, resettle, rowBlock, rowsNear, slotsFor } from './dragSlots.js';
import { edgeFade } from './edgeFade.js';
import { impact, selection } from './haptics.js';
import { usePagePart } from './pageScroll.js';

// If the parent rejects a move, every row returns to the order it still holds after this long.
const rejection = 260;
const fadeAway = FadeOut.duration(durations.fast);

// What is drawn before the page says how tall it is: about a screen.
const firstRows = Object.freeze({ from: 0, to: rowBlock * 2 });

/** `item` is what `renderRow` draws in it. A row is only drawn again when one of the two changes, or its place does. */
const DraggableRow = memo(function DraggableRow({ item, renderRow, id, index, count, rowHeight, slots, activeId, start, dragY, committing, onDrop, dropping, label, page, fades, leaves }) {
  const { color, reduceMotion } = useFolioTheme();
  // A row whose place changes because another one came or went slides there from where it was (FLIP), on the UI thread.
  // One that was just dropped is already there.
  const reflow = useSharedValue(0);
  const was = useRef(index);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = index;
    if (from === index || reduceMotion || dropping.current) return;
    reflow.set(withSequence(withTiming((from - index) * rowHeight, { duration: 0 }),
      withTiming(0, { duration: durations.emphasis, easing: curves.easeOut })));
  }, [dropping, index, reduceMotion, reflow, rowHeight]);
  const handle = useMemo(() => Gesture.Pan().activeOffsetY([-3, 3]).failOffsetX([-30, 30])
    .onStart(() => {
      start.set(slots.get()[id] ?? index);
      dragY.set(0);
      activeId.set(id);
      scheduleOnRN(impact);
    })
    .onUpdate(event => {
      dragY.set(event.translationY);
      const current = slots.get()[id];
      const target = Math.max(0, Math.min(count.get() - 1, Math.round(start.get() + event.translationY / rowHeight)));
      if (target !== current) {
        slots.set(moveSlot(slots.get(), id, target));
        scheduleOnRN(selection);
      }
    })
    .onFinalize(() => {
      if (activeId.get() !== id) return;
      const final = slots.get()[id];
      const origin = start.get();
      if (final === undefined) { activeId.set(null); return; }
      committing.set(true);
      dragY.set(withTiming((final - origin) * rowHeight, { duration: durations.fast, easing: curves.easeOut }, finished => {
        // Cut short by a new drag, of this row or another: that one is the active row now.
        if (finished && activeId.get() === id) activeId.set(null);
        scheduleOnRN(onDrop, id, final);
      }));
    }), [activeId, committing, count, dragY, id, index, onDrop, rowHeight, slots, start]);

  const lifted = color.elevated;
  const style = useAnimatedStyle(() => {
    const active = activeId.get();
    if (active === id) {
      return { zIndex: 10, backgroundColor: lifted, borderRadius: 12,
        transform: [{ translateY: (start.get() - index) * rowHeight + dragY.get() }, { scale: 1.02 }] };
    }
    const offset = ((slots.get()[id] ?? index) - index) * rowHeight;
    if (active !== null) {
      return { zIndex: 0, backgroundColor: 'transparent', borderRadius: 0,
        transform: [{ translateY: withSpring(offset, springs.settle) }, { scale: 1 }] };
    }
    return { zIndex: 0, backgroundColor: 'transparent', borderRadius: 0, transform: [{ translateY: (committing.get() ? offset : 0) + reflow.get() }, { scale: 1 }] };
  });

  const fading = useAnimatedStyle(() => {
    const bottom = fades && page ? page.height.get() : 0;
    if (!page || !bottom || activeId.get() === id) return { opacity: 1 };
    // What is drawn ends before the row does, so a row half in sight is still a hint that the list goes on.
    return { opacity: edgeFade(page.top.get() + index * rowHeight - page.offset.get(), rowHeight, 0, bottom + rowHeight * .15, rowHeight * .6, rowHeight * .4) };
  });

  return (
    <Animated.View exiting={leaves && !reduceMotion ? fadeAway : undefined} style={[ui.place, { top: index * rowHeight, height: rowHeight }, style]}>
      <Animated.View style={[ui.row, fading]}>
        <View style={ui.content}>{renderRow(item, index)}</View>
        <GestureDetector gesture={handle}>
          <View accessible accessibilityRole="adjustable" aria-orientation="vertical" accessibilityLabel={`Reordenar ${label}`}
            accessibilityHint="Arrastra para cambiar la posición"
            accessibilityActions={[{ name: 'increment', label: 'Bajar' }, { name: 'decrement', label: 'Subir' }]}
            onAccessibilityAction={event => onDrop(id, index + (event.nativeEvent.actionName === 'increment' ? 1 : -1))}
            style={ui.handle} hitSlop={6}>
            <Feather accessible={false} name="menu" size={20} color={color.faint} />
          </View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
});

/**
 * A list whose rows can be dragged by their handle. Rows have a fixed height so the target slot is known on the UI thread;
 * the new order is committed once, when the finger lifts.
 *
 * A queue can be of thousands of songs. In a page that says how far it has scrolled (pageScroll.js), only the rows near the
 * screen are drawn, in the place they would have; anywhere else, all of them. `fades` dissolves them at the edges of that page.
 */
export function DraggableList({ data, keyExtractor, rowHeight = 64, renderRow, onMove, labelFor, fades = false }) {
  const ids = useMemo(() => data.map(keyExtractor), [data, keyExtractor]);
  const slots = useSharedValue(slotsFor(ids));
  const activeId = useSharedValue(null);
  const start = useSharedValue(0);
  const dragY = useSharedValue(0);
  const committing = useSharedValue(false);
  const count = useSharedValue(data.length);
  const { part: page, onLayout } = usePagePart();
  const [near, setNear] = useState(firstRows);
  const show = useCallback((from, to) => setNear({ from, to }), []);
  // While a row is in the air the ones drawn stay: the finger would lose the one it holds.
  useAnimatedReaction(() => {
    if (!page || !page.height.get() || activeId.get() !== null) return null;
    return rowsNear(page.offset.get() - page.top.get(), page.height.get(), rowHeight);
  }, (now, before) => {
    if (now && (now.from !== before?.from || now.to !== before?.to)) scheduleOnRN(show, now.from, now.to);
  }, [activeId, page, rowHeight, show]);
  const latest = useRef(ids);
  const rejected = useRef(undefined);
  // A drop being committed: its rows are in place already, and do not slide.
  const dropping = useRef(false);

  // Every row to the place the list gives it. A row in the air keeps its own: the queue can move on meanwhile.
  const settle = useCallback(order => scheduleOnUI(() => {
    'worklet';
    if (activeId.get() !== null && !order.includes(activeId.get())) activeId.set(null);
    slots.set(resettle(order, slots.get(), activeId.get()));
    if (activeId.get() === null) committing.set(false);
  }), [activeId, committing, slots]);

  useEffect(() => {
    latest.current = ids;
    dropping.current = false;
    count.set(ids.length);
    settle(ids);
  }, [count, ids, settle]);
  useEffect(() => () => clearTimeout(rejected.current), []);

  const onDrop = useCallback((id, to) => {
    if (to < 0 || to >= latest.current.length) return;
    const from = latest.current.indexOf(id);
    if (from >= 0 && from !== to) {
      dropping.current = true;
      onMove(id, to, from);
    }
    clearTimeout(rejected.current);
    rejected.current = setTimeout(() => settle(latest.current), rejection);
  }, [onMove, settle]);

  const from = page ? Math.min(near.from, data.length) : 0;
  const to = page ? near.to : data.length;
  return (
    <View onLayout={onLayout} style={{ height: rowHeight * data.length }}>
      {data.slice(from, to).map((item, place) => {
        const index = from + place;
        const id = ids[index];
        return (
          <DraggableRow key={id} item={item} renderRow={renderRow} id={id} index={index} count={count} rowHeight={rowHeight} slots={slots}
            activeId={activeId} start={start} dragY={dragY} committing={committing} onDrop={onDrop} dropping={dropping} label={labelFor?.(item) ?? ''} page={page} fades={fades}
            // One that is taken out fades. One that is only left behind by the scroll, out of sight, just goes.
            leaves={!page || ((from === 0 || index >= from + rowBlock) && index < to - rowBlock)} />
        );
      })}
    </View>
  );
}

const ui = StyleSheet.create({
  // Each row in a place of its own: the ones that come and go as the list is scrolled do not push the others.
  place: { position: 'absolute', left: 0, right: 0 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  content: { flex: 1, minWidth: 0 },
  handle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
