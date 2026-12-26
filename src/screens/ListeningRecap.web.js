import React, { use, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { captureRef } from 'react-native-view-shot';
import Animated, { FadeIn, FadeInLeft, FadeInRight } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWindowInk } from '../app/windowInk.js';
import { windows } from '../app/windows.js';
import { Artwork, artworkTone, CreatorAvatar, pictureSource } from '../components/Artwork.js';
import { ActionButton } from '../components/Controls.js';
import { distinctCovers } from '../components/distinctCovers.js';
import { glide } from '../components/glide.js';
import { LivingCover } from '../components/LivingCover.js';
import { PlayingBars } from '../components/PlayingBars.js';
import { DeskKey, inTitle, keyRadius } from '../desk/DeskKey.js';
import { posterSize, RecapPoster } from '../desk/RecapPoster.js';
import { useSteps } from '../desk/recapSteps.js';
import { recapTotals } from '../library/listeningStats.js';
import { NowPlaying } from '../playback/nowPlaying.js';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { OnDark } from '../theme/OnDark.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, curves, durations, fonts, spacing, type } from '../theme/tokens.js';
import { Portrait } from './ArtistScreen.js';
import { portraitUrls } from './artistPage.js';
import { fitting, minutes, minutesWord, playsText, recapBars, recapDays, tallest } from './recapFigures.js';

const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const monthFormat = new Intl.DateTimeFormat('es', { month: 'long' });
const monthLetter = new Intl.DateTimeFormat('es', { month: 'narrow' });
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

// From this width on the picture is beside the words; in a narrower window, over them.
const roomyFrom = 860;
// What the buttons of the window take of its edge, at the end.
const windowButtons = 142;
const footer = 76;
// What is on a page grows with the window from this size on, letters and rows too: on a large screen it would be lost otherwise.
const drawnFor = { width: 1536, height: 816, most: 1.7 };
// Where the words that do not fit go out of sight, at the foot of a page.
const dissolves = 28;
// In a page lower than this, the songs are closer to each other.
const lowPage = 540;
// The covers behind the first page go by this slowly, in points a second.
const drift = 11;

const Kicker = ({ children }) => {
  const { color } = useFolioTheme();
  return <Text style={[ui.kicker, { color: color.soft }]}>{children}</Text>;
};
const Big = ({ children, size }) => {
  const { color } = useFolioTheme();
  return <Text accessibilityRole="header" style={[ui.big, { color: color.ink, fontSize: size, lineHeight: Math.round(size * 1.04), letterSpacing: -size * .014 }]}>{children}</Text>;
};
const Line = ({ children, large = false }) => {
  const { color } = useFolioTheme();
  return <Text style={[large ? ui.lead : ui.line, { color: large ? color.ink : color.soft }]}>{children}</Text>;
};

/** A figure that counts up to where it is, the first time it is seen. */
function Counted({ seconds, size }) {
  const { color, reduceMotion } = useFolioTheme();
  const [part, setPart] = useState(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return undefined;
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
  }, [reduceMotion]);
  // Figures have nothing under their line.
  return <Text accessibilityLabel={minutes(seconds)} style={[ui.big, ui.italic, { color: color.ink, fontSize: size, lineHeight: Math.round(size * .92), letterSpacing: -size * .014 }]}>{minutes(part < 1 ? seconds * part : seconds)}</Text>;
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

/** What is behind the words of a chapter: its picture, whole, dissolving into the page, or the light of it alone. */
function Backdrop({ shown, picture, light, roomy, width, height }) {
  const { color } = useFolioTheme();
  const place = roomy ? { width: Math.round(width * .6), height } : { width, height: Math.round(height * .56) };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, ui.eases, !shown && ui.gone]}>
      {picture ? <View style={[ui.picture, place, roomy ? ui.meltsAcross : ui.meltsDown]}>{picture(place)}</View> : light ? <>
        <Image accessible={false} source={pictureSource(light, 120)} contentFit="cover" blurRadius={28} cachePolicy="memory" style={ui.light} />
        <LinearGradient colors={[alpha(color.paper, .5), alpha(color.paper, .84), color.paper]} style={StyleSheet.absoluteFill} />
      </> : null}
    </View>
  );
}

/** One of the figures of the year, with what it is of over it. */
function Fact({ label, value, detail }) {
  const { color } = useFolioTheme();
  return (
    <View accessible style={[ui.fact, { borderTopColor: alpha(color.ink, .2) }]}>
      <Kicker>{label}</Kicker>
      <Text numberOfLines={2} style={[ui.factValue, { color: color.ink }]}>{value}</Text>
      {detail ? <Line>{detail}</Line> : null}
    </View>
  );
}

/** The year month by month, or its only month day by day: the best one, and under the pointer any other. */
function YearBars({ unit, bars, height }) {
  const { color, reduceMotion } = useFolioTheme();
  const [over, setOver] = useState(null);
  const best = tallest(bars);
  const told = bars.find(bar => bar.key === over) ?? best;
  const name = bar => capital((unit === 'month' ? monthFormat : dayFormat).format(bar.at));
  const isBest = told === best;
  return (
    <View style={ui.bars}>
      <View accessibilityLiveRegion="polite">
        <Kicker>{isBest ? unit === 'month' ? 'Tu mes con más música' : 'Tu día con más música' : 'Ese ' + (unit === 'month' ? 'mes' : 'día')}</Kicker>
        <Text numberOfLines={1} style={[ui.factValue, { color: color.ink }]}>{name(told)}</Text>
        <Line>{told.plays || told.seconds ? `${minutes(told.seconds)} ${minutesWord(told.seconds)}, ${playsText(told.plays)}` : 'Sin música'}</Line>
      </View>
      <View {...{ onMouseLeave: () => setOver(null) }} style={[ui.plot, { height, borderBottomColor: alpha(color.ink, .2) }]}>
        {bars.map((bar, position) => (
          <View key={bar.key} accessible accessibilityLabel={`${name(bar)}: ${minutes(bar.seconds)} ${minutesWord(bar.seconds)}`} {...{ onMouseEnter: () => setOver(bar.key) }} style={ui.column}>
            <Animated.View style={[ui.bar, { height: bar.seconds ? Math.max(8, Math.round(height * bar.seconds / best.seconds)) : 3, backgroundColor: bar === best ? color.accent : alpha(color.ink, bar === told ? .72 : .3) },
              reduceMotion ? null : { animationName: { from: { transform: [{ scaleY: 0 }] }, to: { transform: [{ scaleY: 1 }] } }, animationDuration: 520, animationDelay: Math.round(position * 300 / bars.length), animationFillMode: 'backwards', animationTimingFunction: 'ease-out' }]} />
          </View>
        ))}
      </View>
      <View style={ui.ticks}>
        {bars.map((bar, position) => (
          <Text key={bar.key} style={[ui.tick, unit === 'day' && ui.tightTick, { color: bar === told ? color.ink : color.soft }]}>{unit === 'month' ? monthLetter.format(bar.at) : position === 0 || (position + 1) % 5 === 0 ? position + 1 : ''}</Text>
        ))}
      </View>
    </View>
  );
}

/** One of the ones that follow the first: its place, its picture, what it is called and how much it was heard. */
function Follower({ place, picture, title, detail, figure, label, onPress, playing, close = false }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress} {...{ dataSet: { row: '' } }} style={({ pressed }) => [ui.follower, close && ui.close, pressed && styles.pressed]}>
      <Text style={[ui.place, { color: color.accent }]}>{place}</Text>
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

/** The year as a picture that is copied, to be pasted in a conversation, or saved. */
function Share({ height, wide, roomy, scale, year, name, seconds, artists, songs, onShare }) {
  const { color } = useFolioTheme();
  const poster = useRef(null);
  const [ready, setReady] = useState(!songs.length);
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState('');
  const width = Math.round(Math.min(wide * (roomy ? .42 : 1), height * posterSize.width / posterSize.height));
  const besides = roomy ? wide - width - spacing.xxxl : wide;
  const draw = () => captureRef(poster, { format: 'png', ...posterSize });
  const send = async (task, said) => {
    setBusy(true);
    setTold('');
    const done = await task().catch(() => null);
    setTold(done === null ? 'No se pudo crear la imagen. Inténtalo de nuevo.' : done === false ? '' : said);
    setBusy(false);
  };
  const copy = () => send(async () => { await windows.copyImage(await draw()); }, 'Imagen copiada. Pégala donde quieras.');
  const save = () => send(async () => windows.saveAs(await draw(), `Mi ${year} en Ondarco.png`), 'Imagen guardada.');
  return (
    <View style={[ui.halves, !roomy && ui.stacked]}>
      {/* The picture is drawn at the size it has on the screen, for it to be copied as it is seen. */}
      <View style={[ui.sleeve, { width: Math.round(width * scale), zoom: 1 / scale }]}>
        <RecapPoster posterRef={poster} width={Math.round(width * scale)} year={year} name={name} seconds={seconds} artists={artists} songs={songs} onReady={() => setReady(true)} />
      </View>
      <View style={[ui.words, roomy && ui.grow]}>
        <Kicker>Tu {year} en una imagen</Kicker>
        <Big size={fitting(`Así suena tu ${year}`, { width: besides, most: roomy ? Math.min(132, height * .24) : 56, least: 36 })}>Así suena tu {year}</Big>
        <Line large>Cópiala y pégala en un chat, o guárdala en el ordenador.</Line>
        <View style={ui.actions}>
          <ActionButton icon="copy" strong disabled={!ready || busy} onPress={copy}>Copiar imagen</ActionButton>
          <ActionButton icon="download" disabled={!ready || busy} onPress={save} style={{ backgroundColor: alpha(color.ink, .14) }}>Guardar imagen</ActionButton>
          <ActionButton icon="type" style={{ backgroundColor: alpha(color.ink, .14) }} onPress={() => { onShare(); setTold('Texto copiado. Pégalo donde quieras.'); }}>Copiar como texto</ActionButton>
        </View>
        <Text accessibilityLiveRegion="polite" style={[ui.line, ui.told]}>{told}</Text>
      </View>
    </View>
  );
}

/** The chapters of the story, over the page: where one is, and any of them at a press. In a narrow window only how many there are. */
function Chapters({ chapters, at, named, onGo }) {
  const { color, styles } = useFolioTheme();
  return (
    <View accessibilityRole="tablist" style={[ui.chapters, !named && styles.grow]} {...inTitle}>
      {chapters.map((chapter, position) => {
        const here = position === at;
        return (
          <Pressable key={chapter.id} accessibilityRole="tab" accessibilityLabel={chapter.label} accessibilityState={{ selected: here }} onPress={() => onGo(position)}
            style={({ pressed }) => [named ? ui.chapter : ui.segment, named && here && { backgroundColor: alpha(color.ink, .15) }, pressed && styles.pressed]}>
            {named ? <Text numberOfLines={1} style={[ui.chapterName, { color: here ? color.ink : color.soft }]}>{chapter.label}</Text>
              : <View style={[ui.mark, { backgroundColor: alpha(color.ink, position <= at ? 1 : .3) }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

function Story({ onClose, name, summary, days, topArtists, topTracks, songs, topGenre, now, onPlay, onArtist, onShare }) {
  const outer = useFolioTheme();
  const { solidSurfaces, reduceMotion } = outer;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const playing = use(NowPlaying);
  const [{ at, way }, setPlace] = useState({ at: 0, way: 1 });
  const totals = useMemo(() => recapTotals(days, now), [days, now]);
  const chart = useMemo(() => recapBars(days, totals.year), [days, totals.year]);
  const { count, streak } = useMemo(() => recapDays(days, totals.year), [days, totals.year]);
  const covers = useMemo(() => distinctCovers(songs, 12), [songs]);
  const [artist, ...otherArtists] = topArtists.slice(0, 5);
  const [song, ...otherSongs] = topTracks.slice(0, 5);
  const heard = useMemo(() => new Map(summary.topTracks.map(entry => [entry.track.id, entry])), [summary.topTracks]);

  const roomy = width >= roomyFrom;
  const top = insets.top || 44;
  const scale = roomy ? Math.max(1, Math.min(drawnFor.most, width / drawnFor.width, height / drawnFor.height)) : 1;
  const side = Math.round(Math.max(20, Math.min(110, width * .055)));
  // In the measures of the page, which the window makes larger.
  const across = (width - side * 2) / scale;
  const down = (height - top - footer) / scale - dissolves - spacing.sm;
  const half = roomy ? across * .5 : across;
  const seconds = totals.yearSeconds || summary.seconds;
  const plays = totals.yearPlays || summary.plays;
  const face = artist && portraitUrls(artist)[0];

  const chapters = [
    { id: 'year', label: `Tu ${totals.year}`, of: song, picture: covers.length ? place => <CoverWall covers={covers} {...place} moving={at === 0} /> : null },
    // Without days enough for a chart, a cover takes its place.
    { id: 'time', label: 'Tu tiempo', of: otherSongs[0] ?? song, picture: chart || !otherSongs[0] ? null : place => <CoverWall covers={[otherSongs[0]]} {...place} moving={false} /> },
    artist ? { id: 'artists', label: otherArtists.length ? 'Tus artistas' : 'Tu artista', of: song, face,
      picture: place => <Portrait artist={{ ...artist, artworkUrl: face }} lies={place.width > place.height * 1.25} initial={Math.round(Math.min(place.width, place.height) * .5)} /> } : null,
    song ? { id: 'songs', label: otherSongs.length ? 'Tus canciones' : 'Tu canción', of: song } : null,
    { id: 'share', label: 'Para compartir', of: song },
  ].filter(entry => entry !== null);
  const chapter = chapters[Math.min(at, chapters.length - 1)];
  const go = position => {
    const next = Math.max(0, Math.min(chapters.length - 1, position));
    if (next !== at) setPlace({ at: next, way: next > at ? 1 : -1 });
  };
  const root = useSteps(by => go(at + by));

  // Each chapter in the colours of its picture, as any page of the app.
  const tone = chapter.face ? { urls: [chapter.face] } : chapter.of ? artworkTone(chapter.of) : { urls: [] };
  const { theme } = usePictureTheme({ enabled: !solidSurfaces, keep: true, ...tone });
  const { color, styles } = theme;
  useWindowInk(color.ink);

  const isOn = entry => Boolean(playing?.track) && playing?.track?.id === entry.id;
  const hear = entry => (isOn(entry) && playing ? playing.toggle() : onPlay(entry));
  const following = chapters[at + 1];

  const pages = {
    year: () => (
      <View style={[ui.words, { maxWidth: roomy ? across * .52 : undefined }]}>
        <Kicker>Tu resumen de Ondarco</Kicker>
        <Big size={fitting(`${name ? name + ', tu' : 'Tu'} ${totals.year} en música`, { width: roomy ? across * .5 : across, most: Math.min(152, down * .23), least: 40, lines: 2 })}>{name ? `${name}, tu` : 'Tu'} {totals.year} en música</Big>
        <Line large>Lo que más has escuchado desde que usas la app.</Line>
      </View>
    ),
    time: () => {
      const row = streak > 1 ? <Fact label="Tu racha más larga" value={`${streak} días seguidos`} /> : null;
      const day = totals.peak && count > 1 && chart?.unit !== 'day' ? <Fact label="Tu día con más música" value={capital(dayFormat.format(new Date(totals.peak.key + 'T12:00:00')))} detail={`${minutes(totals.peak.seconds)} ${minutesWord(totals.peak.seconds)}`} /> : null;
      const genre = topGenre ? <Fact label="Tu género" value={topGenre} /> : null;
      return (
        <View style={[ui.halves, !roomy && ui.stacked]}>
          <View style={[ui.words, roomy && (chart ? ui.grow : { width: half })]}>
            <Kicker>{!totals.yearSeconds ? 'Has escuchado' : totals.current ? 'Este año has escuchado' : `En ${totals.year} has escuchado`}</Kicker>
            <Counted seconds={seconds} size={fitting(minutes(seconds), { width: half * .92, most: Math.min(320, down * .4), least: 80, lines: 1 })} />
            <Line large>{minutesWord(seconds)} de música, en {playsText(plays)}{count > 1 ? ` y ${count} días` : ''}.</Line>
            {day || row || genre ? <View style={ui.facts}>{day}{row}{genre}</View> : null}
          </View>
          {chart ? <View style={roomy && ui.grow}><YearBars {...chart} height={Math.round(Math.max(120, Math.min(380, down * (roomy ? .5 : .26))))} /></View> : null}
        </View>
      );
    },
    artists: () => (
      <View style={[ui.words, roomy ? { width: Math.max(420, across * .48) } : { paddingTop: down * .48 }]}>
        <Kicker>Tu artista número 1</Kicker>
        <Big size={fitting(artist.name, { width: roomy ? Math.max(420, across * .48) : across, most: Math.min(148, down * (roomy ? .2 : .12)), least: 40 })}>{artist.name}</Big>
        <Line large>{minutes(artist.seconds)} {minutesWord(artist.seconds)} juntos, en {playsText(artist.plays)}.</Line>
        {artist.readOnly ? null : <View style={ui.actions}><ActionButton icon="user" strong onPress={() => onArtist(artist)}>Ver artista</ActionButton></View>}
        {otherArtists.length ? <View style={ui.pairs}>
          {otherArtists.map((entry, position) => (
            <View key={entry.key} style={roomy ? ui.pair : ui.whole}>
              <Follower place={position + 2} picture={<CreatorAvatar creator={entry} size={48} />} title={entry.name} detail={`${minutes(entry.seconds)} min`}
                label={`Número ${position + 2}: ${entry.name}`} onPress={entry.readOnly ? undefined : () => onArtist(entry)} />
            </View>
          ))}
        </View> : null}
      </View>
    ),
    songs: () => {
      const size = Math.round(roomy ? Math.min(down * .86, across * .4) : Math.min(across, down * .4));
      const of = heard.get(song.id);
      const sounds = isOn(song) && Boolean(playing?.playing);
      return (
        <View style={[ui.halves, !roomy && ui.stacked]}>
          <View style={[ui.cover, { width: size, height: size }]}>
            <Artwork track={song} size={size} radius={0} highResolution />
            <LivingCover track={song} size={size} playing={sounds} />
          </View>
          <View style={[ui.words, roomy && ui.grow]}>
            <Kicker>Tu canción favorita</Kicker>
            <Big size={fitting(song.title, { width: roomy ? across - size - spacing.xxxl : across, most: Math.min(112, down * (!roomy ? .1 : down < lowPage ? .13 : .165)), least: 34 })}>{song.title}</Big>
            <Line large>{song.artist}{of?.seconds >= 60 ? ` · ${minutes(of.seconds)} ${minutesWord(of.seconds)}` : ''}</Line>
            <View style={ui.actions}><ActionButton icon={sounds ? 'pause' : 'play'} strong onPress={() => hear(song)}>{sounds ? 'Pausar' : 'Escuchar'}</ActionButton></View>
            {otherSongs.length ? <View>
              {otherSongs.map((entry, position) => (
                <Follower key={entry.id} close={down < lowPage} place={position + 2} picture={<Artwork track={entry} size={44} />} title={entry.title} detail={entry.artist} playing={isOn(entry) ? Boolean(playing?.playing) : undefined}
                  figure={heard.get(entry.id)?.seconds >= 60 ? `${minutes(heard.get(entry.id).seconds)} min` : null} label={`Número ${position + 2}: reproducir ${entry.title}`} onPress={() => hear(entry)} />
              ))}
            </View> : null}
          </View>
        </View>
      );
    },
    share: () => <Share height={Math.round(roomy ? down * .94 : down * .62)} wide={across} roomy={roomy} scale={scale} year={totals.year} name={name} seconds={seconds} artists={topArtists.slice(0, 5)} songs={topTracks.slice(0, 5)} onShare={onShare} />,
  };

  return (
    <FolioTheme.Provider value={theme}>
      <Animated.View ref={root} style={[ui.root, { backgroundColor: color.paper }, glide]}>
        {chapters.map((entry, position) => <Backdrop key={entry.id} shown={position === at} picture={entry.picture} light={entry.of} roomy={roomy} width={width} height={height} />)}
        <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, .42)', 'rgba(0, 0, 0, 0)']} style={[ui.shade, { height: top * 2 }]} />
        <LinearGradient pointerEvents="none" colors={[alpha(color.paper, 0), alpha(color.paper, .9)]} style={[ui.base, { height: footer * 1.6 }]} />

        <View pointerEvents="box-none" style={[ui.head, { height: top }]}>
          <View {...inTitle}><DeskKey icon="chevron-left" iconSize={20} text="Salir" label="Salir del resumen" tint={color.ink} onPress={onClose} /></View>
          <View pointerEvents="box-none" style={ui.centre}><Chapters chapters={chapters} at={at} named={roomy} onGo={go} /></View>
        </View>

        <Animated.View key={chapter.id} entering={(reduceMotion ? FadeIn.duration(durations.fast) : way > 0 ? FadeInRight.duration(380) : FadeInLeft.duration(380)).easing(curves.easeOut)} style={ui.stage}>
          <ScrollView style={[ui.scroller, { zoom: scale }]} contentContainerStyle={[ui.page, !roomy && chapter.id === 'year' && ui.low, { paddingHorizontal: side / scale }]}>{pages[chapter.id]()}</ScrollView>
        </Animated.View>

        <View pointerEvents="box-none" style={[ui.foot, { paddingHorizontal: side }]}>
          <View style={styles.grow}>{roomy && at === 0 ? <Text style={[ui.kicker, { color: color.soft }]}>← → o la rueda del ratón</Text> : null}</View>
          {at > 0 ? <DeskKey icon="arrow-left" iconSize={19} size={42} label="Anterior" tint={color.ink} onPress={() => go(at - 1)} style={{ backgroundColor: alpha(color.ink, .12) }} /> : null}
          {following ? <Pressable accessibilityRole="button" accessibilityLabel={`Siguiente: ${following.label}`} onPress={() => go(at + 1)}
            style={({ pressed }) => [ui.next, { backgroundColor: color.ink }, pressed && styles.pressed]}>
            <Text numberOfLines={1} style={[ui.nextText, { color: color.paper }]}>{following.label}</Text>
            <Feather accessible={false} name="arrow-right" size={18} color={color.paper} />
          </Pressable> : null}
        </View>
      </Animated.View>
    </FolioTheme.Provider>
  );
}

/**
 * "Tu resumen" in the window of a computer: the listener's year as a story in a few chapters that take the whole window, each in the
 * colours of its picture. One goes through them with the wheel, the arrows, the button at the foot or the names above. The songs sound
 * without leaving it, and the last chapter is a picture to be pasted or saved. On a phone it is another one (ListeningRecap.js).
 */
export function ListeningRecap({ visible, onClose, onArtist, ...recap }) {
  const { reduceMotion } = useFolioTheme();
  return (
    <Modal visible={visible} animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <SafeAreaProvider><OnDark><Story {...recap} onClose={onClose} onArtist={artist => { onClose(); onArtist(artist); }} /></OnDark></SafeAreaProvider>
    </Modal>
  );
}

const ui = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  grow: { flex: 1, minWidth: 0 },
  eases: /** @type {any} */ ({ transitionProperty: 'opacity', transitionDuration: '520ms', transitionTimingFunction: 'ease-in-out' }),
  gone: { opacity: 0 },
  picture: { position: 'absolute', top: 0, right: 0, overflow: 'hidden' },
  meltsAcross: /** @type {any} */ ({ maskImage: 'linear-gradient(to right, transparent, rgba(0, 0, 0, .16) 16%, rgba(0, 0, 0, .66) 38%, #000 58%)' }),
  meltsDown: /** @type {any} */ ({ maskImage: 'linear-gradient(to bottom, #000 40%, rgba(0, 0, 0, .6) 66%, transparent)' }),
  light: { ...StyleSheet.absoluteFill, opacity: .8, transform: [{ scale: 1.2 }] },
  alone: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  wall: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row', gap: spacing.md },
  wallColumn: { gap: spacing.md },
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
  base: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  head: { flexDirection: 'row', alignItems: 'center', paddingStart: 10, paddingEnd: windowButtons, gap: spacing.md },
  centre: { flex: 1, minWidth: 0, alignItems: 'center' },
  chapters: { flexDirection: 'row', gap: 2, maxWidth: '100%' },
  chapter: { height: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: keyRadius, flexShrink: 1 },
  chapterName: { fontSize: 13, lineHeight: 18, fontWeight: '600', paddingEnd: 1 },
  segment: { flex: 1, height: 30, justifyContent: 'center' },
  mark: { height: 3, borderRadius: 2 },
  stage: { flex: 1, minHeight: 0 },
  scroller: /** @type {any} */ ({ flex: 1, maskImage: `linear-gradient(to bottom, #000 calc(100% - ${dissolves}px), transparent)` }),
  page: { flexGrow: 1, justifyContent: 'center', paddingTop: spacing.sm, paddingBottom: dissolves },
  low: { justifyContent: 'flex-end' },
  halves: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxxl },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.xl },
  words: { gap: spacing.md },
  kicker: { ...type.kicker, fontSize: 12, lineHeight: 16 },
  // In two lines, both about as long: no word is left alone under the others.
  big: /** @type {any} */ ({ fontFamily: fonts.display, fontWeight: 'normal', textWrap: 'balance' }),
  italic: { fontFamily: fonts.displayItalic },
  lead: /** @type {any} */ ({ fontSize: 19, lineHeight: 27, fontWeight: '500', textWrap: 'balance' }),
  line: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.sm },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xl, marginTop: spacing.xl },
  fact: { flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: 4, borderTopWidth: 1, paddingTop: spacing.md },
  factValue: { fontFamily: fonts.display, fontSize: 28, lineHeight: 33, fontWeight: 'normal' },
  bars: { gap: spacing.lg },
  plot: { flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1 },
  // The air between bars is what they leave free: a margin in per cent would be measured on the whole chart.
  column: { flex: 1, minWidth: 0, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '78%', maxWidth: 46, borderTopLeftRadius: 6, borderTopRightRadius: 6, transformOrigin: 'bottom' },
  ticks: { flexDirection: 'row', marginTop: -spacing.sm },
  tick: { flex: 1, textAlign: 'center', fontSize: 12, lineHeight: 16, fontWeight: '600' },
  // The number of a day may be wider than its bar.
  tightTick: { marginHorizontal: -8 },
  pairs: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm, marginHorizontal: -spacing.sm },
  pair: { width: '50%' },
  whole: { width: '100%' },
  follower: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingHorizontal: spacing.sm, borderRadius: keyRadius },
  close: { minHeight: 52 },
  place: { width: 20, textAlign: 'center', fontFamily: fonts.displayItalic, fontSize: 26, lineHeight: 30, fontWeight: 'normal' },
  followerTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  followerDetail: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  cover: { borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden', boxShadow: '0 18px 60px rgba(0, 0, 0, .36)' },
  sleeve: { borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden', alignSelf: 'center', boxShadow: '0 12px 36px rgba(0, 0, 0, .34)' },
  told: { color: '#F6F2EB', minHeight: 21 },
  foot: { height: footer, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  next: { height: 42, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 18, borderRadius: keyRadius + 2 },
  nextText: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
});
