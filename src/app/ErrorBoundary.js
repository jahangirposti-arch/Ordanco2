import React from 'react';
import { Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import appConfig from '../../app.json';
import { ActionButton, EmptyState } from '../components/Controls.js';
import { useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';
import { appName } from './branding.js';

function Failure({ error, stack, onRetry, onBack }) {
  const { color } = useFolioTheme();
  // Nothing is sent on its own: the listener sees the text and says where it is kept. On Windows it is copied.
  const keep = () => Share.share({
    title: `Error de ${appName}`,
    message: [`${appName} ${appConfig.expo.version} · ${Platform.OS === 'web' ? 'Windows' : `${Platform.OS} ${Platform.Version}`}`, String(error?.message ?? error), String(stack ?? '').trim().slice(0, 1500)].join('\n\n'),
  }).catch(() => {});
  return (
    <ScrollView style={{ backgroundColor: color.paper }} contentContainerStyle={ui.page}>
      <EmptyState icon="alert-triangle" title="Algo ha fallado en esta pantalla" text="Tu biblioteca está guardada en el dispositivo. Prueba a abrirla otra vez.">
        <View style={ui.actions}>
          <ActionButton icon="refresh-cw" strong onPress={onRetry}>Reintentar</ActionButton>
          {onBack ? <ActionButton icon="chevron-left" onPress={onBack}>Volver</ActionButton> : null}
          <ActionButton icon="file-text" onPress={keep}>{Platform.OS === 'web' ? 'Copiar los detalles del error' : 'Guardar los detalles del error'}</ActionButton>
        </View>
      </EmptyState>
    </ScrollView>
  );
}

/** Keeps a screen that fails to draw from taking the rest of the app with it: a notice in its place, with a way on. */
export class ErrorBoundary extends React.Component {
  state = { error: null, stack: '' };

  static getDerivedStateFromError(error) {
    return { error: error ?? new Error('Error desconocido') };
  }

  componentDidCatch(_error, info) {
    this.setState({ stack: info?.componentStack ?? '' });
  }

  retry = () => this.setState({ error: null, stack: '' });

  render() {
    const { error, stack } = this.state;
    return error ? <Failure error={error} stack={stack} onRetry={this.retry} onBack={this.props.onBack} /> : this.props.children;
  }
}

const ui = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xxxl },
  actions: { gap: spacing.md, alignItems: 'stretch' },
});
