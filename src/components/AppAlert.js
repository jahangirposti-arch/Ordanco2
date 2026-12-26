import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFolioTheme } from '../theme/appearance.js';
import { modalOrientations } from '../theme/layout.js';
import { corner, elevation, spacing, touch } from '../theme/tokens.js';

/** @typedef {{ text: string, style?: 'default' | 'cancel' | 'destructive', onPress?: () => void }} AlertButton */
/** @typedef {{ title: string, message?: string, buttons: AlertButton[] }} AppAlertContent */

/** @type {((alert: AppAlertContent) => void) | null} */
let present = null;
let scheme = 'dark';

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
  const { color, styles, scheme: current, reduceMotion } = useFolioTheme();
  const [alert, setAlert] = useState(/** @type {AppAlertContent | null} */ (null));
  useEffect(() => {
    attach(setAlert, current);
    return () => attach(null, current);
  }, [current]);
  if (!alert) return null;
  const choose = button => {
    setAlert(null);
    button?.onPress?.();
  };
  const leave = () => choose(alert.buttons.find(button => button.style === 'cancel') ?? (alert.buttons.length === 1 ? alert.buttons[0] : undefined));
  return (
    <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} supportedOrientations={modalOrientations} statusBarTranslucent
      navigationBarTranslucent onRequestClose={leave}>
      <View style={[ui.backdrop, { backgroundColor: color.scrim }]} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" style={StyleSheet.absoluteFill} onPress={leave} />
        <View accessibilityRole="alert" style={[ui.card, elevation(2, color), { backgroundColor: color.elevated, borderColor: color.lineStrong }]}>
          <Text accessibilityRole="header" style={[styles.screenTitle, ui.title]}>{alert.title}</Text>
          {alert.message ? <Text style={[styles.intro, ui.message]}>{alert.message}</Text> : null}
          <View style={[ui.buttons, alert.buttons.length > 2 && ui.stacked]}>
            {alert.buttons.map(button => (
              <Pressable key={button.text} accessibilityRole="button" onPress={() => choose(button)} style={({ pressed }) => [ui.button, pressed && styles.pressed]}>
                <Text style={[styles.primaryActionText, { color: button.style === 'destructive' ? color.danger : button.style === 'cancel' ? color.soft : color.accent }]}>
                  {button.text}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const ui = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  card: { width: '100%', maxWidth: 420, borderRadius: corner.xl, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.sm },
  title: { textAlign: 'left' },
  message: { marginTop: spacing.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.xl, marginTop: spacing.md },
  stacked: { flexDirection: 'column-reverse', flexWrap: 'nowrap', alignItems: 'flex-end', gap: 0 },
  button: { minHeight: touch.min, justifyContent: 'center' },
});
