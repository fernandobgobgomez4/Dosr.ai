// DOSR-AI guides (D9): behind the link beside "Your hand" on Learn. The app's own run-through, then
// the older app guides (lib/learnGuides.ts) with their Safety pages, which lived on the shelf's
// DOSR-AI row before the decks. Pushed over the tabs like a path, so back returns to Learn.
import React, { useRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../components/Icon';
import { Pressable } from '../../components/Pressable';
import { Backdrop } from '../../components/Backdrop';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { INTRO_LESSON } from '../../lib/learn/content';
import { useLearnProgress } from '../../lib/learn/progress';
import { LEARN_GUIDES, type LearnGuide } from '../../lib/learnGuides';

// A guide's emblem: its category's icon (as on the old shelf's covers).
const GUIDE_ICON: Record<LearnGuide['category'], IconName> = { 'Getting Started': 'flame', Kuma: 'msg', Progress: 'trend', Safety: 'shield' };

export default function GuidesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { progress } = useLearnProgress();
  const lastPush = useRef(0);
  const go = (href: Href) => {
    if (Date.now() - lastPush.current < 800) return;
    lastPush.current = Date.now();
    haptic('light');
    router.push(href);
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace('/social'));
  const introRead = !!progress.read[INTRO_LESSON.id];
  const rows: { key: string; icon: IconName; title: string; sub: string; done?: boolean; href: Href }[] = [
    { key: INTRO_LESSON.id, icon: 'book', title: INTRO_LESSON.title, sub: `${INTRO_LESSON.minutes} min`, done: introRead, href: { pathname: '/learn/[id]', params: { id: INTRO_LESSON.id } } },
    ...LEARN_GUIDES.map((g) => ({ key: g.id, icon: GUIDE_ICON[g.category], title: g.title, sub: g.category, href: { pathname: '/learn/guide/[id]', params: { id: g.id } } as Href })),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={{ padding: SPACE.lg, paddingBottom: SPACE.xl * 2, gap: SPACE.lg }}>
          <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back to Learn" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, alignSelf: 'flex-start', minHeight: 36 }}>
            <Icon name="chevL" size={15} color={colors.em} strokeWidth={2.4} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.text }}>Learn</Text>
          </Pressable>
          <View style={{ gap: SPACE.xs }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>DOSR-AI</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.xl, letterSpacing: -0.5, color: colors.ink }}>Guides</Text>
          </View>
          <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md }}>
            {rows.map((r, k) => (
              <Pressable
                key={r.key}
                feel="dim"
                onPress={() => go(r.href)}
                accessibilityRole="button"
                accessibilityLabel={`${r.title}, ${r.sub}${r.done ? ', read' : ''}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 56, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderTopWidth: k === 0 ? 0 : 1, borderColor: colors.border }}
              >
                <View style={{ width: 32, height: 32, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: `${colors.em}59`, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={r.icon} size={15} color={colors.em} strokeWidth={2} />
                </View>
                <View style={{ flex: 1, gap: 2 /* own geometry: title over its tag */ }}>
                  <Text style={{ ...TYPE.rowTitle, color: colors.ink }}>{r.title}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>{r.sub.toUpperCase()}</Text>
                </View>
                {r.done ? <Icon name="check" size={14} color={colors.em} strokeWidth={2.6} /> : <Icon name="chevR" size={14} color={colors.muted} strokeWidth={2.2} />}
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
