import React, { useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';

/** Once a title has not fitted even at its smallest, it is written at that size and cut as any other text. Another title starts anew. */
function CutText({ children, numberOfLines, minimumFontScale = 1, style, ...text }) {
  const [cut, setCut] = useState(/** @type {string | null} */ (null));
  const small = cut === children;
  const { fontSize = 14 } = StyleSheet.flatten(style) ?? {};
  return (
    // Only of a text that is to be clipped does Android tell all the lines, also those that are left out.
    <Text {...text} numberOfLines={numberOfLines} minimumFontScale={minimumFontScale} adjustsFontSizeToFit={!small} ellipsizeMode={small ? 'tail' : 'clip'}
      onTextLayout={({ nativeEvent: { lines } }) => { if (lines.length > numberOfLines) setCut(children); }}
      style={small ? [style, { fontSize: fontSize * minimumFontScale }] : style}>{children}</Text>
  );
}

/**
 * A title that is written smaller to fit in its lines (`adjustsFontSizeToFit`), as far as `minimumFontScale`, and from there on ends in "…".
 * An iPhone does both. Android leaves out what does not fit without a sign of it, so that a title seems to be all there when it is not.
 * @param {import('react-native').TextProps} props
 */
export function FitText(props) {
  return Platform.OS === 'android' && props.adjustsFontSizeToFit && props.numberOfLines && typeof props.children === 'string' ? <CutText {...props} /> : <Text {...props} />;
}
