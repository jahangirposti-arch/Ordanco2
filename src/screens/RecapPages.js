import React, { use, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Artwork, CreatorAvatar } from '../components/Artwork.js';
import { ActionButton } from '../components/Controls.js';
import { distinctCovers } from '../components/distinctCovers.js';
import { FitText } from '../components/FitText.js';
import { LivingCover } from '../components/LivingCover.js';
import { PlayingBars } from '../components/PlayingBars.js';
import { recapTotals } from '../library/listeningStats.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, durations, fonts, keyRadius, spacing, type } from '../theme/tokens.js';
import { Portrait } from './ArtistScreen.js';
import { portraitUrls } from './artistPage.js';
import { fitting, minutes, minutesWord, playsText, recapBars, recapDays, tallest } from './recapFigures.js';

/**
 * The chapters of "Tu resumen", which are the same on a phone (ListeningRecap.js) and in the window of a computer (ListeningRecap.web.js):
 * what each one is of, what is behind it and what it says. How one goes from one to the next, and what the picture dissolves into, is
 * of each of them. `room` is the place a page has: `across` and `down` in points, the `half` of it, and whether it is `roomy`, with the
 * picture beside the words; else it is over them.
 */
const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const monthFormat = new Intl.DateTimeFormat('es', { month: 'long' });
const monthLetter = new Intl.DateTimeFormat('es', { month: 'narrow' });
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

const web = Platform.OS === 'web';
// In a page lower than this, the songs are closer to each other.
const lowPage = web ? 540 : 640;
// On an upright page, what the button beside the first cover takes, and what the words and the songs under it do.
const besideCover = 136;
const under = 400;
const factRow = 40;
// The covers behind the first page go by this slowly, in points a second.
const drift = 11;
// A phone cuts what goes over the line of a text: the marks of the capitals need more of it there.
const leading = web ? { title: 1.04, figure: .92 } : { title: 1.09, figure: 1.06 };
// A size is worked out from how many letters there are, and a phone makes sure of it: the listener may have larger text.
const fits = web ? null : { adjustsFontSizeToFit: true, minimumFontScale: .5, maxFontSizeMultiplier: 1.1 };

export const Kicker = ({ children }) => {
  const { color } = useFolioTheme();
  return <Text maxFontSizeMultiplier={1.4} style={[ui.kicker, { color: color.soft }]}>{children}</Text>;
};
export const Big = ({ children, size, lines = 3 }) => {
  const { color } = useFolioTheme();
  return <FitText accessibilityRole="header" {...fits} numberOfLines={web ? undefined : lines} style={[ui.big, { color: color.ink, fontSize: size, lineHeight: Math.round(size * leading.title), letterSpacing: -size * .014 }]}>{children}</FitText>;
};
export const Line = ({ children, large = false }) => {
  const { color } = useFolioTheme();
  return <Text maxFontSizeMultiplier={1.5} style={[large ? ui.lead : ui.line, { color: large ? color.ink : color.soft }]}>{children}</Text>;
};

/** A figure that counts up to where it is, the first time it is seen (`shown`). */
function Counted({ seconds, size, shown }) {
  const { color, reduceMotion } = useFolioTheme();
  const [part, setPart] = useState(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion || !shown) return undefined;
    let frame = 0;
    let start = 0;
    const next = now => {
      if (!start) start = now;
      const past = Math.min(1, (now - start) / 900);
      setPart(1 - (1 - past) ** 4);
      if (past < 1) frame = requestAnimationFrame(next);
    };
    frame = requestAnimationFrame(next);
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, shown]);
  // Figures have nothing under their line.
  return <Text {...fits} numberOfLines={web ? undefined : 1} accessibilityLabel={minutes(seconds)} style={[ui.big, ui.italic, { color: color.ink, fontSize: size, lineHeight: Math.round(size * leading.figure), letterSpacing: -size * .014 }]}>{minutes(part < 1 ? seconds * part : seconds)}</Text>;
}

/** The covers of the year, in columns that go by slowly, each one against the one beside it. With too few of them, the first one alone. */
function CoverWall({ covers, width, height, moving }) {
  const { reduceMotion } = useFolioTheme();
  const across = covers.length >= 9 ? 3 : covers.length >= 6 ? 2 : 1;
  if (across === 1) {
    const size = Math.max(width, height);
    return <View style={ui.alone}><Artwork track={covers[0]} size={size} radius={0} highResolution /></View>;
  }
  const down = Math.floor(covers.length / across);
  // The first column starts before the picture does: it is already there where this one comes out of the page.
  const before = .35;
  const size = Math.ceil(Math.max((width - across * spacing.md) / (across - before), height / down - spacing.md));
  const run = down * (size + spacing.md);
  return (
    <View style={[ui.wall, { left: -Math.round(size * before) }]}>
      {Array.from({ length: across }, (_, column) => {
        const own = covers.slice(column * down, (column + 1) * down);
        return (
          <Animated.View key={column} style={[ui.wallColumn, { marginTop: column % 2 ? -size * .4 : 0 }, reduceMotion ? null : {
            animationName: { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -run }] } }, animationDuration: Math.round(run / drift * 1000),
            animationIterationCount: 'infinite', animationTimingFunction: 'linear', animationDirection: column % 2 ? 'reverse' : 'normal', animationPlayState: moving ? 'running' : 'paused',
          }]}>
            {[...own, ...own, ...own].map((track, position) => <Artwork key={position} track={track} size={size} highResolution />)}
          </Animated.View>
        );
      })}
    </View>
  );
}

/** One of the figures of the year, with what it is of over it, or before it in a row where there is no room for that. */
function Fact({ label, value, detail, inRow }) {
  const { color } = useFolioTheme();
  if (inRow) return (
    <View accessible style={[ui.factRow, { borderTopColor: alpha(color.ink, .2) }]}>
      <Kicker>{label}</Kicker>
      <Text numberOfLines={1} adjustsFontSizeToFit={!web} minimumFontScale={.7} maxFontSizeMultiplier={1.2} style={[ui.factValue, ui.rowValue, { color: color.ink }]}>{value}</Text>
    </View>
  );
  return (
    <View accessible style={[ui.fact, { borderTopColor: alpha(color.ink, .2) }]}>
      <Kicker>{label}</Kicker>
      <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[ui.factValue, { color: color.ink }]}>{value}</Text>
      {detail ? <Line>{detail}</Line> : null}
    </View>
  );
}

/** The year month by month, or its only month day by day: the best one, and any other under the pointer, or at a touch (`touched` hears of it). */
function YearBars({ unit, bars, height, shown, onTouch }) {
  const { color, reduceMotion } = useFolioTheme();
  const [over, setOver] = useState(null);
  const best = tallest(bars);
  const told = bars.find(bar => bar.key === over) ?? best;
  const name = bar => capital((unit === 'month' ? monthFormat : dayFormat).format(bar.at));
  const isBest = told === best;
  const Column = onTouch ? Pressable : View;
  const reach = bar => (onTouch ? { accessibilityRole: /** @type {'button'} */ ('button'), onPress: () => { onTouch(); setOver(bar.key); } } : { onMouseEnter: () => setOver(bar.key) });
  return (
    <View style={ui.bars}>
      <View accessibilityLiveRegion="polite">
        <Kicker>{isBest ? unit === 'month' ? 'Tu mes con más música' : 'Tu día con más música' : 'Ese ' + (unit === 'month' ? 'mes' : 'día')}</Kicker>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.factValue, { color: color.ink }]}>{name(told)}</Text>
        <Line>{told.plays || told.seconds ? `${minutes(told.seconds)} ${minutesWord(told.seconds)}, ${playsText(told.plays)}` : 'Sin música'}</Line>
      </View>
      <View {...(onTouch ? null : { onMouseLeave: () => setOver(null) })} style={[ui.plot, { height, borderBottomColor: alpha(color.ink, .2) }]}>
        {bars.map((bar, position) => (
          <Column key={bar.key} accessible accessibilityLabel={`${name(bar)}: ${minutes(bar.seconds)} ${minutesWord(bar.seconds)}`} {...reach(bar)} style={ui.column}>
            <Animated.View style={[ui.bar, { height: bar.seconds ? Math.max(8, Math.round(height * bar.seconds / best.seconds)) : 3, backgroundColor: bar === best ? color.accent : alpha(color.ink, bar === told ? .72 : .3) },
              reduceMotion ? null : !shown ? ui.folded : { animationName: { from: { transform: [{ scaleY: 0 }] }, to: { transform: [{ scaleY: 1 }] } }, animationDuration: durations.grow, animationDelay: Math.round(position * 300 / bars.length), animationFillMode: 'backwards', animationTimingFunction: 'ease-out' }]} />
          </Column>
        ))}
      </View>
      <View style={ui.ticks}>
        {bars.map((bar, position) => (
          <Text key={bar.key} allowFontScaling={false} style={[ui.tick, unit === 'day' && ui.tightTick, { color: bar === told ? color.ink : color.soft }]}>{unit === 'month' ? monthLetter.format(bar.at) : position === 0 || (position + 1) % 5 === 0 ? position + 1 : ''}</Text>
        ))}
      </View>
    </View>
  );
}

// What the page of Windows lights up under the pointer.
const row = web ? { dataSet: { row: '' } } : null;

/** One of the ones that follow the first: its place, its picture, what it is called and how much it was heard. */
function Follower({ place, picture, title, detail, figure, label, onPress, playing, close = false }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress} {...row} style={({ pressed }) => [ui.follower, close && ui.close, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={1.2} style={[ui.place, { color: color.accent }]}>{place}</Text>
      {picture}
      <View style={ui.grow}>
        <Text numberOfLines={1} style={[ui.followerTitle, { color: color.ink }]}>{title}</Text>
        <Text numberOfLines={1} style={[ui.followerDetail, { color: color.soft }]}>{detail}</Text>
      </View>
      {playing === undefined ? null : <PlayingBars playing={playing} size={16} />}
      {figure ? <Text style={[ui.followerDetail, { color: color.soft }]}>{figure}</Text> : null}
    </Pressable>
  );
}

/** The artists that follow the first, side by side, where there is no room for a row of each. */
function Faces({ artists, across, onArtist }) {
  const { color, styles } = useFolioTheme();
  const width = Math.floor((across - spacing.md * 3) / 4);
  const size = Math.min(92, width);
  return (
    <View style={ui.faces}>
      {artists.map((entry, position) => (
        <Pressable key={entry.key} accessibilityRole="button" accessibilityLabel={`Número ${position + 2}: ${entry.name}, ${minutes(entry.seconds)} ${minutesWord(entry.seconds)}`} onPress={() => onArtist(entry)}
          style={({ pressed }) => [ui.face, { width }, pressed && styles.pressed]}>
          <View>
            <CreatorAvatar creator={entry} size={size} />
            {/* On a disc of the page's own colour, so it reads over any portrait. */}
            <View style={[ui.badge, { backgroundColor: color.paper }]}><Text allowFontScaling={false} style={[ui.badgeText, { color: color.accent }]}>{position + 2}</Text></View>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.faceName, { color: color.ink }]}>{entry.name}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[ui.followerDetail, { color: color.soft }]}>{minutes(entry.seconds)} min</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * The year of the listener, worked out once, and the chapters it is told in: the name of each one, the song (`of`) or the portrait
 * (`face`) that gives it its colours, and what draws its picture, `(place, moving)`, if it has one: where it is over the words, they go to the
 * foot of the page. The rest have only the light of their cover.
 */
export function useRecap({ name, summary, days, topArtists, topTracks, songs, topGenre, now }) {
  const totals = useMemo(() => recapTotals(days, now), [days, now]);
  const chart = useMemo(() => recapBars(days, totals.year), [days, totals.year]);
  const { count, streak } = useMemo(() => recapDays(days, totals.year), [days, totals.year]);
  const covers = useMemo(() => distinctCovers(songs, 12), [songs]);
  const heard = useMemo(() => new Map(summary.topTracks.map(entry => [entry.track.id, entry])), [summary.topTracks]);
  const [artist, ...otherArtists] = topArtists.slice(0, 5);
  const [song, ...otherSongs] = topTracks.slice(0, 5);
  const face = artist && portraitUrls(artist)[0];
  const chapters = [
    { id: 'year', label: `Tu ${totals.year}`, of: song, picture: covers.length ? (place, moving) => <CoverWall covers={covers} {...place} moving={moving} /> : null },
    // Without days enough for a chart, a cover takes its place.
    { id: 'time', label: 'Tu tiempo', of: otherSongs[0] ?? song, picture: chart || !otherSongs[0] ? null : place => <CoverWall covers={[otherSongs[0]]} {...place} moving={false} /> },
    artist ? { id: 'artists', label: otherArtists.length ? 'Tus artistas' : 'Tu artista', of: song, face,
      picture: place => <Portrait artist={{ ...artist, artworkUrl: face }} lies={place.width > place.height * 1.25} initial={Math.round(Math.min(place.width, place.height) * .5)} /> } : null,
    song ? { id: 'songs', label: otherSongs.length ? 'Tus canciones' : 'Tu canción', of: song } : null,
    { id: 'share', label: 'Para compartir', of: song },
  ].filter(entry => entry !== null);
  return { name, totals, chart, count, streak, heard, artist, otherArtists, song, otherSongs, topGenre, chapters,
    seconds: totals.yearSeconds || summary.seconds, plays: totals.yearPlays || summary.plays };
}

function YearPage({ recap: { name, totals }, room: { roomy, across, down } }) {
  const words = `${name ? name + ', tu' : 'Tu'} ${totals.year} en música`;
  return (
    <View style={[ui.words, { maxWidth: roomy ? across * .52 : undefined }]}>
      <Kicker>Tu resumen de Ondarco</Kicker>
      <Big size={fitting(words, { width: roomy ? across * .5 : across, most: Math.min(152, down * .23), least: 40, lines: 2 })}>{words}</Big>
      <Line large>Lo que más has escuchado desde que usas la app.</Line>
    </View>
  );
}

function TimePage({ recap: { totals, chart, count, streak, topGenre, seconds, plays }, room: { roomy, half, down }, shown, onTouch }) {
  const inRow = !roomy;
  const figure = fitting(minutes(seconds), { width: half * .92, most: Math.min(320, down * (roomy ? .4 : .22)), least: 80, lines: 1 });
  const row = streak > 1 ? <Fact inRow={inRow} label="Tu racha más larga" value={`${streak} días seguidos`} /> : null;
  const day = totals.peak && count > 1 && chart?.unit !== 'day' ? <Fact inRow={inRow} label={inRow ? 'Tu mejor día' : 'Tu día con más música'} value={capital(dayFormat.format(new Date(totals.peak.key + 'T12:00:00')))} detail={`${minutes(totals.peak.seconds)} ${minutesWord(totals.peak.seconds)}`} /> : null;
  const genre = topGenre ? <Fact inRow={inRow} label="Tu género" value={topGenre} /> : null;
  const rows = [day, row, genre].filter(Boolean).length;
  const facts = rows ? <View style={roomy && ui.facts}>{day}{row}{genre}</View> : null;
  // Upright, the chart has the height that the words and the rows leave.
  const plot = Math.round(roomy ? Math.max(120, Math.min(380, down * .5)) : Math.max(56, Math.min(380, down * .19, down - 254 - figure * leading.figure - rows * factRow)));
  return (
    <View style={[ui.halves, !roomy && ui.stacked]}>
      <View style={[ui.words, roomy && (chart ? ui.grow : { width: half })]}>
        <Kicker>{!totals.yearSeconds ? 'Has escuchado' : totals.current ? 'Este año has escuchado' : `En ${totals.year} has escuchado`}</Kicker>
        <Counted seconds={seconds} shown={shown} size={figure} />
        <Line large>{minutesWord(seconds)} de música, en {playsText(plays)}{count > 1 ? ` y ${count} días` : ''}.</Line>
        {roomy ? facts : null}
      </View>
      {chart ? <View style={roomy && ui.grow}><YearBars {...chart} shown={shown} onTouch={onTouch} height={plot} /></View> : null}
      {roomy ? null : facts}
    </View>
  );
}

function ArtistsPage({ recap: { artist, otherArtists }, room: { roomy, across, down }, onArtist }) {
  const width = roomy ? Math.max(Math.min(420, across), across * .48) : across;
  return (
    <View style={[ui.words, roomy ? { width } : { paddingTop: down * .3 }]}>
      <Kicker>Tu artista número 1</Kicker>
      <Big size={fitting(artist.name, { width, most: Math.min(148, down * (roomy ? .2 : .12)), least: 40 })}>{artist.name}</Big>
      <Line large>{minutes(artist.seconds)} {minutesWord(artist.seconds)} juntos, en {playsText(artist.plays)}.</Line>
      <View style={ui.actions}><ActionButton icon={artist.unlisted ? 'search' : 'user'} strong onPress={() => onArtist(artist)}>{artist.unlisted ? 'Buscar su música' : 'Ver artista'}</ActionButton></View>
      {!otherArtists.length ? null : !roomy ? <Faces artists={otherArtists} across={across} onArtist={onArtist} /> : <View style={ui.pairs}>
        {otherArtists.map((entry, position) => (
          <View key={entry.key} style={ui.pair}>
            <Follower place={position + 2} picture={<CreatorAvatar creator={entry} size={48} />} title={entry.name} detail={`${minutes(entry.seconds)} min`}
              label={`Número ${position + 2}: ${entry.name}`} onPress={() => onArtist(entry)} />
          </View>
        ))}
      </View>}
    </View>
  );
}

function SongsPage({ recap: { song, otherSongs, heard }, room: { roomy, across, down }, onPlay }) {
  const playing = use(NowPlaying);
  const isOn = entry => Boolean(playing?.track) && playing?.track?.id === entry.id;
  const hear = entry => (isOn(entry) && playing ? playing.toggle() : onPlay(entry));
  // Upright, the cover is as large as the songs under it leave, with its button beside it.
  const size = Math.round(roomy ? Math.min(down * .86, across * .4) : Math.max(120, Math.min(across - besideCover - spacing.lg, down * .42, down - under)));
  const close = down < lowPage;
  const of = heard.get(song.id);
  const sounds = isOn(song) && Boolean(playing?.playing);
  const kicker = <Kicker>Tu canción favorita</Kicker>;
  const listen = <ActionButton icon={sounds ? 'pause' : 'play'} strong onPress={() => hear(song)}>{sounds ? 'Pausar' : 'Escuchar'}</ActionButton>;
  const cover = (
    <View style={[ui.lifted, { width: size, height: size }]}>
      <View style={ui.cover}>
        <Artwork track={song} size={size} radius={0} highResolution />
        <LivingCover track={song} size={size} playing={sounds} />
      </View>
    </View>
  );
  return (
    <View style={[ui.halves, !roomy && ui.stacked]}>
      {roomy ? cover : <View style={ui.coverRow}>{cover}<View style={ui.ends}>{kicker}{listen}</View></View>}
      <View style={[ui.words, roomy && ui.grow]}>
        {roomy ? kicker : null}
        <Big lines={2} size={fitting(song.title, { width: roomy ? across - size - spacing.xxxl : across, most: Math.min(112, down * (!roomy ? .08 : close ? .13 : .165)), least: 34 })}>{song.title}</Big>
        <Line large>{song.artist}{of?.seconds >= 60 ? ` · ${minutes(of.seconds)} ${minutesWord(of.seconds)}` : ''}</Line>
        {roomy ? <View style={ui.actions}>{listen}</View> : null}
        {otherSongs.length ? <View>
          {otherSongs.map((entry, position) => (
            <Follower key={entry.id} close={close} place={position + 2} picture={<Artwork track={entry} size={44} />} title={entry.title} detail={entry.artist} playing={isOn(entry) ? Boolean(playing?.playing) : undefined}
              figure={heard.get(entry.id)?.seconds >= 60 ? `${minutes(heard.get(entry.id).seconds)} min` : null} label={`Número ${position + 2}: reproducir ${entry.title}`} onPress={() => hear(entry)} />
          ))}
        </View> : null}
      </View>
    </View>
  );
}

const pages = { year: YearPage, time: TimePage, artists: ArtistsPage, songs: SongsPage };

/**
 * What a chapter says, but for the last one, which each version has its own of. `shown` is whether it has been seen, for what moves the first
 * time, and `onTouch`, on a screen that is touched, hears of a bar of the year being chosen.
 * @param {{ id: string, recap: any, room: { roomy: boolean, across: number, down: number, half: number }, shown?: boolean, onTouch?: () => void, onPlay: (song: any) => void, onArtist: (artist: any) => void }} props
 */
export function RecapPage({ id, shown = true, ...props }) {
  const Page = pages[id];
  return <Page {...props} shown={shown} />;
}

const balanced = /** @type {any} */ (web ? { textWrap: 'balance' } : null);

const ui = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  alone: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  wall: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row', gap: spacing.md },
  wallColumn: { gap: spacing.md },
  halves: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxxl },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.xl },
  words: { gap: spacing.md },
  kicker: { ...type.kicker, fontSize: 12, lineHeight: 16 },
  // In two lines, both about as long: no word is left alone under the others.
  big: { fontFamily: fonts.display, fontWeight: 'normal', ...balanced },
  italic: { fontFamily: fonts.displayItalic },
  lead: { fontSize: 19, lineHeight: 27, fontWeight: '500', ...balanced },
  line: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.sm },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xl, marginTop: spacing.xl },
  fact: { flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: 4, borderTopWidth: 1, paddingTop: spacing.md },
  factValue: { fontFamily: fonts.display, fontSize: 28, lineHeight: 33, fontWeight: 'normal' },
  factRow: { minHeight: factRow, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, borderTopWidth: 1 },
  rowValue: { flexShrink: 1, fontSize: 22, lineHeight: 28, textAlign: 'right' },
  bars: { gap: spacing.lg },
  plot: { flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1 },
  // The air between bars is what they leave free: a margin in per cent would be measured on the whole chart.
  column: { flex: 1, minWidth: 0, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '78%', maxWidth: 46, borderTopLeftRadius: 6, borderTopRightRadius: 6, transformOrigin: 'bottom' },
  folded: { transform: [{ scaleY: 0 }] },
  ticks: { flexDirection: 'row', marginTop: -spacing.sm },
  tick: { flex: 1, textAlign: 'center', fontSize: 12, lineHeight: 16, fontWeight: '600' },
  // The number of a day may be wider than its bar.
  tightTick: { marginHorizontal: -8 },
  pairs: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm, marginHorizontal: -spacing.sm },
  pair: { width: '50%' },
  follower: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingHorizontal: spacing.sm, borderRadius: keyRadius(60) },
  close: { minHeight: 52 },
  place: { width: 20, textAlign: 'center', fontFamily: fonts.displayItalic, fontSize: 26, lineHeight: 30, fontWeight: 'normal' },
  followerTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  followerDetail: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  faces: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  face: { alignItems: 'center' },
  faceName: { fontSize: 14, lineHeight: 19, fontWeight: '600', marginTop: 6 },
  badge: { position: 'absolute', left: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.displayItalic, fontSize: 20, lineHeight: 24, fontWeight: 'normal' },
  lifted: { borderRadius: 20, borderCurve: 'continuous', boxShadow: '0 18px 60px rgba(0, 0, 0, .36)' },
  coverRow: { flexDirection: 'row', gap: spacing.lg },
  ends: { flex: 1, minWidth: 0, justifyContent: 'space-between' },
  cover: { borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden' },
});
