import { ChevronLeft } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import { colors, fonts, HIT, radius, space } from '@/theme/tokens';
import { Bouncy, type BouncyProps } from './Bouncy';

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

type Variant = 'display' | 'title' | 'heading' | 'body' | 'bodyMedium' | 'label' | 'small' | 'number';

const variantStyle: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, color: colors.ink },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: colors.ink },
  heading: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  bodyMedium: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  label: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.inkMuted },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  number: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.ink },
};

export function T({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text {...rest} style={[variantStyle[variant], style]} maxFontSizeMultiplier={1.4} />;
}

// ---------------------------------------------------------------------------
// Breadboard surface
// ---------------------------------------------------------------------------

/** The dotted breadboard plastic behind every screen. */
export function BoardBackground() {
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <Pattern id="holes" width={16} height={16} patternUnits="userSpaceOnUse">
          <Circle cx={8} cy={8} r={1.6} fill={colors.boardHole} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={colors.board} />
      <Rect width="100%" height="100%" fill="url(#holes)" />
    </Svg>
  );
}

/** Red + blue power rails, used as section dividers. */
export function Rails({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 4 }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.railRed }} />
      <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.railBlue }} />
    </View>
  );
}

/** Status LED. `blink` makes it pulse (secondary action while waiting). */
export function Led({ color, size = 9, blink = false, delay = 0 }: { color: string; size?: number; blink?: boolean; delay?: number }) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (blink) {
      o.set(withDelay(
        delay,
        withRepeat(withSequence(withTiming(0.25, { duration: 380, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 380, easing: Easing.inOut(Easing.quad) })), -1),
      ));
    } else {
      o.set(1);
    }
  }, [blink, delay, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          shadowColor: color,
          shadowOpacity: 0.8,
          shadowRadius: 5,
          elevation: 2,
        },
        style,
      ]}
    />
  );
}

/** Solid "3D" card: a flat block with a hard shadow underneath. */
export function Card({ style, children, sunken }: { style?: StyleProp<ViewStyle>; children?: ReactNode; sunken?: boolean }) {
  return <View style={[sunken ? s.cardSunken : s.card, style]}>{children}</View>;
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonKind = 'primary' | 'dark' | 'ghost' | 'danger' | 'dashed';

export interface ButtonProps extends Omit<BouncyProps, 'children'> {
  label: string;
  kind?: ButtonKind;
  icon?: ReactNode;
  loading?: boolean;
  big?: boolean;
}

export function Button({ label, kind = 'primary', icon, loading, big, style, disabled, ...rest }: ButtonProps) {
  const k = buttonKinds[kind];
  return (
    <Bouncy
      {...rest}
      disabled={disabled || loading}
      haptic={kind === 'primary' ? 'medium' : 'light'}
      accessibilityLabel={rest.accessibilityLabel ?? label}
      style={[s.button, big && s.buttonBig, k.box, style]}>
      {loading ? <ActivityIndicator color={k.text.color as string} /> : icon}
      <Text style={[s.buttonText, big && s.buttonTextBig, k.text]} numberOfLines={1}>
        {label}
      </Text>
    </Bouncy>
  );
}

const buttonKinds: Record<ButtonKind, { box: ViewStyle; text: TextStyle }> = {
  primary: {
    box: { backgroundColor: colors.railRed, borderBottomWidth: 5, borderBottomColor: colors.railRedDeep },
    text: { color: colors.inkInverse, fontFamily: fonts.display },
  },
  dark: { box: { backgroundColor: colors.ink }, text: { color: colors.inkInverse } },
  ghost: {
    box: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.line, borderBottomWidth: 4, borderBottomColor: colors.shadow },
    text: { color: colors.ink },
  },
  danger: {
    box: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.railRed },
    text: { color: colors.dangerText },
  },
  dashed: {
    box: { backgroundColor: 'transparent', borderWidth: 2, borderStyle: 'dashed', borderColor: '#CDBF9F' },
    text: { color: colors.inkSoft },
  },
};

/** Square icon button (≥48 dp). */
export function IconButton({ icon, label, style, ...rest }: Omit<BouncyProps, 'children'> & { icon: ReactNode; label: string }) {
  return (
    <Bouncy {...rest} accessibilityLabel={label} style={[s.iconButton, style]}>
      {icon}
    </Bouncy>
  );
}

/** Back arrow that points the right way in Hebrew too. */
export function BackIcon({ color = colors.ink }: { color?: string }) {
  return (
    <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}>
      <ChevronLeft size={24} color={color} strokeWidth={2.4} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export function Field({ label, hint, error, style, containerStyle, multiline, ...rest }: TextInputProps & { label?: string; hint?: string; error?: string | null; containerStyle?: StyleProp<ViewStyle> }) {
    return (
      <View style={[{ gap: 6 }, containerStyle]}>
        {label ? <T variant="label">{label}</T> : null}
        <TextInput
          placeholderTextColor="#8C8276"
          {...rest}
          multiline={multiline}
          style={[s.input, multiline && s.inputMulti, error ? { borderColor: colors.railRed } : null, style]}
        />
        {error ? (
          <T variant="small" style={{ color: colors.dangerText }}>
            {error}
          </T>
        ) : hint ? (
          <T variant="small">{hint}</T>
        ) : null}
      </View>
    );
}

export function Stepper({ value, onChange, min = 0, lessLabel, moreLabel }: { value: number; onChange: (v: number) => void; min?: number; lessLabel: string; moreLabel: string }) {
  return (
    <View style={s.stepper}>
      <Bouncy accessibilityLabel={lessLabel} style={s.stepBtn} onPress={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        <Text style={s.stepGlyph}>−</Text>
      </Bouncy>
      <T variant="number" style={{ minWidth: 40, textAlign: 'center', fontSize: 20 }} accessibilityLiveRegion="polite">
        {value}
      </T>
      <Bouncy accessibilityLabel={moreLabel} style={s.stepBtn} onPress={() => onChange(value + 1)}>
        <Text style={s.stepGlyph}>+</Text>
      </Bouncy>
    </View>
  );
}

export function Chip({ label, color, selected, onPress }: { label: string; color?: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Bouncy
      onPress={onPress}
      accessibilityState={{ selected: !!selected }}
      style={[s.chip, selected && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
      {color ? <View style={[s.chipDot, { backgroundColor: color }]} /> : null}
      <Text style={[s.chipText, selected && { color: colors.inkInverse, fontFamily: fonts.bodyMedium }]} numberOfLines={1}>
        {label}
      </Text>
    </Bouncy>
  );
}

/** On/off switch shaped like a slide switch on a board. */
export function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    x.set(withSpring(value ? 1 : 0, { damping: 12, stiffness: 260 }));
  }, [value, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: (I18nManager.isRTL ? -1 : 1) * x.value * 24 }] }));
  return (
    <Bouncy
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      squash={0.92}
      onPress={() => onChange(!value)}
      style={{ width: 60, height: 36, borderRadius: 18, padding: 4, backgroundColor: value ? colors.railRed : colors.segment, justifyContent: 'center' }}>
      <Animated.View style={[{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.card, borderBottomWidth: 2, borderBottomColor: colors.shadow }, knob]} />
    </Bouncy>
  );
}

/** Segmented control (project stage). */
export function Segmented<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <View style={s.segment} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Bouncy key={o.value} squash={0.96} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)} style={[s.segmentItem, on && s.segmentOn]}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[s.segmentText, on && { fontFamily: fonts.bodyMedium, color: colors.ink }]}>
              {o.label}
            </Text>
          </Bouncy>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export function Screen({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flex: 1 }, style]}>
      <BoardBackground />
      {children}
    </View>
  );
}

/** Scrolling form body that stays above the keyboard, with an optional sticky footer. */
export function FormBody({ children, footer }: { children?: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: footer ? space.xl : insets.bottom + space.xxl, gap: space.lg }}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? (
        <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: insets.bottom + space.md, borderTopWidth: 1.5, borderTopColor: colors.line, backgroundColor: colors.board, gap: space.sm }}>
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function Header({ title, subtitle, onBack, right, backLabel }: { title: string; subtitle?: string | null; onBack?: () => void; right?: ReactNode; backLabel?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: insets.top + space.md }]}>
      {onBack ? <IconButton icon={<BackIcon />} label={backLabel ?? 'Back'} onPress={onBack} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="title" numberOfLines={1} accessibilityRole="header">
          {title}
        </T>
        {subtitle ? (
          <T variant="small" numberOfLines={1}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: space.md, paddingVertical: 48, paddingHorizontal: space.xl }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Led color={colors.ledGreen} blink />
        <Led color={colors.ledAmber} blink delay={250} />
        <Led color={colors.ledRed} blink delay={500} />
      </View>
      <T variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {body ? (
        <T variant="body" style={{ textAlign: 'center', color: colors.inkMuted }}>
          {body}
        </T>
      ) : null}
      {action}
    </View>
  );
}

export function Notice({ tone = 'warn', children, style }: { tone?: 'warn' | 'danger'; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = tone === 'warn' ? { bg: colors.warnBg, line: colors.warnLine, ink: colors.warnInk } : { bg: colors.dangerBg, line: colors.dangerLine, ink: colors.dangerInk };
  return (
    <View style={[{ backgroundColor: t.bg, borderColor: t.line, borderWidth: 1.5, borderRadius: radius.md, padding: space.md, gap: space.sm }, style]}>
      {typeof children === 'string' ? <T variant="body" style={{ color: t.ink, fontSize: 14 }}>{children}</T> : children}
    </View>
  );
}

export const s = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 4.5,
    borderBottomColor: colors.shadow,
  },
  cardSunken: {
    backgroundColor: colors.cardSunken,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  button: {
    minHeight: HIT,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonBig: { minHeight: 58, borderRadius: 18 },
  buttonText: { fontFamily: fonts.bodyMedium, fontSize: 15 },
  buttonTextBig: { fontFamily: fonts.display, fontSize: 19 },
  iconButton: {
    width: HIT,
    height: HIT,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 4,
    borderBottomColor: colors.shadow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: HIT,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md - 2,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.cardSunken,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  inputMulti: { minHeight: 88, textAlignVertical: 'top' },
  stepper: {
    height: HIT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md - 2,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.cardSunken,
    paddingHorizontal: 3,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    borderBottomWidth: 3,
    borderBottomColor: colors.shadow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepGlyph: { fontFamily: fonts.bodyMedium, fontSize: 22, lineHeight: 26, color: colors.ink },
  chip: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipDot: { width: 10, height: 10, borderRadius: 5 },
  chipText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.lg, backgroundColor: colors.segment },
  segmentItem: { flex: 1, minHeight: 44, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.card, borderBottomWidth: 2, borderBottomColor: '#D8CAB0' },
  segmentText: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingBottom: space.md,
  },
});
