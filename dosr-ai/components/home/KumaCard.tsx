// Kuma's own card (12-26, his yes): the fifth card, the same size and place as the four, and like them it
// never opens a sheet. He jumps in, big, with three questions about your own day under him. Tap one or
// type your own; the answer comes in the same card. His suits are one small button in the corner.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { AppTextInput } from '../Input';
import { PANDA_IMG } from '../Panda';
import { useKumaCloset } from '../KumaCloset';
import { inkOn } from '../nutrition/kit';
import { QuadCard } from './QuadCard';
import { handColors, type CardRect, type HandKey } from './TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { outfitArt } from '../../lib/kumaArt';
import { KUMA_COLOR, OUTFITS, UNLOCKS, type OutfitId } from '../../lib/kuma';
import { buildCoachReply, type CoachContext } from '../../lib/coachReply';
import { haptic } from '../../lib/haptics';
import { playSound } from '../../lib/sound';
import { MOTION } from '../../lib/motion';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

/** A question on his card: the words, and whose colour its dot takes. */
export type KumaAsk = { q: string; key: HandKey | null; /** His answer from your log; without one the coach answers. */ a?: string };
/** Where the card grows from: his spot beside the card he was holding. */
export function KumaSpot(_: { rect: CardRect }) {
  return null;
}

type View_ = 'ask' | 'answer' | 'suits';

export function KumaCard({ rect, asks, ctx, onClose, onLeave }: { rect: CardRect; asks: KumaAsk[]; ctx: CoachContext; onClose: () => void; onLeave: () => void }) {
  const { colors, accentKey } = useTheme();
  const palette = handColors(accentKey);
  // A short phone: he gives up height so his three questions stay in sight.
  const short = useWindowDimensions().height < 740;
  const [view, setView] = useState<View_>('ask');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [cheer, setCheer] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const { closet, wear, proOpen } = useKumaCloset();
  const { presentPaywall } = useRevenueCat();
  const [sel, setSel] = useState<OutfitId | null>(closet.wearing);

  const ask = (q: string) => {
    const text = q.trim();
    if (!text) return;
    haptic('light');
    setDraft('');
    setAsked(text);
    setAnswer(null);
    setView('answer');
    timer.current = setTimeout(() => {
      setAnswer(asks.find((x) => x.q === text)?.a ?? buildCoachReply(text, ctx));
      setCheer((n) => n + 1);
    }, 900);
  };
  // X and Android's back step out of an inner view first (stay in the card).
  const back = () => {
    if (view === 'ask') return onClose();
    if (timer.current) clearTimeout(timer.current);
    setSel(closet.wearing);
    setView('ask');
  };
  const shown = view === 'suits' ? sel : closet.wearing;
  const outfit = OUTFITS.find((o) => o.id === sel) ?? null;
  const open = !!outfit && (closet.unlocked.includes(outfit.id) || (outfit.rule === 'pro' && proOpen));

  return (
    <QuadCard
      card="kuma"
      title={view === 'suits' ? 'Suits' : 'Kuma'}
      onClose={back}
      onLeave={onLeave}
      above={<KumaSpot rect={rect} />}
      right={view === 'ask' ? (
        <Pressable onPress={() => { haptic('tick'); setSel(closet.wearing); setView('suits'); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.mutedHi }}>Suits</Text>
        </Pressable>
      ) : undefined}
      footer={view === 'suits' ? undefined : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: colors.bg, borderRadius: RADIUS.lg, paddingLeft: SPACE.lg, paddingRight: SPACE.xs, minHeight: 52 }}>
          <AppTextInput
            focusRing={false}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => ask(draft)}
            placeholder="Ask anything"
            placeholderTextColor={colors.mutedHi}
            returnKeyType="send"
            style={{ flex: 1, minWidth: 0, fontSize: SIZE.md, fontFamily: fonts.medium, color: colors.ink, paddingVertical: SPACE.md }}
          />
          <Pressable disabled={!draft.trim()} onPress={() => ask(draft)} accessibilityRole="button" accessibilityLabel="Send" style={{ width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: draft.trim() ? KUMA_COLOR : 'transparent' }}>
            <Icon name="chevR" size={18} color={draft.trim() ? inkOn(KUMA_COLOR) : colors.muted} strokeWidth={2.8} />
          </Pressable>
        </View>
      )}
    >
      <Hero art={outfitArt(shown, 'proud') ?? PANDA_IMG.proud} size={view === 'answer' ? (short ? 128 : 168) : short ? 176 : 252} cheer={cheer} thinking={view === 'answer' && answer === null} />
      {view === 'answer' && (
        <View style={{ gap: SPACE.lg }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: KUMA_COLOR }}>{asked}</Text>
          {answer === null ? <Dots /> : (
            <Animated.View entering={FadeIn.duration(MOTION.duration.base)}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityLiveRegion="polite" style={{ fontSize: SIZE.lg, lineHeight: 25, fontFamily: fonts.semibold, color: colors.ink }}>{answer}</Text>
            </Animated.View>
          )}
        </View>
      )}
      {(view === 'ask' || (view === 'answer' && answer !== null)) && (
        // After an answer the other questions stay in reach, below it.
        <View style={{ marginTop: 'auto' }}>
          {asks.filter((a) => view === 'ask' || a.q !== asked).map((a, i) => (
            <Animated.View key={a.q} entering={FadeInDown.delay(240 + i * 70).duration(MOTION.duration.base)}>
              <Pressable onPress={() => ask(a.q)} accessibilityRole="button" style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderTopWidth: 1, borderTopColor: colors.border }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: a.key ? palette[a.key] : KUMA_COLOR }} />
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.ink }}>{a.q}</Text>
                <Icon name="chevR" size={15} color={colors.muted} />
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}
      {view === 'suits' && (
        <View style={{ marginTop: 'auto', gap: SPACE.md }}>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.4 }}>{outfit?.name ?? 'Just Kuma'}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {!outfit ? 'No suit on' : open ? (closet.wearing === outfit.id ? 'Wearing it' : 'Yours') : outfit.rule === 'pro' ? 'Comes with Pro' : `Earned by ${UNLOCKS[outfit.rule].how}`}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SPACE.lg }} contentContainerStyle={{ gap: SPACE.sm, paddingHorizontal: SPACE.lg }}>
            {OUTFITS.map((o) => {
              const has = closet.unlocked.includes(o.id) || (o.rule === 'pro' && proOpen);
              return (
                <Pressable key={o.id} onPress={() => { haptic('tick'); setSel(o.id); setCheer((n) => n + 1); }} accessibilityRole="button" accessibilityState={{ selected: sel === o.id }} accessibilityLabel={`${o.name}${has ? '' : ', locked'}`}
                  style={{ width: 66, height: 78, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'flex-end', backgroundColor: colors.bg, borderWidth: 1.5, borderColor: sel === o.id ? KUMA_COLOR : 'transparent' }}>
                  <Image source={outfitArt(o.id, 'proud') ?? PANDA_IMG.proud} style={{ width: 62, height: 72, opacity: has ? 1 : 0.35 }} resizeMode="contain" />
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            disabled={!outfit || (!open && outfit.rule !== 'pro')}
            onPress={() => {
              if (!outfit) return;
              if (!open) return presentPaywall(undefined, { placement: 'kuma_vault' });
              haptic('success');
              wear(outfit.id);
              setCheer((n) => n + 1);
            }}
            accessibilityRole="button"
            style={{ minHeight: 50, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: outfit && (open || outfit.rule === 'pro') ? KUMA_COLOR : colors.bg }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: outfit && (open || outfit.rule === 'pro') ? inkOn(KUMA_COLOR) : colors.mutedHi }}>
              {!outfit ? 'Pick a suit' : open ? (closet.wearing === outfit.id ? 'Take it off' : 'Wear it') : outfit.rule === 'pro' ? 'See Pro' : 'Locked'}
            </Text>
          </Pressable>
        </View>
      )}
    </QuadCard>
  );
}

/** Kuma, whole: jumps in, lands with a squash, breathes, hops when he answers or when you poke him. */
function Hero({ art, size, cheer, thinking }: { art: number; size: number; cheer: number; thinking: boolean }) {
  const calm = useCalmMotion();
  const y = useSharedValue(calm ? 0 : 150);
  const squash = useSharedValue(0);
  const sway = useSharedValue(0);
  const tilt = useSharedValue(0);
  const s = useSharedValue(size);
  const [poke, setPoke] = useState(0);
  const jump = (from: number) => {
    y.value = withSequence(withTiming(from, { duration: 190, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) }));
    squash.value = withSequence(withTiming(-0.6, { duration: 150 }), withDelay(200, withTiming(1, { duration: 70 })), withSpring(0, MOTION.character.kumaJump));
  };
  useEffect(() => {
    if (calm) return;
    y.value = withDelay(120, withSequence(withTiming(-26, { duration: 260, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) })));
    squash.value = withDelay(540, withSequence(withTiming(1, { duration: 70 }), withSpring(0, MOTION.character.kumaJump)));
    sway.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => stopLoop(sway, 0);
    // The entrance, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if ((cheer || poke) && !calm) jump(-24);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cheer, poke]);
  useEffect(() => {
    s.value = calm ? size : withSpring(size, MOTION.character.kumaLean);
  }, [size, calm, s]);
  useEffect(() => {
    if (thinking && !calm) tilt.value = withRepeat(withSequence(withTiming(-1, { duration: 420 }), withTiming(1, { duration: 420 })), -1, true);
    else stopLoop(tilt, 0);
  }, [thinking, calm, tilt]);
  const box = useAnimatedStyle(() => ({ height: s.value }));
  const st = useAnimatedStyle(() => ({
    width: s.value * 1.05,
    height: s.value * 1.05,
    transform: [{ translateY: y.value }, { rotate: `${tilt.value * 4 + (sway.value - 0.5) * 1.4}deg` }, { scaleX: 1 + 0.07 * squash.value }, { scaleY: 1 - 0.09 * squash.value + 0.012 * sway.value }],
  }));
  const shadow = useAnimatedStyle(() => ({ opacity: 0.5 + y.value * 0.008, transform: [{ scaleX: 1 + Math.min(0, y.value) * 0.01 }] }));
  return (
    <Animated.View style={[{ alignItems: 'center', justifyContent: 'flex-end' }, box]}>
      <Animated.View style={[{ position: 'absolute', bottom: 0, width: size * 0.5, height: 12, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.45)' }, shadow]} />
      <Pressable feel="none" onPress={() => { haptic('light'); playSound('pop'); setPoke((n) => n + 1); }} accessibilityLabel="Kuma">
        <Animated.Image source={art} style={[{ transformOrigin: '50% 96%' }, st]} resizeMode="contain" />
      </Pressable>
    </Animated.View>
  );
}

function Dots() {
  const { colors } = useTheme();
  const ids = useMemo(() => [0, 1, 2], []);
  return <View accessibilityLabel="Kuma is thinking" style={{ flexDirection: 'row', gap: 6, height: 25, alignItems: 'center' }}>{ids.map((i) => <Dot key={i} i={i} color={colors.mutedHi} />)}</View>;
}
function Dot({ i, color }: { i: number; color: string }) {
  const v = useSharedValue(0.3);
  useEffect(() => {
    v.value = withDelay(i * 140, withRepeat(withTiming(1, { duration: 420 }), -1, true));
    return () => stopLoop(v, 0.3);
  }, [i, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }, st]} />;
}
