import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Artwork, ArtworkCollage, drawnCovers, pictureSource } from '../components/Artwork.js';
import { FitText } from '../components/FitText.js';
import { contrast } from '../theme/coverTone.js';
import { alpha } from '../theme/tokens.js';
import { faceStyle } from './coverFaces.js';
import { auraLights, blend, dotRows, posterLines, shapeTiles, titleSize, waveBars } from './coverShapes.js';
import { useCoverFont } from './useCoverFont.js';

const corners = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];
const record = '#0C0C0E';

/** The ink of the cover where it reads on a colour, or else black or white. */
function inkOn(ground, ink) {
  if (contrast(ground, ink) >= 3) return ink;
  return contrast(ground, '#FFFFFF') >= contrast(ground, '#111111') ? '#FFFFFF' : '#111111';
}

/** Every layout is given the same: the design, its measures (`unit` is a hundredth of the side), its colours and its songs. */
function Title({ design, unit, ink, scale = 12, lines = 2, centered = false }) {
  const text = design.title.trim();
  const { font, ready } = useCoverFont(design.font);
  const type = unit * titleSize(text, font, centered ? 88 : 84, lines, scale);
  // Written again with another face it is another text: a system keeps what it measured with the first one.
  return text ? <FitText key={font + ready} numberOfLines={lines} adjustsFontSizeToFit minimumFontScale={.5} allowFontScaling={false}
    style={[faceStyle(font, type), centered && ui.centeredText, { color: ink }, !ready && ui.unread]}>{text}</FitText> : null;
}

function Subtitle({ design, unit, ink, centered = false }) {
  const text = design.subtitle.trim();
  return text ? <Text numberOfLines={1} allowFontScaling={false}
    style={[ui.subtitle, centered && ui.centeredText, { color: alpha(ink, .82), fontSize: unit * 4.6, lineHeight: unit * 6 }]}>{text}</Text> : null;
}

/** The words at the foot of the cover, over its ground. */
function Foot({ scale = 12, lines = 2, ...cover }) {
  const { unit } = cover;
  return (
    <View style={{ position: 'absolute', left: unit * 8, right: unit * 8, bottom: unit * 7, gap: unit }}>
      <Subtitle {...cover} />
      <Title {...cover} scale={scale} lines={lines} />
    </View>
  );
}

/** The icon in the first corner. */
function CornerIcon({ design, unit, ink }) {
  return design.icon ? <View style={{ position: 'absolute', left: unit * 8, top: unit * 8 }}><Feather accessible={false} name={design.icon} size={unit * 12} color={ink} /></View> : null;
}

/** The ground of the cover rising from its foot, so that the words read over whatever is under it. */
function Veil({ ground, light = 0 }) {
  return <LinearGradient colors={[alpha(ground, light), alpha(ground, light + .14), alpha(ground, .82), alpha(ground, .97)]} locations={[0, .34, .7, 1]} style={StyleSheet.absoluteFill} />;
}

function Collage(cover) {
  return <>
    <ArtworkCollage tracks={cover.tracks} size={cover.size} radius={0} />
    <Veil ground={cover.second} light={.08} />
    <CornerIcon {...cover} ink="#FFFFFF" />
    <Foot {...cover} />
  </>;
}

function Photo(cover) {
  return <>
    <Artwork track={cover.photo} size={cover.size} radius={0} highResolution={cover.sharp} />
    <Veil ground={cover.second} />
    <CornerIcon {...cover} ink="#FFFFFF" />
    <Foot {...cover} scale={15} />
  </>;
}

/** The cover of a song over itself, out of focus. */
function Reflection(cover) {
  const { photo, unit, size, second, sharp } = cover;
  const card = unit * 54;
  return <>
    <Image accessible={false} source={pictureSource(photo, 120)} contentFit="cover" cachePolicy="memory" blurRadius={Platform.OS === 'ios' ? 34 : 12} style={[StyleSheet.absoluteFill, ui.blurred]} />
    <LinearGradient colors={[alpha(second, .12), alpha(second, .3), alpha(second, .94)]} locations={[0, .5, .86]} style={StyleSheet.absoluteFill} />
    <View style={[ui.shadow, { position: 'absolute', top: unit * 11, left: (size - card) / 2, borderRadius: unit * 4, shadowRadius: unit * 5, shadowOffset: { width: 0, height: unit * 2.5 } }]}>
      <Artwork track={photo} size={card} radius={unit * 4} highResolution={sharp} />
    </View>
    <CenteredFoot {...cover} />
  </>;
}

/** The words in the middle of the foot, in one line. */
function CenteredFoot(cover) {
  const { unit } = cover;
  return (
    <View style={{ position: 'absolute', left: unit * 6, right: unit * 6, bottom: unit * 4, height: unit * 26, alignItems: 'center', justifyContent: 'center', gap: unit * .5 }}>
      <Title {...cover} scale={11} lines={1} centered />
      <Subtitle {...cover} centered />
    </View>
  );
}

/** The cover of a song through an arch, with the line of another round it. */
function Arch(cover) {
  const { photo, unit, size, first, sharp } = cover;
  const arch = (width, height, top) => ({ position: /** @type {'absolute'} */ ('absolute'), top: unit * top, left: (size - unit * width) / 2, width: unit * width, height: unit * height,
    borderTopLeftRadius: unit * width / 2, borderTopRightRadius: unit * width / 2 });
  return <>
    <View style={[arch(64, 63, 7), { borderWidth: Math.max(1, unit * .7), borderBottomWidth: 0, borderColor: first }]} />
    <View style={[arch(56, 59, 11), ui.clip]}><Artwork track={photo} size={unit * 56} height={unit * 59} radius={0} highResolution={sharp} /></View>
    <CenteredFoot {...cover} />
  </>;
}

/** Lights of the two colours that melt into each other, as on a wall. */
function Aura(cover) {
  const { design, first, second } = cover;
  const tones = [first, blend(first, '#FFFFFF', .42), blend(first, second, .42)];
  const lights = auraLights(design.variant).map(({ x, y, reach, tone }) =>
    `radial-gradient(circle ${Math.round(cover.size * reach)}px at ${Math.round(x * 100)}% ${Math.round(y * 100)}%, ${tones[tone]} 0%, ${alpha(tones[tone], .55)} 45%, ${alpha(tones[tone], 0)} 100%)`);
  // What is written first is drawn on top: the smaller lights over the great one.
  return <>
    <View style={[StyleSheet.absoluteFill, { backgroundImage: lights.reverse().join(', ') }]} />
    <LinearGradient colors={[alpha(second, 0), alpha(second, .7), second]} locations={[.4, .74, 1]} style={StyleSheet.absoluteFill} />
    <CornerIcon {...cover} ink={inkOn(tones[0], cover.ink)} />
    <Foot {...cover} scale={14} />
  </>;
}

/** Nothing but the title, as big as the cover holds it. */
function Poster(cover) {
  const { design, unit, ink, first, second } = cover;
  const { font, ready } = useCoverFont(design.font);
  const lines = posterLines(design.title);
  const { lineHeight } = faceStyle(font, 1, true);
  const type = Math.min(...lines.map(line => titleSize(line, font, 84, 1, 46)), 69 / (Math.max(1, lines.length) * lineHeight));
  const mark = contrast(first, second) >= 2 ? first : ink;
  return (
    <View style={{ flex: 1, padding: unit * 8, justifyContent: 'space-between' }}>
      <View style={[ui.row, { gap: unit * 3, height: unit * 9 }]}>
        {design.icon || lines.length ? <View style={{ width: unit * 9, height: unit * 9, borderRadius: unit * 4.5, backgroundColor: mark, alignItems: 'center', justifyContent: 'center' }}>
          {design.icon ? <Feather accessible={false} name={design.icon} size={unit * 5} color={inkOn(mark, ink)} /> : null}
        </View> : null}
        <View style={ui.grow}><Subtitle {...cover} /></View>
      </View>
      {lines.length ? <Text key={font + ready} numberOfLines={lines.length} adjustsFontSizeToFit minimumFontScale={.4} allowFontScaling={false}
        style={[faceStyle(font, unit * type, true), { color: ink }, !ready && ui.unread]}>{lines.join('\n')}</Text> : null}
    </View>
  );
}

/** A record half out of the cover, with the picture of a song, or a colour, as its label. On a ground as dark as it, it is of the first colour. */
function Vinyl(cover) {
  const { photo, unit, first, second, sharp } = cover;
  const coloured = contrast(second, record) < 1.2;
  const groove = coloured && contrast(first, '#FFFFFF') < 4 ? 'rgba(0, 0, 0, .16)' : 'rgba(255, 255, 255, .11)';
  const disc = (diameter, style) => ({ position: /** @type {'absolute'} */ ('absolute'), left: unit * (72 - diameter / 2), top: unit * (27 - diameter / 2),
    width: unit * diameter, height: unit * diameter, borderRadius: unit * diameter / 2, ...style });
  return <>
    <View style={disc(92, { backgroundColor: coloured ? first : record })} />
    {[84, 76, 68, 60, 52, 44].map(ring => <View key={ring} style={disc(ring, { borderWidth: Math.max(StyleSheet.hairlineWidth, unit * .25), borderColor: groove })} />)}
    <LinearGradient colors={['rgba(255, 255, 255, .2)', 'rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, .12)']} locations={[0, .38, .66, 1]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={disc(92)} />
    <View style={disc(36, { backgroundColor: coloured ? second : first, overflow: 'hidden' })}>{photo ? <Artwork track={photo} size={unit * 36} radius={0} highResolution={sharp} /> : null}</View>
    <View style={disc(4, { backgroundColor: record })} />
    <Foot {...cover} lines={1} />
  </>;
}

/** The sound of the playlist, in bars. */
function Wave(cover) {
  const { design, unit, first, ink } = cover;
  const bars = waveBars(design.variant, 19);
  const bar = 84 / (bars.length * 1.7 - .7);
  return <>
    <View style={[ui.row, { position: 'absolute', left: unit * 8, right: unit * 8, top: unit * 8, height: unit * 56, justifyContent: 'space-between' }]}>
      {bars.map((height, at) => <View key={at} style={{ width: unit * bar, height: Math.max(unit * bar, unit * 56 * height), borderRadius: unit * bar / 2,
        backgroundColor: blend(first, ink, at / (bars.length - 1) * .55) }} />)}
    </View>
    <Foot {...cover} />
  </>;
}

/** The arcs of the brand: standing one inside another, or spreading from a corner. */
function Arcs(cover) {
  const { design, unit, first, second } = cover;
  const steps = [0, .28, .52, .74];
  const way = design.variant % 3;
  if (way === 0) return <>
    {[84, 64, 44, 24].map((width, at) => <View key={width} style={{ position: 'absolute', bottom: 0, left: unit * (50 - width / 2), width: unit * width, height: unit * (width / 2 + 20),
      borderTopLeftRadius: unit * width / 2, borderTopRightRadius: unit * width / 2, backgroundColor: blend(first, second, at % 2 ? .78 : steps[at]) }} />)}
    <View style={{ position: 'absolute', left: unit * 8, right: unit * 8, top: unit * 7, gap: unit }}>
      <Title {...cover} lines={1} />
      <Subtitle {...cover} />
    </View>
  </>;
  return <>
    {[122, 92, 62, 32].map((width, at) => <View key={width} style={{ position: 'absolute', top: -unit * width / 2, left: unit * ((way === 1 ? 100 : 0) - width / 2), width: unit * width, height: unit * width,
      borderRadius: unit * width / 2, backgroundColor: blend(first, second, steps[3 - at]) }} />)}
    <Foot {...cover} />
  </>;
}

function Tile({ shape, turn, ground, tone, side }) {
  const half = turn % 2 ? { width: side / 2, height: side } : { width: side, height: side / 2 };
  const round = side / 2;
  const styles = {
    quarter: { width: side, height: side, [corners[turn]]: side },
    leaf: { width: side, height: side, [corners[turn]]: round, [corners[(turn + 2) % 4]]: round },
    circle: { width: side * .72, height: side * .72, borderRadius: side, margin: side * .14 },
    ring: { width: side * .72, height: side * .72, borderRadius: side, margin: side * .14, backgroundColor: 'transparent', borderWidth: side * .16, borderColor: tone },
    half: { ...half, [corners[turn]]: round, [corners[(turn + 1) % 4]]: round, alignSelf: /** @type {'flex-start' | 'flex-end'} */ (turn === 3 ? 'flex-end' : 'flex-start'), marginTop: turn === 0 ? side / 2 : 0 },
  };
  return (
    <View style={[ui.clip, { width: side, height: side, backgroundColor: ground }]}>
      {styles[shape] ? <View style={[{ backgroundColor: tone }, styles[shape]]} /> : null}
    </View>
  );
}

/** A poster of plain shapes, in four tones of the two colours. */
function Shapes(cover) {
  const { design, unit, size, first, second, ink } = cover;
  const tones = [first, blend(first, second, .5), blend(second, ink, .1), blend(first, ink, .72)];
  const side = size / 3;
  return <>
    <View style={[ui.tiles, { width: size + unit }]}>
      {shapeTiles(design.variant, 6).map((tile, at) => <Tile key={at} shape={tile.shape} turn={tile.turn} ground={tones[tile.ground]} tone={tones[tile.tone]} side={side} />)}
    </View>
    <Foot {...cover} scale={11} lines={1} />
  </>;
}

/** A wave of ink, printed in dots. */
function Dots(cover) {
  const { design, unit, first } = cover;
  const pitch = 84 / 10;
  return <>
    <View style={{ position: 'absolute', left: unit * 8, top: unit * 8 }}>
      {dotRows(design.variant, 10, 7).map((row, line) => (
        <View key={line} style={ui.row}>
          {row.map((dot, at) => <View key={at} style={[ui.middle, { width: unit * pitch, height: unit * pitch }]}>
            <View style={{ width: unit * pitch * .92 * dot, height: unit * pitch * .92 * dot, borderRadius: unit * pitch / 2, backgroundColor: first }} />
          </View>)}
        </View>
      ))}
    </View>
    <Foot {...cover} />
  </>;
}

/** One of the drawings of Ondarco, framed. */
function Picture(cover) {
  const { design, unit } = cover;
  return <>
    <View style={[ui.clip, { position: 'absolute', left: unit * 6, top: unit * 6, width: unit * 88, height: unit * 66, borderRadius: unit * 5 }]}>
      <Image accessible={false} source={drawnCovers[design.variant % drawnCovers.length]} contentFit="cover" style={StyleSheet.absoluteFill} />
    </View>
    <CenteredFoot {...cover} />
  </>;
}

function Gradient(cover) {
  return <>
    <LinearGradient colors={[cover.first, cover.second]} start={{ x: 0, y: 0 }} end={{ x: .6, y: 1 }} style={StyleSheet.absoluteFill} />
    <CornerIcon {...cover} ink={inkOn(cover.first, cover.ink)} />
    <Foot {...cover} scale={13} lines={3} />
  </>;
}

/** The icon on a disc of the first colour, with its light round it. */
function Emblem(cover) {
  const { design, unit, first, second, ink, size } = cover;
  return <>
    <View style={[StyleSheet.absoluteFill, { backgroundImage: `radial-gradient(circle ${Math.round(size * .62)}px at 50% 36%, ${blend(first, second, .35)} 0%, ${alpha(blend(first, second, .35), 0)} 100%)` }]} />
    <View style={[ui.middle, { position: 'absolute', top: unit * 14, left: unit * 28, width: unit * 44, height: unit * 44, borderRadius: unit * 22, backgroundColor: first }]}>
      <Feather accessible={false} name={design.icon ?? 'music'} size={unit * 22} color={inkOn(first, ink)} />
    </View>
    <CenteredFoot {...cover} />
  </>;
}

function Blocks(cover) {
  const { design, unit, first, ink } = cover;
  return <>
    <View style={[ui.middle, { position: 'absolute', left: 0, right: 0, top: 0, height: unit * 62, borderBottomRightRadius: unit * 31, backgroundColor: first }]}>
      {design.icon ? <Feather accessible={false} name={design.icon} size={unit * 26} color={inkOn(first, ink)} /> : null}
    </View>
    <Foot {...cover} scale={11} />
  </>;
}

const layouts = {
  collage: Collage,
  photo: Photo,
  reflection: Reflection,
  arch: Arch,
  aura: Aura,
  poster: Poster,
  vinyl: Vinyl,
  wave: Wave,
  arcs: Arcs,
  shapes: Shapes,
  dots: Dots,
  picture: Picture,
  gradient: Gradient,
  icon: Emblem,
  blocks: Blocks,
};
const fromSongs = ['collage', 'photo', 'reflection', 'arch'];

/**
 * The cover as designed, drawn at `size`: every measure is a share of it, so the small ones to choose from, the preview and the
 * saved image are the same picture. `colors` are the palette's two colours and the text that reads on the second, where the
 * words stand. `sharp` asks for the covers of the songs in their best size.
 */
export function CoverArt({ design, size, colors, tracks, sharp = false }) {
  const [first, second] = colors.colors;
  const Layout = layouts[!tracks.length && fromSongs.includes(design.layout) ? 'gradient' : design.layout] ?? Gradient;
  return (
    <View style={[ui.clip, { width: size, height: size, backgroundColor: second }]}>
      <Layout design={design} size={size} unit={size / 100} first={first} second={second} ink={colors.text} tracks={tracks}
        photo={tracks.find(track => track.id === design.photo) ?? tracks[0]} sharp={sharp} />
    </View>
  );
}

const ui = StyleSheet.create({
  clip: { overflow: 'hidden' },
  grow: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  middle: { alignItems: 'center', justifyContent: 'center' },
  tiles: { position: 'absolute', left: 0, top: 0, flexDirection: 'row', flexWrap: 'wrap' },
  subtitle: { fontWeight: '600' },
  centeredText: { textAlign: 'center' },
  unread: { opacity: 0 },
  blurred: { transform: [{ scale: 1.25 }] },
  shadow: { shadowColor: '#000000', shadowOpacity: .4 },
});
