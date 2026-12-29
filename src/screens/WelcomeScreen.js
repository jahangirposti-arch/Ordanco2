import React, { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { appName } from '../app/branding.js';
import { Brand } from '../app/Navigation.js';
import { ActionButton, GlassButton, MenuAction, TextButton } from '../components/Controls.js';
import { TastePicker } from '../components/TastePicker.js';
import { useBackupRestore } from '../library/useBackupRestore.js';
import { useTasteStage } from '../library/useTastes.js';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';

const desk = Platform.OS === 'web';
const tips = [
  { icon: 'search', title: 'Busca', text: desk ? 'Canciones, álbumes y artistas, desde donde estés, con Ctrl + K.' : 'Canciones, álbumes, artistas y emisoras de radio, en la pestaña Buscar.' },
  { icon: 'more-horizontal', title: desk ? 'Clic derecho en una canción' : 'Mantén pulsada una canción', text: 'O toca sus tres puntos: a la cola, a una playlist, compartirla…' },
  { icon: 'heart', title: 'Guarda lo que te gusta', text: 'Tus favoritos y playlists están en Biblioteca, también sin conexión.' },
  { icon: 'lock', title: desk ? 'Todo se queda en tu ordenador' : 'Todo se queda en tu móvil', text: 'No hay cuentas. Guarda una copia en Ajustes › Cuenta y perfil para no perder tu biblioteca.' },
];
// What the page of the bubbles has besides them.
const aroundBubbles = 372;
// Under this height a page that is wider than tall has the bubbles at the side.
const lyingBelow = 500;

/**
 * The bubbles take what the screen leaves them. They are asked for from the first step on, so that they are there when it ends. `way` is the
 * row with the button to go back, which on a phone that lies is over the words and not over the bubbles.
 */
function TasteStep({ stage, way, lying, onDone, onSkip }) {
  const { styles } = useFolioTheme();
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const head = (
    <>
      {way}
      <View>
        <Text accessibilityRole="header" style={[styles.heading, lying && ui.lead]}>¿Qué artistas te gustan?</Text>
        <Text style={[styles.intro, ui.lead]}>Toca uno y saldrán otros parecidos. Mantén pulsado el que no te diga nada.</Text>
      </View>
    </>
  );
  return (
    <TastePicker stage={stage} beside={lying} head={head} height={lying ? height - top - bottom - 2 * spacing.md : Math.max(300, Math.min(600, height - top - bottom - aroundBubbles))}
      action="Empezar con" onDone={onDone}>
      <TextButton onPress={onSkip}>Ahora no</TextButton>
    </TastePicker>
  );
}

/** The first opening, with an empty library: a name and how the app works, the artists one likes and, without them, where to begin. It can be skipped. */
export function WelcomeScreen({ library, setLibrary, onDone }) {
  const { color, styles, scheme } = useFolioTheme();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const stage = useTasteStage();
  const { width, height } = useWindowDimensions();
  const { top, right, bottom, left } = useSafeAreaInsets();
  const lying = step === 1 && width > height && height < lyingBelow;
  // The page goes under the clock and the edges of the screen; what is on it stays clear of them.
  const clear = { paddingTop: top + (lying ? spacing.md : spacing.xl), paddingBottom: bottom + (lying ? spacing.md : spacing.xl), paddingLeft: Math.max(left, spacing.xl), paddingRight: Math.max(right, spacing.xl) };
  const restore = useBackupRestore({ library, setLibrary, onMessage: setMessage, onRestored: () => onDone({}) });
  const leave = start => onDone({ name, start });
  useEffect(() => {
    if (!step) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setStep(step - 1); return true; });
    return () => back.remove();
  }, [step]);

  const way = (
    <View style={[ui.top, step === 1 && ui.near]}>
      {step ? <GlassButton icon="chevron-left" iconSize={24} label="Volver" onPress={() => setStep(step - 1)} /> : <Brand />}
      <TextButton onPress={() => leave()} label="Saltar la bienvenida">Saltar</TextButton>
    </View>
  );
  return (
    <View style={styles.shell}>
      <KeyboardAvoidingView style={styles.grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView key={step} contentContainerStyle={[ui.page, step === 1 && ui.wide, lying && ui.whole, clear]} keyboardShouldPersistTaps="handled">
          {step === 1 ? null : way}
          {step === 0 ? <>
            <Text accessibilityRole="header" style={styles.heading}>Te damos la bienvenida</Text>
            <Text style={styles.intro}>{appName} reúne tu música en un solo sitio. ¿Cómo quieres que te llame?</Text>
            <View style={styles.search}>
              <TextInput accessibilityLabel="Tu nombre" value={name} onChangeText={setName} maxLength={60} placeholder="Tu nombre (opcional)"
                placeholderTextColor={color.faint} selectionColor={color.accent} keyboardAppearance={scheme === 'light' ? 'light' : 'dark'}
                autoComplete="given-name" returnKeyType="next" onSubmitEditing={() => setStep(1)} style={styles.input} />
            </View>
            <View style={ui.tips}>
              {tips.map(tip => (
                <View key={tip.title} accessible style={ui.tip}>
                  <Feather accessible={false} name={tip.icon} size={22} color={color.accent} />
                  <View style={styles.grow}>
                    <Text style={styles.trackTitle}>{tip.title}</Text>
                    <Text style={styles.muted}>{tip.text}</Text>
                  </View>
                </View>
              ))}
            </View>
            <ActionButton icon="arrow-right" strong onPress={() => setStep(1)}>Continuar</ActionButton>
            <TextButton onPress={restore}>{`Ya usaba ${appName}: restaurar una copia`}</TextButton>
            {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
          </> : step === 1 ? <TasteStep stage={stage} way={way} lying={lying} onDone={tastes => onDone({ name, tastes })} onSkip={() => setStep(2)} /> : <>
            <Text accessibilityRole="header" style={styles.heading}>¿Por dónde empiezas?</Text>
            <Text style={styles.intro}>Puedes hacer lo demás más tarde.</Text>
            <View style={ui.choices}>
              <MenuAction icon="search" title="Buscar música" detail="Encuentra una canción y dale a reproducir" onPress={() => leave('search')} />
              <MenuAction icon="folder" title="Añadir mis archivos" detail="FLAC, WAV, MP3, AAC o M4A. Suenan sin conexión" onPress={() => leave('files')} />
              <MenuAction icon="home" title="Ir a Inicio" onPress={() => leave()} />
            </View>
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const ui = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', gap: spacing.md },
  wide: { maxWidth: 860 },
  whole: { maxWidth: undefined },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  near: { marginBottom: 0 },
  lead: { marginBottom: 0 },
  tips: { gap: spacing.lg, marginVertical: spacing.lg },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  choices: { gap: spacing.sm },
});
