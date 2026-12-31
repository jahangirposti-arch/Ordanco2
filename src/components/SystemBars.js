import React, { useEffect, useRef } from 'react';
import { StatusBar } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/** @type {{ bars?: (light: boolean) => Promise<void> } | null} */
const native = requireOptionalNativeModule('FolioOpening');
// Who asks for what, in the order they came: the last one is over the others, as StatusBar has it with its own.
const asked = [];
const settle = () => { native?.bars?.(asked.at(-1)?.light ?? false)?.catch(() => {}); };

/**
 * What the system draws over the app: the clock at the top and, on an Android with them, the buttons at the foot, which have no band of
 * their own (plugins/withOwnBars.js). They are `light` over something dark. The last one there is on the screen counts.
 * @param {{ light: boolean, hidden?: boolean, animated?: boolean }} props
 */
export function SystemBars({ light, ...props }) {
  const mine = useRef({ light });
  useEffect(() => {
    const own = mine.current;
    asked.push(own);
    return () => {
      asked.splice(asked.indexOf(own), 1);
      settle();
    };
  }, []);
  useEffect(() => {
    mine.current.light = light;
    settle();
  }, [light]);
  return <StatusBar barStyle={light ? 'light-content' : 'dark-content'} {...props} />;
}
