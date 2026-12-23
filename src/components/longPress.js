/**
 * The options of a cover or a row, for whoever presses and for whoever uses a screen reader: the props of the Pressable.
 * @param {(() => void) | undefined} onOptions
 */
export function longPress(onOptions) {
  if (!onOptions) return undefined;
  return {
    onLongPress: onOptions, delayLongPress: 380, accessibilityHint: 'Mantén pulsado para ver más opciones',
    accessibilityActions: [{ name: 'longpress', label: 'Opciones' }],
    onAccessibilityAction: (/** @type {{ nativeEvent: { actionName: string } }} */ event) => { if (event.nativeEvent.actionName === 'longpress') onOptions(); },
  };
}
