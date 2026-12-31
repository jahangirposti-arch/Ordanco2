import React, { use, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import Animated, { FadeIn } from 'react-native-reanimated';
import { formatTime, musicLicenseUrl } from '../catalog/catalog.js';
import { audiusProvider, getMusicProvider } from '../catalog/musicProvider.js';
import { remoteCatalogId } from '../catalog/remoteCatalog.js';
import { useSongRecord } from '../catalog/useSongRecord.js';
import { musicBrainzLinks } from '../services/musicBrainzService.js';
import { creditParts, personLabel } from '../services/recordingCredits.js';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, motion, spacing, touch, type } from '../theme/tokens.js';
import { useLayout } from '../theme/useLayout.js';
import { showAlert } from './AppAlert.js';
import { Artwork } from './Artwork.js';
import { CardReveal, GlassCard } from './GlassCard.js';
import { PulseSkeleton } from './motion.js';
import { oneByOne, songFile } from './songFile.js';

const openLicenseUrl = 'https://openaudiofoundation.org/open-music-license.pdf';
const openPage = url => Linking.openURL(url).catch(() => showAlert('No se pudo abrir la página', 'Comprueba tu conexión e inténtalo de nuevo.'));
const arriving = FadeIn.duration(durations.emphasis);
const turning = { transitionProperty: 'transform', transitionDuration: durations.base, transitionTimingFunction: motion.cssEaseOut };

/**
 * A line of the credits of a film: what was done at one side of an axis, and who did it at the other. With large text, one over the other.
 * `spoken` is how a screen reader says it.
 */
function Line({ label, spoken, children }) {
  const { color } = useFolioTheme();
  const { largeText } = useLayout();
  return (
    <View accessible accessibilityLabel={`${label}: ${spoken}`} style={largeText ? ui.stacked : ui.line}>
      <Text style={[ui.role, !largeText && ui.toAxis, { color: color.soft }]}>{label}</Text>
      <View style={largeText ? null : ui.names}>{children}</View>
    </View>
  );
}

/** Who made a song. A few people go one under the other, and an orchestra in a paragraph. @param {{ credits: import('../services/recordingCredits.js').Credit[] }} props */
export function CreditLines({ credits }) {
  const { color } = useFolioTheme();
  const name = [ui.name, { color: color.ink }];
  const part = [ui.part, { color: color.soft }];
  return (
    <View style={ui.lines}>
      {credits.map(({ role, people }) => (
        <Line key={role} label={role} spoken={people.map(personLabel).join(', ')}>
          {oneByOne(people) ? people.map(person => <Text key={person.name} style={name}>{person.name}{person.as?.length ? <Text style={part}>{`  ${person.as.join(', ')}`}</Text> : null}</Text>)
            : <Text style={name}>{people.map(person => person.name).join(', ')}</Text>}
        </Line>
      ))}
    </View>
  );
}

function Details({ entries }) {
  const { color } = useFolioTheme();
  return (
    <View style={ui.lines}>
      {entries.map(([label, value]) => <Line key={label} label={label} spoken={value}><Text selectable style={[ui.name, { color: color.ink }]}>{value}</Text></Line>)}
    </View>
  );
}

/** The place of the credits while they are looked for. */
function Looking() {
  const { color } = useFolioTheme();
  const bar = width => <View style={[ui.bar, { width, backgroundColor: color.ink + '24' }]} />;
  return (
    <View accessible accessibilityLabel="Buscando quién hizo la canción" accessibilityLiveRegion="polite" accessibilityState={{ busy: true }}>
      <PulseSkeleton style={ui.lines}>
        {[[54, 128], [70, 96], [44, 146]].map(([role, name]) => <View key={role} style={ui.line}><View style={ui.barAtAxis}>{bar(role)}</View><View style={ui.names}>{bar(name)}</View></View>)}
      </PulseSkeleton>
    </View>
  );
}

function Said({ children, action, onAction }) {
  const { color, styles } = useFolioTheme();
  return (
    <View style={ui.said}>
      <Text accessibilityLiveRegion="polite" style={[ui.quiet, { color: color.soft }]}>{children}</Text>
      {action ? <Pressable accessibilityRole="button" accessibilityLabel={action} hitSlop={10} onPress={onAction} style={({ pressed }) => pressed && styles.pressed}>
        <Text style={[ui.linkText, { color: color.accent }]}>{action}</Text>
      </Pressable> : null}
    </View>
  );
}

function Credits({ credits, known: { wanted, looking, paused, failed, retry } }) {
  const { reduceMotion } = useFolioTheme();
  if (credits.length) return <Animated.View entering={reduceMotion ? undefined : arriving}><CreditLines credits={credits} /></Animated.View>;
  if (!wanted) return null;
  if (paused) return <Said>Los créditos se consultarán al reconectar.</Said>;
  if (looking) return <Looking />;
  if (failed) return <Said action="Reintentar" onAction={() => retry()}>Ahora mismo no se pueden consultar los créditos.</Said>;
  return <Said>Nadie ha publicado aún sus créditos.</Said>;
}

/** What only who looks for it wants to know, under a word until it is asked for: the rest of the credits, and the details. */
function More({ credits, entries, children }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const reveal = use(CardReveal);
  const top = useRef(0);
  const [open, setOpen] = useState(false);
  const turn = () => {
    if (!open) reveal(top.current);
    setOpen(!open);
  };
  return (
    <View onLayout={event => { top.current = event.nativeEvent.layout.y; }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Más datos" accessibilityState={{ expanded: open }} onPress={turn}
        style={({ pressed }) => [ui.more, pressed && styles.pressed]}>
        <Text style={[ui.linkText, { color: color.soft }]}>Más datos</Text>
        <Animated.View style={[{ transform: [{ rotate: open ? '180deg' : '0deg' }] }, !reduceMotion && turning]}><Ionicons accessible={false} name="chevron-down" size={15} color={color.soft} /></Animated.View>
      </Pressable>
      {open ? <Animated.View entering={reduceMotion ? undefined : arriving} style={ui.opened}>
        {credits.length ? <CreditLines credits={credits} /> : null}
        {entries.length ? <Details entries={entries} /> : null}
        {children}
      </Animated.View> : null}
    </View>
  );
}

/** @param {{ links: Array<[string, string | undefined | null | false]> }} props */
function Links({ links }) {
  const { color, styles } = useFolioTheme();
  const real = links.filter(([, url]) => url);
  if (!real.length) return null;
  return (
    <View style={ui.links}>
      {real.map(([label, url]) => (
        <Pressable key={label} accessibilityRole="link" accessibilityLabel={label} onPress={() => openPage(url)} style={({ pressed }) => [ui.link, pressed && styles.pressed]}>
          <Text style={[ui.linkText, { color: color.accent }]}>{label}</Text>
          <Ionicons accessible={false} name="open-outline" size={14} color={color.accent} />
        </Pressable>
      ))}
    </View>
  );
}

function Heading({ track, title, artist, line, first }) {
  const { color } = useFolioTheme();
  return (
    <View ref={first} accessible accessibilityRole="header" accessibilityLabel={[title, artist, line?.replace('\n', ' · ')].filter(Boolean).join(', ')} style={ui.head}>
      <Artwork track={track} size={104} radius={18} />
      <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75} style={[ui.title, { color: color.ink }]}>{title}</Text>
      {artist ? <Text numberOfLines={2} style={[ui.artist, { color: color.ink }]}>{artist}</Text> : null}
      {line ? <Text style={[ui.quiet, { color: color.soft }]}>{line}</Text> : null}
    </View>
  );
}

function Station({ track, format, first }) {
  return (
    <View style={ui.file}>
      <Heading track={track} title={track.title} line={[track.country, track.language].filter(Boolean).join(' · ')} first={first} />
      <Details entries={/** @type {Array<[string, string]>} */ ([['Emisión', 'En directo'], ['Géneros', track.tags?.join(', ')], ['Formato', format ?? track.streamFormatLabel]].filter(([, value]) => value))} />
      <Said>La emisora transmite bajo su propia licencia: Ondarco solo reproduce su señal pública.</Said>
      <Links links={[['Web de la emisora', track.homepage]]} />
    </View>
  );
}

function Song({ track, playbackFormat, first }) {
  const provider = getMusicProvider(track);
  const isAudius = provider === audiusProvider;
  const fresh = useQuery({ queryKey: ['track-info', track.id], enabled: isAudius, queryFn: ({ signal }) => audiusProvider.getTrack(track.id, signal, { fresh: true }) });
  const entry = fresh.data ?? track;
  const known = useSongRecord(entry, !(isAudius && fresh.isPending));
  const stream = provider?.capabilities.streamFormat;
  const format = playbackFormat ? playbackFormat.label + (playbackFormat.lossless ? ' · Sin pérdida' : '')
    : entry.streamFormatLabel ?? (stream ? `${stream.codec} · hasta ${stream.maxBitrateKbps} kbps`
      : provider?.capabilities.localPlayback ? entry.filename?.split('.').at(-1)?.toUpperCase() || 'Archivo original' : undefined);
  const { line, details } = songFile(entry, { facts: known.facts, record: known.record, length: entry.duration > 0 ? formatTime(entry.duration) : undefined, format,
    code: isAudius ? entry.externalId || track.id.replace(/^audius:/, '') : undefined });
  const { front, rest } = creditParts(known.record?.credits ?? []);
  return (
    <View style={ui.file}>
      <Heading track={entry} title={entry.title} artist={entry.artist} line={line} first={first} />
      <Credits credits={front} known={known} />
      {fresh.data === null ? <Said>El catálogo ya no la ofrece para escuchar.</Said>
        : fresh.isError ? <Said action="Reintentar" onAction={() => fresh.refetch()}>No se pudo poner al día la información.</Said> : null}
      {details.length || rest.length ? <More credits={rest} entries={details}><Links links={[['Ficha en la web', known.record && musicBrainzLinks.recording(known.record.mbid)]]} /></More> : null}
      {/* What their licences ask to be in sight. */}
      <Links links={track.audiusUrl ? [['Ver en la web', track.audiusUrl], ['Licencia', openLicenseUrl]]
        : track.creditUrl ? [[remoteCatalogId(track.id) ? 'Ver en la web' : 'Incompetech', track.creditUrl], ['Licencia ' + (track.license ?? 'CC BY 4.0'), track.licenseUrl ?? musicLicenseUrl]] : []} />
    </View>
  );
}

/**
 * What a song is and who made it, on a card of glass over the page it was asked from: its cover and its name, and the credits as at the end
 * of a film. The rest is under "Más datos". `playbackFormat` is what sounds of it, for the one that is playing.
 */
export function SongCard({ track, playbackFormat, onClosed }) {
  return (
    <GlassCard label={`Información de ${track.title}`} onClosed={onClosed}>
      {first => (track.kind === 'station' ? <Station track={track} format={playbackFormat?.label} first={first} /> : <Song track={track} playbackFormat={playbackFormat} first={first} />)}
    </GlassCard>
  );
}

const ui = StyleSheet.create({
  file: { paddingTop: 30, paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: 22 },
  head: { alignItems: 'center' },
  title: { ...type.title1, fontSize: 29, lineHeight: 33, textAlign: 'center', marginTop: 16 },
  artist: { ...type.callout, textAlign: 'center', marginTop: 4 },
  quiet: { ...type.footnote, textAlign: 'center', marginTop: 4 },
  lines: { gap: 12 },
  line: { flexDirection: 'row', gap: 16 },
  stacked: { gap: 2 },
  role: { ...type.footnote, lineHeight: 21 },
  toAxis: { flex: 2, textAlign: 'right' },
  names: { flex: 3 },
  name: { ...type.callout, lineHeight: 21 },
  part: { fontSize: type.footnote.fontSize, fontWeight: '400' },
  bar: { height: 10, borderRadius: 5, marginVertical: 5 },
  barAtAxis: { flex: 2, alignItems: 'flex-end' },
  said: { alignItems: 'center', gap: 8, paddingHorizontal: spacing.lg },
  more: { minHeight: touch.min, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.lg, marginVertical: -8 },
  opened: { paddingTop: 14, gap: 14 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.xl },
  link: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: 5 },
  linkText: { ...type.subhead, fontWeight: '600' },
});
