import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useArtistsNamed } from '../library/useTastes.js';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';
import { ArtistBubbles } from './ArtistBubbles.js';
import { ActionButton, Chip, TextButton } from './Controls.js';
import { selection, success } from './haptics.js';

const say = count => (count === 1 ? '1 artista' : `${count} artistas`);

/**
 * Picks artists the listener likes: bubbles to press, a field for one who is not there, and the button that ends it. `stage` is useTasteStage,
 * which the page that shows it keeps, and `action` how the button says what it does. With `beside` (a phone that lies) the bubbles are at the
 * side of all the rest, which begins with `head`.
 */
export function TastePicker({ stage, height, action, onDone, beside = false, head = null, children }) {
  const { color, styles, scheme } = useFolioTheme();
  const [words, setWords] = useState('');
  const { artists, none, failed } = useArtistsNamed(words);
  const { bubbles, picked } = stage;
  const count = picked.length;
  const add = artist => {
    success();
    stage.add(artist);
    setWords('');
  };
  const floating = <ArtistBubbles artists={bubbles} height={height} onAway={id => { selection(); stage.away(id); }} onToggle={id => { if (stage.toggle(id)) success(); else selection(); }} />;
  const rest = (
    <>
      {head}
      <View style={[styles.search, ui.field]}>
        <Feather accessible={false} name="search" size={18} color={color.soft} />
        <TextInput accessibilityLabel="Buscar otro artista" value={words} onChangeText={setWords} maxLength={60} placeholder="¿Falta alguien? Escribe su nombre"
          placeholderTextColor={color.faint} selectionColor={color.accent} keyboardAppearance={scheme === 'light' ? 'light' : 'dark'} autoCorrect={false}
          returnKeyType="done" onSubmitEditing={() => { if (artists[0]) add(artists[0]); }} style={styles.input} />
      </View>
      {artists.length ? <View style={ui.found}>{artists.slice(0, 4).map(artist => <Chip key={artist.id} icon="plus" label={artist.name} accessibilityLabel={`Añadir a ${artist.name}`} onPress={() => add(artist)} />)}</View>
        : none || failed ? <Text accessibilityLiveRegion="polite" style={[styles.muted, ui.none]}>{none ? 'No hay ningún artista con ese nombre.' : 'No se pudo buscar. Comprueba la conexión.'}</Text> : null}
      {beside ? null : floating}
      <View style={ui.foot}>
        <ActionButton strong={count > 0} disabled={!count} onPress={() => onDone(picked.map(artist => artist.name))}>{count ? `${action} ${say(count)}` : 'Toca los que te gusten'}</ActionButton>
        <View style={ui.ways}>
          <TextButton onPress={() => { selection(); stage.others(); }} label="Ver otros artistas">Ver otros</TextButton>
          {children}
        </View>
      </View>
    </>
  );
  if (!beside) return rest;
  return (
    <View style={ui.lying}>
      <View style={ui.column}>{rest}</View>
      <View style={ui.bubbles}>{floating}</View>
    </View>
  );
}

const ui = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  found: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  none: { marginTop: 0 },
  foot: { gap: spacing.xs },
  ways: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lying: { flexDirection: 'row', gap: spacing.xl },
  column: { flex: 5, gap: spacing.sm },
  bubbles: { flex: 6 },
});
