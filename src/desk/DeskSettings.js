import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { shortcutGroups } from '../app/shortcuts.js';
import { ListGroup, SettingRow } from '../components/Controls.js';
import { swipeActions } from '../library/swipeActions.js';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';
import { deskStore, useDesk } from './deskStore.js';
import { Keycaps } from './ShortcutSheet.js';

const clicks = [
  { id: 'play', icon: 'play', label: 'La reproduce', detail: 'Con Ctrl o Mayús, la elige' },
  { id: 'choose', icon: 'check-square', label: 'La elige', detail: 'Con doble clic, la reproduce' },
];

function Title({ children }) {
  const { styles } = useFolioTheme();
  return <Text accessibilityRole="header" style={[styles.kicker, ui.title]}>{children}</Text>;
}

/** Ajustes, Ratón y teclado: what a phone has in Gestos, for a mouse, and all the keys. */
export function DeskSettings() {
  const { styles, color } = useFolioTheme();
  const desk = useDesk();
  const choices = (name, list) => list.map(({ id, icon, label, title, detail }) => (
    <SettingRow key={name + id} icon={icon} label={label && !title ? label : title} detail={detail} selected={desk[name] === id} onPress={() => deskStore.set({ [name]: id })} />
  ));
  return (
    <>
      <Title>Un clic en una canción</Title>
      <ListGroup footer="Al elegir canciones sale una barra para llevarlas juntas a la cola, a favoritos o a una playlist. También puedes arrastrarlas.">{choices('click', clicks)}</ListGroup>
      <Title>Un clic con la rueda en una canción</Title>
      <ListGroup>{choices('middle', swipeActions)}</ListGroup>
      {shortcutGroups.map(group => (
        <React.Fragment key={group.title}>
          <Title>{`Atajos · ${group.title}`}</Title>
          <ListGroup footer={group.title === 'Música' ? 'Las teclas multimedia del teclado también funcionan, aunque estés en otro programa.' : undefined}>
            {group.list.map(({ keys, does }) => (
              <View key={keys} style={ui.shortcut}>
                <Text style={[styles.muted, styles.grow, ui.does, { color: color.ink }]}>{does}</Text>
                <Keycaps keys={keys} />
              </View>
            ))}
          </ListGroup>
        </React.Fragment>
      ))}
    </>
  );
}

const ui = StyleSheet.create({
  title: { marginTop: spacing.xl, marginBottom: spacing.sm, marginHorizontal: spacing.xs },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 42, paddingHorizontal: spacing.lg },
  does: { marginTop: 0 },
});
