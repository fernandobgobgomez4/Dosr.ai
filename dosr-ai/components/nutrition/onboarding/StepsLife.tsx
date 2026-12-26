// Onboarding, the "your week" screens: 3 · Training (Ob3), 4 · Meals (Ob4),
// 5 · Pantry (Ob5), 6 · Water (Ob6), 7 · Anything else (Ob7), Your plan (Ob8).
import React, { useEffect, useRef, useState } from 'react';
import {
  Text,
  View,
} from 'react-native';
import { ShutterLoader } from '../../ShutterLoader';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Pressable } from '../../Pressable';
import { Icon } from '../../Icon';
import { Toggle } from '../../Toggle';
import { TimePickerField } from '../../TimePickerField';
import { Vessel } from '../../water/parts';
import { A, BOLD, Btn, Chip, Chips, CornerBtn, MONO, NoteBox, Seg, SparkIcon, Stepper, Tag, useKit } from '../kit';
import { RADIUS, SIZE, SPACE } from '../../../lib/theme';
import { haptic } from '../../../lib/haptics';
import { useFoodSetup } from '../../../lib/AppDataContext';
import { MACROS, dayTargets, floorLine, mealTargets } from '../../../lib/nutritionPlan';
import { autoGoal, fmt, rangeLabel, toUnit, type CoffeeCount, type WaterButton } from '../../../lib/water';
import { photoToText } from '../../../lib/nutritionAi';
import { useFoodAiAsk } from '../../../lib/foodAiConsent';
import { FoodAiConsent } from '../FoodAiConsent';
import { parseQuickLog } from '../../../lib/quickParse';
import { useDictation } from '../../../lib/voice';
import { VoiceStatus } from '../VoiceButton';
import { Frame, Q, type StepProps } from './Frame';
import { MicIcon } from './StepsAbout';
import { DAYS, SESSION_TYPES, voiceReady, clock, demographicsOf, planOf, sid, trainingOf, weightKgOf, type ObMeal, type Session, type Sizing } from './state';

import { AppTextInput } from '../../Input';
import { LearnText } from '../../learn/LearnText';
// Macro colours read where they render (E9), so they follow the look.
const PROTEIN = () => MACROS[0].color;
const CARBS = () => MACROS[1].color;
const FAT = () => MACROS[2].color;
const MINS = [20, 30, 45, 60, 75, 90, 120];
const r0 = (n: number) => Math.round(n);

// ── 3 · Training (Ob3) ───────────────────────────────────────────────────────

// Glossary terms the plan's Why line opts in to (E12, glossary step 1 = Food).
const WHY_TERMS = ['maintenance', 'Mifflin-St Jeor'];
export function TrainingStep({ a, set, next, back }: StepProps) {
  const k = useKit();
  const [editing, setEditing] = useState<string | null>(null);
  const setDay = (i: number, fn: (s: Session[]) => Session[]) => set((x) => ({ ...x, week: x.week.map((d, j) => (j === i ? fn(d) : d)) }));
  const setSession = (i: number, id: string, fn: (s: Session) => Session) => setDay(i, (d) => d.map((s) => (s.id === id ? fn(s) : s)));
  const typeLook = (t: Session['type']) => (t === 'Sport' ? { bg: A.gray, edge: 'rgba(0,0,0,0.35)' } : t === 'Lift' ? { bg: A.white, edge: 'rgba(0,0,0,0.35)' } : { bg: A.white, edge: A.whiteEdge });

  return (
    <Frame step={3} title="How you train" sub="Every day is yours to set: what, when, how long. Two sessions a day is fine. Tap anything to change it." onBack={back} onNext={next}>
      <View style={{ gap: SPACE.md }}>
        <View style={{ gap: SPACE.sm }}>
          <Chips>
            <Chip label="Same every week" on={a.sameWeek} onPress={() => set((x) => ({ ...x, sameWeek: true }))} />
            <Chip label="Changes week to week" on={!a.sameWeek} onPress={() => set((x) => ({ ...x, sameWeek: false }))} />
          </Chips>
          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>Changes? This becomes your usual week; every Sunday we ask &quot;same as usual?&quot; and you fix only what moved.</Text>
        </View>

        <View style={{ gap: SPACE.sm }}>
          {a.week.map((sessions, i) => // index key: static list (seven weekdays)
            sessions.length === 0 ? (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 48, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                <Text style={{ width: 32, fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{DAYS[i]}</Text>
                <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.dim }}>rest day</Text>
                <AddSession onPress={() => setDay(i, (d) => [...d, { id: sid(), type: 'Lift', time: '17:00', mins: 60 }])} />
              </View>
            ) : (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
                <Text style={{ width: 32, fontSize: SIZE.sm, ...BOLD, color: k.white, lineHeight: 40 }}>{DAYS[i]}</Text>
                <View style={{ flex: 1, gap: SPACE.sm }}>
                  {sessions.map((s) => {
                    const look = typeLook(s.type);
                    return (
                      <View key={s.id} style={{ gap: SPACE.sm }}>
                        {/* own geometry: a fixed 40 px row of four controls, gaps and sizes kept */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, height: 40, paddingLeft: SPACE.xs, paddingRight: 8, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: editing === s.id ? k.accent : k.line }}>
                          <Pressable
                            onPress={() => setSession(i, s.id, (x) => ({ ...x, type: SESSION_TYPES[(SESSION_TYPES.indexOf(x.type) + 1) % SESSION_TYPES.length] }))}
                            accessibilityRole="button"
                            accessibilityLabel={`${s.type}. Change type`}
                            style={{ height: 26, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: look.bg, borderBottomWidth: 3, borderBottomColor: look.edge, justifyContent: 'center' }}
                          >
                            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.ink }}>{s.type} ▾</Text>
                          </Pressable>
                          <Pressable onPress={() => setEditing(editing === s.id ? null : s.id)} accessibilityRole="button" accessibilityLabel="Change time" hitSlop={4}>
                            <Text style={{ fontSize: SIZE.xs, ...MONO, color: s.time ? k.white : A.muted }}>{s.time ? clock(s.time) : 'varies'} ▾</Text>
                          </Pressable>
                          <Pressable onPress={() => setSession(i, s.id, (x) => ({ ...x, mins: MINS[(MINS.indexOf(x.mins) + 1) % MINS.length] ?? 60 }))} accessibilityRole="button" accessibilityLabel="Change length" hitSlop={4}>
                            <Text style={{ fontSize: SIZE.xs, ...MONO, color: k.white }}>{s.mins}m ▾</Text>
                          </Pressable>
                          <View style={{ flex: 1 }} />
                          <Pressable onPress={() => setDay(i, (d) => d.filter((x) => x.id !== s.id))} accessibilityRole="button" accessibilityLabel="Remove session" hitSlop={6} style={{ width: 18, height: 18, borderRadius: RADIUS.pill, backgroundColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                            <Icon name="x" size={10} color={k.white} strokeWidth={3} />
                          </Pressable>
                        </View>
                        {editing === s.id && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                            <View style={{ flex: 1 }}>
                              <TimePickerField value={s.time ?? '17:00'} onChange={(v) => setSession(i, s.id, (x) => ({ ...x, time: v }))} />
                            </View>
                            <Chip label="Varies" height={38} on={!s.time} color="white" onPress={() => setSession(i, s.id, (x) => ({ ...x, time: x.time ? null : '17:00' }))} />
                          </View>
                        )}
                      </View>
                    );
                  })}
                  {sessions.length < 2 && <AddSession onPress={() => setDay(i, (d) => [...d, { id: sid(), type: 'Cardio', time: '07:00', mins: 30 }])} />}
                </View>
              </View>
            ),
          )}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>&quot;Varies&quot; days</Text>
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>We ask that morning, then move pre/post meals to match</Text>
          </View>
          <Toggle on={a.variesAsk} onToggle={() => set((x) => ({ ...x, variesAsk: !x.variesAsk }))} />
        </View>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Types: Lift · Cardio · Sport · Mobility · Other. Length is a guess, fix it anytime.</Text>
      </View>
    </Frame>
  );
}

function AddSession({ onPress }: { onPress: () => void }) {
  const k = useKit();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ height: 40, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>+ session</Text>
    </Pressable>
  );
}

// ── 4 · Meals (Ob4) ──────────────────────────────────────────────────────────
const PRE = [-60, -120, -180];
const POST = [0, 60];
const SIZINGS: { id: Sizing; l: string }[] = [
  { id: 'plan', l: 'Let the plan decide' },
  { id: 'bigBreakfast', l: 'Big breakfast' },
  { id: 'bigDinner', l: 'Big dinner' },
  { id: 'even', l: 'Even' },
  { id: 'each', l: "I'll set each" },
];
const AVOID = ['No dairy', 'No pork', 'Vegetarian'];

export function MealsStep({ a, set, next, back }: StepProps) {
  const k = useKit();
  const [editing, setEditing] = useState<string | null>(null);
  const [otherAvoid, setOtherAvoid] = useState<string | null>(null);
  const trains = !!trainingOf(a);
  const setMeal = (id: string, fn: (m: ObMeal) => ObMeal) => set((x) => ({ ...x, meals: x.meals.map((m) => (m.id === id ? fn(m) : m)) }));
  const color = (m: ObMeal) => (!m.on ? k.line : m.kind === 'pre' ? CARBS() : m.kind === 'post' ? PROTEIN() : m.id === 'dinner' ? A.gray : A.white);
  const timeText = (m: ObMeal) =>
    m.kind === 'pre' ? `${Math.abs(m.offset ?? -60) / 60}h before` : m.kind === 'post' ? ((m.offset ?? 0) === 0 ? 'right after' : `${(m.offset ?? 0) / 60}h after`) : m.kind === 'snack' ? 'anytime' : m.time ? clock(m.time) : 'set';
  const sub = (m: ObMeal) => (!m.on ? 'off · tap to turn on' : m.kind === 'pre' || m.kind === 'post' ? "follows that day's training" : m.kind === 'snack' ? 'if hungry' : null);

  return (
    <Frame step={4} title="A normal day of eating" sub="Turn on the meals you actually have and set when. Nothing here is fixed; the plan adapts to what you choose." onBack={back} onNext={next}>
      <View style={{ gap: SPACE.sm }}>
        {a.meals
          .filter((m) => trains || (m.kind !== 'pre' && m.kind !== 'post'))
          .map((m) => (
            <View key={m.id} style={{ paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: m.on ? k.accent : k.line, opacity: m.on ? 1 : 0.6, gap: SPACE.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                <View style={{ width: 34, height: 34, borderRadius: RADIUS.pill, backgroundColor: color(m), alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.ink }}>{m.label[0]}</Text>
                </View>
                <Pressable onPress={() => !m.on && setMeal(m.id, (x) => ({ ...x, on: true }))} feel="none" style={{ flex: 1, gap: 1 }}>
                  <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{m.label}</Text>
                  {sub(m) ? <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{sub(m)}</Text> : null}
                </Pressable>
                {m.on && (
                  <Pressable
                    onPress={() => {
                      haptic('light');
                      if (m.kind === 'pre') setMeal(m.id, (x) => ({ ...x, offset: PRE[(PRE.indexOf(x.offset ?? -60) + 1) % PRE.length] }));
                      else if (m.kind === 'post') setMeal(m.id, (x) => ({ ...x, offset: POST[(POST.indexOf(x.offset ?? 0) + 1) % POST.length] }));
                      else if (m.kind !== 'snack') setEditing(editing === m.id ? null : m.id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${m.label} time, ${timeText(m)}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, height: 30, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: editing === m.id ? k.accent : k.line }}
                  >
                    <Text style={{ fontSize: SIZE.xs, ...MONO, color: k.white }}>{timeText(m)}</Text>
                    {m.kind !== 'snack' && <Icon name="chevD" size={10} color={A.muted} strokeWidth={3} />}
                  </Pressable>
                )}
                <Toggle on={m.on} onToggle={() => setMeal(m.id, (x) => ({ ...x, on: !x.on }))} />
              </View>
              {editing === m.id && m.on && <TimePickerField value={m.time ?? '12:00'} onChange={(v) => setMeal(m.id, (x) => ({ ...x, time: v }))} />}
              {a.sizing === 'each' && m.on && (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Size</Text>
                  <Stepper value={'●'.repeat(m.share)} onMinus={() => setMeal(m.id, (x) => ({ ...x, share: Math.max(1, x.share - 1) }))} onPlus={() => setMeal(m.id, (x) => ({ ...x, share: Math.min(5, x.share + 1) }))} size={30} minWidth={64} />
                </View>
              )}
              {m.kind === 'pre' && m.on && (m.offset ?? -60) < -60 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile, marginTop: 2 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: k.accent }} />
                  <Text style={{ flex: 1, fontSize: SIZE.xs, ...BOLD, color: A.muted, lineHeight: 16 }}>
                    <Text style={{ color: k.white }}>We recommend ~1 h before</Text> so it&apos;s digesting by the time you start. Further out, slower foods hold up better. Your call.
                  </Text>
                  <Pressable onPress={() => setMeal(m.id, (x) => ({ ...x, offset: -60 }))} accessibilityRole="button">
                    <Tag text="Use 1 h" style={{ paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm }} />
                  </Pressable>
                </View>
              )}
            </View>
          ))}
        {!trains && <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>Add a session on the training step and pre / post-workout meals show up here.</Text>}
        <View style={{ alignItems: 'center', marginTop: 2 }}>
          <Chip label="+ add a meal" onPress={() => set((x) => ({ ...x, meals: [...x.meals, { id: `m${Date.now()}`, label: 'Meal', kind: 'regular', on: true, time: '15:00', share: 2 }] }))} />
        </View>

        <View style={{ gap: SPACE.sm, marginTop: SPACE.xs }}>
          <Q text="How big is each, roughly?" />
          <Chips>
            {SIZINGS.map((s) => (
              <Chip key={s.id} label={s.l} on={a.sizing === s.id} onPress={() => set((x) => ({ ...x, sizing: s.id }))} />
            ))}
          </Chips>
        </View>
        <View style={{ gap: SPACE.sm, marginTop: 2 }}>
          <Q text="Anything you don't eat?" />
          <Chips>
            <Chip label="Nothing" color="white" on={!a.avoid.length} onPress={() => set((x) => ({ ...x, avoid: [] }))} />
            {[...AVOID, ...a.avoid.filter((x) => !AVOID.includes(x))].map((v) => (
              <Chip key={v} label={v} color="white" on={a.avoid.includes(v)} onPress={() => set((x) => ({ ...x, avoid: x.avoid.includes(v) ? x.avoid.filter((y) => y !== v) : [...x.avoid, v] }))} />
            ))}
            <Chip label="+ other" onPress={() => setOtherAvoid('')} />
          </Chips>
          {otherAvoid !== null && (
            <AppTextInput
              maxLength={80}
              value={otherAvoid}
              onChangeText={setOtherAvoid}
              autoFocus
              placeholder="e.g. No fish"
              placeholderTextColor={A.dim}
              returnKeyType="done"
              onSubmitEditing={() => {
                const v = otherAvoid.trim();
                if (v) set((x) => ({ ...x, avoid: [...x.avoid, v] }));
                setOtherAvoid(null);
              }}
              style={{ height: 44, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.accent, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.md, ...BOLD }}
            />
          )}
        </View>
        <View style={{ gap: SPACE.sm, marginTop: 2 }}>
          <Q text="Cooking" />
          <Chips>
            {(
              [
                ['cook', 'Cook most meals'],
                ['prep', 'Meal prep Sundays'],
                ['quick', 'Mostly quick / takeout'],
              ] as const
            ).map(([id, l]) => (
              <Chip key={id} label={l} color="white" on={a.cooking === id} onPress={() => set((x) => ({ ...x, cooking: id }))} />
            ))}
          </Chips>
        </View>
      </View>
    </Frame>
  );
}

// ── 5 · Pantry (Ob5) ─────────────────────────────────────────────────────────
const PANTRY: { l: string; color: string; items: string[] }[] = [
  { l: 'Protein', get color() { return PROTEIN(); }, items: ['Chicken', 'Eggs', 'Greek yogurt', 'Ground beef', 'Fish', 'Whey', 'Tofu'] },
  { l: 'Carbs', get color() { return CARBS(); }, items: ['Rice', 'Oats', 'Potatoes', 'Bread', 'Pasta', 'Bananas'] },
  { l: 'Fats', get color() { return FAT(); }, items: ['Olive oil', 'Peanut butter', 'Avocado', 'Nuts'] },
  { l: 'Veg & extras', get color() { return A.lime; }, items: ['Broccoli', 'Spinach', 'Berries', 'Salsa'] },
];

export function PantryStep({ a, set, next, back }: StepProps) {
  const k = useKit();
  const [adding, setAdding] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [snap, setSnap] = useState<'idle' | 'busy' | string>('idle');
  // Say it (11-17): say what's in the kitchen; when you stop, the foods it recognises get ticked.
  const [heard, setHeard] = useState('');
  const voice = useDictation(setHeard);
  const wasListening = useRef(false);
  useEffect(() => {
    if (wasListening.current && !voice.listening && heard.trim()) {
      const names = parseQuickLog(heard).filter((p) => p.food).map((p) => p.food!.name.replace(/\s*\(.*?\)/g, ''));
      set((x) => ({ ...x, pantry: [...new Set([...x.pantry, ...names])] }));
      setSnap(names.length ? `Added ${names.length} from what you said.` : "Didn't catch any foods. Tap what you have instead.");
      setHeard('');
    }
    wasListening.current = voice.listening;
  }, [voice.listening, heard, set]);
  const toggle = (v: string) => set((x) => ({ ...x, pantry: x.pantry.includes(v) ? x.pantry.filter((y) => y !== v) : [...x.pantry, v] }));
  const known = PANTRY.flatMap((g) => g.items);

  const foodAi = useFoodAiAsk(); // asked before the camera opens (D7)
  const snapKitchen = async () => {
    try {
      const cam = await ImagePicker.requestCameraPermissionsAsync();
      const res = cam.granted ? await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] }) : null;
      if (!res || res.canceled || !res.assets?.[0]) return;
      setSnap('busy');
      const small = await ImageManipulator.manipulateAsync(res.assets[0].uri, [{ resize: { width: 1024 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      const r = await photoToText(foodAi.uid, small.base64 ?? '', 'image/jpeg');
      if (!r.ok) return setSnap(r.reason === 'free_limit' || r.reason === 'pro_required' ? 'Snap kitchen is a Pro feature.' : "Couldn't read that photo. Tap what you have instead.");
      const names = parseQuickLog(r.data).filter((p) => p.food).map((p) => p.food!.name.replace(/\s*\(.*?\)/g, ''));
      set((x) => ({ ...x, pantry: [...new Set([...x.pantry, ...names])] }));
      setSnap(names.length ? `Added ${names.length} from the photo.` : "Couldn't make out any food. Tap what you have instead.");
    } catch {
      setSnap("Couldn't read that photo. Tap what you have instead.");
    }
  };

  return (
    <Frame step={5} title="What do you usually have at home?" sub="Tap what is true. Plans and fill-ins only use foods you actually keep." onBack={back} onNext={next}>
      <View style={{ gap: SPACE.lg }}>
        {foodAi.asking ? (
          <View style={{ backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderRadius: RADIUS.lg, padding: SPACE.lg, marginTop: SPACE.sm }}>
            <FoodAiConsent onAgree={foodAi.agree} onDismiss={foodAi.dismiss} />
          </View>
        ) : (
        <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.sm }}>
          {[
            // Only Snap kitchen is Pro (the server gates the photo read); dictation is free (C4 #16).
            ...(foodAi.available ? [{ l: snap === 'busy' ? 'Looking…' : 'Snap kitchen', icon: snap === 'busy' ? <ShutterLoader size={16} /> : <Icon name="camera" size={16} color={k.white} strokeWidth={2.4} />, on: () => { if (voice.listening) voice.stop(); foodAi.ask(() => void snapKitchen()); }, pro: true }] : []),
            ...(voiceReady() ? [{ l: voice.listening ? 'Stop' : 'Say it', icon: <MicIcon color={k.white} />, on: () => (voice.listening ? voice.stop() : void voice.start('')), pro: false }] : []),
          ].map((b) => (
            <View key={b.l} style={{ flex: 1 }}>
              <Btn label={b.l} onPress={b.on} size="xl" left={b.icon} style={{ height: 52 }} />
              {b.pro && <Tag text="Pro" style={{ position: 'absolute', top: -9, right: 10, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm }} />}
            </View>
          ))}
        </View>
        )}
        <VoiceStatus listening={voice.listening} error={voice.error} />
        {voice.listening && !!heard && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.gray, textAlign: 'center' }}>&ldquo;{heard}&rdquo;</Text>}
        {typeof snap === 'string' && snap !== 'idle' && snap !== 'busy' && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>{snap}</Text>}

        {PANTRY.map((g, gi) => {
          const extra = gi === PANTRY.length - 1 ? a.pantry.filter((p) => !known.includes(p) && !PANTRY.some((pg) => pg.l === p)) : [];
          return (
            <View key={g.l} style={{ gap: SPACE.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: g.color }} />
                <Q text={g.l} />
              </View>
              <Chips>
                {[...g.items, ...extra].map((v) => (
                  <Chip key={v} label={v} color={g.color} on={a.pantry.includes(v)} onPress={() => toggle(v)} />
                ))}
                <Chip label="+ add" onPress={() => { setAdding(g.l); setText(''); }} />
              </Chips>
              {adding === g.l && (
                <AppTextInput
                  maxLength={80}
                  value={text}
                  onChangeText={setText}
                  autoFocus
                  placeholder="e.g. Cottage cheese"
                  placeholderTextColor={A.dim}
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    const v = text.trim();
                    if (v) set((x) => ({ ...x, pantry: [...new Set([...x.pantry, v])] }));
                    setAdding(null);
                  }}
                  style={{ height: 44, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.accent, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.md, ...BOLD }}
                />
              )}
            </View>
          );
        })}
        <View style={{ gap: SPACE.sm }}>
          <Q text="Grocery run" />
          <Chips>
            {(
              [
                ['weekly', 'Weekly'],
                ['twice', 'Twice a week'],
                ['whenever', 'Whenever'],
              ] as const
            ).map(([id, l]) => (
              <Chip key={id} label={l} color="white" on={a.groceryRun === id} onPress={() => set((x) => ({ ...x, groceryRun: id }))} />
            ))}
          </Chips>
        </View>
      </View>
    </Frame>
  );
}

// ── 6 · Water (Ob6) ──────────────────────────────────────────────────────────
export function WaterStep({ a, set, next, back }: StepProps) {
  const k = useKit();
  const w = a.water;
  const [edit, setEdit] = useState<'wake' | 'bed' | 'wkWake' | 'wkBed' | null>(null);
  const setW = (patch: Partial<typeof w>) => set((x) => ({ ...x, water: { ...x.water, ...patch } }));
  const setButton = (id: string, fn: (b: WaterButton) => WaterButton) => setW({ buttons: w.buttons.map((b) => (b.id === id ? fn(b) : b)) });
  const makeMain = (id: string) => {
    const b = w.buttons.find((x) => x.id === id);
    if (b) setW({ buttons: [b, ...w.buttons.filter((x) => x.id !== id)] });
  };
  const timeTile = (label: string, text: string, which: typeof edit) => (
    // own geometry: two of these share a row, so the label, padding and gaps stay as they are
    <Pressable onPress={() => setEdit(edit === which ? null : which)} accessibilityRole="button" style={{ flex: 1, height: 54, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: edit === which ? k.accent : k.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg }}>
      <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
        <Text style={{ fontSize: SIZE.xs, ...MONO, color: k.white }}>{text}</Text>
        <Icon name="chevD" size={10} color={A.muted} strokeWidth={3} />
      </View>
    </Pressable>
  );
  const range = (from: string, to: string | undefined, onFrom: (v: string) => void, onTo: (v: string) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
      <View style={{ flex: 1 }}>
        <TimePickerField value={from} onChange={onFrom} />
      </View>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>to</Text>
      <View style={{ flex: 1 }}>
        <TimePickerField value={to ?? from} onChange={onTo} />
      </View>
    </View>
  );
  const short = (s: string) => s.replace(/ (am|pm)/g, '');

  return (
    <Frame step={6} title="Water" sub="We set a daily goal from your weight and training. Tell us how you drink. Sizes here become your log buttons." onBack={back} onNext={next}>
      <View style={{ gap: SPACE.lg }}>
        <View style={{ gap: SPACE.sm }}>
          {w.buttons.map((b, i) => (
            <Pressable key={b.id} onPress={() => makeMain(b.id)} accessibilityRole="button" accessibilityLabel={`${b.label}. Make it your main one`} feel="dim" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: i === 0 ? k.tile : k.card, borderWidth: 2, borderColor: i === 0 ? A.water : k.line }}>
              <View style={{ width: 34, alignItems: 'center' }}>
                <Vessel kind={b.kind} size={26} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{b.label}</Text>
                <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{i === 0 ? 'your main one · one-tap log' : 'quick button'}</Text>
              </View>
              <Stepper value={fmt(b.oz, w.units)} color={A.water} size={26} minWidth={44} onMinus={() => setButton(b.id, (x) => ({ ...x, oz: Math.max(2, x.oz - 2) }))} onPlus={() => setButton(b.id, (x) => ({ ...x, oz: Math.min(64, x.oz + 2) }))} />
            </Pressable>
          ))}
          <Pressable onPress={() => w.buttons.length < 4 && setW({ buttons: [...w.buttons, { id: `c${Date.now()}`, label: 'Custom', kind: 'custom', oz: 16 }] })} accessibilityRole="button">
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Tap a row to make it your main one · + add another size</Text>
          </Pressable>
        </View>

        <View style={{ gap: SPACE.sm }}>
          <Q text="Roughly when are you up?" />
          <View style={{ flexDirection: 'row', gap: SPACE.md }}>
            {timeTile('wake ~', short(rangeLabel(w.wake, w.wakeTo, '07:00')), 'wake')}
            {timeTile('bed ~', short(rangeLabel(w.bed, w.bedTo, '22:30')), 'bed')}
          </View>
          {edit === 'wake' && range(w.wake, w.wakeTo, (v) => setW({ wake: v }), (v) => setW({ wakeTo: v }))}
          {edit === 'bed' && range(w.bed, w.bedTo, (v) => setW({ bed: v }), (v) => setW({ bedTo: v }))}
          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>
            Tap to change · pick a range or an exact time ·{' '}
            <Text onPress={() => setW({ weekend: w.weekend ? undefined : { wake: w.wake, wakeTo: w.wakeTo, bed: w.bed, bedTo: w.bedTo } })} style={{ color: k.white }}>
              {w.weekend ? 'weekends same' : 'weekends separately'}
            </Text>
          </Text>
          {w.weekend && (
            <>
              <View style={{ flexDirection: 'row', gap: SPACE.md }}>
                {timeTile('wknd up', short(rangeLabel(w.weekend.wake, w.weekend.wakeTo, '08:00')), 'wkWake')}
                {timeTile('wknd bed', short(rangeLabel(w.weekend.bed, w.weekend.bedTo, '23:30')), 'wkBed')}
              </View>
              {edit === 'wkWake' && range(w.weekend.wake, w.weekend.wakeTo, (v) => setW({ weekend: { ...w.weekend!, wake: v } }), (v) => setW({ weekend: { ...w.weekend!, wakeTo: v } }))}
              {edit === 'wkBed' && range(w.weekend.bed, w.weekend.bedTo, (v) => setW({ weekend: { ...w.weekend!, bed: v } }), (v) => setW({ weekend: { ...w.weekend!, bedTo: v } }))}
            </>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ gap: SPACE.sm }}>
            <Q text="Units" />
            <Seg options={[{ id: 'oz', label: 'oz' }, { id: 'ml', label: 'ml' }]} value={w.units} color="white" onChange={(u) => setW({ units: u })} style={{ width: 150 }} />
          </View>
          <View style={{ flex: 1, gap: SPACE.sm }}>
            <Q text="Coffee / tea counts?" />
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              {(['half', 'no', 'full'] as CoffeeCount[]).map((c) => (
                <Chip key={c} label={c === 'half' ? 'Half' : c === 'no' ? 'No' : 'Yes'} color="white" on={w.coffee === c} onPress={() => setW({ coffee: c })} />
              ))}
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
          <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: A.water, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bell" size={18} color={A.ink} strokeWidth={2.6} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Nudge me when I fall behind</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Never more than every 90 min · quiet at night</Text>
          </View>
          <Toggle on={w.nudge} onToggle={() => setW({ nudge: !w.nudge })} />
        </View>
      </View>
    </Frame>
  );
}

// ── 7 · Anything else (Ob7) ──────────────────────────────────────────────────
const COMMON = ['Eat out some days', 'Hungry at night', 'Travel often', 'Shift work', 'Keep strength', 'Big appetite', 'Hate tracking'];

export function AnythingStep({ a, set, next, back }: StepProps) {
  const k = useKit();
  const voice = useDictation((t) => set((x) => ({ ...x, notes: t.slice(0, 1000) })));
  return (
    <Frame step={7} title="Anything else we should know?" sub={`The stuff a template would miss. ${voiceReady() ? 'Type it or say it.' : 'Type it in your own words.'} We read it before building the plan.`} onBack={back} cta="Build my plan" onNext={next}>
      <View style={{ gap: SPACE.lg }}>
        <NoteBox minHeight={170} corner={voiceReady() ? <CornerBtn label={voice.listening ? 'Stop listening' : 'Say it'} onPress={() => (voice.listening ? voice.stop() : void voice.start(a.notes))}><MicIcon color={voice.listening ? k.accent : k.white} /></CornerBtn> : undefined}>
          <AppTextInput
            maxLength={1000}
            value={a.notes}
            onChangeText={(v) => set((x) => ({ ...x, notes: v }))}
            multiline
            placeholder="I travel for work most Thursdays so I eat out that day. I hate oats. I get hungry late at night. I want to keep my deadlift going up during the cut."
            placeholderTextColor={A.dim}
            style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 20, minHeight: 140, textAlignVertical: 'top', padding: 0 }}
          />
        </NoteBox>
        <VoiceStatus listening={voice.listening} error={voice.error} />
        <View style={{ gap: SPACE.sm }}>
          <Q text="Common ones · tap to add" />
          <Chips>
            {COMMON.map((c) => (
              <Chip key={c} label={c} color="white" on={a.tags.includes(c)} onPress={() => set((x) => ({ ...x, tags: x.tags.includes(c) ? x.tags.filter((y) => y !== c) : [...x.tags, c] }))} />
            ))}
          </Chips>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
          <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
            <SparkIcon color={k.onAccent} size={18} />
          </View>
          <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted, lineHeight: 17 }}>
            Your notes are saved with your plan and go to the fill-ins and week plans, so they can work around them.
          </Text>
        </View>
      </View>
    </Frame>
  );
}

// ── Your plan (Ob8) ──────────────────────────────────────────────────────────
export function YourPlan({ a, back, onStart, onAdjust }: StepProps & { onStart: () => void; onAdjust: () => void }) {
  const k = useKit();
  const { nutritionGoals, demographics } = useFoodSetup();
  const plan = planOf(a);
  const demo = demographicsOf(a, demographics);
  const t = dayTargets(plan, demo, nutritionGoals);
  const meals = plan.meals.filter((m) => m.on);
  const perMeal = mealTargets(plan.meals, t);
  const metric = a.units === 'metric';
  const unit = metric ? 'kg' : 'lb';
  const now = weightKgOf(a, 'now');
  const goal = weightKgOf(a, 'goal');
  // A floored plan (E21) can't make their date: count weeks to the date the safe pace lands on.
  const end = t.floored ? t.projected : plan.targetDate ?? t.projected;
  const weeks = end ? Math.max(1, Math.round((new Date(end + 'T12:00:00').getTime() - Date.now()) / (7 * 86_400_000))) : null;
  const phaseName = { cut: 'Cut', maintain: 'Maintain', leanbulk: 'Lean bulk', bulk: 'Bulk', recomp: 'Recomp' }[plan.phase];
  const rate = Math.abs(metric ? t.lbPerWeek / 2.20462 : t.lbPerWeek);
  const diff = now && goal ? Math.abs(metric ? goal - now : (goal - now) * 2.20462) : null;
  const floorNote = floorLine(t, !!plan.targetDate);
  const why = floorNote
    ? `Why: ${floorNote}`
    : t.fromBody && diff && weeks && plan.phase !== 'maintain'
      ? `Why: ${r0(diff)} ${unit} in ${weeks} weeks is about ${rate.toFixed(1)} ${unit} a week to start${plan.phase === 'cut' ? ', a pace that helps you hold on to muscle' : ''}. The real rate drifts as you go, so the plan rechecks it.`
      : t.fromBody
        ? 'Why: your maintenance comes from your height, weight, age and activity (Mifflin-St Jeor). It is an estimate; your weight trend will tell us how close it is.'
        : 'Your stats are missing, so these are starting numbers. Add them in Goals and the plan works them out.';
  const kcal = MACROS.map((m) => t[m.k] * m.kcal);
  const mealColor = (m: (typeof meals)[number], i: number) => (m.kind === 'pre' ? k.accent : m.kind === 'post' ? PROTEIN() : m.kind === 'snack' ? k.line : [A.white, A.gray, CARBS()][i % 3]); // E9: the same three greys on Dark, Paper's inks on Paper
  const lunchOff = plan.meals.some((m) => m.id === 'lunch' && !m.on);
  const auto = autoGoal(demo?.weightKg ?? now, true);
  const main = a.water.buttons[0];
  const card = (children: React.ReactNode, style?: object) => <View style={[{ backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderRadius: RADIUS.lg, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, gap: SPACE.md }, style]}>{children}</View>;
  const tags = [...a.tags.map((x) => x.toLowerCase()), a.notes.trim() ? 'your notes' : null].filter(Boolean) as string[];

  return (
    <Frame
      step={8}
      title="Your plan"
      sub={tags.length ? `Built from what you told us. ${cap(joinAnd(tags))} ${tags.length === 1 ? 'is' : 'are'} saved with it for the fill-ins and week plans.` : 'Built from what you told us. Change anything later in Goals.'}
      onBack={back}
      cta="Looks right. Start"
      onNext={onStart}
    >
      <View style={{ gap: SPACE.md }}>
        {card(
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.sm }}>
              <View style={{ gap: 2, flex: 1 }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Recommended phase</Text>
                <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.5 }}>
                  {phaseName}
                  {weeks && plan.phase !== 'maintain' ? ` · ${weeks} weeks` : ''}
                </Text>
              </View>
              {goal && end && plan.phase !== 'maintain' && (
                <View style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.accent }}>
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.onAccent }}>
                    {r0(metric ? goal : goal * 2.20462)} by {new Date(end + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </Text>
                </View>
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              {[
                [t.cal.toLocaleString(), 'cal / day'],
                [t.maintenance ? `${t.delta > 0 ? '+' : t.delta < 0 ? '−' : ''}${Math.abs(r0(t.delta))}` : '—', t.maintenance ? `${t.delta < 0 ? 'under' : 'over'} ${t.maintenance.toLocaleString()} maint.` : 'maintenance'],
                [`~${rate === 0 ? '0' : rate.toFixed(1)}`, `${unit} per week`],
              ].map(([v, l]) => (
                <View key={l} style={{ flex: 1, gap: 2, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                  <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>{v}</Text>
                  <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{l}</Text>
                </View>
              ))}
            </View>
            <LearnText style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, lineHeight: 17 }} terms={WHY_TERMS}>{why}</LearnText>
          </>,
          { paddingVertical: SPACE.lg, gap: SPACE.md },
        )}
        {card(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <Text style={{ width: 60, fontSize: SIZE.sm, ...BOLD, color: k.white }}>Macros</Text>
            <View style={{ flex: 1, height: 18, borderRadius: RADIUS.pill, overflow: 'hidden', flexDirection: 'row', gap: 2 }}>
              {MACROS.map((m, i) => (kcal[i] > 0 ? <View key={m.k} style={{ flex: kcal[i], backgroundColor: m.color }} /> : null))}
            </View>
            <Text style={{ fontSize: SIZE.xs, ...MONO }}>
              {MACROS.map((m) => (
                <Text key={m.k} style={{ color: m.color }}>
                  {r0(t[m.k])}{' '}
                </Text>
              ))}
            </Text>
          </View>,
        )}
        {card(
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Your {meals.length} meals</Text>
              {lunchOff && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>no lunch, as you said</Text>}
            </View>
            <View style={{ flexDirection: 'row', height: 22, borderRadius: RADIUS.pill, overflow: 'hidden', gap: 2 }}>
              {meals.map((m, i) => (
                <View key={m.id} style={{ flex: Math.max(1, perMeal[m.id]?.cal ?? 1), backgroundColor: mealColor(m, i) }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: SPACE.xs }}>
              {meals.map((m) => (
                <Text key={m.id} style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>
                  {m.kind === 'pre' ? 'Pre' : m.kind === 'post' ? 'Post' : m.kind === 'snack' ? 'Snack' : m.label} {r0(perMeal[m.id]?.cal ?? 0)}
                </Text>
              ))}
            </View>
            {meals.some((m) => m.kind === 'pre' || m.kind === 'post') && (
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Pre-workout is carb-heavy, post-workout protein-heavy. Each plate is shaped to its job.</Text>
            )}
          </>,
        )}
        {card(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <Text style={{ width: 60, fontSize: SIZE.sm, ...BOLD, color: k.white }}>Water</Text>
            <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              <Text style={{ fontSize: SIZE.md, ...MONO, color: A.water }}>{fmt(auto.total, a.water.units)}</Text> on training days · {toUnit(auto.base, a.water.units)} on rest days
              {main ? ` · ${Math.max(1, r0(auto.total / main.oz))} ${main.label.toLowerCase()}s` : ''}
            </Text>
          </View>,
        )}
        <Btn label="Adjust something" onPress={onAdjust} size="xl" style={{ height: 48 }} />
      </View>
    </Frame>
  );
}

const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
