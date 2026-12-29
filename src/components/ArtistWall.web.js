import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFolioTheme } from '../theme/appearance.js';
import { heroColor } from '../theme/styles.js';
import { corner, fonts, spacing, type } from '../theme/tokens.js';
import { ArtistTile, ArtistWords, initialSize, PhoneWall, Portrait, shade, wordsRoom } from './ArtistTiles.js';
import { SectionHeader } from './Controls.js';
import { longPress } from './longPress.js';
import { PressableScale } from './motion.js';
import { spinesFrom, spinesOf } from './wallShape.js';

const gap = 6;

/**
 * One of the artists in the row, as a record on its shelf: open, it is their portrait with the words of the wall at its foot; closed,
 * a slice of it with the name along its spine. The picture is as large as the open one in both, so that nothing in it moves or is drawn again.
 */
const Spine = React.memo(function Spine({ artist, place, open, alike, wide, closed, height, time, onOpen, onArtist, onMenu }) {
  const { color, reduceMotion } = useFolioTheme();
  const rank = place + 1;
  // Of a closed one only a slice is seen: the initial is made as small as it.
  const initial = { transform: [{ scale: open ? 1 : Math.min(1, closed * .7 / initialSize(wide, height, wordsRoom)) }] };
  const settle = reduceMotion ? null : open ? ui.arrives : ui.leaves;
  return (
    <View style={[ui.place, { flexGrow: open ? wide : closed }, !reduceMotion && ui.slides]}>
      <PressableScale accessibilityRole="button" accessibilityLabel={`Número ${rank}: ${artist.name}, ${time}`} scaleTo={.985} onPress={() => onArtist(artist)}
        onHoverIn={() => onOpen(place)} onFocus={() => onOpen(place)} {...longPress(artist.unlisted ? undefined : () => onMenu(artist))} style={[ui.spine, { backgroundColor: color.dark }]}>
        <View pointerEvents="none" style={[ui.picture, { width: wide, marginLeft: -wide / 2 }]}><Portrait artist={artist} width={wide} height={height} foot={wordsRoom} initialStyle={[initial, !reduceMotion && ui.grows]} /></View>
        <LinearGradient pointerEvents="none" colors={shade} locations={[0, .42, 1]} style={[ui.foot, { height: Math.round(height * .62) }]} />
        {alike ? null : <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.dim, settle, { opacity: open ? 0 : 1 }]}>
          <View style={[ui.along, { width: closed }]}>
            <Text numberOfLines={1} style={[ui.name, { maxHeight: height - 92 }]}>{artist.name}</Text>
            <Text style={ui.rank}>{rank}</Text>
          </View>
        </View>}
        <View pointerEvents="none" style={[ui.words, { width: wide }, settle, { opacity: open ? 1 : 0 }]}><ArtistWords name={artist.name} rank={rank} time={time} lead={!alike || wide >= 240} /></View>
      </PressableScale>
    </View>
  );
});

/**
 * "Tus artistas" in the window of a computer: all of them in one row, like records on a shelf, from one side of the page to the other. One is
 * open, the first until the pointer or the keyboard goes over another; a press opens their page, and the other button their menu.
 * Where there are few they are all open. A narrow window, or large text, has the wall of the phone (ArtistWall.js).
 */
export function ArtistWall({ artists, layout, say, onArtist, onMenu }) {
  const [opened, setOpened] = useState(0);
  if (!artists.length) return null;
  const { alike, open, closed, height } = spinesOf({ width: layout.contentWidth, count: artists.length, gap });
  const last = Math.min(opened, artists.length - 1);
  return (
    <>
      <SectionHeader title="Tus artistas" />
      {layout.contentWidth < spinesFrom || layout.largeText
        ? <PhoneWall artists={artists} layout={layout} tile={(artist, index, width, tall, lead = false) => <ArtistTile key={artist.key} artist={artist} rank={index + 1} width={width} height={tall} lead={lead}
          time={say(artist)} onArtist={onArtist} onMenu={onMenu} />} />
        : <View style={[ui.row, { height }]}>
          {artists.map((artist, index) => <Spine key={artist.key} artist={artist} place={index} open={alike || index === last} alike={alike} wide={open} closed={closed} height={height}
            time={say(artist)} onOpen={setOpened} onArtist={onArtist} onMenu={onMenu} />)}
        </View>}
    </>
  );
}

const ui = StyleSheet.create({
  row: { flexDirection: 'row', gap },
  place: { flexBasis: 0, flexShrink: 1, minWidth: 0 },
  // The page's own way of arriving (motion.cssEaseOut), a little longer: a whole row moves.
  slides: /** @type {any} */ ({ transitionProperty: 'flex-grow', transitionDuration: '460ms', transitionTimingFunction: 'cubic-bezier(.32, .72, 0, 1)' }),
  grows: /** @type {any} */ ({ transitionProperty: 'transform', transitionDuration: '460ms', transitionTimingFunction: 'cubic-bezier(.32, .72, 0, 1)' }),
  // The words come once there is room for them, and leave at once.
  arrives: /** @type {any} */ ({ transitionProperty: 'opacity', transitionDuration: '260ms', transitionDelay: '120ms', transitionTimingFunction: 'ease-out' }),
  leaves: /** @type {any} */ ({ transitionProperty: 'opacity', transitionDuration: '160ms', transitionTimingFunction: 'ease-out' }),
  spine: { flex: 1, borderRadius: corner.lg, overflow: 'hidden' },
  picture: { position: 'absolute', top: 0, bottom: 0, left: '50%' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  dim: { backgroundColor: 'rgba(4, 14, 14, .34)' },
  along: { position: 'absolute', left: 0, bottom: spacing.md, alignItems: 'center', gap: spacing.sm },
  // From the foot up, as on the spine of a record.
  name: /** @type {any} */ ({ ...type.subhead, fontWeight: '600', color: heroColor.text, writingMode: 'vertical-rl', transform: [{ rotate: '180deg' }] }),
  rank: { fontFamily: fonts.displayItalic, fontWeight: 'normal', fontSize: 30, lineHeight: 34, color: heroColor.text },
  words: { position: 'absolute', left: 0, bottom: 0 },
});
