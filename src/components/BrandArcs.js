import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import { brandArcs } from '../app/brandAssets.js';
import { motion } from '../theme/tokens.js';

// The first time they are seen, each arc sweeps into its place.
const sweeping = turn => ({ animationName: { from: { opacity: 0, transform: [{ rotate: `${turn}deg` }, { scale: .86 }] }, to: { opacity: 1, transform: [{ rotate: '0deg' }, { scale: 1 }] } },
  animationDuration: 900, animationTimingFunction: motion.cssEaseOut });
export const sweeps = { outer: sweeping(-110), inner: sweeping(90) };

/**
 * The two arcs of the logo round what goes inside them. `soft` is the tint of the outer one, and `sweep` has them arrive
 * turning, once: they never go on by themselves.
 * @param {{ size: number, tint: string, soft?: string, sweep?: boolean, children?: React.ReactNode }} props
 */
export function BrandArcs({ size, tint, soft = tint, sweep = false, children }) {
  return (
    <View style={[ui.box, { width: size, height: size }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sweep && sweeps.outer]}>
        <Image accessible={false} source={brandArcs.outer} tintColor={soft} contentFit="contain" style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sweep && sweeps.inner]}>
        <Image accessible={false} source={brandArcs.inner} tintColor={tint} contentFit="contain" style={StyleSheet.absoluteFill} />
      </Animated.View>
      {children}
    </View>
  );
}

const ui = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
