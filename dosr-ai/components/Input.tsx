// DOSR-AI — the one text box. Every text input in the app goes through AppTextInput, so the
// keyboard, cursor, focus look and text-size cap are decided here once (input lab
// RLrwKnRjk1g8e9LqqLuCTW, Fernando 11-14: uppercase labels, focus fill, error nudge, all boxes).
//
//   AppTextInput  drop-in for react-native's TextInput. Dark keyboard on dark themes, accent
//                 cursor + selection, TEXT_SCALE_CAP, muted placeholder. A box with a border
//                 lights up in the accent while focused (border only: the fill stays dark,
//                 11-21 "sharp sunken" standard).
//   fieldStyle    the box look (was 15 drifting copies called IS). 'number' = Geist Mono.
//   fieldLabel    the uppercase label above a box (was 13 drifting copies called LS).
//   Input         label + box + unit + hint/error + counter + clear, for new forms.

import React, { createContext, forwardRef, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { RADIUS, SIZE, SPACE, fonts, readableAccent, TEXT_SCALE_CAP, TYPE, type Palette } from '../lib/theme';
import { Pressable } from './Pressable';
import { Icon } from './Icon';

export type AppTextInputProps = TextInputProps & {
  /** false = never draw the focus border/fill (for boxes whose border lives on a wrapper). */
  focusRing?: boolean;
  /** Draw the box in the error colour. */
  invalid?: boolean;
};

/** The box look. Spread it and add only what a screen really needs (width, textAlign). */
export function fieldStyle(colors: Palette, kind: 'text' | 'number' = 'text') {
  return {
    // 11-21 standard ("sharp sunken"): darker than the card it sits on, with a crisp edge.
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderHi,
    borderRadius: RADIUS.md,
    paddingVertical: SPACE.md,
    paddingHorizontal: SPACE.md,
    color: colors.ink,
    fontSize: SIZE.md,
    letterSpacing: kind === 'number' ? 0 : -0.1,
    fontFamily: kind === 'number' ? fonts.mono : fonts.medium,
    fontWeight: (kind === 'number' ? '400' : '500') as '400' | '500',
    ...(kind === 'number' ? { fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] } : null),
  };
}

/** The uppercase label above a box. */
export function fieldLabel(colors: Palette) {
  return { ...TYPE.kicker, color: colors.mutedHi, marginBottom: SPACE.sm };
}

/** Keyboard, cursor and focus colours for the current theme + accent. */
export function useFieldColors() {
  const { colors, accentKey, themeKey } = useTheme();
  return {
    colors,
    accent: readableAccent(accentKey),
    keyboardAppearance: (themeKey === 'light' ? 'light' : 'dark') as 'light' | 'dark',
  };
}

/** Lets a wrapper that draws the border (search bars, the nutrition kit's boxes) light up
 *  while the AppTextInput inside it is focused. */
const FocusCtx = createContext<((on: boolean) => void) | null>(null);

/** A View that takes the accent border (it stays dark: 11-21 "sharp sunken") while any AppTextInput inside is focused. */
export function FocusBox({ style, children, ...rest }: React.ComponentProps<typeof View>) {
  const { accent } = useFieldColors();
  const [focused, setFocused] = useState(false);
  return (
    <FocusCtx.Provider value={setFocused}>
      <View {...rest} style={[style, focused ? { borderColor: accent } : null]}>
        {children}
      </View>
    </FocusCtx.Provider>
  );
}

export const AppTextInput = forwardRef<TextInput, AppTextInputProps>(function AppTextInput(
  { focusRing = true, invalid, style, onFocus, onBlur, ...props },
  ref,
) {
  const { colors, accent, keyboardAppearance } = useFieldColors();
  const [focused, setFocused] = useState(false);
  const box = useContext(FocusCtx);
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const boxed = focusRing && !!flat.borderWidth;
  return (
    <TextInput
      ref={ref}
      keyboardAppearance={keyboardAppearance}
      selectionColor={accent}
      cursorColor={accent}
      placeholderTextColor={colors.muted}
      maxFontSizeMultiplier={TEXT_SCALE_CAP}
      {...props}
      onFocus={(e) => {
        setFocused(true);
        box?.(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        box?.(false);
        onBlur?.(e);
      }}
      style={[
        style,
        boxed && focused ? { borderColor: accent } : null,
        invalid ? { borderColor: colors.red } : null,
      ]}
    />
  );
});

export type InputProps = Omit<AppTextInputProps, 'style'> & {
  label?: string;
  /** Unit shown inside the box on the right (g, mg, kg, mL). */
  unit?: string;
  kind?: 'text' | 'number';
  hint?: string;
  /** Shown under the box in red; the box nudges and one error haptic plays when it appears. */
  error?: string;
  /** Show a clear (x) button while focused with text. Default true for text, false for numbers. */
  clearable?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

/** Label + box + unit + hint/error + counter. Use for new forms. */
export const Input = forwardRef<TextInput, InputProps>(function Input(
  { label, unit, kind = 'text', hint, error, clearable, containerStyle, inputStyle, maxLength, value, onChangeText, onFocus, onBlur, ...props },
  ref,
) {
  const { colors, accent } = useFieldColors();
  const [focused, setFocused] = useState(false);
  const nudge = useRef(new Animated.Value(0)).current;
  const base = fieldStyle(colors, kind);
  const len = value?.length ?? 0;
  const showCount = !!maxLength && len >= maxLength * 0.8;
  const canClear = (clearable ?? kind === 'text') && focused && len > 0 && props.editable !== false;

  useEffect(() => {
    if (!error) return;
    haptic('error');
    nudge.setValue(0);
    Animated.sequence([
      Animated.timing(nudge, { toValue: -4, duration: 60, useNativeDriver: true }),
      Animated.timing(nudge, { toValue: 4, duration: 80, useNativeDriver: true }),
      Animated.timing(nudge, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [error, nudge]);

  const ring = error ? colors.red : focused ? accent : colors.borderHi;
  return (
    <View style={containerStyle}>
      {label || showCount ? (
        <View style={s.labelRow}>
          {label ? (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[fieldLabel(colors), { marginBottom: 0, color: error ? colors.red : focused ? accent : colors.mutedHi }]}>
              {label}
            </Text>
          ) : <View />}
          {showCount ? (
            <Text style={[s.count, { color: len >= maxLength! * 0.95 ? colors.red : colors.muted }]}>
              {len}/{maxLength}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Animated.View
        style={[
          s.box,
          {
            backgroundColor: base.backgroundColor,
            borderColor: ring,
            opacity: props.editable === false ? 0.5 : 1,
            transform: [{ translateX: nudge }],
          },
        ]}
      >
        <AppTextInput
          ref={ref}
          focusRing={false}
          keyboardType={kind === 'number' ? 'decimal-pad' : undefined}
          autoCorrect={kind === 'number' ? false : undefined}
          maxLength={maxLength}
          value={value}
          onChangeText={(t) => onChangeText?.(kind === 'number' ? t.replace(',', '.') : t)}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            base,
            s.inner,
            kind === 'number' ? { textAlign: 'right' } : null,
            inputStyle,
          ]}
        />
        {unit ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.unit, { color: colors.mutedHi }]}>{unit}</Text> : null}
        {canClear ? (
          <Pressable
            onPress={() => onChangeText?.('')}
            hitSlop={10}
            accessibilityLabel={`Clear ${label ?? 'text'}`}
            style={[s.clear, { backgroundColor: colors.borderHi }]}
          >
            <Icon name="x" size={10} color={colors.text} />
          </Pressable>
        ) : null}
      </Animated.View>
      {error || hint ? (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.caption, { marginTop: SPACE.sm, color: error ? colors.red : colors.mutedHi }]}>
          {error ?? hint}
        </Text>
      ) : null}
    </View>
  );
});

const s = StyleSheet.create({
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: SPACE.sm },
  count: { fontFamily: fonts.mono, fontSize: 10.5 }, // own geometry: counter inside the field row
  box: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 48 },
  inner: { flex: 1, minWidth: 0, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, borderRadius: 0 },
  unit: { fontFamily: fonts.mono, fontSize: 12 }, // own geometry: unit inside the field box
  clear: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
