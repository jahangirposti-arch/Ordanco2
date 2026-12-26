import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { windows } from './windows.js';

/** The margins of the screen, on Windows: only the bar with the buttons of the window, where a phone has its clock. */
export function NativeSafeAreaProvider({ children, style, onInsetsChange, ref }) {
  const view = useRef(null);
  useEffect(() => {
    const element = view.current;
    const tell = () => {
      const { left: x, top: y, width, height } = element.getBoundingClientRect();
      onInsetsChange({ nativeEvent: { insets: { top: windows?.titleBar ?? 0, right: 0, bottom: 0, left: 0 }, frame: { x, y, width, height } } });
    };
    const observer = new ResizeObserver(tell);
    observer.observe(element);
    tell();
    return () => observer.disconnect();
  }, [onInsetsChange]);
  return (
    <View style={style} ref={element => {
      view.current = element;
      if (typeof ref === 'function') ref(element);
      else if (ref) ref.current = element;
    }}>{children}</View>
  );
}
