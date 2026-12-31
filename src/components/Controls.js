import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassFill, GlassPressable, GlassSurface, useFolioTheme, useNativeGlass, useWell } from '../theme/appearance.js';
import { alpha, buttonSize, corner, durations, keyRadius, spacing, springs, touch } from '../theme/tokens.js';
import { useLayout, useShelfEdge } from '../theme/useLayout.js';
import { BrandArcs } from './BrandArcs.js';
import { selection } from './haptics.js';
import { PressableScale } from './motion.js';

export function IconButton({ icon, label, onPress, tint, selected, disabled = false, busy, size, iconSize = 21, style, hint, children }) {
  const { color, styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
      accessibilityState={{ selected, disabled, busy }} disabled={disabled} hitSlop={size && size < touch.min ? (touch.min - size) / 2 : undefined}
      onPress={onPress} style={({ pressed }) => [styles.iconButton, size && { width: size, height: size },
        style, pressed && styles.pressed, disabled && styles.disabled]}>
      {icon ? <Feather accessible={false} name={icon} size={iconSize} color={tint || color.ink} /> : null}
      {children}
    </Pressable>
  );
}

/**
 * A round button made of glass on every tier, for headers and floating chrome: native interactive Liquid Glass on
 * iOS 26 and its fallback elsewhere. Put neighbouring ones in one GlassGroup.
 */
export function GlassButton({ icon, label, hint, onPress, variant, iconSize = 21, size = touch.min, tint, disabled = false }) {
  const { color } = useFolioTheme();
  return (
    <GlassPressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} radius={keyRadius(size)} variant={variant} style={{ width: size, height: size }}>
      <Feather accessible={false} name={icon} size={iconSize} color={tint ?? color.ink} />
    </GlassPressable>
  );
}

/** The buttons at the head of a page, joined in one capsule of glass. Its children are IconButtons. */
export function ButtonCapsule({ children }) {
  return <GlassSurface radius={keyRadius(touch.min)} style={glass.capsule}>{children}</GlassSurface>;
}

export function MenuAction({ icon, title, detail, onPress, disabled = false, destructive = false, trailing = 'chevron-right' }) {
  const { color, styles } = useFolioTheme();
  const well = useWell();
  const tint = destructive ? color.danger : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.menuAction, well, pressed && styles.pressed, disabled && styles.disabled]}>
      <Feather accessible={false} name={icon} size={20} color={tint} />
      <View style={styles.grow}>
        <Text style={[styles.trackTitle, destructive && { color: color.danger }]}>{title}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      </View>
      {trailing ? <Feather accessible={false} name={trailing} size={18} color={color.faint} /> : null}
    </Pressable>
  );
}

// Chips are low so a row of them stays compact; the slop brings each target to the platform minimum.
const chipSlop = { top: (touch.min - buttonSize.chip) / 2, bottom: (touch.min - buttonSize.chip) / 2 };

export function Chip({ label, icon, selected, onPress, disabled = false, onLongPress, onLayout, accessibilityHint, accessibilityLabel }) {
  const { styles, color, highContrast } = useFolioTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }} disabled={disabled} onLongPress={onLongPress} onLayout={onLayout} hitSlop={chipSlop}
      onPress={() => { if (!selected) selection(); onPress?.(); }}
      style={[styles.searchSource, selected && styles.activeSearchSource, highContrast && { borderColor: color.faint }, disabled && styles.disabled]}>
      {icon ? <Feather accessible={false} name={icon} size={15} color={selected ? color.paper : color.soft} /> : null}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </PressableScale>
  );
}

/**
 * A round glass well: native Liquid Glass on iOS 26 and a plain well elsewhere. The glass is the well's first
 * child. Around a control that handles its own touches (the AirPlay picker) it stays passive; inside a Pressable,
 * `interactive` lets the glass answer the finger, and the icon must then ignore touches (pointerEvents="none").
 */
export function GlassIcon({ children, size = touch.min, interactive = false }) {
  const native = useNativeGlass();
  const shape = { width: size, height: size, borderRadius: size / 2, alignItems: /** @type {'center'} */ ('center'),
    justifyContent: /** @type {'center'} */ ('center'), overflow: /** @type {'hidden'} */ ('hidden') };
  return <View style={shape}>{native ? <GlassFill radius={size / 2} interactive={interactive} /> : null}{children}</View>;
}

/** Choices of which one is on, in a row that slides: the one that is touched comes into sight whole, with the one before it. */
export function Filters({ items, value, onChange, wrap = false, disabled = false }) {
  const { styles, reduceMotion } = useFolioTheme();
  const edge = useShelfEdge();
  const scroller = useRef(/** @type {ScrollView | null} */ (null));
  const places = useRef(/** @type {Record<string, number>} */ ({}));
  function choose(id) {
    scroller.current?.scrollTo({ x: Math.max(0, (places.current[id] ?? 0) - spacing.xxxl), animated: !reduceMotion });
    onChange(id);
  }
  const chips = items.map(choice => {
    const { id, label, icon } = typeof choice === 'string' ? { id: choice, label: choice } : choice;
    return <Chip key={id} label={label} icon={icon} selected={value === id} disabled={disabled} onPress={() => choose(id)}
      onLayout={wrap ? undefined : ({ nativeEvent }) => { places.current[id] = nativeEvent.layout.x; }} />;
  });
  return wrap ? <View style={styles.filterWrap}>{chips}</View> : (
    // The row is as high as a touch target, or the scroll view would cut the slop of its chips; it takes no more room for it.
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} style={[edge.style, { marginVertical: -chipSlop.top }]}
      contentContainerStyle={[styles.filters, edge.content, { paddingVertical: chipSlop.top }]} keyboardShouldPersistTaps="handled">
      {chips}
    </ScrollView>
  );
}

const segmentInset = 3;
// With a mouse the choices are as wide as their words and stay together, instead of going from one side of the page to the other.
const hugsWords = Platform.OS === 'web';

/**
 * Mutually exclusive choices in one capsule, as in the iOS 26 control: a pane marks the choice and glides to the next
 * one. On iOS 26 the track is Liquid Glass and the pane a lighter layer on it; elsewhere both are plain fills.
 * Up to three choices share the width evenly; more take what their word needs, and where they do not fit (a narrow
 * phone, large text) the row slides, so no word is ever cut. `wide` fills its place on a computer too.
 */
export function SegmentedControl({ items, value, onChange, label, disabled = false, wide = false }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const native = useNativeGlass();
  const well = useWell();
  const [box, setBox] = useState({ width: 0, height: touch.min + 2 * segmentInset });
  const [frames, setFrames] = useState(/** @type {Record<string, { x: number, width: number }>} */ ({}));
  const [rowWidth, setRowWidth] = useState(0);
  const scroller = useRef(/** @type {ScrollView | null} */ (null));
  const frame = frames[value];
  const hugs = hugsWords && !wide;
  const sliding = items.length > 3 && !hugs;
  const radius = keyRadius(box.height);
  const left = useSharedValue(0);
  const width = useSharedValue(0);
  useEffect(() => {
    if (!frame) return;
    // The first time the pane appears in its place; from then on it travels.
    const jump = reduceMotion || !width.get();
    left.set(jump ? frame.x : withSpring(frame.x, springs.snap));
    width.set(jump ? frame.width : withSpring(frame.width, springs.snap));
  }, [frame, left, width, reduceMotion]);
  // Where the row slides, the choice is brought to the middle.
  const hidden = rowWidth - box.width;
  useEffect(() => {
    if (!frame || !box.width || hidden <= 1) return;
    scroller.current?.scrollTo({ x: Math.min(hidden, Math.max(0, frame.x + (frame.width - box.width) / 2)), animated: !reduceMotion });
  }, [box.width, frame, hidden, reduceMotion]);
  const glide = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: left.get() }] }));
  const row = (
    <>
      {frame ? <Animated.View pointerEvents="none" style={[styles.searchKindPane, native && { backgroundColor: color.glassHighlight },
        { borderRadius: radius - segmentInset }, glide]} /> : null}
      {items.map(item => {
        const selected = item.id === value;
        return (
          <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected, disabled }} accessibilityLabel={item.label}
            disabled={disabled} onPress={() => { if (!selected) { selection(); onChange(item.id); } }}
            onLayout={({ nativeEvent: { layout } }) => setFrames(previous => (
              previous[item.id]?.x === layout.x && previous[item.id]?.width === layout.width ? previous
                : { ...previous, [item.id]: { x: layout.x, width: layout.width } }))}
            style={({ pressed }) => [styles.searchKind, (sliding || hugs) && glass.segment, hugs && glass.word, { borderRadius: radius - segmentInset },
              selected && !frame && styles.searchKindSelected, pressed && !selected && styles.pressed]}>
            <Text numberOfLines={1} adjustsFontSizeToFit={!sliding} minimumFontScale={.85}
              style={[styles.chipText, styles.searchKindText, !selected && { fontWeight: '500', color: color.soft }]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </>
  );
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label}
      onLayout={({ nativeEvent: { layout } }) => setBox({ width: layout.width, height: layout.height })}
      style={[styles.searchKinds, well, hugs && glass.together, { borderRadius: radius }, native && glass.clear]}>
      {native ? <GlassFill radius={radius} /> : null}
      {sliding ? (
        <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} alwaysBounceHorizontal={false} overScrollMode="never"
          keyboardShouldPersistTaps="handled" onContentSizeChange={next => setRowWidth(next)} contentContainerStyle={styles.searchKindRow}>{row}</ScrollView>
      ) : <View style={styles.searchKindRow}>{row}</View>}
    </View>
  );
}

/**
 * The parts of a page, by name in a row, with a line under the one that is open. It goes from one to the next; where they
 * do not fit, the row slides and brings the open one into sight.
 */
export function TextTabs({ items, value, onChange, label }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  const edge = useShelfEdge();
  const [frames, setFrames] = useState(/** @type {Record<string, { x: number, width: number }>} */ ({}));
  const scroller = useRef(/** @type {ScrollView | null} */ (null));
  const frame = frames[value];
  const left = useSharedValue(0);
  const width = useSharedValue(0);
  useEffect(() => {
    if (!frame) return;
    const jump = reduceMotion || !width.get();
    left.set(jump ? frame.x : withSpring(frame.x, springs.snap));
    width.set(jump ? frame.width : withSpring(frame.width, springs.snap));
    scroller.current?.scrollTo({ x: Math.max(0, frame.x - spacing.xxxl), animated: !jump });
  }, [frame, left, width, reduceMotion]);
  const line = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: left.get() }] }));
  return (
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} alwaysBounceHorizontal={false} keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist" accessibilityLabel={label} style={edge.style} contentContainerStyle={edge.content}>
      <View style={styles.textTabs}>
        {items.map(item => {
          const selected = item.id === value;
          return (
            <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={item.label}
              hitSlop={{ left: spacing.md, right: spacing.md }} onPress={() => { if (!selected) { selection(); onChange(item.id); } }}
              onLayout={({ nativeEvent: { layout } }) => setFrames(previous => (
                previous[item.id]?.x === layout.x && previous[item.id]?.width === layout.width ? previous
                  : { ...previous, [item.id]: { x: layout.x, width: layout.width } }))}
              style={({ pressed }) => [styles.textTab, pressed && !selected && styles.pressed]}>
              <Text style={[styles.chipText, !selected && { color: color.soft }]}>{item.label}</Text>
            </Pressable>
          );
        })}
        <Animated.View pointerEvents="none" style={[styles.textTabLine, line]} />
      </View>
    </ScrollView>
  );
}

/** A button with words. `hug` keeps its glass as wide as they are on the iPhone, where what is inside of it asks for all the width there is. */
export function ActionButton({ children, icon, onPress, strong = false, role = 'button', disabled = false, label, style, hug = false }) {
  const { color, styles } = useFolioTheme();
  const native = useNativeGlass();
  if (native) {
    // iOS 26: Apple's glass button, tinted cream (teal by day) when it is the strong action. Glass answers the press itself.
    return (
      <GlassPressable accessibilityRole={role} accessibilityLabel={label ?? (typeof children === 'string' ? children : undefined)}
        accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} radius={keyRadius(touch.min)}
        tintColor={strong ? color.ink : undefined} style={[styles.actionButton, hug && glass.hugging, style]} contentStyle={[glass.action, hug && glass.hugged]}>
        {icon ? <Feather accessible={false} name={icon} size={17} color={strong ? color.paper : color.ink} /> : null}
        <Text style={[styles.buttonText, styles.flexText, strong && styles.primaryActionText]}>{children}</Text>
      </GlassPressable>
    );
  }
  return (
    <PressableScale accessibilityRole={role} accessibilityLabel={label ?? (typeof children === 'string' ? children : undefined)}
      accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.actionButton, strong && styles.primaryAction, disabled && styles.disabled, style]}>
      {icon ? <Feather accessible={false} name={icon} size={17} color={strong ? color.paper : color.ink} /> : null}
      <Text style={[styles.buttonText, styles.flexText, strong && styles.primaryActionText]}>{children}</Text>
    </PressableScale>
  );
}

/**
 * The play disc: the single prominent play affordance of a collection, the Home lead and Now Playing. A solid cream
 * disc (teal by day), the two colours of the logo, inside a thin groove. `quiet` is for one of several in the same page: only a
 * veil of ink, without the groove, so that they do not all ask to be pressed first.
 */
export function PlayButton({ onPress, label, disabled = false, size = 56, icon = 'play', quiet = false, groove = !quiet, style }) {
  const { color, styles } = useFolioTheme();
  const native = useNativeGlass();
  const gap = Math.max(3, Math.round(size * .07));
  const glyph = <Ionicons accessible={false} name={/** @type {'play' | 'pause'} */ (icon)} size={Math.round(size * .46)} color={quiet ? color.ink : color.paper}
    style={icon === 'play' ? { marginStart: Math.round(size * .06) } : null} />;
  const disc = <View style={[styles.playButton, { width: size, height: size, borderRadius: size / 2 }, quiet && { backgroundColor: alpha(color.ink, .1) }]}>{glyph}</View>;
  const outer = groove ? size + gap * 2 : size;
  if (native) {
    // iOS 26: the disc is cream-tinted Liquid Glass (Apple's prominent glass), still inside its groove. It answers
    // the press natively, so nothing around it scales. Glass under a translucent parent is not drawn at all, and
    // the artist page starts disabled while its songs load: a disabled disc is a plain faded fill instead, and the
    // glass is mounted afresh once the disc can be pressed.
    return (
      <View style={[groove && styles.playGroove, { width: outer, height: outer, borderRadius: outer / 2 }, style]}>
        {disabled ? (
          <View accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
            style={[styles.playButton, { width: size, height: size, borderRadius: size / 2, backgroundColor: alpha(color.ink, .38) }]}>
            {glyph}
          </View>
        ) : (
          <GlassPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
            onPress={onPress} radius={size / 2} tintColor={quiet ? undefined : color.ink} style={{ width: size, height: size }}>
            {glyph}
          </GlassPressable>
        )}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} scaleTo={0.94}
      style={[groove && styles.playGroove, { width: outer, height: outer, borderRadius: outer / 2 }, disabled && styles.disabled, style]}>
      {disc}
    </PressableScale>
  );
}

/** A secondary circular action next to the play button: shuffle, save, share, more. */
export function RoundAction({ icon, label, onPress, selected = false, disabled = false, children }) {
  const { color, styles } = useFolioTheme();
  const native = useNativeGlass();
  const glyph = children ?? <Feather accessible={false} name={icon} size={20} color={selected ? color.accent : color.ink} />;
  if (native) {
    // Liquid Glass gives its own press response, and never sits under a fading parent: no scale, the glyph dims.
    return (
      <GlassPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }}
        disabled={disabled} onPress={onPress} radius={touch.min / 2} style={styles.roundButton}>
        {glyph}
      </GlassPressable>
    );
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }}
      disabled={disabled} onPress={onPress} style={[styles.roundButton, disabled && styles.disabled]}>
      {children ?? <Feather accessible={false} name={icon} size={20} color={selected ? color.accent : color.ink} />}
    </PressableScale>
  );
}

export function TextButton({ children, onPress, label, disabled = false, kicker = false }) {
  const { styles } = useFolioTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? (typeof children === 'string' ? children : undefined)}
      accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.textButton, pressed && styles.pressed, disabled && styles.disabled]}>
      <Text style={kicker ? styles.kickerAction : styles.textButtonLabel}>{children}</Text>
    </Pressable>
  );
}

/** Section title with an optional trailing action such as "Ver todo", written as a mono label. */
export function SectionHeader({ title, caption, action, onAction, actionLabel, first = false }) {
  const { styles } = useFolioTheme();
  return (
    <>
      <View style={[styles.sectionRow, styles.sectionHeader, first && { marginTop: 0 }]}>
        <Text accessibilityRole="header" style={[styles.section, styles.sectionLabel, styles.grow]} numberOfLines={2}>{title}</Text>
        {action && onAction ? <TextButton kicker onPress={onAction} label={actionLabel ?? action}>{action}</TextButton> : null}
      </View>
      {caption ? <Text style={styles.sectionCaption}>{caption}</Text> : null}
    </>
  );
}

/** The way back of a page. In the window of a computer it is over all of them (DeskStrip): here only its place is left, beside what else there is. */
export function BackButton({ onPress, label = 'Volver' }) {
  const { styles, color } = useFolioTheme();
  const native = useNativeGlass();
  const { desk } = useLayout();
  if (desk) return <View />;
  if (native) {
    // iOS 26 navigation: a round glass back button; the destination is still announced to VoiceOver.
    return (
      <View style={[styles.backAction, glass.back]}>
        <GlassPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
          radius={touch.min / 2} style={styles.roundButton}>
          <Feather accessible={false} name="chevron-left" size={24} color={color.ink} />
        </GlassPressable>
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={({ pressed }) => [styles.backAction, pressed && styles.pressed]}>
      {/* Ink keeps the back link legible over a cover's glow. */}
      <Feather accessible={false} name="chevron-left" size={24} color={color.ink} />
      <Text style={[styles.actionText, { color: color.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Stat({ label, value }) {
  const { styles } = useFolioTheme();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

/**
 * Rows in one rounded group, in the manner of the system's settings, with a line between them unless it is `plain`. `glass` makes the group a Liquid Glass panel on iOS 26 (`variant` 'clear' over
 * artwork), for a menu that floats over the player; elsewhere, and inside other glass, it stays a solid group.
 */
export function ListGroup({ children, footer, glass: floating = false, variant, plain = false }) {
  const { styles } = useFolioTheme();
  const native = useNativeGlass();
  const well = useWell();
  const rows = React.Children.toArray(children).filter(Boolean);
  const content = rows.map((row, index) => (
    <React.Fragment key={row.key ?? index}>
      {index && !plain ? <View style={styles.menuDivider} /> : null}
      {row}
    </React.Fragment>
  ));
  return (
    <>
      {floating && native ? <GlassSurface radius={corner.lg} variant={variant}>{content}</GlassSurface>
        : <View style={[styles.menuGroup, well]}>{content}</View>}
      {footer ? <Text style={[styles.faint, { marginTop: 8, marginHorizontal: 4 }]}>{footer}</Text> : null}
    </>
  );
}

/**
 * A row of a ListGroup: it opens something, it is on or off, or it is one of several choices. `accent` gives its icon the accent, and
 * `tone` puts a point of colour before a `value` that says how something is going; the words say it too.
 */
export function SettingRow({ icon, label, detail, value, tone, onPress, toggle, onToggle, disabled = false, destructive = false, role, selected, accent = false }) {
  const { color, styles, scheme } = useFolioTheme();
  const isToggle = typeof toggle === 'boolean';
  const isChoice = typeof selected === 'boolean';
  // On a phone it is inside its groove; in a window it is taller, and a dark one would be lost over a dark row.
  const thumbInWindow = scheme === 'light' ? color.onAccent : color.ink;
  const content = (
    <>
      {icon ? <Feather accessible={false} name={icon} size={20} color={destructive ? color.danger : accent ? color.accent : color.ink} /> : null}
      <View style={styles.grow}>
        <Text style={[styles.trackTitle, destructive && { color: color.danger }]}>{label}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      </View>
      {tone && value ? <View style={[rowUi.tone, { backgroundColor: tone === 'good' ? color.accent : tone === 'bad' ? color.danger : color.faint }]} /> : null}
      {value ? <Text style={[styles.muted, { marginTop: 0 }]} numberOfLines={1}>{value}</Text> : null}
      {isToggle ? (
        <Switch accessibilityLabel={label} accessibilityHint={detail} value={toggle} disabled={disabled}
          onValueChange={next => { selection(); onToggle(next); }}
          trackColor={{ false: color.track, true: color.accent }} thumbColor={toggle ? color.onAccent : scheme === 'light' ? color.elevated : color.ink}
          {...(Platform.OS === 'web' ? { activeThumbColor: thumbInWindow } : null)} />
      ) : isChoice ? (selected ? <Feather accessible={false} name="check" size={19} color={color.accent} /> : null)
        : onPress ? <Feather accessible={false} name={role === 'link' ? 'external-link' : 'chevron-right'} size={17} color={color.faint} /> : null}
    </>
  );
  if (!onPress || isToggle) return <View style={[styles.menuRow, disabled && styles.disabled]}>{content}</View>;
  return (
    // The label is all that is read of a button, so what the row says at its end goes in it.
    <Pressable accessibilityRole={role ?? (isChoice ? 'radio' : 'button')} accessibilityLabel={value ? `${label}: ${value}` : label} accessibilityHint={detail}
      accessibilityState={{ disabled, ...(isChoice ? { checked: selected } : {}) }}
      disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: color.dark }, disabled && styles.disabled]}>
      {content}
    </Pressable>
  );
}

// The point stands by its words, closer than the gap of the row.
const rowUi = { tone: { width: 7, height: 7, borderRadius: 4, marginEnd: 6 - spacing.md } };

const glass = {
  clear: { backgroundColor: 'transparent', borderColor: 'transparent' },
  back: { marginStart: 0, marginBottom: spacing.sm },
  capsule: { flexDirection: /** @type {'row'} */ ('row'), paddingHorizontal: 2 },
  segment: { flexBasis: /** @type {'auto'} */ ('auto'), flexShrink: 0 },
  word: { flexGrow: 0, minHeight: 30, paddingHorizontal: spacing.md },
  together: { alignSelf: /** @type {'flex-start'} */ ('flex-start'), maxWidth: /** @type {'100%'} */ ('100%') },
  action: { gap: spacing.sm },
  hugging: { justifyContent: /** @type {'center'} */ ('center'), flexShrink: 1 },
  hugged: { flexGrow: 0, flexShrink: 1 },
};

/**
 * What a list says when it has nothing: a large icon in the accent, a short title, one line on why or how, and the action
 * that fills it, centred and without a box. It fades in, so a list that empties does not blink.
 */
export function EmptyState({ icon, title, text, children, style }) {
  const { color, styles, reduceMotion } = useFolioTheme();
  return (
    <Animated.View entering={FadeIn.duration(durations.base)} style={[emptyUi.box, style]}>
      {/* The logo, with what is missing where its point goes. */}
      <View style={emptyUi.icon}>
        <BrandArcs size={92} tint={color.accent} soft={alpha(color.accent, .36)} sweep={!reduceMotion}>
          <Feather accessible={false} name={icon} size={24} color={color.accent} />
        </BrandArcs>
      </View>
      <Text accessibilityRole="header" style={[styles.trackTitle, emptyUi.centered]}>{title}</Text>
      {text ? <Text style={[styles.muted, emptyUi.centered, emptyUi.text]}>{text}</Text> : null}
      {children ? <View style={emptyUi.actions}>{children}</View> : null}
    </Animated.View>
  );
}

const emptyUi = {
  box: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg, gap: spacing.sm },
  icon: { marginBottom: spacing.sm },
  centered: { textAlign: 'center' },
  text: { maxWidth: 300 },
  actions: { marginTop: spacing.sm, alignItems: 'center', gap: spacing.sm },
};
