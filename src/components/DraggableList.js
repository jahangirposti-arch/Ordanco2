import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useFolioTheme } from '../theme/appearance.js';
import { curves, durations, springs } from '../theme/tokens.js';
import { moveSlot, resettle, slotsFor } from './dragSlots.js';
import { edgeFade } from './edgeFade.js';
import { impact, selection } from './haptics.js';

// If the parent rejects a move, every row returns to the order it still holds after this long.
const rejection = 260;

function DraggableRow({ id, index, count, rowHeight, slots, activeId, start, dragY, committing, onDrop, dropping, label, edge, children }) {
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
      const target = Math.max(0, Math.min(count - 1, Math.round(start.get() + event.translationY / rowHeight)));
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
    const bottom = edge?.bottom.get();
    if (!edge || !bottom || activeId.get() === id) return { opacity: 1 };
    // What is drawn ends before the row does, so a row half in sight is still a hint that the list goes on.
    return { opacity: edgeFade(edge.top.get() + index * rowHeight - edge.offset.get(), rowHeight, 0, bottom + rowHeight * .15, rowHeight * .6, rowHeight * .4) };
  });

  return (
    <Animated.View exiting={reduceMotion ? undefined : FadeOut.duration(durations.fast)} style={[{ height: rowHeight }, style]}>
      <Animated.View style={[ui.row, fading]}>
        <View style={ui.content}>{children}</View>
        <GestureDetector gesture={handle}>
          <View accessible accessibilityRole="adjustable" aria-orientation="vertical" accessibilityLabel={`Reordenar ${label}`}
            accessibilityHint="Arrastra para cambiar la posición"
            accessibilityActions={[{ name: 'increment', label: 'Bajar' }, { name: 'decrement', label: 'Subir' }]}
            onAccessibilityAction={event => {
              const delta = event.nativeEvent.actionName === 'increment' ? 1 : -1;
              const target = index + delta;
              if (target >= 0 && target < count) onDrop(id, target);
            }}
            style={ui.handle} hitSlop={6}>
            <Feather accessible={false} name="menu" size={20} color={color.faint} />
          </View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * A short, non-virtualized list whose rows can be dragged by their handle. Rows have a fixed height so
 * the target slot is known on the UI thread; the new order is committed once, when the finger lifts.
 *
 * `edge` dissolves the rows at the edges of the scroll they are in, with shared values: its `offset`, the `bottom` where it
 * ends and the `top` where this list starts in it.
 */
export function DraggableList({ data, keyExtractor, rowHeight = 64, renderRow, onMove, labelFor, edge = undefined }) {
  const ids = useMemo(() => data.map(keyExtractor), [data, keyExtractor]);
  const slots = useSharedValue(slotsFor(ids));
  const activeId = useSharedValue(null);
  const start = useSharedValue(0);
  const dragY = useSharedValue(0);
  const committing = useSharedValue(false);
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
    settle(ids);
  }, [ids, settle]);
  useEffect(() => () => clearTimeout(rejected.current), []);

  const onDrop = useCallback((id, to) => {
    const from = latest.current.indexOf(id);
    if (from >= 0 && from !== to) {
      dropping.current = true;
      onMove(id, to, from);
    }
    clearTimeout(rejected.current);
    rejected.current = setTimeout(() => settle(latest.current), rejection);
  }, [onMove, settle]);

  return (
    <View style={{ height: rowHeight * data.length }}>
      {data.map((item, index) => {
        const id = ids[index];
        return (
          <DraggableRow key={id} id={id} index={index} count={data.length} rowHeight={rowHeight} slots={slots}
            activeId={activeId} start={start} dragY={dragY} committing={committing} onDrop={onDrop} dropping={dropping} label={labelFor?.(item) ?? ''} edge={edge}>
            {renderRow(item, index)}
          </DraggableRow>
        );
      })}
    </View>
  );
}

const ui = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  content: { flex: 1, minWidth: 0 },
  handle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
