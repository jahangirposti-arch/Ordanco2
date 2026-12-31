import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useHandlers } from '../app/useHandlers.js';
import { GlassFill, GlassTargetContext, InsideGlassContext, useFolioTheme, useSeeingGlass } from '../theme/appearance.js';
import { modalOrientations } from '../theme/layout.js';
import { curves, durations, elevation, spacing } from '../theme/tokens.js';

/**
 * A dialog over all there is: a pane of glass, in the middle of the screen unless `place` says where, with what is behind dimmed. It comes
 * a little closer as it shows, and goes back the same way. It is a window of its own, as it can be asked for from another one: on Android
 * its glass sees nothing from there and is an opaque surface.
 *
 * `children` is given `leave`, which takes it away: `leave(action)` does something as well, at once. A press outside of it does the same
 * with `onLeft`, and so does the key to go back, unless there is a step to go `back` to. It also goes when it is no longer `open`.
 * `onClosed` is told once it is out of sight.
 * @param {{ radius?: number, scrim?: string, place?: any, style?: any, open?: boolean, back?: () => void, onLeft?: () => void, onClosed: () => void,
 *   children: (leave: (action?: () => void) => void) => React.ReactNode, [pane: string]: any }} props
 */
export function GlassDialog({ radius = 22, scrim, place, style, open = true, back, onLeft, onClosed, children, ...pane }) {
  const { color, reduceMotion } = useFolioTheme();
  const seeing = useSeeingGlass();
  const shown = useSharedValue(0);
  const leaving = useRef(false);
  const here = useRef(true);
  const [away, setAway] = useState(false);
  const { leave, gone, outside, step } = useHandlers({
    // Another one may have taken its place while it went.
    gone: () => { if (here.current) onClosed(); },
    leave: action => {
      if (leaving.current) return;
      leaving.current = true;
      setAway(true);
      shown.set(withTiming(0, { duration: durations.fast, easing: curves.easeOut }, () => { scheduleOnRN(gone); }));
      action?.();
    },
    outside: () => leave(onLeft),
    step: () => (back ? back() : leave(onLeft)),
  });
  useEffect(() => {
    here.current = true;
    shown.set(withTiming(1, { duration: durations.base, easing: curves.easeOut }));
    return () => { here.current = false; };
  }, [shown]);
  useEffect(() => { if (!open) leave(); }, [leave, open]);
  const behind = useAnimatedStyle(() => ({ opacity: shown.get() }));
  // Glass that looks at the screen by itself fades by itself, and so does what it holds (useSeeingGlass).
  const held = useAnimatedStyle(() => ({ opacity: seeing ? shown.get() : 1 }));
  const comes = useAnimatedStyle(() => ({ opacity: seeing ? 1 : shown.get(), transform: [{ scale: reduceMotion ? 1 : interpolate(shown.get(), [0, 1], [.96, 1]) }] }));
  const corners = { borderRadius: radius, borderCurve: /** @type {'continuous'} */ ('continuous') };
  return (
    <Modal visible transparent animationType="none" supportedOrientations={modalOrientations} statusBarTranslucent navigationBarTranslucent onRequestClose={step}>
      <GlassTargetContext.Provider value={null}>
        <View pointerEvents={away ? 'none' : 'auto'} style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: scrim ?? color.scrim }, behind]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={outside} />
          </Animated.View>
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, place ?? ui.middle]}>
            <Animated.View {...pane} style={[style, corners, !seeing && [elevation(2, color), { backgroundColor: color.elevated }], comes]}>
              <GlassFill role="dialog" radius={radius} shown={shown} />
              <InsideGlassContext.Provider value={true}>
                <Animated.View style={[ui.held, corners, held]}>{children(leave)}</Animated.View>
              </InsideGlassContext.Provider>
            </Animated.View>
          </View>
        </View>
      </GlassTargetContext.Provider>
    </Modal>
  );
}

/**
 * For a dialog that whoever holds it only gives and takes away: what it was for stays while it goes out of sight. `id` is another one for
 * each that comes after none, and `gone` is for its `onClosed`.
 * @template Asked @param {Asked | null | undefined} asked
 */
export function useLingering(asked) {
  const [kept, setKept] = useState({ what: asked ?? null, open: Boolean(asked), id: 0 });
  if (Boolean(asked) !== kept.open || (asked && asked !== kept.what)) {
    setKept({ what: asked ?? kept.what, open: Boolean(asked), id: asked && !kept.open ? kept.id + 1 : kept.id });
  }
  const { gone } = useHandlers({ gone: () => setKept(now => (now.open ? now : { ...now, what: null })) });
  return { ...kept, gone };
}

const ui = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  // As tall as the pane lets it be: a list in it scrolls from there on. The glass has corners of its own, and a shadow that would be cut with them.
  held: { flexGrow: 1, flexShrink: 1, minHeight: 0, overflow: 'hidden' },
});
