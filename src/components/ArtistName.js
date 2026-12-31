import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useArtistFont } from '../theme/artistFonts.js';
import { alongName, lettering, lettersOf, twoParts } from '../theme/artistLetters.js';
import { useFolioTheme } from '../theme/context.js';
import { between, letterColors, rgbOf } from '../theme/coverTone.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { durations } from '../theme/tokens.js';
import { FitText } from './FitText.js';

// How tall a capital of the name may be: on a phone, and beside the picture in the window of a computer.
const tallest = { phone: 60, table: 88 };
// What it has to be at least to be written like this: a name that is longer goes in the letters of the app.
const shortest = 18;
const noPicture = { urls: [] };

/** What the light of a name is made of: a neon, a second print out of register, or only what keeps it legible over the picture (`shade`). */
function lightOf(drawn, tones, shade) {
  if (drawn.glow) return { textShadowColor: tones.bright, textShadowRadius: drawn.light, textShadowOffset: { width: 0, height: 0 } };
  // Android draws no shadow at all without a radius.
  if (drawn.drop) return { textShadowColor: tones.bright, textShadowRadius: .5, textShadowOffset: { width: drawn.light, height: drawn.light } };
  return shade;
}

/** The name itself, in one colour, in two or in as many as it has letters. */
function Letters({ drawn, tones }) {
  if (drawn.ramp) return alongName(drawn.lines).map(({ text, along }, index) => <Text key={index} style={{ color: between(tones.bright, tones.second, along) }}>{text}</Text>);
  if (drawn.duo) return twoParts(drawn.lines).map(({ text, second }) => <Text key={text} style={second ? { color: tones.bright } : null}>{text}</Text>);
  return drawn.lines.join('\n');
}

/**
 * The name of an artist in letters of their own (theme/artistLetters.js) and in the colours of their picture, as large as the width leaves
 * them. `plain` is how it is written when no face has its letters (hangul, kana, Cyrillic…) or the face could not be loaded; `shade` keeps
 * it legible over a picture and `width` is a first guess of the room there is, which is then measured. `picture` says which one it is where
 * the page is not in its colours. The title of an album (AlbumTitle.js) comes with its own `letters`, and keeps its room while they are
 * being decided (`waiting`); `whole` is what is read aloud and `centered` puts it in the middle.
 * @param {{ name: string, whole?: string, letters?: { face: string, cut: string } | null, waiting?: boolean, width: number, large?: boolean, centered?: boolean, picture?: { urls: string[], fallback?: string }, plain?: any, lines?: number, shade?: any, children?: React.ReactNode }} props
 */
export function ArtistName({ name, whole = name, letters: given = undefined, waiting = false, width, large = false, centered = false, picture = undefined, plain, lines: most = 2, shade, children }) {
  const { color, reduceMotion, pictureColors: around } = useFolioTheme();
  const { theme } = usePictureTheme({ enabled: Boolean(picture) && !around, ...(picture ?? noPicture) });
  const pictureColors = around ?? theme.pictureColors;
  const [room, setRoom] = useState(0);
  const letters = useMemo(() => (given === undefined ? lettersOf(name) : given), [given, name]);
  const drawn = useMemo(() => (letters ? lettering(name, letters, { width: room || width, tallest: large ? tallest.table : tallest.phone }) : null), [large, letters, name, room, width]);
  const tones = useMemo(() => letterColors(pictureColors?.main ?? rgbOf(color.accent), pictureColors?.second, color.paper), [color.accent, color.paper, pictureColors]);
  const font = useArtistFont(waiting ? undefined : drawn?.family);
  const measure = event => setRoom(Math.floor(event.nativeEvent.layout.width));

  if (!drawn || font === 'failed' || drawn.tall < shortest) return (
    <View style={[ui.row, centered && ui.middle]}>
      <FitText accessibilityRole="header" accessibilityLabel={whole} numberOfLines={most} adjustsFontSizeToFit minimumFontScale={.6} maxFontSizeMultiplier={1.3} style={[plain, { color: color.ink }, shade]}>{name}</FitText>
      {children}
    </View>
  );

  // The size is worked out from the width: the text size of the phone has no say in letters this large, and would only push them out of their line.
  const style = { fontFamily: drawn.family, fontWeight: /** @type {'normal'} */ ('normal'), fontSize: drawn.size, lineHeight: drawn.lineHeight, letterSpacing: drawn.letterSpacing, includeFontPadding: false,
    paddingTop: drawn.over + drawn.room, paddingBottom: drawn.under + drawn.room, paddingHorizontal: drawn.room };
  const place = { marginTop: -drawn.room, marginBottom: 2 + drawn.fall - drawn.foot - drawn.room, marginHorizontal: -drawn.room };
  const lines = drawn.lines.join('\n');
  return (
    <View onLayout={measure} style={ui.whole}>
      <View style={[ui.row, centered && ui.middle, { minHeight: drawn.lineHeight * drawn.lines.length }, drawn.tilt ? { transform: [{ rotate: `${drawn.tilt}deg` }], marginTop: drawn.lean, transformOrigin: centered ? 'center' : 'left' } : null]}>
        {font === 'ready' && !waiting ? (
          <Animated.View key={drawn.family} accessible accessibilityRole="header" accessibilityLabel={whole} entering={reduceMotion ? undefined : FadeIn.duration(durations.base)} style={[ui.through, place]}>
            {drawn.behind.map(({ x, y, color: tone }, index) => (
              <Text key={index} allowFontScaling={false} style={[style, centered && ui.centered, ui.behind, { color: tones[tone], transform: [{ translateX: x }, { translateY: y }] }, index ? null : shade]}>{lines}</Text>
            ))}
            <Text allowFontScaling={false} style={[style, centered && ui.centered, { color: drawn.tint ? tones.bright : color.ink }, drawn.behind.length ? null : lightOf(drawn, tones, shade)]}><Letters drawn={drawn} tones={tones} /></Text>
          </Animated.View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  whole: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  middle: { justifyContent: 'center' },
  centered: { textAlign: 'center' },
  // What the letters need round them covers nothing that can be touched.
  through: { pointerEvents: 'none' },
  behind: { position: 'absolute', top: 0, left: 0 },
});
