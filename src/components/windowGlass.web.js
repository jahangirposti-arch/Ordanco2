import React, { useLayoutEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { glide } from './glide.js';
import { lensMap, lightTable } from './lensMap.js';

/** @typedef {{ blur: number, depth: number, bend: number, vivid: number, hold: number, limit: number, shine: number, day: boolean }} Look */
/** @typedef {{ name: string, node: Element, width: number, height: number, held: number }} Lens */

// The lenses there are, the last one used at the end. The same few sizes come back all the time (a menu, the bar of the player).
const lenses = /** @type {Map<string, Lens>} */ (new Map());
// How many of them wait for another pane of their size.
const spare = 12;
const light = '.2126 .7152 .0722 0 0';
let shelf = /** @type {Element | null} */ (null);
let made = 0;

/** A lens cut to the size of a pane: a filter of the window, which bends what is behind, makes its colours stronger and holds its light back. */
function grind(width, height, radius, { depth, bend, vivid, hold, limit, day }) {
  const { data, columns, rows, scale } = lensMap({ width, height, radius, depth, bend, ratio: width * height > 60000 ? .5 : 1 });
  const canvas = document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  canvas.getContext('2d')?.putImageData(new ImageData(data, columns, rows), 0, 0);
  if (!shelf) {
    shelf = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    shelf.setAttribute('aria-hidden', 'true');
    shelf.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none');
    document.body.append(shelf);
  }
  const name = `glass-${++made}`;
  const table = lightTable({ hold, limit, day }).join(' ');
  const place = `x="0" y="0" width="${width}" height="${height}"`;
  shelf.insertAdjacentHTML('beforeend', `<filter id="${name}" filterUnits="userSpaceOnUse" ${place} color-interpolation-filters="sRGB">
    <feImage ${place} preserveAspectRatio="none" result="way" href="${canvas.toDataURL('image/png')}"/>
    <feDisplacementMap in="SourceGraphic" in2="way" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
    <feColorMatrix type="saturate" values="${vivid}" result="seen"/>
    <feColorMatrix type="matrix" values="${light} ${light} ${light} 0 0 0 0 1"/>
    <feComponentTransfer result="held"><feFuncR type="table" tableValues="${table}"/><feFuncG type="table" tableValues="${table}"/><feFuncB type="table" tableValues="${table}"/></feComponentTransfer>
    <feComposite in="seen" in2="held" operator="arithmetic" k1="1" k2="0" k3="${day ? -1 : 0}" k4="${day ? 1 : 0}"/>
  </filter>`);
  return { name, node: /** @type {Element} */ (shelf.lastElementChild), width, height, held: 0 };
}

function lend(width, height, radius, look) {
  const key = [width, height, radius, look.depth, look.bend, look.vivid, look.hold, look.limit, look.day].join();
  const lens = lenses.get(key) ?? grind(width, height, radius, look);
  lenses.delete(key);
  lenses.set(key, lens);
  lens.held++;
  return lens;
}

function giveBack(lens) {
  if (!lens) return;
  lens.held--;
  let idle = [...lenses.values()].filter(one => !one.held).length;
  for (const [key, one] of lenses) {
    if (idle <= spare) return;
    if (one.held) continue;
    one.node.remove();
    lenses.delete(key);
    idle--;
  }
}

/**
 * The glass of Windows: what is behind is out of focus and bends at the rim, as through a lens, and the light runs along the edge. It is
 * made to look as that of Android (modules/folio-glass), with a filter of the window itself.
 *
 * The window shows nothing behind a view through one that fades: whatever holds this has to be opaque from the first moment, and the
 * glass fades by itself, as `shown` says, a shared value from 0 to 1.
 * @param {{ radius: number, look: Look, tint: string, rim: string, shadow?: string, gliding?: boolean, shown?: import('react-native-reanimated').SharedValue<number> }} props
 */
export function WindowGlass({ radius, look, tint, rim, shadow, gliding = false, shown }) {
  const pane = useRef(/** @type {any} */ (null));
  const { blur, depth, bend, vivid, hold, limit, shine, day } = look;
  useLayoutEffect(() => {
    const node = /** @type {HTMLElement} */ (pane.current);
    let lens = /** @type {Lens | null} */ (null);
    const fit = () => {
      // Its own size, whatever the page it is on is scaled by while it opens.
      const { offsetWidth: width, offsetHeight: height } = node;
      if (!width || !height || (lens?.width === width && lens.height === height)) return;
      const next = lend(width, height, radius, { blur, depth, bend, vivid, hold, limit, shine, day });
      node.style.backdropFilter = `blur(${blur}px) url(#${next.name})`;
      giveBack(lens);
      lens = next;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => { watch.disconnect(); giveBack(lens); };
  }, [bend, blur, day, depth, hold, limit, radius, shine, vivid]);
  const fade = useAnimatedStyle(() => ({ opacity: shown ? shown.get() : 1 }));
  const some = part => `color-mix(in srgb, ${rim} ${Math.round(part * shine * 100)}%, transparent)`;
  return (
    <Animated.View ref={pane} pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: tint }, shadow && { boxShadow: shadow }, gliding && glide, fade]}>
      {/* The thickness of the pane, just inside of its rim, and the light that falls on its upper half. */}
      <div style={{ ...ui.over, borderRadius: radius, boxShadow: `inset 0 1px 5px ${some(.14)}, inset 0 -1px 4px ${some(.07)}`, backgroundImage: `linear-gradient(${some(.07)}, transparent 46%)` }} />
      {/* The light comes from above, on the left, runs along the rim and leaves on the other side. */}
      <div style={{ ...ui.over, ...ui.rim, borderRadius: radius, backgroundImage: `linear-gradient(155deg, ${some(.92)}, ${some(.2)} 32%, ${some(.14)} 64%, ${some(.52)})` }} />
    </Animated.View>
  );
}

const ui = {
  over: /** @type {const} */ ({ position: 'absolute', inset: 0, pointerEvents: 'none' }),
  // Only its edge is painted: what is left of the whole once the inside is taken away.
  rim: /** @type {const} */ ({ padding: 1, mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)' }),
};
