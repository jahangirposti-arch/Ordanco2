import createDOMProps from 'react-native-web/dist/modules/createDOMProps';
import { accessibilityProps } from 'react-native-web/dist/modules/forwardedProps';

/**
 * What the app says of its controls as phones ask for it (`accessibilityState`, `accessibilityValue`), in the words of a page:
 * react-native-web leaves it out, and the Narrator of Windows would not know what is chosen, open or on.
 */
// Its views only let through what they know, and they read this list after this file.
Object.assign(accessibilityProps, { accessibilityState: true, accessibilityValue: true });

/** How each kind of control says it is the one: a tab is selected, a button is pressed. */
const chosenAs = { button: 'aria-pressed', radio: 'aria-checked', link: 'aria-current' };

export default function domProps(type, props, options) {
  const { accessibilityState: state, accessibilityValue: value } = props;
  if (state === undefined && value === undefined) return createDOMProps(type, props, options);
  const { accessibilityState: _state, accessibilityValue: _value, ...own } = props;
  const said = {};
  const say = (name, what) => { if (what !== undefined && what !== null && own[name] === undefined) said[name] = what; };
  say('aria-disabled', state?.disabled || undefined);
  say('aria-checked', state?.checked);
  say('aria-expanded', state?.expanded);
  say('aria-busy', state?.busy || undefined);
  say(chosenAs[own.role ?? own.accessibilityRole] ?? 'aria-selected', state?.selected);
  say('aria-valuemin', value?.min);
  say('aria-valuemax', value?.max);
  say('aria-valuenow', value?.now);
  say('aria-valuetext', value?.text);
  return createDOMProps(type, { ...own, ...said }, options);
}
