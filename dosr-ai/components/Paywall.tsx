// The paywall's shared pieces (C4 #34): the legal links, the plan skeleton and the plan option,
// used by components/FirstDosePaywall.tsx (the one paywall since 10-28) and Profile. The old
// full-screen sheet that lived here was never rendered and is gone.
import React from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { CARD_DEPTH } from '../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { Icon } from './Icon';
import { Bounce } from './Bounce';
import { useSelectPop } from './SelectPop';

// App Store Review Guideline 3.1.2 requires an auto-renewable subscription
// screen to carry functional links to the Terms of Use (EULA) and the Privacy
// Policy, alongside the title, billing period, and price per period.
export const TERMS_URL = 'https://fernandobgobgomez4.github.io/Dosr-ai-legal/terms-of-service';
export const PRIVACY_URL = 'https://fernandobgobgomez4.github.io/Dosr-ai-legal/privacy-policy';

// ── Plan skeleton ────────────────────────────────────────────────────────────
// Placeholder row shown while offerings load. Deliberately carries NO price
// text — an em-dash next to a live buy button is the 3.1.2 failure we're
// avoiding — just the neutral shape of a plan card.
export function PlanSkeleton({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1.5,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.lg,
        paddingHorizontal: SPACE.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        opacity: 0.55,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: RADIUS.pill,
          borderWidth: 2,
          borderColor: colors.muted,
        }}
      />
      <View style={{ flex: 1, gap: SPACE.sm }}>
        <View style={{ height: 12, width: '38%', borderRadius: RADIUS.sm, backgroundColor: colors.sub }} />
        <View style={{ height: 10, width: '58%', borderRadius: 5, backgroundColor: colors.sub }} />
      </View>
    </View>
  );
}

// ── Plan option card ─────────────────────────────────────────────────────────
// Bounce press dip on the card + a scale-pop on the radio when it becomes the
// selected plan — same micro-interaction language as chips everywhere else.
export function PlanOption({
  label,
  price,
  badge,
  selected,
  onPress,
  colors,
}: {
  label: string;
  price: string;
  badge?: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const pop = useSelectPop(selected);
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  return (
    <Bounce
      onPress={onPress}
      haptic={null}
      scaleTo={0.97}
      style={{
        backgroundColor: selected ? colors.cardHi : colors.card,
        borderWidth: 1.5,
        borderColor: selected ? colors.em : colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.lg,
        paddingHorizontal: SPACE.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
      }}
    >
      {/* Radio */}
      <Animated.View
        style={[
          {
            width: 22,
            height: 22,
            borderRadius: RADIUS.pill,
            borderWidth: 2,
            borderColor: selected ? colors.em : colors.muted,
            backgroundColor: selected ? colors.em : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          },
          pop,
        ]}
      >
        {selected && <Icon name="check" size={12} color={onAccent} strokeWidth={3} />}
      </Animated.View>

      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.md,
              fontFamily: fonts.extrabold,
              color: colors.white,
              letterSpacing: -0.2,
            }}
          >
            {label}
          </Text>
          {!!badge && (
            <View
              style={{
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.sm,
                // own geometry: the BEST VALUE / SAVE x% pill keeps its size
                paddingVertical: 2,
                paddingHorizontal: SPACE.sm,
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: 9.5, // own geometry: pill label
                  fontFamily: fonts.extrabold,
                  color: colors.em,
                  letterSpacing: 0.1,
                }}
              >
                {badge}
              </Text>
            </View>
          )}
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            // The price line: up the ladder (12 to 13), never down.
            fontSize: SIZE.sm,
            fontFamily: fonts.mono,
            color: colors.mutedHi,
            marginTop: SPACE.xs,
          }}
        >
          {price}
        </Text>
      </View>
    </Bounce>
  );
}
