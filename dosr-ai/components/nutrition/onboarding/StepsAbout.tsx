// Onboarding, the "about you" screens: Start (Ob0), Voice (ObVoice), 1 · Goal
// (Ob1) and 2 · Body (Ob2).
import React, { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../Pressable';
import { DatePickerField } from '../../DatePickerField';
import { A, BOLD, Btn, Chip, Chips, CornerBtn, IconBtn, MONO, NoteBox, OptionCard, Seg, useKit } from '../kit';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../../lib/theme';
import { STICKERS } from '../plate';
import { haptic } from '../../../lib/haptics';
import { NO_CUT_LINE } from '../../../lib/demographics';
import { MACROS } from '../../../lib/nutritionPlan';
import { Frame, Q, type StepProps } from './Frame';
import { isCutGoal, lowWeight, voiceReady, type Answers, type DayType, type Goal, type Steps } from './state';
import { parseNum } from '../../../lib/numericField';

import { AppTextInput } from '../../Input';
import { useDictation } from '../../../lib/voice';
import { VoiceStatus } from '../VoiceButton';
// Macro colours read where they render (E9), so they follow the look.
const PROTEIN = () => MACROS[0].color;
const CARBS = () => MACROS[1].color;
const FAT = () => MACROS[2].color;

// ── Start (Ob0) ──────────────────────────────────────────────────────────────
/** `why`: one line on top saying why they landed here (T4: opened from Fill without targets). */
export function Start({ onTalk, onQuestions, onClose, why }: { onTalk: () => void; onQuestions: () => void; onClose: () => void; why?: string }) {
  const k = useKit();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: k.bg }} edges={['top', 'bottom']}>
      <View style={{ flex: 1, paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingTop: SPACE.md, paddingBottom: SPACE.lg, gap: SPACE.lg }}>
        <IconBtn name="x" label="Not now" onPress={onClose} iconSize={14} style={{ alignSelf: 'flex-end' }} />
        <View style={{ flex: 1, justifyContent: 'center', gap: 28 /* own geometry: above the scale */ }}>
          <View style={{ alignItems: 'center' }}>
            <Svg viewBox="0 0 220 170" width={220} height={170}>
              <Ellipse cx={110} cy={112} rx={92} ry={52} fill="#000" opacity={0.5} />
              <Ellipse cx={110} cy={100} rx={90} ry={56} fill="#24242c" />
              <Ellipse cx={110} cy={102} rx={72} ry={44} fill="#0d0d11" />
              <G transform="translate(110 102) scale(1 0.66) translate(-50 -50)">
                <Path d="M50 50 L50 0 A50 50 0 0 1 97 65 Z" fill={PROTEIN()} opacity={0.25} />
                <Path d="M50 50 L97 65 A50 50 0 0 1 3 60 Z" fill={CARBS()} opacity={0.25} />
                <Path d="M50 50 L3 60 A50 50 0 0 1 50 0 Z" fill={FAT()} opacity={0.25} />
                <Path d="M50 0 A50 50 0 0 1 97 65" fill="none" stroke={PROTEIN()} strokeWidth={3} />
                <Path d="M97 65 A50 50 0 0 1 3 60" fill="none" stroke={CARBS()} strokeWidth={3} />
                <Path d="M3 60 A50 50 0 0 1 50 0" fill="none" stroke={FAT()} strokeWidth={3} />
              </G>
              <G transform="translate(138 86) rotate(-20) scale(0.8)">
                <STICKERS.drumstick />
              </G>
              <G transform="translate(78 110) scale(0.85)">
                <STICKERS.rice />
              </G>
            </Svg>
          </View>
          <View style={{ gap: SPACE.sm }}>
            {why ? <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.accent, textAlign: 'center' }}>{why}</Text> : null}
            <Text style={{ fontSize: SIZE.xxl, ...BOLD, color: k.white, letterSpacing: -1, lineHeight: 34, textAlign: 'center' }}>Let&apos;s build your plan</Text>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: A.muted, lineHeight: 20, textAlign: 'center' }}>A few minutes now. Calories, macros, meals, water. All sized to you, not a template.</Text>
          </View>
        </View>
        <View style={{ gap: SPACE.md }}>
          {voiceReady() && (
            <Pressable
              onPress={() => {
                haptic('light');
                onTalk();
              }}
              accessibilityRole="button"
              feel="dim"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg, padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.accent, borderBottomWidth: 5 }}
            >
              <View style={{ width: 48, height: 48, borderRadius: RADIUS.lg, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
                <MicIcon color={k.onAccent} size={22} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Just talk it through</Text>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Say it in your own words. It stays with your plan.</Text>
              </View>
            </Pressable>
          )}
          <Btn label="Answer a few questions" onPress={onQuestions} size="xl" style={{ height: 52 }} />
        </View>
      </View>
    </SafeAreaView>
  );
}

// ── Voice (ObVoice) ──────────────────────────────────────────────────────────
// Talk it through (11-17): the red button dictates into the notes (lib/voice.ts), live, after
// anything already there; tap again to stop. "Type" turns the transcript into a text box to fix it.
export function Voice({ a, set, next, back }: StepProps) {
  const k = useKit();
  const [typing, setTyping] = useState(!!a.notes);
  const voice = useDictation((t) => set((x) => ({ ...x, notes: t.slice(0, 1000) })));
  const picked = [
    a.weightNow && a.weightGoal ? `${a.weightNow} → ${a.weightGoal} ${a.units === 'metric' ? 'kg' : 'lb'}` : null,
    a.targetDate ? `by ${new Date(a.targetDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : null,
    a.week.some((d) => d.length) ? `trains ${a.week.filter((d) => d.length).length}×/wk` : null,
  ].filter(Boolean) as string[];
  const open = ['water?', 'wake / bed?', 'job?'];
  const topics: [string, string][] = [
    [k.accent, 'your goal + a date'],
    [A.gray, 'how + when you train'],
    [CARBS(), 'meals you really eat'],
    [PROTEIN(), "what's in your kitchen"],
    [A.water, 'water habits'],
    [A.white, 'anything weird about your week'],
  ];
  return (
    <Frame step={1} title="Tell us about you" sub="Say it or type it. What you tell us stays with your plan and goes along with every fill-in and week plan." onBack={back} cta="On to the questions" onNext={next} below="The questions come next, pre-filled from what the app knows. Nothing is final until you say so.">
      <View style={{ gap: SPACE.lg }}>
        <View style={{ gap: SPACE.sm, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, flexShrink: 1 }}>Things worth mentioning</Text>
            <Pressable onPress={() => set((x) => ({ ...x, notes: x.notes || EXAMPLE }))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, height: 32, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
              <Svg width={12} height={12} viewBox="0 0 24 24" fill={k.white}>
                <Path d="M7 4l12 8-12 8z" />
              </Svg>
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: k.white }}>Hear an example</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
            {topics.map(([c, l]) => (
              <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, height: 32, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.card }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>{l}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ minHeight: 150, padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: typing ? k.accent : k.line, gap: SPACE.md }}>
          {typing ? (
            <AppTextInput
              maxLength={1000}
              value={a.notes}
              onChangeText={(v) => set((x) => ({ ...x, notes: v }))}
              multiline
              autoFocus
              placeholder={EXAMPLE}
              placeholderTextColor={A.dim}
              style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 21, minHeight: 110, textAlignVertical: 'top', padding: 0 }}
            />
          ) : (
            <>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: A.gray, lineHeight: 21 }}>&ldquo;{a.notes || EXAMPLE}&rdquo;</Text>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[1, 0.6, 0.3].map((o) => (
                  <View key={o} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: k.accent, opacity: o }} />
                ))}
              </View>
            </>
          )}
        </View>

        <View style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Picked up so far · tap any to fix</Text>
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>
              {picked.length} of {picked.length + open.length} things
            </Text>
          </View>
          <Chips>
            {picked.map((p) => (
              <Chip key={p} label={p} on onPress={next} />
            ))}
            {open.map((p) => (
              <Chip key={p} label={p} onPress={next} />
            ))}
          </Chips>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xl }}>
          <Pressable onPress={() => { voice.stop(); setTyping(true); }} accessibilityRole="button" style={{ width: 54, height: 54, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Type</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              haptic('light');
              if (voice.listening) return voice.stop();
              setTyping(false);
              void voice.start(a.notes);
            }}
            accessibilityRole="button"
            accessibilityLabel={voice.listening ? 'Stop listening' : 'Record'}
            accessibilityState={{ busy: voice.listening }}
            style={{ width: 84, height: 84, borderRadius: RADIUS.pill, backgroundColor: A.red, borderBottomWidth: 6, borderBottomColor: '#9f1239', alignItems: 'center', justifyContent: 'center' }}
          >
            {voice.listening ? <View style={{ width: 26, height: 26, borderRadius: RADIUS.sm, backgroundColor: '#ffffff' }} /> : <MicIcon color="#ffffff" size={30} />}
          </Pressable>
          <Pressable onPress={() => set((x) => ({ ...x, notes: '' }))} accessibilityRole="button" style={{ width: 54, height: 54, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Redo</Text>
          </Pressable>
        </View>
        <VoiceStatus listening={voice.listening} error={voice.error} />
      </View>
    </Frame>
  );
}
const EXAMPLE = "I'm 182, trying to get to 175 for a trip in December. I lift four days a week after work around four. I usually skip lunch, I eat something before and after the gym, and I always have chicken, rice and eggs in the house…";

// ── 1 · Goal (Ob1) ───────────────────────────────────────────────────────────
const GOALS: { id: Goal; l: string; sub: string }[] = [
  { id: 'fat', l: 'Lose fat', sub: 'Keep muscle, drop weight' },
  { id: 'muscle', l: 'Build muscle', sub: 'Gain slowly, stay lean' },
  { id: 'both', l: 'Both at once', sub: 'Recomp: same weight, better shape' },
  { id: 'maintain', l: 'Maintain and feel good', sub: 'Energy, consistency, no number chasing' },
  { id: 'other', l: 'Something else', sub: 'Say it your way' },
];

export function GoalStep({ a, set, next, back }: StepProps) {
  const k = useKit();
  const low = lowWeight(a);
  const [picking, setPicking] = useState(false);
  // "Say it" dictates into the goal note, after anything typed, like Anything else (C4 #16).
  const voice = useDictation((t) => set((x) => ({ ...x, goalText: t.slice(0, 1000) })));
  const unit = a.units === 'metric' ? 'kg' : 'lb';
  const weightBox = (label: string, value: string, onChange: (v: string) => void) => (
    <View style={{ flex: 1, gap: SPACE.sm }}>
      <Q text={label} />
      <View style={{ height: 54, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.lg }}>
        <AppTextInput maxLength={8} value={value} onChangeText={onChange} keyboardType="decimal-pad" placeholder="—" placeholderTextColor={A.dim} accessibilityLabel={`${label} weight`} style={{ flex: 1, fontSize: SIZE.lg, ...MONO, color: k.white, padding: 0 }} />
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{unit}</Text>
      </View>
    </View>
  );
  const dateLabel = a.targetDate ? `${new Date(a.targetDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ▾` : 'Pick a date ▾';
  return (
    <Frame step={1} title="What are you after?" sub="Pick one, or tell us in your own words and we pull the plan from that." onBack={back} onNext={next} ctaDisabled={!a.goal || (low && isCutGoal(a.goal))}>
      <View style={{ gap: SPACE.md }}>
        {GOALS.filter((g) => !low || !isCutGoal(g.id)).map((g) => (
          <OptionCard key={g.id} title={g.l} sub={g.sub} on={a.goal === g.id} onPress={() => set((x) => ({ ...x, goal: g.id }))}>
            {g.id === 'other' && a.goal === 'other' && (
              <NoteBox minHeight={84} corner={voiceReady() ? <CornerBtn label={voice.listening ? 'Stop listening' : 'Say it'} onPress={() => (voice.listening ? voice.stop() : void voice.start(a.goalText))}><MicIcon color={voice.listening ? k.accent : k.white} size={16} /></CornerBtn> : undefined}>
                <AppTextInput
                  maxLength={1000}
                  value={a.goalText}
                  onChangeText={(v) => set((x) => ({ ...x, goalText: v }))}
                  multiline
                  placeholder={'e.g. "I want to stay at 182 but look leaner for my wedding in May, and keep my deadlift going up."'}
                  placeholderTextColor={A.dim}
                  style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 20, minHeight: 56, textAlignVertical: 'top', padding: 0 }}
                />
              </NoteBox>
            )}
            {g.id === 'other' && a.goal === 'other' && <VoiceStatus listening={voice.listening} error={voice.error} />}
          </OptionCard>
        ))}
        {low && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{NO_CUT_LINE}</Text>}
        <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.xs }}>
          {weightBox('Now', a.weightNow, (v) => set((x) => ({ ...x, weightNow: v, weightGuessed: false })))}
          {weightBox('Goal', a.weightGoal, (v) => set((x) => ({ ...x, weightGoal: v })))}
        </View>
        <View style={{ gap: SPACE.sm }}>
          <Q text="By when?" />
          <Chips>
            <Chip label={a.by === 'date' ? dateLabel : 'Pick a date ▾'} on={a.by === 'date'} onPress={() => { set((x) => ({ ...x, by: 'date' })); setPicking(true); }} />
            <Chip label="As soon as is safe" on={a.by === 'safe'} onPress={() => set((x) => ({ ...x, by: 'safe' }))} />
            <Chip label="Whatever's best" on={a.by === 'best'} onPress={() => set((x) => ({ ...x, by: 'best' }))} />
            <Chip label="No rush" on={a.by === 'norush'} onPress={() => set((x) => ({ ...x, by: 'norush' }))} />
          </Chips>
          {a.by === 'date' && picking && (
            <DatePickerField
              value={a.targetDate ?? ''}
              maxDate="2030-12-31"
              placeholder="Pick the date"
              onChange={(d: string) => set((x) => ({ ...x, targetDate: d || null }))}
              onClear={() => set((x) => ({ ...x, targetDate: null }))}
            />
          )}
        </View>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>A date sets the pace. The others let the plan pick one that keeps your muscle.</Text>
      </View>
    </Frame>
  );
}

// ── 2 · Body (Ob2) ───────────────────────────────────────────────────────────
const DAY_TYPES: { id: DayType; l: string; icon: string }[] = [
  { id: 'sitting', l: 'Mostly sitting', icon: 'M6 11V5a2 2 0 012-2h8a2 2 0 012 2v6M4 11h16v4H4zM6 15v5M18 15v5' },
  { id: 'feet', l: 'On my feet', icon: 'M13 4l-2 5 3 3-1 8M9 9l-3 3M13 4l4 3' },
  { id: 'physical', l: 'Physical job', icon: 'M14 4l6 6-3 3-6-6zM11 7L4 14l3 3 7-7' },
  { id: 'notworking', l: 'Not working', icon: 'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z' },
  { id: 'student', l: 'Student', icon: 'M4 4h7a3 3 0 013 3v13a2 2 0 00-2-2H4zM20 4h-7a3 3 0 00-3 3v13a2 2 0 012-2h8z' },
];
const STEPS: { id: Steps; l: string }[] = [
  { id: 'lt5', l: '< 5k' },
  { id: '5to8', l: '5–8k' },
  { id: '8to12', l: '8–12k' },
  { id: '12plus', l: '12k+' },
  { id: 'unknown', l: 'No idea' },
];
const BF_MIN = 5, BF_MAX = 40;
const bfLabel = (v: number) => (v < 13 ? 'very lean' : v < 20 ? 'lean · abs showing' : v < 28 ? 'average' : 'higher');

export function BodyStep({ a, set, next, back }: StepProps) {
  const k = useKit();
  const metric = a.units === 'metric';
  const [typingBf, setTypingBf] = useState(false);
  // The height typed here can put them under BMI 18.5 with fat loss already picked: ask again, here (D15).
  const [swapped, setSwapped] = useState(false);
  const low = lowWeight(a);
  const askGoal = low && isCutGoal(a.goal);
  // Round the total inches first, then split: 182 cm is 6′0″, not 5′12″ (C3 #38).
  const totalIn = a.heightCm ? Math.round(a.heightCm / 2.54) : null;
  const ft = totalIn !== null ? Math.floor(totalIn / 12) : null;
  const inch = totalIn !== null ? totalIn % 12 : null;
  const setFtIn = (f: number | null, i: number | null) => set((x) => ({ ...x, heightGuessed: false, heightCm: f ? Math.round(((f * 12 + (i ?? 0)) * 2.54) * 10) / 10 : null }));

  const field = (label: string, color: string, icon: React.ReactNode, input: React.ReactNode, unit?: string) => (
    <View style={{ flex: 1, gap: SPACE.sm }}>
      <Q text={label} />
      <View style={{ height: 56, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.md }}>
        <View style={{ width: 30, height: 30, borderRadius: RADIUS.pill, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
        <View style={{ flex: 1 }}>{input}</View>
        {unit ? <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{unit}</Text> : null}
      </View>
    </View>
  );
  const num = (value: string, onChange: (v: string) => void, label: string, width?: number) => (
    <AppTextInput maxLength={8} value={value} onChangeText={onChange} keyboardType="decimal-pad" placeholder="—" placeholderTextColor={A.dim} accessibilityLabel={label} style={{ fontSize: SIZE.lg, ...MONO, color: k.white, padding: 0, width }} />
  );
  const icon = (d: string) => (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={A.ink} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d={d} />
    </Svg>
  );

  return (
    <Frame step={2} title="Your body" sub="This sets your maintenance. Already in your profile? We pulled it in. Estimates are fine." onBack={back} onNext={next} ctaDisabled={!a.heightCm || !a.age || !a.weightNow || !a.gender || askGoal}>
      <View style={{ gap: SPACE.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Q text="Units · also in Settings" />
          <Seg
            options={[{ id: 'imperial', label: 'ft · lb' }, { id: 'metric', label: 'cm · kg' }]}
            value={a.units}
            color="white"
            onChange={(u) =>
              set((x) => {
                if (u === x.units) return x;
                const conv = (s: string) => {
                  const v = parseNum(s);
                  // D5: kg keeps 0.1, so 180 lb → 81.6 kg → 180 lb (whole kg stored 82 and read back 181).
                  return v > 0 ? String(u === 'metric' ? Math.round((v / 2.20462) * 10) / 10 : Math.round(v * 2.20462)) : s;
                };
                return { ...x, units: u, weightNow: conv(x.weightNow), weightGoal: conv(x.weightGoal) };
              })
            }
          />
        </View>
        <View style={{ flexDirection: 'row', gap: SPACE.md }}>
          {field(
            'Height',
            FAT(),
            icon('M12 3v18M7 7l5-4 5 4M7 17l5 4 5-4'),
            metric ? (
              num(a.heightCm ? String(Math.round(a.heightCm)) : '', (v) => set((x) => ({ ...x, heightGuessed: false, heightCm: parseNum(v) > 0 ? parseNum(v) : null })), 'Height in centimetres')
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 2 }}>
                {num(ft ? String(ft) : '', (v) => setFtIn(parseInt(v, 10) || null, inch), 'Feet', 18)}
                <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>′</Text>
                {num(inch !== null ? String(inch) : '', (v) => setFtIn(ft, parseInt(v, 10) || 0), 'Inches', 26)}
                <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>″</Text>
              </View>
            ),
            metric ? 'cm' : undefined,
          )}
          {field('Weight', PROTEIN(), icon('M5 20h14l-1.5-13h-11zM9 7a3 3 0 016 0'), num(a.weightNow, (v) => set((x) => ({ ...x, weightNow: v, weightGuessed: false })), 'Weight'), metric ? 'kg' : 'lb')}
        </View>
        <View style={{ flexDirection: 'row', gap: SPACE.md }}>
          {field('Age', CARBS(), icon('M3 5h18v16H3zM3 10h18M8 3v4M16 3v4'), num(a.age ? String(a.age) : '', (v) => set((x) => ({ ...x, age: parseInt(v, 10) || null })), 'Age'))}
          {field(
            'Gender',
            A.gray,
            <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={A.ink} strokeWidth={2.8} strokeLinecap="round">
              <Circle cx={12} cy={8} r={4} />
              <Path d="M5 21a7 7 0 0114 0" />
            </Svg>,
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              {(['male', 'female'] as const).map((g) => (
                <Pressable key={g} onPress={() => set((x) => ({ ...x, gender: g }))} accessibilityRole="button" accessibilityState={{ selected: a.gender === g }} hitSlop={4}>
                  <Text style={{ fontSize: SIZE.lg, ...MONO, color: a.gender === g ? k.white : A.dim }}>{g === 'male' ? 'M' : 'F'}</Text>
                </Pressable>
              ))}
            </View>,
          )}
        </View>

        {(askGoal || (low && swapped)) && (
          <View style={{ gap: SPACE.md }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{NO_CUT_LINE}</Text>
            {GOALS.filter((g) => g.id === 'maintain' || g.id === 'muscle').map((g) => (
              <OptionCard key={g.id} title={g.l} sub={g.sub} on={a.goal === g.id} onPress={() => { setSwapped(true); set((x) => ({ ...x, goal: g.id })); }} />
            ))}
          </View>
        )}

        <View style={{ gap: SPACE.sm }}>
          <Q text="Body fat, if you know it" />
          <View style={{ gap: SPACE.md, padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              {typingBf ? (
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                  <AppTextInput maxLength={8} autoFocus value={a.bodyFat ? String(a.bodyFat) : ''} onChangeText={(v) => set((x) => ({ ...x, bodyFat: Math.min(BF_MAX, parseNum(v) || 0) || null }))} keyboardType="decimal-pad" maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, ...MONO, color: k.white, padding: 0, minWidth: 40 }} />
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>%</Text>
                </View>
              ) : (
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, ...MONO, color: a.bodyFat ? k.white : A.dim, letterSpacing: -0.8 }}>
                  {a.bodyFat ?? '—'}
                  <Text style={{ fontSize: SIZE.sm, color: A.muted, ...BOLD }}> %</Text>
                </Text>
              )}
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.accent }}>{a.bodyFat ? bfLabel(a.bodyFat) : 'skipped'}</Text>
            </View>
            <BodyFatSlider value={a.bodyFat} onChange={(v) => set((x) => ({ ...x, bodyFat: v }))} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>5%</Text>
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>very lean · lean · average · higher</Text>
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>40%</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <Chip label="Not sure, skip" height={34} on={!a.bodyFat} color="white" onPress={() => { setTypingBf(false); set((x) => ({ ...x, bodyFat: null })); }} />
              <Chip label="Type a %" height={34} on={typingBf} color="white" onPress={() => setTypingBf(true)} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Measured by</Text>
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
              {(['scale', 'dexa', 'calipers', 'eyeballed'] as const).map((m) => (
                <Chip key={m} label={m === 'dexa' ? 'DEXA' : m[0].toUpperCase() + m.slice(1)} height={34} on={a.bfMethod === m} onPress={() => set((x) => ({ ...x, bfMethod: m }))} />
              ))}
            </View>
          </View>
          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>Scales read a few points high or low. We treat each method differently.</Text>
        </View>

        <View style={{ gap: SPACE.sm }}>
          <Q text="Day to day, outside training" />
          <Chips>
            {DAY_TYPES.map((d) => (
              <Chip
                key={d.id}
                label={d.l}
                on={a.dayType === d.id}
                color={FAT()}
                onPress={() => set((x) => ({ ...x, dayType: d.id }))}
                left={
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={a.dayType === d.id ? A.ink : k.white} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                    <Path d={d.icon} />
                  </Svg>
                }
              />
            ))}
          </Chips>
        </View>
        <View style={{ gap: SPACE.sm }}>
          <Q text="Steps, roughly" />
          <Chips>
            {STEPS.map((s) => (
              <Chip key={s.id} label={s.l} on={a.steps === s.id} onPress={() => set((x) => ({ ...x, steps: s.id }))} />
            ))}
          </Chips>
          <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 }}>
            {(['lt5', '5to8', '8to12', '12plus'] as Steps[]).map((s) => (
              <View key={s} style={{ flex: 1, backgroundColor: a.steps === s ? k.accent : k.line }} />
            ))}
          </View>
        </View>
      </View>
    </Frame>
  );
}

/** The four-band body-fat bar with the white knob; drag or tap to set it. */
function BodyFatSlider({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const k = useKit();
  const width = useRef(1);
  const toV = (x: number) => Math.round(Math.min(BF_MAX, Math.max(BF_MIN, BF_MIN + (x / width.current) * (BF_MAX - BF_MIN))));
  const start = useRef(0);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          start.current = e.nativeEvent.locationX;
          onChange(toV(start.current));
        },
        onPanResponderMove: (_e, g) => onChange(toV(start.current + g.dx)),
        onPanResponderTerminationRequest: () => false,
      }),
     
    [onChange],
  );
  const pct = value ? (value - BF_MIN) / (BF_MAX - BF_MIN) : null;
  return (
    <View {...pan.panHandlers} onLayout={(e: LayoutChangeEvent) => (width.current = e.nativeEvent.layout.width || 1)} accessibilityRole="adjustable" accessibilityLabel={`Body fat ${value ?? 'not set'} percent`} style={{ height: 26, justifyContent: 'center' }}>
      <View style={{ height: 18, borderRadius: RADIUS.pill, overflow: 'hidden', flexDirection: 'row', gap: 2 }}>
        <View style={{ flex: 8, backgroundColor: A.water }} />
        <View style={{ flex: 7, backgroundColor: k.accent }} />
        <View style={{ flex: 8, backgroundColor: CARBS() }} />
        <View style={{ flex: 12, backgroundColor: A.amber }} />
      </View>
      {pct !== null && <View pointerEvents="none" style={{ position: 'absolute', left: `${pct * 100}%`, marginLeft: -13 /* own geometry: centres the 26 px knob */, top: 0, width: 26, height: 26, borderRadius: RADIUS.pill, backgroundColor: A.white, borderWidth: 3, borderColor: A.ink }} />}
    </View>
  );
}

export function MicIcon({ color, size = 16 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={9} y={3} width={6} height={11} rx={3} />
      <Path d="M5 11a7 7 0 0014 0M12 18v3" />
    </Svg>
  );
}

export type { Answers };
