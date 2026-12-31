import React, { useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { captureRef } from 'react-native-view-shot';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, Chip } from '../components/Controls.js';
import { distinctCovers } from '../components/distinctCovers.js';
import { selection, success } from '../components/haptics.js';
import { useFolioTheme, useWell } from '../theme/appearance.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, spacing, type } from '../theme/tokens.js';
import { useLayout } from '../theme/useLayout.js';
import { CoverArt } from './CoverArt.js';
import { playlistTone } from './PlaylistCover.js';
import { Choices, FacePicker, Section } from './FacePicker.js';
import { coverIconLabels, coverIcons, coverLayouts, coverPalettes, coverVariants, defaultDesign, fontsOf, paletteColors } from './coverDesign.js';
import { useCoverFont } from './useCoverFont.js';

// The saved image, square: sharp on any screen, light enough for the library.
const imageSize = 1000;
const picture = /** @type {const} */ ({ format: 'jpg', quality: .92, result: 'tmpfile', width: imageSize, height: imageSize });
const styleSize = 84;
// In the window of a computer that is at least this wide, the cover stays in sight beside what there is to choose.
const besideFrom = 760;
const standing = 264;
// Enough covers to choose from without loading a whole library.
const photoCount = 24;

const fonts = fontsOf(Platform.OS);

const pick = list => list[Math.floor(Math.random() * list.length)];
// Drawn again only when something changes that is not its words.
const BareArt = React.memo(CoverArt);
// Where the icon is what the cover is made of, and not a mark in the corner, where a page has its way back.
const emblems = new Set(['icon', 'blocks']);
/** The cover can do without it. */
const captureBare = async view => (view ? captureRef(view, picture).catch(() => null) : null);

/** A palette to choose, as a disc of its two colours. */
function Swatch({ label, colors, selected, onPress }) {
  const { color } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Colores: ${label}`} accessibilityState={{ selected }} hitSlop={4}
      onPress={() => { if (!selected) selection(); onPress(); }}
      style={[ui.swatchRing, { borderColor: selected ? color.accent : 'transparent' }]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ui.swatch} />
    </Pressable>
  );
}

/** The styles, each one drawn small with the words and the colours that the cover has now. */
const Styles = React.memo(function Styles({ design, colors, tracks, onChoose }) {
  const { color, styles } = useFolioTheme();
  return (
    <Choices>
      {coverLayouts.filter(item => !item.songs || tracks.length).map(item => {
        const selected = design.layout === item.id;
        return (
          <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Estilo: ${item.label}`} accessibilityState={{ selected }}
            onPress={() => { if (!selected) selection(); onChoose(item.id); }} style={({ pressed }) => [ui.style, pressed && styles.pressed]}>
            <View style={[ui.styleRing, { borderColor: selected ? color.accent : 'transparent' }]}>
              <View pointerEvents="none" style={ui.styleArt}><CoverArt design={{ ...design, layout: item.id }} size={styleSize} colors={colors} tracks={tracks} /></View>
            </View>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[ui.styleName, { color: selected ? color.ink : color.soft }]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </Choices>
  );
});

/** The songs of the playlist, by their covers, for the styles that show one. */
function Photos({ tracks, chosen, onChoose }) {
  const { color, styles } = useFolioTheme();
  return (
    <Choices>
      {tracks.map(track => {
        const selected = track.id === chosen;
        return (
          <Pressable key={track.id} accessibilityRole="button" accessibilityLabel={`Carátula de ${track.title}`} accessibilityState={{ selected }}
            onPress={() => { if (!selected) selection(); onChoose(track.id); }}
            style={({ pressed }) => [ui.photo, { borderColor: selected ? color.accent : 'transparent' }, pressed && styles.pressed]}>
            <Artwork track={track} size={52} radius={10} />
          </Pressable>
        );
      })}
    </Choices>
  );
}

function Line({ label, value, onChange, placeholder }) {
  const { color, styles, scheme } = useFolioTheme();
  const well = useWell();
  return (
    <View style={ui.section}>
      <Text style={styles.overline}>{label}</Text>
      <View style={[styles.search, well]}>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={40} placeholder={placeholder}
          placeholderTextColor={color.faint} selectionColor={color.accent} keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
          returnKeyType="done" style={styles.input} />
      </View>
    </View>
  );
}

/**
 * "Diseñar portada": a cover made in the app from a layout, two colours (a palette, or those of the playlist's own
 * covers), its words, a type face and what the layout has a place for: an icon, the cover of one song, another drawing. It is
 * previewed as it is chosen. `onSave` gets the image file, the design and the file of the same cover without its words, if it has
 * any, for a playlist that exists or one still being created; `initial` is a design to go on with.
 */
export function CoverDesigner({ list, tracksById, initial, disabled = false, onSave }) {
  const { color, styles } = useFolioTheme();
  const { width } = useWindowDimensions();
  const tracks = useMemo(() => list.ids.map(id => tracksById.get(id)).filter(track => track?.title), [list.ids, tracksById]);
  const [design, setDesign] = useState(() => initial ?? defaultDesign(list, tracks.length > 0));
  const [state, setState] = useState({ saving: false, error: '' });
  const { theme } = usePictureTheme({ enabled: true, ...playlistTone({ ...list, cover: undefined }, tracksById) });
  const tone = { accent: theme.color.accent, paper: theme.color.paper, ink: theme.color.ink };
  const colors = paletteColors(design.palette, tone);
  // Choosing among the styles never makes writing the title wait.
  const settled = useDeferredValue(design);
  const settledColors = useMemo(() => paletteColors(settled.palette, { accent: tone.accent, paper: tone.paper, ink: tone.ink }), [settled.palette, tone.accent, tone.paper, tone.ink]);
  const layout = coverLayouts.find(item => item.id === design.layout) ?? coverLayouts[0];
  const { ready: written } = useCoverFont(design.font);
  const covers = useMemo(() => distinctCovers(tracks, photoCount), [tracks]);
  const chooseLayout = useCallback(id => setDesign(current => ({ ...current, layout: id })), []);
  const art = useRef(null);
  const bareArt = useRef(null);
  const worded = Boolean(design.title.trim() || design.subtitle.trim());
  const { layout: kind, palette, icon, variant, photo: shown } = design;
  const bare = useMemo(() => ({ layout: kind, palette, icon: emblems.has(kind) ? icon : null, variant, photo: shown, font: 'display', title: '', subtitle: '' }), [icon, kind, palette, shown, variant]);
  const [first, second] = colors.colors;
  const bareColors = useMemo(() => ({ colors: [first, second], text: colors.text }), [colors.text, first, second]);
  const { desk, largeText } = useLayout();
  const beside = desk && !largeText && width >= besideFrom;
  const size = beside ? standing : Math.min(300, width - spacing.xl * 2);
  const change = patch => setDesign(current => ({ ...current, ...patch }));
  const surprise = () => {
    selection();
    // Something else each time, and with songs their covers and colours come up often.
    change({ layout: pick(coverLayouts.filter(item => item.id !== design.layout && (!item.songs || tracks.length))).id,
      palette: tracks.length && Math.random() < .3 ? 'auto' : pick(coverPalettes.filter(palette => palette.colors)).id,
      icon: pick(coverIcons), font: pick(fonts).id, variant: Math.floor(Math.random() * coverVariants), photo: pick(covers)?.id ?? null });
  };
  const redraw = () => {
    selection();
    change({ variant: (design.variant + 1) % coverVariants });
  };
  const save = async () => {
    setState({ saving: true, error: '' });
    try {
      const file = await captureRef(art, picture);
      const scene = await captureBare(bareArt.current);
      await onSave(file, design, scene);
      success();
    } catch {
      setState({ saving: false, error: 'No se pudo guardar la portada. Inténtalo de nuevo.' });
    }
  };

  const cover = (
    <>
      <View style={[ui.preview, { width: size, height: size }]}>
        {/* Under it, the same without its words: the head of the page of a playlist has its name already. */}
        {worded ? <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
          <View ref={bareArt} collapsable={false}><BareArt design={bare} size={size} colors={bareColors} tracks={tracks} sharp /></View>
        </View> : null}
        <View ref={art} collapsable={false}>
          <CoverArt design={design} size={size} colors={colors} tracks={tracks} sharp />
        </View>
      </View>
      <View style={ui.surprise}>
        <Chip icon="shuffle" label="Sorpréndeme" selected={false} onPress={surprise} accessibilityHint="Elige un estilo, colores y letra al azar" />
        {layout.forms ? <Chip icon="refresh-cw" label="Otro dibujo" selected={false} onPress={redraw} accessibilityHint="Dibuja este estilo de otra manera" /> : null}
      </View>
    </>
  );
  const choices = (
    <>
      <Section title="Estilo">
        <Styles design={settled} colors={settledColors} tracks={tracks} onChoose={chooseLayout} />
      </Section>
      {layout.photo && covers.length > 1 ? <Section title="Carátula">
        <Photos tracks={covers} chosen={covers.some(track => track.id === design.photo) ? design.photo : covers[0].id} onChoose={photo => change({ photo })} />
      </Section> : null}
      <Section title="Colores" value={coverPalettes.find(palette => palette.id === design.palette)?.label}>
        <Choices>
          {coverPalettes.map(palette => (
            <Swatch key={palette.id} label={palette.label} colors={paletteColors(palette.id, tone).colors} selected={design.palette === palette.id}
              onPress={() => change({ palette: palette.id })} />
          ))}
        </Choices>
      </Section>
      <Section title="Letra" value={fonts.find(face => face.id === design.font)?.label}>
        <FacePicker faces={fonts} chosen={design.font} onChoose={font => change({ font })} />
      </Section>
      <Line label="Título" value={design.title} onChange={title => change({ title })} placeholder="Sin título" />
      <Line label="Subtítulo" value={design.subtitle} onChange={subtitle => change({ subtitle })} placeholder="Opcional" />
      {layout.icon ? <Section title="Icono">
        <Choices>
          {coverIcons.map(glyph => {
            const selected = design.icon === glyph;
            return (
              <Pressable key={glyph ?? 'none'} accessibilityRole="button" accessibilityLabel={glyph ? `Icono: ${coverIconLabels[glyph]}` : 'Sin icono'} accessibilityState={{ selected }}
                onPress={() => { if (!selected) selection(); change({ icon: glyph }); }}
                style={[ui.iconChoice, { backgroundColor: selected ? color.ink : alpha(color.ink, .08) }]}>
                <Feather accessible={false} name={glyph ?? 'slash'} size={20} color={selected ? color.paper : color.soft} />
              </Pressable>
            );
          })}
        </Choices>
      </Section> : null}
    </>
  );
  const end = (
    <>
      {state.error ? <Text accessibilityRole="alert" style={[styles.muted, { color: color.accent }]}>{state.error}</Text> : null}
      <ActionButton strong icon="check" disabled={state.saving || disabled || !written} onPress={save}>
        {state.saving ? 'Guardando…' : 'Usar esta portada'}
      </ActionButton>
    </>
  );
  if (!beside) return <View style={styles.stacked}>{cover}{choices}{end}</View>;
  return (
    <View style={ui.beside}>
      <View style={[styles.stacked, ui.stand]}>{cover}{end}</View>
      <View style={[styles.stacked, styles.grow, ui.choices]}>{choices}</View>
    </View>
  );
}

const ui = StyleSheet.create({
  beside: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xxl + spacing.sm },
  stand: { position: 'sticky', top: 0, width: standing },
  choices: { minWidth: 0 },
  preview: { alignSelf: 'center', borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  surprise: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  section: { gap: spacing.sm },
  style: { width: styleSize + 8, gap: spacing.xs },
  styleRing: { borderRadius: 18, borderCurve: 'continuous', borderWidth: 2, padding: 2 },
  styleArt: { borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  styleName: { ...type.caption, textAlign: 'center' },
  photo: { borderRadius: 14, borderCurve: 'continuous', borderWidth: 2, padding: 2 },
  swatchRing: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, padding: 3 },
  swatch: { flex: 1, borderRadius: 20 },
  iconChoice: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
