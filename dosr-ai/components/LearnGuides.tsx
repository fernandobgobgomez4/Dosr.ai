// Learn tab — educational guides, filterable by category, tap to read.
//
// Fills the fifth nav slot (LEARN_TAB in lib/featureFlags.ts). Deliberately
// self-contained and PURELY presentational: it imports NOTHING from the social
// system (no useAppData, no feed/composer/DM/templates code) and nothing from
// the protocol/template system, so rendering it cannot run any gated code.
// Content lives in lib/learnGuides.ts.
import React, { useMemo, useState } from 'react';
import { MOTION } from '../lib/motion';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { haptic } from '../lib/haptics';
import { RADIUS, SIZE, SPACE, fonts, TYPE, type Palette } from '../lib/theme';
import { EDUCATIONAL_DISCLAIMER } from '../lib/disclaimers';
import {
  LEARN_CATEGORIES,
  LEARN_GUIDES,
  type LearnCategory,
  type LearnGuide,
} from '../lib/learnGuides';
import { Icon, type IconName } from './Icon';
import { useSelectPop } from './SelectPop';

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

// Category filter chip — mirrors the Library strip so the two screens read the
// same. Local by design; Library's copy is private to that screen.
function LearnChip({
  label,
  count,
  active,
  activeBg,
  onPress,
}: {
  label: string;
  count: number;
  active: boolean;
  activeBg: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(active);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: active ? activeBg : colors.card,
        borderWidth: 1,
        borderColor: active ? 'transparent' : colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: 9, // own geometry: chip height (with hitSlop) stays at 44
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={[popStyle, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
        <Text
          style={{
            fontSize: SIZE.xs,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: -0.11,
            color: active ? '#000' : colors.text,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontSize: 9.5, // own geometry: count inside a filter chip
            fontWeight: '700',
            fontFamily: fonts.bold,
            opacity: 0.7,
            color: active ? '#000' : colors.text,
          }}
        >
          {count}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ─── DETAIL ──────────────────────────────────────────────────────────────────
export function GuideDetail({ guide, onBack }: { guide: LearnGuide; onBack: () => void }) {
  const { colors } = useTheme();
  const meta = catMeta(guide.category, colors);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md, paddingBottom: 120 }}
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
            paddingLeft: 10,
            paddingRight: 14,
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
          <Text
            style={{
              fontSize: SIZE.sm,
              fontWeight: '700',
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
              fontWeight: '800',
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

// ─── LIST ────────────────────────────────────────────────────────────────────
export function LearnGuides() {
  const { colors } = useTheme();
  const [cat, setCat] = useState<LearnCategory | 'all'>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const open = useMemo(() => LEARN_GUIDES.find((g) => g.id === openId) ?? null, [openId]);
  const list = useMemo(
    () => (cat === 'all' ? LEARN_GUIDES : LEARN_GUIDES.filter((g) => g.category === cat)),
    [cat],
  );
  const catCount = (id: LearnCategory | 'all') =>
    id === 'all' ? LEARN_GUIDES.length : LEARN_GUIDES.filter((g) => g.category === id).length;

  if (open) return <GuideDetail guide={open} onBack={() => setOpenId(null)} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 120, gap: SPACE.md }}
        showsVerticalScrollIndicator={false}
      >
        {/* Title */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base)}>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontWeight: '600',
              fontFamily: fonts.semibold,
              letterSpacing: 1.1,
              textTransform: 'uppercase',
            }}
          >
            Educational
          </Text>
          <Text
            style={{
              fontSize: SIZE.xxl,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.extrabold,
              lineHeight: 30.8,
              marginTop: 3,
              letterSpacing: -0.84,
            }}
          >
            Learn
          </Text>
        </Animated.View>

        {/* Disclaimer — visible before any guide is opened */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(55)}>
          <DisclaimerNote />
        </Animated.View>

        {/* Category filter strip */}
        <Animated.View
          entering={FadeInDown.duration(MOTION.duration.base).delay(110)}
          style={{ marginHorizontal: -SPACE.lg }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 5, paddingHorizontal: SPACE.lg }}
          >
            <LearnChip
              label="All"
              count={catCount('all')}
              active={cat === 'all'}
              activeBg={colors.em}
              onPress={() => {
                haptic('light');
                setCat('all');
              }}
            />
            {LEARN_CATEGORIES.map((c) => (
              <LearnChip
                key={c}
                label={c}
                count={catCount(c)}
                active={cat === c}
                activeBg={catMeta(c, colors).c}
                onPress={() => {
                  haptic('light');
                  setCat(c);
                }}
              />
            ))}
          </ScrollView>
        </Animated.View>

        {/* Guide cards */}
        {list.map((g, i) => {
          const meta = catMeta(g.category, colors);
          return (
            <Animated.View key={g.id} entering={FadeInDown.duration(MOTION.duration.base).delay(165 + i * 40)}>
              <Pressable
                onPress={() => {
                  haptic('light');
                  setOpenId(g.id);
                }}
                style={{
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.md,
                  overflow: 'hidden',
                }}
              >
                {/* Category color bar */}
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 12,
                    bottom: 12,
                    width: 3,
                    backgroundColor: meta.c,
                    borderTopRightRadius: 2,
                    borderBottomRightRadius: 2,
                    opacity: 0.85,
                  }}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingLeft: 7 }}>
                  <View style={{ flex: 1 }}>
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: SPACE.xs }}
                    >
                      <Icon name={meta.icon} size={10} color={meta.c} strokeWidth={2.2} />
                      <Text style={{ ...TYPE.kicker, fontSize: 9.5 /* own geometry: category tag */, color: meta.c, marginTop: 1 }}>
                        {g.category}
                      </Text>
                    </View>
                    <Text
                      style={{
                        ...TYPE.rowTitle,
                        color: colors.white,
                        lineHeight: 19,
                      }}
                    >
                      {g.title}
                    </Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi, marginTop: 3 }}>
                      {g.summary}
                    </Text>
                  </View>
                  <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
