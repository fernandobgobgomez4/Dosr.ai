// Kuma's own card (12-26, his yes): the fifth card, the same size and place as the four, and like them it
// never opens a sheet. He jumps onto his own stage, his name big behind him, with three questions about
// your day under it. Tap one or type your own; the answer comes in the same card. Suits are one small button.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Ellipse } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { AppTextInput } from '../Input';
import { PANDA_IMG } from '../Panda';
import { takeAnnouncedOutfit, useKumaCloset } from '../KumaCloset';
import { kumaCardOpened } from '../Mascot';
import { Btn, inkOn } from '../nutrition/kit';
import { track, type CoachReportReason } from '../../lib/analytics';
import { QuadCard } from './QuadCard';
import { handColors, Pip, type CardRect, type HandKey } from './TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useKumaChat, type KumaSendResult } from '../../lib/useKumaChat';
import { EDUCATIONAL_DISCLAIMER } from '../../lib/disclaimers';
import { useCelebrate } from '../Celebration';
import { CoachReportFields } from '../CoachReportSheet';
import { KumaChatOff, KumaConsent } from '../KumaConsent';
import { outfitArt } from '../../lib/kumaArt';
import { KUMA_COLOR, KUMA_STAGE, OUTFITS, UNLOCKS, type OutfitId } from '../../lib/kuma';
import { buildCoachReply, type CoachContext } from '../../lib/coachReply';
import { haptic } from '../../lib/haptics';
import { playSound } from '../../lib/sound';
import { MOTION } from '../../lib/motion';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

/** A question on his card: the words, and whose colour its dot takes. */
export type KumaAsk = { q: string; key: HandKey | null; /** His answer from your log; without one the phone answers. */ a?: string };
/** Where the card grows from: his spot beside the card he was holding. */
export function KumaSpot(_: { rect: CardRect }) {
  return null;
}

type View_ = 'ask' | 'answer' | 'suits' | 'report';

export function KumaCard({ rect, asks, ctx, onClose, onLeave }: { rect: CardRect; asks: KumaAsk[]; ctx: CoachContext; onClose: () => void; onLeave: () => void }) {
  const { colors, accentKey } = useTheme();
  const palette = handColors(accentKey);
  // A short phone: he gives up height so his three questions stay in sight.
  const short = useWindowDimensions().height < 740;
  // After "New in my vault", his card opens on that suit.
  const [fresh] = useState(() => takeAnnouncedOutfit());
  const [view, setView] = useState<View_>(fresh ? 'suits' : 'ask');
  useEffect(() => kumaCardOpened(), []);
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [cheer, setCheer] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const { closet, wear, proOpen } = useKumaCloset();
  const { presentPaywall, isPro, entitlementsKnown } = useRevenueCat();
  // What they type goes to the same chat as his page: same consent, daily limit and history. The three
  // questions above it answer from the phone, free and at once.
  const chat = useKumaChat();
  const celebrate = useCelebrate();
  const [live, setLive] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reason, setReason] = useState<CoachReportReason | null>(null);
  const [hide, setHide] = useState(true);
  const report = () => {
    if (!reporting || !reason) return;
    haptic('success');
    track('coach_report', { reply: reporting, reason });
    if (hide) chat.removeMessage(reporting);
    setReporting(null);
    setReason(null);
    if (hide) setLive(false);
    setView(hide ? 'ask' : 'answer');
    celebrate({ level: 'toast', icon: 'check', title: 'Report sent', body: hide ? 'Thanks. That reply is hidden.' : 'Thanks. It helps us fix Kuma.' });
  };
  const lastAsk = chat.messages.map((m) => m.role).lastIndexOf('user');
  const reply = live && !chat.thinking && lastAsk >= 0 ? chat.messages.slice(lastAsk + 1).find((m) => m.role === 'assistant') : undefined;
  const saidQ = live ? chat.messages[lastAsk]?.text ?? '' : asked;
  const said = live ? reply?.text ?? null : answer;
  // The words on their way out. The card only turns to the answer once THEY went out (not consent, not the limit).
  const [sending, setSending] = useState<string | null>(null);
  const go = (text: string, how: () => Promise<KumaSendResult>) => {
    if (!text || chat.thinking) return;
    setSending(text);
    void how().then((r) => {
      setSending(null);
      if (r === 'sent') setCheer((n) => n + 1);
    });
  };
  const type = () => go(draft.trim(), () => chat.send(draft));
  const lastText = chat.messages[lastAsk]?.text;
  useEffect(() => {
    if (!sending || !chat.thinking || lastText !== sending) return;
    if (timer.current) clearTimeout(timer.current);
    setLive(true);
    setDraft('');
    setView('answer');
  }, [sending, chat.thinking, lastText]);
  const [sel, setSel] = useState<OutfitId | null>(fresh ?? closet.wearing);

  const ask = (q: string) => {
    const text = q.trim();
    if (!text) return;
    haptic('light');
    setLive(false);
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
    if (chat.consentNeeded) return chat.dismissConsent();
    if (view === 'ask') return onClose();
    if (view === 'report') {
      setReporting(null);
      setReason(null);
      return setView('answer');
    }
    if (timer.current) clearTimeout(timer.current);
    setLive(false);
    setSel(closet.wearing);
    setView('ask');
  };
  const shown = view === 'suits' ? sel : closet.wearing;
  const outfit = OUTFITS.find((o) => o.id === sel) ?? null;
  const open = !!outfit && (closet.unlocked.includes(outfit.id) || (outfit.rule === 'pro' && proOpen));

  const cta = !outfit ? 'Pick a suit' : open ? (closet.wearing === outfit.id ? 'Take it off' : 'Wear it') : outfit.rule === 'pro' ? 'See Pro' : 'Locked';
  const ctaOn = !!outfit && (open || outfit.rule === 'pro');

  return (
    <QuadCard
      card="kuma"
      bare
      title="Kuma"
      onClose={back}
      onLeave={onLeave}
      above={<KumaSpot rect={rect} />}
      footer={view === 'report' ? <Btn label={reason ? 'Send report' : 'Pick a reason'} onPress={report} kind="primary" size="xl" disabled={!reason} /> : view === 'suits' || chat.consentNeeded ? undefined : chat.off ? <KumaChatOff onTurnOn={chat.turnOn} /> : !chat.ready ? <View style={{ minHeight: 52 }} /> : (
        <>
        {entitlementsKnown && !isPro && chat.used > 0 && (
          <Pressable disabled={!chat.capped} onPress={() => presentPaywall()} accessibilityRole={chat.capped ? 'button' : undefined} hitSlop={{ top: 12, bottom: 4 }} style={{ alignItems: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: chat.capped ? fonts.bold : fonts.medium, color: chat.capped ? KUMA_COLOR : colors.mutedHi }}>
              {Math.min(chat.used, chat.limit)} of {chat.limit} free today{chat.capped ? ' · See Pro' : ''}
            </Text>
          </Pressable>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, backgroundColor: colors.bg, borderRadius: RADIUS.lg, paddingLeft: SPACE.lg, paddingRight: SPACE.xs, minHeight: 52 }}>
          <AppTextInput
            focusRing={false}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={type}
            placeholder="Ask anything"
            placeholderTextColor={colors.mutedHi}
            returnKeyType="send"
            maxLength={2000}
            style={{ flex: 1, minWidth: 0, fontSize: SIZE.md, fontFamily: fonts.medium, color: colors.ink, paddingVertical: SPACE.md }}
          />
          <Pressable disabled={!draft.trim() || chat.thinking} onPress={type} accessibilityRole="button" accessibilityLabel="Send" style={{ width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: draft.trim() ? KUMA_COLOR : 'transparent' }}>
            <Icon name="send" size={16} color={draft.trim() ? inkOn(KUMA_COLOR) : colors.muted} strokeWidth={2.4} />
          </Pressable>
        </View>
        </>
      )}
    >
      <Stage
        art={outfitArt(shown, 'proud') ?? PANDA_IMG.proud}
        height={chat.consentNeeded || view === 'report' ? (short ? 88 : 150) : view === 'answer' ? (short ? 132 : 176) : undefined}
        cheer={cheer}
        thinking={view === 'answer' && said === null}
        onSuits={view === 'ask' && !chat.consentNeeded ? () => { haptic('tick'); setSel(closet.wearing); setView('suits'); } : undefined}
        onClose={back}
      />
      {chat.consentNeeded && <View style={{ paddingTop: SPACE.sm }}><KumaConsent onAgree={() => (chat.off ? void chat.acceptConsent() : go(draft.trim(), chat.acceptConsent))} onDismiss={chat.dismissConsent} /></View>}
      {!chat.consentNeeded && view === 'answer' && (
        <View style={{ gap: SPACE.sm, paddingTop: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: KUMA_COLOR }}>{saidQ}</Text>
          {said === null ? <Dots /> : (
            <Animated.View entering={FadeIn.duration(MOTION.duration.base)}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityLiveRegion="polite" style={{ fontSize: said.length > 140 ? SIZE.md : SIZE.lg, lineHeight: said.length > 140 ? 22 : 25, fontFamily: fonts.semibold, color: colors.ink }}>{said}</Text>
              {live && reply && (
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.sm, marginTop: SPACE.sm }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, lineHeight: 17, fontFamily: fonts.regular, color: colors.mutedHi }}>
                    {reply.local ? "Kuma couldn't be reached, so this came from your phone. " : reply.basis ? `${reply.basis.replace(/\.$/, '')}. ` : ''}{EDUCATIONAL_DISCLAIMER}
                  </Text>
                  <Pressable onPress={() => { haptic('light'); setReporting(reply.id); setView('report'); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Report this reply" style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="flag" size={13} color={colors.mutedHi} strokeWidth={2} />
                  </Pressable>
                </View>
              )}
            </Animated.View>
          )}
        </View>
      )}
      {!chat.consentNeeded && (view === 'ask' || (view === 'answer' && said !== null)) && (
        // After an answer the other questions stay in reach, at the bottom.
        <View style={{ marginTop: view === 'answer' ? 'auto' : 0 }}>
          {asks.filter((a) => view === 'ask' || a.q !== saidQ).map((a, i) => (
            <Animated.View key={a.q} entering={FadeInDown.delay((view === 'ask' ? 260 : 60) + i * 70).duration(MOTION.duration.base)}>
              <Pressable onPress={() => ask(a.q)} accessibilityRole="button" style={{ minHeight: short ? 46 : 54, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <View style={{ width: 20, alignItems: 'center' }}>{a.key ? <Pip k={a.key} size={16} filled color={palette[a.key]} /> : <Icon name="msg" size={16} color={KUMA_COLOR} strokeWidth={2.4} />}</View>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.ink }}>{a.q}</Text>
                <Icon name="chevR" size={15} color={colors.muted} />
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}
      {view === 'report' && (
        <>
          <View style={{ alignItems: 'center', gap: 2, paddingBottom: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityRole="header" style={{ fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: colors.ink }}>Report this reply</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>We get the reason, never your chat.</Text>
          </View>
          <CoachReportFields reason={reason} onReason={setReason} hide={hide} onHide={() => setHide((h) => !h)} />
        </>
      )}
      {!chat.consentNeeded && view === 'suits' && (
        <View style={{ gap: SPACE.md }}>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.4 }}>{outfit?.name ?? 'Just Kuma'}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {!outfit ? 'No suit on' : open ? (closet.wearing === outfit.id ? 'Wearing it' : 'Yours') : outfit.rule === 'pro' ? 'Comes with Pro' : `Earned by ${UNLOCKS[outfit.rule].how}`}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SPACE.lg, flexGrow: 0 }} contentContainerStyle={{ gap: SPACE.sm, paddingHorizontal: SPACE.lg }}>
            {OUTFITS.map((o) => {
              const has = closet.unlocked.includes(o.id) || (o.rule === 'pro' && proOpen);
              return (
                <Pressable key={o.id} onPress={() => { haptic('tick'); setSel(o.id); setCheer((n) => n + 1); }} accessibilityRole="button" accessibilityState={{ selected: sel === o.id }} accessibilityLabel={`${o.name}${has ? '' : ', locked'}`}
                  style={{ width: 66, height: 78, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'flex-end', backgroundColor: sel === o.id ? KUMA_STAGE.bg : colors.bg, borderWidth: 1.5, borderColor: sel === o.id ? KUMA_COLOR : 'transparent' }}>
                  <Image source={outfitArt(o.id, 'proud') ?? PANDA_IMG.proud} style={{ width: 62, height: 72, opacity: has ? 1 : 0.35 }} resizeMode="contain" />
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            disabled={!ctaOn}
            onPress={() => {
              if (!outfit) return;
              if (!open) return presentPaywall(undefined, { placement: 'kuma_vault' });
              haptic('success');
              wear(outfit.id);
              setCheer((n) => n + 1);
            }}
            accessibilityRole="button"
            style={{ minHeight: 50, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: ctaOn ? KUMA_COLOR : colors.bg }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: ctaOn ? inkOn(KUMA_COLOR) : colors.mutedHi }}>{cta}</Text>
          </Pressable>
        </View>
      )}
    </QuadCard>
  );
}

/** Kuma on his stage: his name huge behind him, his own floor shadow. He jumps in, lands with a squash, breathes,
 *  and hops when he answers, changes suit or gets poked. The stage takes whatever height the card has left. */
function Stage({ art, height, cheer, thinking, onSuits, onClose }: { art: number; /** Set = a small stage above the words; none = all the room the card has. */ height?: number; cheer: number; thinking: boolean; onSuits?: () => void; onClose: () => void }) {
  const calm = useCalmMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const size = Math.round(Math.min(box.h * 0.9, box.w * 0.86, 300));
  const y = useSharedValue(calm ? 0 : 260);
  const squash = useSharedValue(0);
  const sway = useSharedValue(0);
  const tilt = useSharedValue(0);
  const word = useSharedValue(calm ? 1 : 0);
  const [poke, setPoke] = useState(0);
  const jump = (from: number) => {
    y.value = withSequence(withTiming(from, { duration: 190, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) }));
    squash.value = withSequence(withTiming(-0.6, { duration: 150 }), withDelay(200, withTiming(1, { duration: 70 })), withSpring(0, MOTION.character.kumaJump));
  };
  useEffect(() => {
    if (calm) return;
    word.value = withDelay(90, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
    y.value = withDelay(150, withSequence(withTiming(-24, { duration: 300, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 170, easing: Easing.in(Easing.quad) })));
    squash.value = withDelay(610, withSequence(withTiming(1, { duration: 70 }), withSpring(0, MOTION.character.kumaJump)));
    sway.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => stopLoop(sway, 0);
    // The entrance, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if ((cheer || poke) && !calm) jump(-22);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cheer, poke]);
  useEffect(() => {
    if (thinking && !calm) tilt.value = withRepeat(withSequence(withTiming(-1, { duration: 420 }), withTiming(1, { duration: 420 })), -1, true);
    else stopLoop(tilt, 0);
  }, [thinking, calm, tilt]);
  const st = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { rotate: `${tilt.value * 4 + (sway.value - 0.5) * 1.4}deg` }, { scaleX: 1 + 0.07 * squash.value }, { scaleY: 1 - 0.09 * squash.value + 0.012 * sway.value }],
  }));
  const shadow = useAnimatedStyle(() => ({ opacity: y.value > 40 ? 0 : Math.max(0.3, 1 + y.value * 0.02), transform: [{ scaleX: 1 + Math.min(0, y.value) * 0.012 }] }));
  const name = useAnimatedStyle(() => ({ opacity: word.value, transform: [{ translateY: 26 * (1 - word.value) }] }));
  const sw = size * 0.62;
  return (
    <Animated.View
      layout={calm ? undefined : LinearTransition.duration(MOTION.duration.base)}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[{ marginHorizontal: -SPACE.xs, marginTop: SPACE.xs, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: KUMA_STAGE.bg, alignItems: 'center', justifyContent: 'flex-end' }, height ? { height } : { flex: 1, minHeight: 184 }]}
    >
      <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[{ position: 'absolute', left: 0, right: 0, top: box.h * (height ? 0.12 : 0.17), alignItems: 'center' }, name]}>
        <Text allowFontScaling={false} style={{ fontSize: box.w * 0.305, lineHeight: box.w * 0.34, letterSpacing: -box.w * 0.012, marginLeft: -box.w * 0.012, fontFamily: fonts.extrabold, color: KUMA_STAGE.word }}>KUMA</Text>
      </Animated.View>
      {size > 0 && (
        <>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', bottom: 3, width: sw, height: 20 }, shadow]}>
            <Svg width={sw} height={20}>
              {[[1, 0.3], [0.8, 0.35], [0.58, 0.45]].map(([k, o]) => <Ellipse key={k} cx={sw / 2} cy={10} rx={(sw / 2) * k} ry={9 * k} fill={KUMA_STAGE.shadow} opacity={o} />)}
            </Svg>
          </Animated.View>
          <Pressable feel="none" onPress={() => { haptic('light'); playSound('pop'); setPoke((n) => n + 1); }} accessibilityLabel="Kuma" style={{ marginBottom: SPACE.xs }}>
            <Animated.Image source={art} style={[{ width: size, height: size, transformOrigin: '50% 96%' }, st]} resizeMode="contain" />
          </Pressable>
        </>
      )}
      {onSuits && (
        <Pressable onPress={onSuits} accessibilityRole="button" style={{ position: 'absolute', left: SPACE.xs, top: SPACE.xs, minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: KUMA_STAGE.ink }}>Suits</Text>
        </Pressable>
      )}
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close card" style={{ position: 'absolute', right: SPACE.xs, top: SPACE.xs, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="x" size={18} color={KUMA_STAGE.ink} strokeWidth={2.6} />
      </Pressable>
    </Animated.View>
  );
}

function Dots() {
  const { colors } = useTheme();
  const ids = useMemo(() => [0, 1, 2], []);
  return <View accessibilityLabel="Kuma is thinking" style={{ flexDirection: 'row', gap: SPACE.sm, height: 25, alignItems: 'center' }}>{ids.map((i) => <Dot key={i} i={i} color={colors.mutedHi} />)}</View>;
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
