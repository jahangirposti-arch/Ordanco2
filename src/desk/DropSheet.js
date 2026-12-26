import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';

const said = {
  audio: ['music', 'Suelta tu música', 'Se añade a tus archivos. Sobre una playlist, también entra en ella.'],
  image: ['image', 'Suelta la imagen', 'Sobre una playlist, será su portada. Aquí se lee, si es un código QR.'],
  text: ['file-text', 'Suelta la lista', 'Se crea una playlist con sus canciones.'],
  link: ['link', 'Suelta el enlace', 'Una canción suena, y una playlist se importa.'],
  files: ['folder', 'Suelta aquí', 'Música, carpetas con música o listas de canciones.'],
};

/** Over the whole window, while something of another program is carried over it: what letting it go will do. `name` is the playlist it is over. */
export function DropSheet({ incoming: { kind, to }, name }) {
  const { color } = useFolioTheme();
  const [icon, title, detail] = said[kind];
  const onList = to?.startsWith('playlist:') && name && (kind === 'audio' || kind === 'files' || kind === 'image');
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, ui.sheet, { borderColor: color.accent, backgroundColor: alpha(color.paper, onList ? .12 : .5) }]}>
      <View style={[ui.card, { backgroundColor: color.elevated, borderColor: color.lineStrong }]}>
        <Feather accessible={false} name={/** @type {any} */ (icon)} size={22} color={color.accent} />
        <View style={ui.words}>
          <Text style={[ui.title, { color: color.ink }]}>{onList ? (kind === 'image' ? `Portada de «${name}»` : `Añadir a «${name}»`) : title}</Text>
          {onList ? null : <Text style={[ui.detail, { color: color.soft }]}>{detail}</Text>}
        </View>
      </View>
    </View>
  );
}

const ui = StyleSheet.create({
  sheet: { zIndex: 40, margin: 6, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, maxWidth: 460 },
  words: { flexShrink: 1, gap: 2 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '700' },
  detail: { fontSize: 13, lineHeight: 18 },
});
