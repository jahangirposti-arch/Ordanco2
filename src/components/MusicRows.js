import React, { createContext, use, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Artwork, CreatorAvatar } from './Artwork.js';
import { InColumns } from './Columns.js';
import { IconButton } from './Controls.js';
import { PlayingBars } from './PlayingBars.js';
import { SavedCheck } from './SavedCheck.js';
import { impact } from './haptics.js';
import { longPress } from './longPress.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, corner, fonts, lengthColumn, songRow, spacing, springs, touch } from '../theme/tokens.js';
import { formatTime } from '../catalog/catalog.js';
import { splitTitle } from '../catalog/cleanTitle.js';
import { useOnline } from '../app/useOnline.js';
import { songRow as rowOf } from '../desk/index.js';
import { remoteCatalogId, remoteCatalogName } from '../catalog/remoteCatalog.js';
import { playsOffline } from '../library/offline.js';
import { swipeActionFor } from '../library/swipeActions.js';

// The directory names countries in English and in full ("The United States Of America").
const countryNames = { US: 'EE. UU.', GB: 'Reino Unido', ES: 'España', MX: 'México', FR: 'Francia', DE: 'Alemania', IT: 'Italia', BR: 'Brasil',
  NL: 'Países Bajos', CH: 'Suiza', BE: 'Bélgica', RU: 'Rusia', PE: 'Perú', DO: 'Rep. Dominicana' };

// How far a row is dragged for its action, and how far it goes.
const swipeReach = 76;
const swipeEnd = 116;

/** One side of the strip under a row being dragged: what letting go will do. */
function SwipeHint({ offset, side, icon, label, fill, tint }) {
  const { styles } = useFolioTheme();
  const shown = useAnimatedStyle(() => {
    const distance = Math.max(0, offset.get() * side);
    return { width: distance, opacity: distance < swipeReach ? .35 + .45 * distance / swipeReach : 1 };
  });
  return (
    <Animated.View pointerEvents="none" style={[ui.hint, side > 0 ? ui.hintStart : ui.hintEnd, { backgroundColor: fill }, shown]}>
      <View style={[ui.hintCopy, side > 0 ? ui.hintStart : ui.hintEnd]}>
        <Feather accessible={false} name={icon} size={20} color={tint} />
        <Text style={[styles.faint, { color: tint }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
      </View>
    </Animated.View>
  );
}

/**
 * A song that can be dragged to either side, each with an action of swipeActions.js, or none: that side stays still.
 * The song's options offer the same. `still` is while songs are being chosen with a mouse, when the row stays the one it was.
 */
function SwipeRow({ saved, right, left, onSwipe, still, children }) {
  const { color, reduceMotion } = useFolioTheme();
  const toRight = right?.id;
  const toLeft = left?.id;
  const offset = useSharedValue(0);
  const armed = useSharedValue(0);
  const gesture = useMemo(() => Gesture.Pan().enabled(!still).activeOffsetX([-22, 22]).failOffsetY([-12, 12])
    .onUpdate(event => {
      offset.set(Math.max(toLeft ? -swipeEnd : 0, Math.min(toRight ? swipeEnd : 0, event.translationX * .8)));
      const side = offset.get() > swipeReach ? 1 : offset.get() < -swipeReach ? -1 : 0;
      if (side !== armed.get()) {
        armed.set(side);
        if (side) scheduleOnRN(impact);
      }
    })
    .onEnd(() => {
      if (armed.get() > 0) scheduleOnRN(onSwipe, toRight);
      else if (armed.get() < 0) scheduleOnRN(onSwipe, toLeft);
    })
    .onFinalize(() => {
      armed.set(0);
      offset.set(reduceMotion ? 0 : withSpring(0, springs.snap));
    }), [armed, offset, onSwipe, reduceMotion, still, toLeft, toRight]);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  const hint = ({ id, icon, label }) => (id === 'favorite' ? { icon, label: saved ? 'Quitar' : label, fill: color.accent, tint: color.onAccent }
    : { icon, label, fill: color.elevated, tint: color.ink });
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View collapsable={false}>
        {right ? <SwipeHint offset={offset} side={1} {...hint(right)} /> : null}
        {left ? <SwipeHint offset={offset} side={-1} {...hint(left)} /> : null}
        <Animated.View style={moving}>{children}</Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** What a screen reader can do with a song without opening its options: what its swipes and its buttons do. */
const spokenActions = [{ name: 'longpress', label: 'Opciones' }, { name: 'next', label: 'Reproducir a continuación' }, { name: 'queue', label: 'Añadir a la cola' }];

/**
 * What the rows show of the app, from the one place that knows it (Listener): the song that sounds, the saved ones and the
 * ones being chosen. `manner` is how every row is and what it does, and it hardly ever changes. The lists do not hear of
 * any of it, only their rows: a new song draws two of them again, not the pages they are on.
 * With a `mouse`, what a click does depends on the keys that are down, and `onPress` is asked; `roomy` is that a row has the width of a table.
 * @typedef {{ roomy?: boolean, mouse?: boolean, expandedText: boolean, editable: boolean, hideUnplayable: boolean, swipeRight: string, swipeLeft: string, onPlay: Function, onSave: Function,
 *   onOptions: Function, onSwipe: Function, onPick: Function | null, onPress?: Function }} RowManner
 */
export const SongRows = createContext(/** @type {{ currentId?: string, playing: boolean, savedIndex: { find: Function }, picked?: Map<string, any>, manner: RowManner } | null} */ (null));

/** On a computer the row answers the pointer whole (desktop/bridge/surface.js), and is chosen, carried and gone through with the keys (src/desk/). */
const held = (track, playOrder) => ({ ref: rowOf(track, playOrder), dataSet: { row: '', song: track.id } });
const tapped = { dataSet: { songtap: '' } };

const TrackRow = React.memo(function TrackRow({ track, playOrder, manner, picked, saved, active, playing, showSource, number, ranked, ownArtist, offline }) {
  const { color, styles } = useFolioTheme();
  const { expandedText, editable, mouse, swipeRight, swipeLeft } = manner;
  const onPlay = event => (mouse ? manner.onPress(track, playOrder, event) : manner.onPlay(track, playOrder));
  const onSave = () => manner.onSave(track);
  const onOptions = () => manner.onOptions(track);
  const onSwipe = action => manner.onSwipe(action, track);
  const onPick = manner.onPick ? () => manner.onPick(track) : undefined;
  const catalog = remoteCatalogId(track.id);
  const subtitle = showSource ? track.providerId === 'musicbrainz' ? 'Catálogo' : catalog ? remoteCatalogName(track.id) : 'En el dispositivo'
    : number ? null : track.genre;
  const { name, note } = splitTitle(track.title);
  // A station has a country for an artist; what it plays goes first, as the country is the part that can be cut.
  const detail = [offline && 'Sin conexión', ...(track.live ? ['En directo', track.genre, countryNames[track.countryCode] ?? track.artist] : [ownArtist ? null : track.artist, note, subtitle])].filter(Boolean).join(' · ');
  const unavailable = track.isPlayable === false;
  const picking = Boolean(onPick);
  // Alone in the width of the page of a computer, it says more.
  const whole = manner.roomy && !use(InColumns) && !number;
  const row = (
    <View {...(mouse ? held(track, playOrder) : null)} style={[styles.trackRow, mouse && ui.held, mouse && picked && { backgroundColor: alpha(color.accent, .16) }, (unavailable || offline) && styles.disabled]}>
      {/* In a page a button is another element than a box to mark, and changing one for the other would leave the keyboard nowhere. */}
      <Pressable accessibilityRole={picking && !mouse ? 'checkbox' : 'button'}
        accessibilityState={!picking ? { selected: active || (mouse && picked), disabled: unavailable } : mouse ? { selected: picked } : { checked: picked }}
        accessibilityLabel={picking ? `${track.title}, ${track.artist ?? ''}` : `${playing ? 'Sonando: ' : 'Reproducir '}${track.title}, ${track.artist ?? ''}${offline ? ', necesita conexión' : ''}`}
        accessibilityHint={picking ? undefined : 'Mantén pulsado para ver más opciones'}
        accessibilityActions={picking ? undefined : !editable ? spokenActions.slice(0, 1)
          : [...spokenActions, { name: 'favorite', label: saved ? 'Quitar de favoritos' : 'Añadir a favoritos' }]}
        onAccessibilityAction={event => {
          const action = event.nativeEvent.actionName;
          if (action === 'longpress') onOptions();
          else onSwipe(action);
        }}
        {...(mouse ? tapped : null)} disabled={unavailable && !picking} onPress={mouse ? onPlay : onPick ?? onPlay} onLongPress={picking && !mouse ? undefined : onOptions} delayLongPress={380}
        style={({ pressed }) => [styles.trackTap, pressed && styles.pressed]}>
        {ranked ? <Text style={[ui.rank, { color: active ? color.accent : color.faint }]} maxFontSizeMultiplier={1.3}>{number}</Text> : null}
        {number && !ranked ? (
          <View style={ui.number}>
            <Text style={[styles.muted, ui.numberText, active && { color: color.accent }]}>{number}</Text>
          </View>
        ) : (
          <View>
            <Artwork track={track} size={ranked ? songRow.ranked : songRow.cover} />
            {active ? (
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.activeArt, { backgroundColor: color.scrim }]}>
                <PlayingBars playing={playing} size={18} tint="#FFFFFF" />
              </View>
            ) : null}
          </View>
        )}
        <View style={styles.grow}>
          <View style={ui.titleRow}>
            {number && !ranked && active ? <PlayingBars playing={playing} size={13} /> : null}
            <Text numberOfLines={expandedText ? undefined : 1} style={[styles.trackTitle, styles.flexText, active && styles.activeTrackTitle]}>{name}</Text>
          </View>
          {detail ? <Text numberOfLines={expandedText ? undefined : 1} style={styles.muted}>{detail}</Text> : null}
        </View>
        {/* As the columns of a table, they are there for every song (SongColumns.js). */}
        {whole ? <Text numberOfLines={1} style={[styles.muted, ui.album]}>{track.album ?? ''}</Text> : null}
        {whole || (manner.roomy && track.duration > 0) ? <Text style={[styles.muted, ui.length]}>{track.duration > 0 && !track.live ? formatTime(track.duration) : ''}</Text> : null}
      </Pressable>
      {picking ? <View pointerEvents="none" style={[styles.iconButton, whole && ui.box]}>
        <Feather accessible={false} name={picked ? 'check-circle' : 'circle'} size={22} color={picked ? color.accent : color.faint} />
      </View> : <>
      {ranked ? null : <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Quitar de favoritos: ' + track.title : 'Añadir a favoritos: ' + track.title}
        accessibilityState={{ selected: saved, disabled: !editable }} disabled={!editable} onPress={onSave}
        style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, !editable && styles.disabled]}>
        <SavedCheck saved={saved} size={23} tint={color.faint} />
      </Pressable>}
      <IconButton icon="more-horizontal" iconSize={20} label={`Opciones de ${track.title}`} tint={color.soft} onPress={onOptions} />
      </>}
    </View>
  );
  const right = swipeActionFor(swipeRight);
  const left = swipeActionFor(swipeLeft);
  // Put in the strip and out of it, the row would be another one, without the keyboard that was on it.
  if ((picking && !mouse) || unavailable || !editable || (!right && !left)) return row;
  return <SwipeRow still={picking} saved={saved} right={right} left={left} onSwipe={onSwipe}>{row}</SwipeRow>;
});

/** The artist most of an album is by, whose name its songs need not repeat. */
function albumArtist(entries) {
  const counts = new Map();
  for (const { artist } of entries) if (artist) counts.set(artist, (counts.get(artist) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Short track lists inside a scrolling screen. Long collections use a virtualized list at screen level,
 * so this never nests a vertical list inside another one. `numbered` puts the number of each in the place of its cover, as the
 * songs of an album have it; 'rank' puts it beside the cover, for the most listened ones, whose heart is then in their options.
 * @param {{ entries: any[], playOrder?: any[], showSource?: boolean, numbered?: boolean | 'rank' }} props
 */
export const TrackRows = React.memo(function TrackRows({ entries, playOrder = entries, showSource = false, numbered = false }) {
  const online = useOnline();
  const { currentId, playing, savedIndex, picked, manner } = use(SongRows);
  const { hideUnplayable } = manner;
  const shown = useMemo(() => (hideUnplayable ? entries.filter(entry => entry.isPlayable !== false) : entries), [entries, hideUnplayable]);
  const ranked = numbered === 'rank';
  const artist = useMemo(() => (numbered && !ranked ? albumArtist(shown) : null), [shown, numbered, ranked]);
  return shown.map((entry, index) => (
    <TrackRow key={entry.id} track={entry} playOrder={playOrder} manner={manner} offline={!online && !playsOffline(entry)} active={entry.id === currentId}
      playing={playing && entry.id === currentId} number={numbered ? index + 1 : undefined} ranked={ranked} ownArtist={numbered === true && entry.artist === artist}
      showSource={showSource} saved={!!savedIndex.find(entry)} picked={picked?.has(entry.id) ?? false} />
  ));
});

/** The rows of some songs, for the pages, which are given it (`nav.renderTracks`). `playOrder` is what sounds after the one pressed. */
export function renderTracks(entries, playOrder = entries, showSource = false, numbered = /** @type {boolean | 'rank'} */ (false)) {
  return <TrackRows entries={entries} playOrder={playOrder} showSource={showSource} numbered={numbered} />;
}

export function CreatorRow({ creator, onPress, onLongPress, caption }) {
  const { color, styles } = useFolioTheme();
  const detail = caption || [creator.handle && '@' + creator.handle, creator.verified && 'Verificado'].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${creator.name}${creator.verified ? ', verificado' : ''}`}
      onPress={onPress} {...longPress(onLongPress)} style={({ pressed }) => [styles.trackRow, styles.creatorRow, pressed && styles.pressed]}>
      <CreatorAvatar creator={creator} size={52} />
      <View style={styles.grow}>
        <View style={ui.nameRow}>
          <Text style={[styles.trackTitle, styles.flexText]} numberOfLines={1}>{creator.name}</Text>
          {creator.verified ? <Feather accessible={false} name="check-circle" size={14} color={color.accent} /> : null}
        </View>
        {detail ? <Text style={styles.muted} numberOfLines={1}>{detail}</Text> : null}
      </View>
      <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
    </Pressable>
  );
}

function collectionLabel({ kind, typeLabel }) {
  if (kind === 'playlist') return 'Playlist';
  return kind === 'album' || kind === 'mb-album' ? typeLabel ?? 'Álbum' : null;
}

export function CollectionRow({ collection, cover = collection, onPress, onLongPress, caption }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={'Abrir ' + collection.title}
      onPress={onPress} {...longPress(onLongPress)} style={({ pressed }) => [styles.trackRow, styles.creatorRow, pressed && styles.pressed]}>
      <Artwork track={cover} size={52} />
      <View style={styles.grow}>
        <Text style={styles.trackTitle} numberOfLines={1}>{collection.title}</Text>
        <Text style={styles.muted} numberOfLines={1}>{[collectionLabel(collection), collection.artist, collection.kind === 'playlist' ? null : collection.releaseYear, caption].filter(Boolean).join(' · ')}</Text>
      </View>
      <Feather accessible={false} name="chevron-right" size={20} color={color.faint} />
    </Pressable>
  );
}

export function PendingReference({ id, kind, onRemove }) {
  const { color, styles } = useFolioTheme();
  const catalog = remoteCatalogId(id);
  const identifier = catalog ? id.slice(id.indexOf(':') + 1) : id;
  return <View style={styles.trackRow}>
    <View style={[styles.loadingCover, ui.pending]}>
      <Feather accessible={false} name={catalog === 'retired' ? 'slash' : 'cloud-off'} size={18} color={color.faint} />
    </View>
    <View style={[styles.grow, ui.pendingCopy]}>
      <Text style={styles.trackTitle}>{catalog === 'retired' ? 'Canción no disponible' : `${kind}${catalog ? ' de ' + remoteCatalogName(id) : ''} · ${identifier}`}</Text>
      <Text style={styles.muted}>{catalog === 'retired' ? 'Catálogo retirado' : 'Información sin confirmar'}</Text>
    </View>
    <IconButton icon="x" label={`Quitar ${kind.toLowerCase()} ${identifier}`} tint={color.soft} onPress={onRemove} />
  </View>;
}

const ui = StyleSheet.create({
  held: { marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm, borderRadius: corner.md },
  album: { flex: .7, minWidth: 0, marginTop: 0 },
  length: { width: lengthColumn, marginTop: 0, textAlign: 'right', fontVariant: ['tabular-nums'] },
  // In a table it takes the room of the two buttons it is there for.
  box: { width: touch.min * 2 },
  number: { width: 28, alignItems: 'center' },
  numberText: { marginTop: 0, fontVariant: ['tabular-nums'] },
  rank: { minWidth: 22, marginEnd: -spacing.xs, fontFamily: fonts.displayItalic, fontSize: 23, lineHeight: 28, fontWeight: 'normal' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  activeArt: { alignItems: 'center', justifyContent: 'center', borderRadius: corner.sm },
  hint: { position: 'absolute', top: spacing.xs, bottom: spacing.xs, overflow: 'hidden', borderRadius: corner.md, borderCurve: 'continuous' },
  hintStart: { left: 0 },
  hintEnd: { right: 0 },
  hintCopy: { position: 'absolute', top: 0, bottom: 0, width: swipeReach, alignItems: 'center', justifyContent: 'center', gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pending: { alignItems: 'center', justifyContent: 'center' },
  pendingCopy: { marginStart: 12 },
});
