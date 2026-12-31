import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFolioTheme } from '../theme/appearance.js';
import { corner, spacing, touch } from '../theme/tokens.js';
import { GlassDialog } from './GlassDialog.js';

/** @typedef {{ text: string, style?: 'default' | 'cancel' | 'destructive', onPress?: () => void }} AlertButton */
/** @typedef {{ title: string, message?: string, buttons: AlertButton[] }} AppAlertContent */

/** @type {((alert: AppAlertContent) => void) | null} */
let present = null;
let scheme = 'dark';
let asked = 0;
/** A number that no alert has had. */
const another = () => ++asked;

function attach(host, hostScheme) {
  present = host;
  scheme = hostScheme;
}

/**
 * A question or a notice, as `Alert.alert`. iPhone shows the system's, dark over a dark page; Android, whose alerts
 * follow the phone's theme instead of the app's, and Windows, one of the app's own in the colours of the page.
 * @param {string} title @param {string} [message] @param {AlertButton[]} [buttons]
 */
export function showAlert(title, message, buttons = [{ text: 'Aceptar' }]) {
  if (Platform.OS !== 'ios' && present) present({ title, message, buttons });
  else Alert.alert(title, message, buttons, { userInterfaceStyle: scheme === 'light' ? 'light' : 'dark' });
}

/** Where the alerts of `showAlert` appear. Drawn once, over everything, inside the theme they should wear. */
export function AlertHost() {
  const { color, styles, scheme: current } = useFolioTheme();
  const [alert, setAlert] = useState(/** @type {(AppAlertContent & { id: number }) | null} */ (null));
  useEffect(() => {
    attach(content => setAlert({ ...content, id: another() }), current);
    return () => attach(null, current);
  }, [current]);
  if (!alert) return null;
  const { id, title, message, buttons } = alert;
  const unanswered = buttons.find(button => button.style === 'cancel') ?? (buttons.length === 1 ? buttons[0] : undefined);
  // One that comes of the answer to another takes its place at once, and is not taken away with it.
  return (
    <GlassDialog key={id} accessibilityRole="alert" radius={corner.xl} style={ui.card} onLeft={unanswered?.onPress} onClosed={() => setAlert(now => (now?.id === id ? null : now))}>
      {leave => (
        <View style={ui.words}>
          <Text accessibilityRole="header" style={[styles.screenTitle, ui.title]}>{title}</Text>
          {message ? <Text style={[styles.intro, ui.message]}>{message}</Text> : null}
          <View style={[ui.buttons, buttons.length > 2 && ui.stacked]}>
            {buttons.map(button => (
              <Pressable key={button.text} accessibilityRole="button" onPress={() => leave(button.onPress)} style={({ pressed }) => [ui.button, pressed && styles.pressed]}>
                <Text style={[styles.primaryActionText, { color: button.style === 'destructive' ? color.danger : button.style === 'cancel' ? color.soft : color.accent }]}>
                  {button.text}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </GlassDialog>
  );
}

const ui = StyleSheet.create({
  card: { width: '100%', maxWidth: 420 },
  words: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.sm },
  title: { textAlign: 'left' },
  message: { marginTop: spacing.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.xl, marginTop: spacing.md },
  stacked: { flexDirection: 'column-reverse', flexWrap: 'nowrap', alignItems: 'flex-end', gap: 0 },
  button: { minHeight: touch.min, justifyContent: 'center' },
});
