import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ArtistTile, PhoneWall, wallGap as gap } from './ArtistTiles.js';
import { SectionHeader } from './Controls.js';
import { wallOf } from './wallShape.js';

/** On a wide page: the first artist, twice as large as the others, which fill the two rows beside it. All of them, if asked for, go on under it. */
function WideWall({ artists, layout, all, tile, wall }) {
  const { columns, across, down, shown } = wall;
  const row = (/** @type {number} */ from, /** @type {number} */ to) => <View style={ui.row}>{artists.slice(from, to).map((artist, index) => tile(artist, from + index, across, down))}</View>;
  const beside = columns - 2;
  // Two artists share the page, and one has it: there is nothing to put under the first.
  if (artists.length < 3) {
    const width = Math.min(layout.contentWidth, (layout.contentWidth - gap * (artists.length - 1)) / artists.length);
    return <View style={ui.row}>{artists.map((artist, index) => tile(artist, index, width, down * 1.5, true))}</View>;
  }
  return (
    <View style={ui.rows}>
      <View style={ui.row}>
        {tile(artists[0], 0, across * 2 + gap, down * 2 + gap, true)}
        <View style={ui.rows}>{row(1, 1 + beside)}{row(1 + beside, shown)}</View>
      </View>
      {all && artists.length > shown ? <View style={[ui.row, ui.wrapped]}>{artists.slice(shown).map((artist, index) => tile(artist, shown + index, across, down))}</View> : null}
    </View>
  );
}

/**
 * "Tus artistas": those the listener hears most, as a wall of portraits, the larger the more they are heard. A press opens their
 * page, and a long one their menu; one that no catalog has (`unlisted`) has none. `say` puts what was heard of one into words.
 * In the window of a computer it is another one (ArtistWall.web.js).
 */
export function ArtistWall({ artists, layout, say, onArtist, onMenu }) {
  const [all, setAll] = useState(false);
  if (!artists.length) return null;
  const wide = layout.contentWidth >= 560 && !layout.largeText;
  const wall = wallOf({ width: layout.contentWidth, count: artists.length, gap, tallest: layout.shortLandscape ? 124 : 196 });
  const more = wide && artists.length > wall.shown;
  const tile = (artist, index, width, height, lead = false) => <ArtistTile key={artist.key} artist={artist} rank={index + 1} width={width} height={height} lead={lead}
    time={say(artist)} onArtist={onArtist} onMenu={onMenu} />;
  return (
    <>
      <SectionHeader title="Tus artistas" action={more ? all ? 'Ver menos' : 'Ver todo' : undefined} actionLabel={all ? 'Ver solo los primeros artistas' : `Ver tus ${artists.length} artistas más escuchados`}
        onAction={() => setAll(shown => !shown)} />
      {wide ? <WideWall artists={artists} layout={layout} all={all} tile={tile} wall={wall} /> : <PhoneWall artists={artists} layout={layout} tile={tile} />}
    </>
  );
}

const ui = StyleSheet.create({
  rows: { gap },
  row: { flexDirection: 'row', gap },
  wrapped: { flexWrap: 'wrap' },
});
