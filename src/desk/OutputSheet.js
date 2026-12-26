import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ListGroup, SettingRow } from '../components/Controls.js';
import { RouteIcon } from '../playback/RouteIcon.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha } from '../theme/tokens.js';
import { keyRadius } from './DeskKey.js';
import { DeskSheet } from './DeskSheet.js';
import { useDesk } from './deskStore.js';
import { chooseOutput, outputKind, outputNow, useOutputs } from './outputs.js';
import { openStage } from './stage.js';

function OutputRow({ kind, name, detail, chosen, disabled = false, onPress }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={[name, detail].filter(Boolean).join(', ')} accessibilityState={{ checked: chosen, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [ui.row, chosen && { backgroundColor: alpha(color.ink, .08) }, pressed && styles.pressed, disabled && styles.disabled]}>
      <View style={[ui.icon, { backgroundColor: alpha(color.ink, .07) }]}><RouteIcon kind={kind} size={19} color={chosen ? color.accent : color.ink} /></View>
      <View style={styles.grow}>
        <Text numberOfLines={1} style={[ui.name, { color: color.ink }]}>{name}</Text>
        {detail ? <Text numberOfLines={1} style={[ui.detail, { color: color.soft }]}>{detail}</Text> : null}
      </View>
      {chosen ? <Feather accessible={false} name="check" size={18} color={color.accent} /> : null}
    </Pressable>
  );
}

/** Where Ondarco sounds: the output Windows uses, or one of its own. It changes as it is pressed, with the music on. */
export function OutputSheet({ onClose, onFail }) {
  const { color } = useFolioTheme();
  const outputs = useOutputs();
  const { outputName } = useDesk();
  const [busy, setBusy] = useState(false);
  const { list, system, chosen, away } = outputs;
  const choose = output => {
    setBusy(true);
    chooseOutput(output).catch(error => onFail(error.message)).then(() => setBusy(false));
  };
  return (
    <DeskSheet title="Salida de audio" onClose={onClose}>
      <ScrollView accessibilityRole="radiogroup" style={ui.scroll} contentContainerStyle={ui.list}>
        <OutputRow kind={system ? outputKind(system) : 'phone'} name="La que usa Windows" detail={system ? `Ahora, ${system}` : undefined} chosen={!chosen} disabled={busy} onPress={() => choose(null)} />
        {list.map(output => <OutputRow key={output.id} kind={output.kind} name={output.name} chosen={!away && output.id === chosen} disabled={busy} onPress={() => choose(output)} />)}
        {away ? <OutputRow kind={outputKind(outputName)} name={outputName} detail="No está conectada. Mientras tanto, suena por la de Windows" chosen disabled onPress={() => {}} /> : null}
      </ScrollView>
      <Text style={[ui.note, { color: color.soft, borderTopColor: color.line }]}>Solo cambia la música de Ondarco. Los demás programas siguen sonando por donde estaban.</Text>
    </DeskSheet>
  );
}

/** The same choice in Ajustes, Reproducción: what it is now, and the sheet to change it. */
export function OutputSetting() {
  const outputs = useOutputs();
  const { name } = outputNow(outputs);
  return (
    <ListGroup footer="Por dónde suena Ondarco, sin tocar los demás programas: unos auriculares para la música y los altavoces para el resto, por ejemplo.">
      <SettingRow key="output" icon="speaker" label="Salida de audio" detail={outputs.chosen && !outputs.away ? name : ['La que usa Windows', name].filter(Boolean).join(': ')} onPress={() => openStage('output')} />
    </ListGroup>
  );
}

const ui = StyleSheet.create({
  scroll: { flexShrink: 1 },
  list: { paddingHorizontal: 10, paddingBottom: 10, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 10, borderRadius: keyRadius },
  icon: { width: 36, height: 36, borderRadius: keyRadius, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  detail: { fontSize: 12.5, lineHeight: 17 },
  note: { fontSize: 12.5, lineHeight: 17, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1 },
});
