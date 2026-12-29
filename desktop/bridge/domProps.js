import createDOMProps from 'react-native-web/dist/modules/createDOMProps';
import { accessibilityProps } from 'react-native-web/dist/modules/forwardedProps';

/**
 * What the app says of its controls as phones ask for it (`accessibilityState`, `accessibilityValue`), in the words of a page:
 * react-native-web leaves it out, and the Narrator of Windows would not know what is chosen, open or on.
 *
 * It also leaves out what is hidden: the pages of the other tabs, the one under the page on screen, the columns of a closed
 * player. They stay drawn to come back as they were, and without a word of it the Tab key went through every control in them.
 *
 * And the steps of a slider (`accessibilityActions`), which a phone gives with a flick of its reader: here they are the arrows.
 */
const words = ['accessibilityState', 'accessibilityValue', 'accessibilityElementsHidden', 'importantForAccessibility', 'accessibilityActions', 'onAccessibilityAction'];
// Its views only let through what they know, and they read this list after this file.
for (const word of words) accessibilityProps[word] = true;

/** How each kind of control says it is the one: a tab is selected, a button is pressed. */
const chosenAs = { button: 'aria-pressed', radio: 'aria-checked', link: 'aria-current' };

/**
 * How something hidden stays out of reach: nothing in it is read, reached with the keyboard or pressed. A control that is only
 * not worth reading, as it repeats the one beside it, can still be pressed.
 */
const outOfReach = props => (props.onClick ? { 'aria-hidden': true, tabIndex: -1 } : { inert: true });

const arrows = { ArrowRight: 'increment', ArrowUp: 'increment', ArrowLeft: 'decrement', ArrowDown: 'decrement' };
// What goes up and down a list goes where the arrow points: its next place is the one below.
const downTheList = { ...arrows, ArrowUp: 'decrement', ArrowDown: 'increment' };

/** What makes a slider answer to the keyboard, one step for each arrow. */
function stepsOf({ role, accessibilityRole, tabIndex = 0, onKeyDown, 'aria-orientation': orientation }, actions, act, disabled) {
  const steps = (role ?? accessibilityRole) === 'adjustable' || (role ?? accessibilityRole) === 'slider';
  if (!steps || !act || disabled || !actions?.some(action => action.name === 'increment')) return null;
  return { tabIndex, onKeyDown: event => {
    onKeyDown?.(event);
    const actionName = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ? undefined : (orientation === 'vertical' ? downTheList : arrows)[event.key];
    if (!actionName || event.defaultPrevented) return;
    // Nor does the page scroll.
    event.preventDefault();
    event.stopPropagation();
    act({ nativeEvent: { actionName } });
    // What was sent down the list is followed there: out of sight, the list would let go of it.
    const { currentTarget } = event;
    if (orientation === 'vertical') requestAnimationFrame(() => currentTarget.scrollIntoView({ block: 'nearest' }));
  } };
}

export default function domProps(type, props, options) {
  // Most of what is drawn says nothing of this, and every piece of every page comes through here.
  if (!words.some(word => props[word] !== undefined)) return createDOMProps(type, props, options);
  const { accessibilityState: state, accessibilityValue: value, accessibilityElementsHidden: hidden, importantForAccessibility: important,
    accessibilityActions: actions, onAccessibilityAction: act, ...rest } = props;
  const own = { ...rest, ...stepsOf(rest, actions, act, state?.disabled) };
  if (hidden || important === 'no-hide-descendants') Object.assign(own, outOfReach(rest));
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
