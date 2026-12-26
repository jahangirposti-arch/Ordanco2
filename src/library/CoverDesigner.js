import React, { useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { captureRef } from 'react-native-view-shot';
import { Artwork } from '../components/Artwork.js';
import { ActionButton, Chip } from '../components/Controls.js';
import { distinctCovers } from '../components/distinctCovers.js';
import { selection, success } from '../components/haptics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, spacing, type } from '../theme/tokens.js';
import { useShelfEdge } from '../theme/useLayout.js';
import { CoverArt } from './CoverArt.js';
import { playlistTone } from './PlaylistCover.js';
import { faceStyle } from './coverFaces.js';
import { coverIconLabels, coverIcons, coverLayouts, coverPalettes, coverVariants, defaultDesign, fontsOf, paletteColors } from './coverDesign.js';

// The saved image, square: sharp on any screen, light enough for the library.
const imageSize = 1000;
const styleSize = 84;
// Enough covers to choose from without loading a whole library.
const photoCount = 24;

const fonts = fontsOf(Platform.OS);

const pick = list => list[Math.floor(Math.random() * list.length)];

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

function Section({ title, value, children }) {
  const { styles } = useFolioTheme();
  return (
    <View style={ui.section}>
      <Text style={styles.overline}>{title}{value ? <Text style={ui.value}>{`  ${value}`}</Text> : null}</Text>
      {children}
    </View>
  );
}

/** A row that goes off to the side, to the edges of the sheet. */
function Choices({ children }) {
  const edge = useShelfEdge();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={edge.style} contentContainerStyle={[ui.row, edge.content]}>{children}</ScrollView>;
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

/** The type faces, each one written in itself. */
function Faces({ chosen, onChoose }) {
  const { color, styles } = useFolioTheme();
  return (
    <Choices>
      {fonts.map(({ id, label }) => {
        const selected = chosen === id;
        return (
          <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Letra: ${label}`} accessibilityState={{ selected }}
            onPress={() => { if (!selected) selection(); onChoose(id); }} style={({ pressed }) => [ui.face, pressed && styles.pressed]}>
            <View style={[ui.faceTile, { backgroundColor: selected ? color.ink : alpha(color.ink, .08) }]}>
              <Text accessible={false} numberOfLines={1} allowFontScaling={false} style={[faceStyle(id, 27), { color: selected ? color.paper : color.ink }]}>Aa</Text>
            </View>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[ui.styleName, { color: selected ? color.ink : color.soft }]}>{label}</Text>
          </Pressable>
        );
      })}
    </Choices>
  );
}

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
  return (
    <View style={ui.section}>
      <Text style={styles.overline}>{label}</Text>
      <View style={styles.search}>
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
 * previewed as it is chosen. `onSave` gets the image file and the design,
 * for a playlist that exists or one still being created; `initial` is a design to go on with.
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
  const covers = useMemo(() => distinctCovers(tracks, photoCount), [tracks]);
  const chooseLayout = useCallback(id => setDesign(current => ({ ...current, layout: id })), []);
  const art = useRef(null);
  const size = Math.min(300, width - spacing.xl * 2);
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
      const file = await captureRef(art, { format: 'jpg', quality: .92, result: 'tmpfile', width: imageSize, height: imageSize });
      await onSave(file, design);
      success();
    } catch {
      setState({ saving: false, error: 'No se pudo guardar la portada. Inténtalo de nuevo.' });
    }
  };

  return (
    <View style={styles.stacked}>
      <View style={[ui.preview, { width: size, height: size }]}>
        <View ref={art} collapsable={false}>
          <CoverArt design={design} size={size} colors={colors} tracks={tracks} sharp />
        </View>
      </View>
      <View style={ui.surprise}>
        <Chip icon="shuffle" label="Sorpréndeme" selected={false} onPress={surprise} accessibilityHint="Elige un estilo, colores y letra al azar" />
        {layout.forms ? <Chip icon="refresh-cw" label="Otro dibujo" selected={false} onPress={redraw} accessibilityHint="Dibuja este estilo de otra manera" /> : null}
      </View>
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
      <Section title="Letra">
        <Faces chosen={design.font} onChoose={font => change({ font })} />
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
      {state.error ? <Text accessibilityRole="alert" style={[styles.muted, { color: color.accent }]}>{state.error}</Text> : null}
      <ActionButton strong icon="check" disabled={state.saving || disabled} onPress={save}>
        {state.saving ? 'Guardando…' : 'Usar esta portada'}
      </ActionButton>
    </View>
  );
}

const ui = StyleSheet.create({
  preview: { alignSelf: 'center', borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  surprise: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  section: { gap: spacing.sm },
  row: { gap: spacing.sm, paddingVertical: 2 },
  value: { fontWeight: '400' },
  style: { width: styleSize + 8, gap: spacing.xs },
  styleRing: { borderRadius: 18, borderCurve: 'continuous', borderWidth: 2, padding: 2 },
  styleArt: { borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  styleName: { ...type.caption, textAlign: 'center' },
  face: { width: 72, gap: spacing.xs },
  faceTile: { height: 56, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { borderRadius: 14, borderCurve: 'continuous', borderWidth: 2, padding: 2 },
  swatchRing: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, padding: 3 },
  swatch: { flex: 1, borderRadius: 20 },
  iconChoice: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
