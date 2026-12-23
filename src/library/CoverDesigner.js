import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { captureRef } from 'react-native-view-shot';
import { ArtworkCollage } from '../components/Artwork.js';
import { ActionButton, Chip } from '../components/Controls.js';
import { selection, success } from '../components/haptics.js';
import { useFolioTheme } from '../theme/appearance.js';
import { usePictureTheme } from '../theme/pictureTone.js';
import { alpha, fonts, spacing } from '../theme/tokens.js';
import { playlistTone } from './PlaylistCover.js';
import { coverFonts, coverIconLabels, coverIcons, coverLayouts, coverPalettes, defaultDesign, paletteColors } from './coverDesign.js';

// The saved image, square: sharp on any screen, light enough for the library.
const imageSize = 1000;

const pick = list => list[Math.floor(Math.random() * list.length)];

/** The type of the title, at a size relative to the cover. */
function titleFace(font, unit) {
  if (font === 'mono') return { fontFamily: fonts.mono, textTransform: /** @type {'uppercase'} */ ('uppercase'), letterSpacing: unit * .6 };
  if (font === 'bold') return { fontWeight: /** @type {'800'} */ ('800'), letterSpacing: -unit * .3 };
  return { fontFamily: fonts.display, letterSpacing: -unit * .25 };
}

/**
 * The cover as designed, drawn at `size`: every measure is a share of it, so the preview and the saved image are the
 * same picture. `colors` are the palette's two colours and the text that reads on them.
 */
export function CoverArt({ design, size, colors, tracks }) {
  const unit = size / 100;
  const [first, second] = colors.colors;
  const ink = colors.text;
  const face = titleFace(design.font, unit);
  const gradient = <LinearGradient colors={[first, second]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
  const title = (style, lines = 3) => design.title.trim() ? (
    <Text numberOfLines={lines} adjustsFontSizeToFit minimumFontScale={.5} allowFontScaling={false} style={[face, style]}>{design.title.trim()}</Text>
  ) : null;
  const subtitle = style => design.subtitle.trim() ? (
    <Text numberOfLines={1} allowFontScaling={false} style={[{ fontWeight: '600', fontSize: unit * 4.6, lineHeight: unit * 6 }, style]}>{design.subtitle.trim()}</Text>
  ) : null;
  const icon = (glyph, scale, tint) => glyph ? <Feather accessible={false} name={glyph} size={unit * scale} color={tint} /> : null;
  const layout = design.layout === 'collage' && !tracks.length ? 'gradient' : design.layout;

  if (layout === 'icon') return (
    <View style={[ui.art, { width: size, height: size }]}>
      {gradient}
      <View style={[ui.centered, { gap: unit * 4, padding: unit * 8 }]}>
        {icon(design.icon ?? 'music', 34, ink)}
        {title({ color: ink, fontSize: unit * 9, lineHeight: unit * 10.5, textAlign: 'center' }, 2)}
        {subtitle({ color: alpha(ink, .78), textAlign: 'center' })}
      </View>
    </View>
  );
  if (layout === 'blocks') return (
    <View style={[ui.art, { width: size, height: size, backgroundColor: second }]}>
      <View style={[ui.block, { height: size * .6, backgroundColor: first }]}>{icon(design.icon, 26, alpha(ink, .9))}</View>
      <View style={{ position: 'absolute', left: unit * 8, right: unit * 8, bottom: unit * 7, gap: unit }}>
        {subtitle({ color: alpha(ink, .8) })}
        {title({ color: ink, fontSize: unit * 11, lineHeight: unit * 12.5 }, 2)}
      </View>
    </View>
  );
  if (layout === 'collage') return (
    <View style={[ui.art, { width: size, height: size }]}>
      <ArtworkCollage tracks={tracks} size={size} radius={0} />
      {/* The palette veils the covers, deeper at the foot where the title stands. */}
      <LinearGradient colors={[alpha(first, .1), alpha(first, .35), alpha(second, .92)]} locations={[0, .45, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', left: unit * 8, right: unit * 8, top: unit * 8 }}>{icon(design.icon, 12, '#FFFFFF')}</View>
      <View style={{ position: 'absolute', left: unit * 8, right: unit * 8, bottom: unit * 8, gap: unit }}>
        {subtitle({ color: 'rgba(255, 255, 255, .85)' })}
        {title({ color: '#FFFFFF', fontSize: unit * 12, lineHeight: unit * 13.5, ...ui.lift })}
      </View>
    </View>
  );
  return (
    <View style={[ui.art, { width: size, height: size }]}>
      {gradient}
      <View style={{ position: 'absolute', left: unit * 8, top: unit * 8 }}>{icon(design.icon, 12, alpha(ink, .92))}</View>
      <View style={{ position: 'absolute', left: unit * 8, right: unit * 8, bottom: unit * 8, gap: unit }}>
        {subtitle({ color: alpha(ink, .8) })}
        {title({ color: ink, fontSize: unit * 13, lineHeight: unit * 14.5 })}
      </View>
    </View>
  );
}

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

function Section({ title, children }) {
  const { styles } = useFolioTheme();
  return <View style={ui.section}><Text style={styles.overline}>{title}</Text>{children}</View>;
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
 * covers), an icon, a type face and its words, previewed as it is chosen. `onSave` gets the image file and the design,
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
  const art = useRef(null);
  const size = Math.min(300, width - spacing.xl * 2);
  const change = patch => setDesign(current => ({ ...current, ...patch }));
  const surprise = () => {
    selection();
    change({ layout: pick(tracks.length ? coverLayouts : coverLayouts.filter(item => item.id !== 'collage')).id,
      palette: pick(coverPalettes).id, icon: pick(coverIcons.slice(1)), font: pick(coverFonts).id });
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
          <CoverArt design={design} size={size} colors={colors} tracks={tracks} />
        </View>
      </View>
      <View style={ui.surprise}>
        <Chip icon="shuffle" label="Sorpréndeme" selected={false} onPress={surprise} accessibilityHint="Elige un estilo, colores, icono y letra al azar" />
      </View>
      <Line label="Título" value={design.title} onChange={title => change({ title })} placeholder="Sin título" />
      <Line label="Subtítulo" value={design.subtitle} onChange={subtitle => change({ subtitle })} placeholder="Opcional" />
      <Section title="Estilo">
        <View style={ui.chips}>
          {coverLayouts.filter(item => item.id !== 'collage' || tracks.length).map(item => (
            <Chip key={item.id} icon={item.icon} label={item.label} selected={design.layout === item.id} onPress={() => change({ layout: item.id })} />
          ))}
        </View>
      </Section>
      <Section title="Colores">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ui.row} style={ui.bleed}>
          {coverPalettes.map(palette => (
            <Swatch key={palette.id} label={palette.label} colors={paletteColors(palette.id, tone).colors} selected={design.palette === palette.id}
              onPress={() => change({ palette: palette.id })} />
          ))}
        </ScrollView>
        <Text style={styles.muted}>{coverPalettes.find(palette => palette.id === design.palette)?.label}</Text>
      </Section>
      <Section title="Icono">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ui.row} style={ui.bleed}>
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
        </ScrollView>
      </Section>
      <Section title="Letra">
        <View style={ui.chips}>
          {coverFonts.map(item => <Chip key={item.id} label={item.label} selected={design.font === item.id} onPress={() => change({ font: item.id })} />)}
        </View>
      </Section>
      {state.error ? <Text accessibilityRole="alert" style={[styles.muted, { color: color.accent }]}>{state.error}</Text> : null}
      <ActionButton strong icon="check" disabled={state.saving || disabled} onPress={save}>
        {state.saving ? 'Guardando…' : 'Usar esta portada'}
      </ActionButton>
    </View>
  );
}

const ui = StyleSheet.create({
  art: { overflow: 'hidden' },
  centered: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  block: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  lift: { textShadowColor: 'rgba(0, 0, 0, .35)', textShadowRadius: 12, textShadowOffset: { width: 0, height: 1 } },
  preview: { alignSelf: 'center', borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  surprise: { alignItems: 'center' },
  section: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { gap: spacing.sm, paddingHorizontal: 2, paddingVertical: 2 },
  bleed: { marginHorizontal: -2 },
  swatchRing: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, padding: 3 },
  swatch: { flex: 1, borderRadius: 20 },
  iconChoice: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
