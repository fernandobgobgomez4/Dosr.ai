// App guides: one guide's reader (GuideDetail), opened from Learn as the route
// app/learn/guide/[id].tsx. The old filterable guide list was never rendered
// and is gone (C5 #35). Deliberately
// self-contained and PURELY presentational: it imports NOTHING from the social
// system (no useAppData, no feed/composer/DM/templates code) and nothing from
// the protocol/template system, so rendering it cannot run any gated code.
// Content lives in lib/learnGuides.ts.
import React from 'react';
import { MOTION } from '../lib/motion';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { RADIUS, SIZE, SPACE, fonts, TYPE, type Palette } from '../lib/theme';
import { EDUCATIONAL_DISCLAIMER } from '../lib/disclaimers';
import { type LearnCategory, type LearnGuide } from '../lib/learnGuides';
import { Icon, type IconName } from './Icon';

// Per-category accent + icon. Kept here rather than in the data file so
// lib/learnGuides.ts stays pure content.
function catMeta(cat: LearnCategory, colors: Palette): { icon: IconName; c: string } {
  switch (cat) {
    case 'Coach':
      return { icon: 'face', c: colors.violet };
    case 'Progress':
      return { icon: 'trend', c: colors.cyan };
    case 'Safety':
      return { icon: 'shield', c: colors.amber };
    default:
      return { icon: 'spark', c: colors.em };
  }
}

// The shared disclaimer, surfaced visibly on both the list and every guide.
function DisclaimerNote() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: SPACE.sm,
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.md,
      }}
    >
      <View style={{ marginTop: 1 }}>
        <Icon name="info" size={13} color={colors.mutedHi} strokeWidth={2} />
      </View>
      <Text style={{ ...TYPE.caption, flex: 1, color: colors.mutedHi }}>
        {EDUCATIONAL_DISCLAIMER}
      </Text>
    </View>
  );
}

// Renders a guide body: "•" lines become bullets, everything else a paragraph.
function GuideBody({ body, accent }: { body: string[]; accent: string }) {
  const { colors } = useTheme();
  const text = { ...TYPE.body, lineHeight: 21, color: colors.text };
  return (
    <View style={{ gap: SPACE.md }}>
      {body.map((line, i) => { // index key: static list (lesson text)
        if (!line.startsWith('•')) {
          return (
            <Text key={i} style={text}>
              {line}
            </Text>
          );
        }
        return (
          <View key={i} style={{ flexDirection: 'row', gap: SPACE.sm, paddingRight: 2 }}>
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 2.5,
                backgroundColor: accent,
                marginTop: SPACE.sm,
              }}
            />
            <Text style={{ ...text, flex: 1 }}>{line.replace(/^•\s*/, '')}</Text>
          </View>
        );
      })}
    </View>
  );
}

// ─── DETAIL ──────────────────────────────────────────────────────────────────
export function GuideDetail({ guide, onBack }: { guide: LearnGuide; onBack: () => void }) {
  const { colors } = useTheme();
  const meta = catMeta(guide.category, colors);
  return (
    // No fill: the route (app/learn/guide/[id].tsx) paints colors.bg + the Backdrop behind it.
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md, paddingBottom: 120 /* own geometry: scroll-end clearance */ }}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={onBack}
          hitSlop={6}
          style={{
            alignSelf: 'flex-start',
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingLeft: SPACE.md,
            paddingRight: SPACE.md,
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.xs,
          }}
        >
          <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
          <Text
            style={{
              fontSize: SIZE.sm,
              fontFamily: fonts.bold,
              color: colors.text,
              letterSpacing: -0.065,
            }}
          >
            Back
          </Text>
        </Pressable>

        <Animated.View
          entering={FadeIn.duration(MOTION.duration.nav)}
          style={{
            backgroundColor: colors.cardHi,
            borderWidth: 1,
            borderColor: `${meta.c}66`,
            borderRadius: RADIUS.lg,
            paddingTop: SPACE.lg,
            paddingHorizontal: SPACE.lg,
            paddingBottom: SPACE.lg,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.sm }}>
            <Icon name={meta.icon} size={11} color={meta.c} strokeWidth={2.2} />
            <Text style={{ ...TYPE.kicker, color: meta.c, marginTop: 1 }}>{guide.category}</Text>
          </View>
          <Text
            style={{
              fontSize: SIZE.xl,
              color: colors.white,
              fontFamily: fonts.extrabold,
              lineHeight: 27,
              letterSpacing: -0.5,
            }}
          >
            {guide.title}
          </Text>
          <Text
            style={{
              ...TYPE.body,
              color: colors.mutedHi,
              marginTop: SPACE.sm,
            }}
          >
            {guide.summary}
          </Text>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.duration(MOTION.duration.base).delay(60)}
          style={{
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: RADIUS.lg,
            padding: SPACE.lg,
          }}
        >
          <GuideBody body={guide.body} accent={meta.c} />
        </Animated.View>

        <DisclaimerNote />
      </ScrollView>
    </SafeAreaView>
  );
}
