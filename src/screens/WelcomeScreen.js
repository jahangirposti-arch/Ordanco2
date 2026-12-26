import React, { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { appName } from '../app/branding.js';
import { Brand } from '../app/Navigation.js';
import { ActionButton, MenuAction, TextButton } from '../components/Controls.js';
import { useBackupRestore } from '../library/useBackupRestore.js';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';

const desk = Platform.OS === 'web';
const tips = [
  { icon: 'search', title: 'Busca', text: desk ? 'Canciones, álbumes y artistas, desde donde estés, con Ctrl + K.' : 'Canciones, álbumes, artistas y emisoras de radio, en la pestaña Buscar.' },
  { icon: 'more-horizontal', title: desk ? 'Clic derecho en una canción' : 'Mantén pulsada una canción', text: 'O toca sus tres puntos: a la cola, a una playlist, compartirla…' },
  { icon: 'heart', title: 'Guarda lo que te gusta', text: 'Tus favoritos y playlists están en Biblioteca, también sin conexión.' },
  { icon: 'lock', title: desk ? 'Todo se queda en tu ordenador' : 'Todo se queda en tu móvil', text: 'No hay cuentas. Guarda una copia en Ajustes › Cuenta y perfil para no perder tu biblioteca.' },
];

/** The first opening, with an empty library: a name, how the app works, and where to begin. It can be skipped. */
export function WelcomeScreen({ library, setLibrary, onDone }) {
  const { color, styles, scheme } = useFolioTheme();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const restore = useBackupRestore({ library, setLibrary, onMessage: setMessage, onRestored: () => onDone({}) });
  const leave = start => onDone({ name, start });
  useEffect(() => {
    if (!step) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setStep(0); return true; });
    return () => back.remove();
  }, [step]);

  return (
    <SafeAreaView style={styles.shell}>
      <KeyboardAvoidingView style={styles.grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView key={step} contentContainerStyle={ui.page} keyboardShouldPersistTaps="handled">
          <View style={ui.top}>
            <Brand />
            <TextButton onPress={() => leave()} label="Saltar la bienvenida">Saltar</TextButton>
          </View>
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
          </> : <>
            <Text accessibilityRole="header" style={styles.heading}>¿Por dónde empiezas?</Text>
            <Text style={styles.intro}>Puedes hacer lo demás más tarde.</Text>
            <View style={ui.choices}>
              <MenuAction icon="search" title="Buscar música" detail="Encuentra una canción y dale a reproducir" onPress={() => leave('search')} />
              <MenuAction icon="folder" title="Añadir mis archivos" detail="FLAC, WAV, MP3, AAC o M4A. Suenan sin conexión" onPress={() => leave('files')} />
              <MenuAction icon="upload" title="Restaurar una copia" detail={`Si ya usabas ${appName} en otro móvil`} onPress={restore} />
              <MenuAction icon="home" title="Ir a Inicio" onPress={() => leave()} />
            </View>
            {message ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text> : null}
            <TextButton onPress={() => setStep(0)}>Volver</TextButton>
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const ui = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: spacing.xl, gap: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  tips: { gap: spacing.lg, marginVertical: spacing.lg },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  choices: { gap: spacing.sm },
});
