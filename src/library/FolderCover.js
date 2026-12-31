import React, { use } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CoverCopy, OverCover } from '../components/coverCopy.js';
import { useFolioTheme } from '../theme/appearance.js';
import { brand, corner } from '../theme/tokens.js';
import { PlaylistCover, playlistTone } from './PlaylistCover.js';

/** The playlists of a folder that are still there. */
export const insideFolder = (folder, lists) => folder.ids.map(id => lists.find(list => list.id === id)).filter(Boolean);

/** Where the page of a folder finds its colour: in the cover of its first playlist, and in that of the brand while it is empty. */
export function folderTone(folder, lists, tracksById) {
  const first = insideFolder(folder, lists)[0];
  return first ? playlistTone(first, tracksById) : { urls: [], fallback: brand.teal };
}

/**
 * The square that stands for a folder of playlists, in Biblioteca and on its page: the covers of its first four
 * playlists in a mosaic (one fills it). In a list it has a folder mark in the corner, so that it never reads as a playlist.
 */
export function FolderCover({ folder, lists, tracksById, size, radius = corner.md, marked = true }) {
  const { color } = useFolioTheme();
  const copy = use(CoverCopy);
  const over = use(OverCover);
  const shown = insideFolder(folder, lists).slice(0, 4);
  const half = size / 2;
  // Two playlists share the square in halves; with three, the first takes the left half and the others its right.
  const tall = index => shown.length === 2 || (shown.length === 3 && index === 0);
  const mark = Math.max(18, Math.round(size * .24));
  return (
    <View style={[ui.cover, { width: size, height: size, borderRadius: copy ? 0 : radius, backgroundColor: over ? 'transparent' : color.wash }]}>
      {shown.length ? <View style={ui.mosaic}>
        {shown.map((list, index) => shown.length === 1 ? <PlaylistCover key={list.id} list={list} tracksById={tracksById} size={size} radius={0} />
          : tall(index) ? (
            <View key={list.id} style={{ width: half, height: size, overflow: 'hidden' }}>
              <View style={{ marginStart: -half / 2 }}><PlaylistCover list={list} tracksById={tracksById} size={size} radius={0} /></View>
            </View>
          ) : <PlaylistCover key={list.id} list={list} tracksById={tracksById} size={half} radius={0} />)}
      </View> : <Feather accessible={false} name="folder" size={Math.round(size * .36)} color={color.soft} />}
      {marked && shown.length ? <View style={[ui.mark, { width: mark, height: mark, borderRadius: mark * .3, backgroundColor: color.paper }]}>
        <Feather accessible={false} name="folder" size={Math.round(mark * .58)} color={color.ink} />
      </View> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  cover: { borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  mosaic: { ...StyleSheet.absoluteFillObject, flexDirection: 'column', flexWrap: 'wrap' },
  mark: { position: 'absolute', end: 6, bottom: 6, alignItems: 'center', justifyContent: 'center' },
});
