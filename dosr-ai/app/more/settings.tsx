// Settings ("Personalize") — rebuilt 1:1 from the web original CustomizeScreen
// (App.jsx:16357). Sections, in order: Units, Accent Color, Mascot, Home Layout.
//
// Faithful-conversion notes (approved substitutions for web CSS that has no
// 1:1 React Native equivalent):
//   - Gradients (selected unit button, accent swatches, "on" toggle track)
//     -> solid accent color.
//   - Glow (box-shadow on selected items) -> dropped; selection shown by the
//     white ring + scale on swatches, and by the filled track on toggles.
//   - The 38x22 sliding-pill toggle is rebuilt by hand (not a native Switch);
//     the knob slide is animated with Reanimated (spring).
//   - Back button uses the app's own back-button pattern from CompoundDetailView
//     (App.jsx:13093) — the web Settings screen had none (it was tab-routed).
//   - Fonts: Geist (regular/bold) for all text, Geist Mono for the unit
//     sublabels. Only Regular + Bold Geist files are bundled, so the web's
//     600/700/800 weights all use Geist-Bold.
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { ACCENTS, fonts, type AccentKey, type Palette } from '../../lib/theme';
import { useAppData } from '../../lib/AppDataContext';
import { haptic } from '../../lib/haptics';
import { Icon } from '../../components/Icon';
import Paywall from '../../components/Paywall';

// Hand-built 38x22 sliding-pill toggle — matches the web original's custom
// toggle (App.jsx:16445). The knob slide + track/knob colors animate via a
// Reanimated spring. `dim` mirrors the web's 0.6 opacity for required rows.
function PillToggle({
  on,
  onToggle,
  colors,
  dim,
}: {
  on: boolean;
  onToggle: () => void;
  colors: Palette;
  dim?: boolean;
}) {
  const progress = useSharedValue(on ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(on ? 1 : 0, { damping: 15, stiffness: 210, mass: 0.6 });
  }, [on, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.sub, colors.em]),
  }));
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 16 }],
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.mutedHi, '#000']),
  }));

  return (
    <Pressable onPress={onToggle}>
      <Animated.View
        style={[{ width: 38, height: 22, borderRadius: 11, opacity: dim ? 0.6 : 1 }, trackStyle]}
      >
        <Animated.View
          style={[
            { position: 'absolute', top: 2, left: 2, width: 18, height: 18, borderRadius: 9 },
            knobStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

// Small uppercase section title with the short accent rule to its left.
function SectionTitle({ text, colors }: { text: string; colors: Palette }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, marginBottom: 10 }}>
      <View style={{ width: 14, height: 1, backgroundColor: colors.em }} />
      <Text
        style={{
          fontSize: 10,
          fontFamily: fonts.bold,
          color: colors.mutedHi,
          fontWeight: '700',
          letterSpacing: 1.2,
          textTransform: 'uppercase',
        }}
      >
        {text}
      </Text>
    </View>
  );
}

const UNITS = [
  { id: 'imperial', l: 'Pounds', sub: 'lb · in · °F' },
  { id: 'metric', l: 'Kilograms', sub: 'kg · cm · °C' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, accentKey, setAccentKey } = useTheme();
  const {
    homeSections,
    setHomeSections,
    unitSystem,
    setUnitSystem,
    mascotChatter,
    setMascotChatter,
  } = useAppData();
  // Temporary dev-only QA entry point for the paywall (see __DEV__ row below).
  const [showPaywall, setShowPaywall] = useState(false);

  // Required sections can't be hidden — toggling one keeps it visible.
  const toggleVis = (id: string) =>
    setHomeSections(
      homeSections.map((s) => (s.id === id ? { ...s, visible: s.required || !s.visible } : s)),
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 40, gap: 13 }}>
        {/* Back button — app's standard back pattern (CompoundDetailView) */}
        <Pressable
          onPress={() => router.back()}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            alignSelf: 'flex-start',
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 10,
            paddingVertical: 7,
            paddingLeft: 8,
            paddingRight: 12,
          }}
        >
          <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
          <Text style={{ fontSize: 12, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
            Back
          </Text>
        </Pressable>

        {/* Header — centered per request (the web original is left-aligned) */}
        <View style={{ marginBottom: 2, alignItems: 'center' }}>
          <Text
            style={{
              fontSize: 11,
              fontFamily: fonts.bold,
              color: colors.mutedHi,
              fontWeight: '600',
              letterSpacing: 1.1,
              textTransform: 'uppercase',
            }}
          >
            Personalize
          </Text>
          <Text
            style={{
              fontSize: 28,
              fontFamily: fonts.bold,
              fontWeight: '800',
              color: colors.white,
              lineHeight: 31,
              marginTop: 3,
              letterSpacing: -0.8,
            }}
          >
            Settings
          </Text>
        </View>

        {/* Developer — temporary QA entry point, dev builds only (never ships). */}
        {__DEV__ && (
          <View>
            <SectionTitle text="Developer" colors={colors} />
            <Pressable
              onPress={() => {
                haptic('light');
                setShowPaywall(true);
              }}
              style={{
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 14,
                paddingVertical: 14,
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text
                style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}
              >
                🧪 Preview Paywall (dev only)
              </Text>
              <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
            </Pressable>
          </View>
        )}

        {/* Units */}
        <View>
          <SectionTitle text="Units" colors={colors} />
          <View
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 14,
              padding: 4,
              flexDirection: 'row',
              gap: 4,
            }}
          >
            {UNITS.map((u) => {
              const sel = unitSystem === u.id;
              return (
                <Pressable
                  key={u.id}
                  onPress={() => {
                    haptic('light');
                    setUnitSystem(u.id);
                  }}
                  style={{
                    flex: 1,
                    backgroundColor: sel ? colors.em : 'transparent',
                    borderRadius: 11,
                    paddingVertical: 11,
                    paddingHorizontal: 6,
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontFamily: fonts.bold,
                      fontWeight: '800',
                      letterSpacing: -0.2,
                      color: sel ? '#000' : colors.mutedHi,
                    }}
                  >
                    {u.l}
                  </Text>
                  <Text
                    style={{
                      fontSize: 10,
                      fontFamily: fonts.mono,
                      fontWeight: '600',
                      marginTop: 2,
                      opacity: 0.85,
                      letterSpacing: 0.2,
                      color: sel ? '#000' : colors.mutedHi,
                    }}
                  >
                    {u.sub}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text
            style={{
              fontSize: 10.5,
              fontFamily: fonts.regular,
              color: colors.mutedHi,
              marginTop: 7,
              lineHeight: 16,
            }}
          >
            Affects weight tracking and body composition displays. Compound dosing (mg, mcg, IU) is
            unaffected.
          </Text>
        </View>

        {/* Accent Color */}
        <View>
          <SectionTitle text="Accent Color" colors={colors} />
          <View
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 14,
              padding: 14,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'space-between' }}>
              {(Object.keys(ACCENTS) as AccentKey[]).map((k) => {
                const a = ACCENTS[k];
                const sel = accentKey === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setAccentKey(k)}
                    style={{ flex: 1, alignItems: 'center', gap: 6 }}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        backgroundColor: a.base,
                        borderWidth: 2,
                        borderColor: sel ? '#fff' : 'transparent',
                        transform: [{ scale: sel ? 1.05 : 1 }],
                      }}
                    />
                    <Text
                      style={{
                        fontSize: 9.5,
                        fontFamily: fonts.bold,
                        color: sel ? colors.white : colors.mutedHi,
                        fontWeight: '700',
                        letterSpacing: 0.2,
                      }}
                    >
                      {a.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Mascot */}
        <View>
          <SectionTitle text="Mascot" colors={colors} />
          <View
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 14,
              paddingVertical: 12,
              paddingHorizontal: 13,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 13,
                  fontFamily: fonts.bold,
                  fontWeight: '700',
                  color: colors.white,
                  letterSpacing: -0.1,
                }}
              >
                Tips & remarks
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  marginTop: 2,
                  lineHeight: 16,
                }}
              >
                When on, the corner mascot shows occasional tips (max one every 2 minutes). Milestone
                callouts always show.
              </Text>
            </View>
            <PillToggle
              on={mascotChatter}
              colors={colors}
              onToggle={() => {
                haptic('light');
                setMascotChatter(!mascotChatter);
              }}
            />
          </View>
          <Text
            style={{
              fontSize: 10.5,
              fontFamily: fonts.regular,
              color: colors.mutedHi,
              marginTop: 7,
              lineHeight: 16,
            }}
          >
            Tap the mascot any time to jump straight into the AI Coach.
          </Text>
        </View>

        {/* Home Layout */}
        <View>
          <SectionTitle text="Home Layout" colors={colors} />
          <Text
            style={{
              fontSize: 11,
              fontFamily: fonts.regular,
              color: colors.mutedHi,
              marginBottom: 10,
              lineHeight: 16,
            }}
          >
            Toggle which sections show up on Home. Required sections always stay visible.
          </Text>
          <View style={{ gap: 6 }}>
            {homeSections.map((s) => (
              <View
                key={s.id}
                style={{
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 11,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <View style={{ flex: 1, opacity: s.visible ? 1 : 0.45 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontFamily: fonts.bold,
                      fontWeight: '700',
                      color: colors.white,
                      letterSpacing: -0.1,
                    }}
                  >
                    {s.l}
                    {s.required && (
                      <Text
                        style={{
                          fontSize: 9,
                          fontFamily: fonts.bold,
                          color: colors.mutedHi,
                          fontWeight: '600',
                          letterSpacing: 0.5,
                          textTransform: 'uppercase',
                        }}
                      >
                        {'  required'}
                      </Text>
                    )}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      fontFamily: fonts.regular,
                      color: colors.mutedHi,
                      marginTop: 1,
                    }}
                  >
                    {s.sub}
                  </Text>
                </View>
                <PillToggle on={s.visible} dim={s.required} colors={colors} onToggle={() => toggleVis(s.id)} />
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      {__DEV__ && <Paywall visible={showPaywall} onClose={() => setShowPaywall(false)} />}
    </SafeAreaView>
  );
}
