// Nutrition v2 Part 5 — Fill the rest of today (canvas "AI fill · ask" and
// "AI fill · proposal"). Pick which meals, where the food comes from and
// anything to keep in mind; the AI picks foods, lib/nutritionAi.ts sizes every
// portion to what each meal has left. Review each plate, swap one, then add
// them. Pro.
import React, { useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
} from 'react-native';
import { BusyRow, ShutterLoader } from '../../components/ShutterLoader';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Toggle } from '../../components/Toggle';
import { amountLabel } from '../../components/nutrition/amount';
import { A, BOLD, Btn, Card, Chip, Chips, CornerBtn, Footer, IconBtn, Label, MONO, NoteBox, useKit } from '../../components/nutrition/kit';
import { PlateCard, stickerFor } from '../../components/nutrition/plate';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { MACROS, addTotals, dominantMacro, timeLabel, useNutrition, type MealState, type Totals } from '../../lib/nutritionPlan';
import { useKitchen } from '../../lib/kitchen';
import { aboutMe, useSavedAnswers } from '../../components/nutrition/onboarding/state';
import { aiFail, fillToday, logSized, sizedLabel, sumSized, type FillOptions, type Sized } from '../../lib/nutritionAi';
import { useFoodAiAsk } from '../../lib/foodAiConsent';
import { FoodAiAskSheet } from '../../components/nutrition/FoodAiConsent';
import { fonts, RADIUS, SPACE, SIZE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';

import { AppTextInput } from '../../components/Input';
import { useDictation } from '../../lib/voice';
import { VoiceStatus } from '../../components/nutrition/VoiceButton';
type From = NonNullable<FillOptions['from']>;
const FROM: { id: From; l: string }[] = [
  { id: 'pantry', l: 'My pantry only' },
  { id: 'pantry+recipes', l: 'Pantry + my recipes' },
  { id: 'anything', l: 'Anything' },
];
const KEEP: { id: string; l: string; color: 'white' | string }[] = [
  { id: 'quick', l: 'Quick · under 15 min', color: 'white' },
  { id: 'low', l: "Use up what's low", get color() { return A.amber; } }, // read when used (E9)
  { id: 'repeat', l: 'Repeat lunch is fine', color: 'white' },
  { id: 'big', l: 'Big dinner', color: 'white' },
  { id: 'nocook', l: 'No cooking', color: 'white' },
];
const r0 = (n: number) => Math.round(n);

export default function FillScreen() {
  const router = useRouter();
  const k = useKit();
  const win = useWinFeedback();
  const { isPro, presentPaywall } = useRevenueCat();
  const n = useNutrition();
  const kitchen = useKitchen();
  const open = useMemo(() => n.meals.filter((m) => m.status !== 'done' && m.target.cal - m.eaten.cal > 80), [n.meals]);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(open.map((m) => [m.id, m.kind !== 'snack'])));
  const [from, setFrom] = useState<From>(kitchen.pantry.length >= 4 ? 'pantry' : 'anything');
  const [keep, setKeep] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  // What the nutrition onboarding was told rides along to the AI.
  const [savedAnswers] = useSavedAnswers();
  // Say it (11-17): dictates into the note, after anything typed (lib/voice.ts).
  const voice = useDictation((t) => setNotes(t.slice(0, 1000)));
  const [state, setState] = useState<'idle' | 'busy' | { error: string; paywall?: boolean }>('idle');
  const [swapping, setSwapping] = useState<string | null>(null);
  const [proposal, setProposal] = useState<Record<string, Sized[]> | null>(null);

  const left: Totals = { cal: Math.max(0, n.targets.cal - n.eaten.cal), p: Math.max(0, n.targets.p - n.eaten.p), c: Math.max(0, n.targets.c - n.eaten.c), f: Math.max(0, n.targets.f - n.eaten.f) };
  const isOn = (m: MealState) => on[m.id] ?? m.kind !== 'snack';
  const chosen = open.filter(isOn);
  const ctx = { recent: n.recentFoods, favorites: n.favorites, kitchen, find: kitchen.find };
  const colorOf = (m: MealState) => (m.kind === 'post' ? MACROS[0].color : m.kind === 'pre' ? MACROS[1].color : m.kind === 'snack' ? k.line : A.gray);

  const foodAi = useFoodAiAsk();
  const run = (only?: string[]) => {
    // Plates are sized to THEIR targets: without them, the plan comes first (11-18).
    if (!n.hasTargets) {
      // T4: the walkthrough says why, and goes back here when it's done (what's typed in Fill stays).
      router.push({ pathname: '/more/nutrition-onboarding', params: { then: 'fill', back: '1' } });
      return;
    }
    if (foodAi.needsAccount()) return; // before the paywall: Pro can't fix this one
    if (!isPro) return void presentPaywall();
    foodAi.ask(() => void build(only)); // the first food AI use asks (D7)
  };
  const build = async (only?: string[]) => {
    if (only) setSwapping(only[0]);
    else setState('busy');
    const r = await fillToday(foodAi.uid, n.meals, ctx, { from, keep, notes: [notes.trim(), aboutMe(savedAnswers)].filter(Boolean).join('. '), only: only ?? chosen.map((m) => m.id) });
    setSwapping(null);
    if (!r.ok) {
      const f = aiFail(r.reason, isPro);
      return setState({ error: f.text, paywall: f.paywall });
    }
    if (!Object.keys(r.data).length) return setState({ error: 'Nothing came back that fits. Try again, or widen where it builds from.' });
    haptic('success');
    setProposal((p) => (only && p ? { ...p, ...r.data } : r.data));
    setState('idle');
  };

  const addMeal = (mealId: string, thenOpen = false) => {
    const xs = proposal?.[mealId];
    if (!xs) return;
    logSized(xs, mealId, n.addFood, kitchen.find);
    setProposal((p) => {
      if (!p) return p;
      const next = { ...p };
      delete next[mealId];
      return Object.keys(next).length ? next : null;
    });
    // Then straight into Quick log on that meal to add or change more (the Plate is retired, E4).
    if (thenOpen) router.push({ pathname: '/more/quick-log', params: { meal: mealId } });
    else win.small({ title: `Added to ${n.meals.find((m) => m.id === mealId)?.label.toLowerCase() ?? 'your meal'}`, icon: 'flame' });
  };
  // A quick double tap must not log every plate twice (C3 #28), as Quick log's logAll guards.
  const addedAll = useRef(false);
  const addAll = () => {
    if (!proposal || addedAll.current) return;
    addedAll.current = true;
    for (const id of Object.keys(proposal)) logSized(proposal[id], id, n.addFood, kitchen.find);
    win.small({ title: 'Today is planned', icon: 'check' });
    router.back();
  };
  const saveAsRecipes = () => {
    if (!proposal) return;
    for (const [mealId, xs] of Object.entries(proposal)) {
      const meal = n.meals.find((m) => m.id === mealId);
      const r = kitchen.newRecipe();
      kitchen.saveRecipe({
        ...r,
        name: `${meal?.label ?? 'Meal'}: ${xs.map(sizedLabel).slice(0, 2).join(' & ')}`,
        servings: 1,
        ingredients: xs.filter((x) => x.food).map((x, i) => ({ id: `i${Date.now()}${i}`, foodId: x.food!.id, amount: x.servings })),
      });
    }
    win.small({ title: `${Object.keys(proposal).length} saved to recipes`, icon: 'check' });
  };

  const proTag = (
    <View style={{ height: 30, paddingHorizontal: 10 /* own geometry: Pro pill */, borderRadius: RADIUS.md, backgroundColor: k.accent, justifyContent: 'center' }}>
      <Text style={{ fontSize: 11.5 /* own geometry: Pro pill */, ...BOLD, color: k.onAccent }}>Pro</Text>
    </View>
  );
  const header = (title: string, sub: string, back: () => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <IconBtn name="chevL" label="Back" onPress={back} iconSize={16} />
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }}>{title}</Text>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{sub}</Text>
      </View>
      {proTag}
    </View>
  );
  const errorBlock =
    typeof state === 'object' ? (
      <View style={{ gap: SPACE.sm }}>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.text }}>{state.error}</Text>
        {state.paywall && <Btn label="See Pro" onPress={() => presentPaywall()} kind="primary" size="lg" />}
      </View>
    ) : null;

  // ── Proposal ──
  if (proposal) {
    const ids = n.meals.filter((m) => proposal[m.id]).map((m) => m.id);
    const landed = ids.reduce((s, id) => addTotals(s, sumSized(proposal[id])), { ...n.eaten });
    const usedLow = kitchen.pantry.filter((i) => i.status === 'low').map((i) => i.foodId);
    const biggest = ids.slice().sort((a, b) => sumSized(proposal[b]).cal - sumSized(proposal[a]).cal)[0];
    return (
      <View style={{ flex: 1, backgroundColor: k.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 190 /* own geometry: scroll-end clearance */, gap: SPACE.md }}>
          {header('Your fill', `${ids.length} plate${ids.length === 1 ? '' : 's'} · ${from === 'anything' ? 'from your foods' : 'from your pantry'}`, () => setProposal(null))}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white, flexShrink: 1 }}>
              Lands you at <Text style={{ color: k.accent }}>{r0(landed.cal).toLocaleString()}</Text> / {r0(n.targets.cal).toLocaleString()}
            </Text>
            <Text style={{ fontSize: SIZE.sm, ...MONO }}>
              {MACROS.map((x) => (
                <Text key={x.k} style={{ color: x.color }}>
                  {x.letter} {r0(landed[x.k])}{' '}
                </Text>
              ))}
            </Text>
          </View>

          {ids.map((id) => {
            const meal = n.meals.find((m) => m.id === id)!;
            const xs = proposal[id];
            const got = sumSized(xs);
            const lowUsed = xs.find((x) => x.food && usedLow.includes(x.food.id));
            const note = [
              meal.kind === 'post' ? 'Protein first after the lift.' : meal.kind === 'pre' ? 'Carbs up front for the session, light on fat.' : null,
              id === biggest && ids.length > 1 ? 'The bigger plate of the day.' : null,
              lowUsed ? `Uses up the ${sizedLabel(lowUsed).toLowerCase()} before it runs out.` : null,
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <Card key={id} border={colorOf(meal)} style={{ paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, gap: SPACE.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                  <PlateCard target={meal.target} eaten={addTotals(meal.eaten, got)} width={96} stickers={xs.filter((x) => x.food).map((x, i) => ({ id: stickerFor(x.food!), macro: dominantMacro(x.food!), weight: x.t.cal / 300, key: `${id}${i}` }))} />
                  <View style={{ flex: 1, gap: SPACE.xs }}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, flexShrink: 1 }}>{meal.label}</Text>
                      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{timeLabel(meal.time)}</Text>
                    </View>
                    <Text style={{ fontSize: SIZE.sm, ...MONO, color: k.white }}>
                      {r0(got.cal)}
                      <Text style={{ color: A.muted }}> cal</Text> ·{' '}
                      {MACROS.map((x) => (
                        <Text key={x.k} style={{ color: x.color }}>
                          {x.letter} {r0(got[x.k])}{' '}
                        </Text>
                      ))}
                    </Text>
                    {!!note && <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted, lineHeight: 15 }}>{note}</Text>}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
                  {xs.map((x, i) => ( // index key: items have no identity (proposal chips, a food can repeat)
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 /* own geometry: 30 px food chip */, height: 30, paddingHorizontal: 10 /* own geometry: 30 px food chip */, borderRadius: RADIUS.md, backgroundColor: k.tile }}>
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: x.food ? MACROS.find((mm) => mm.k === dominantMacro(x.food!))!.color : k.accent }} />
                      <Text style={{ fontSize: 12 /* own geometry: 30 px food chip */, ...BOLD, color: k.white }}>{sizedLabel(x)}</Text>
                      <Text style={{ fontSize: 12 /* own geometry: 30 px food chip */, ...MONO, color: A.muted }}>{x.food ? amountLabel(x.food, x.servings, true) : `${x.servings} serving`}</Text>
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  <Btn
                    label={swapping === id ? 'Swapping…' : 'Swap'}
                    onPress={() => run([id])}
                    size="md"
                    flex={1}
                    disabled={!!swapping}
                    left={swapping === id ? <ShutterLoader size={16} /> : <RefreshIcon color={k.white} />}
                  />
                  <Btn label="Add more" onPress={() => addMeal(id, true)} size="md" flex={1} />
                </View>
              </Card>
            );
          })}
          {errorBlock}
        </ScrollView>
        <Footer>
          <Btn label={ids.length === 1 ? 'Add it to today' : ids.length === 2 ? 'Add both to today' : `Add all ${ids.length} to today`} onPress={addAll} kind="primary" size="xl" />
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Btn label="Try another" onPress={() => run()} size="lg" flex={1} />
            <Btn label="Save as recipes" onPress={saveAsRecipes} size="lg" flex={1} />
          </View>
        </Footer>
      </SafeAreaView>
      <FoodAiAskSheet ask={foodAi} />
      </View>
    );
  }

  // ── Ask ──
  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with it.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 170 /* own geometry: scroll-end clearance */, gap: SPACE.lg }} keyboardShouldPersistTaps="handled">
        {header('Fill the rest', `today · ${open.length} meal${open.length === 1 ? '' : 's'} left`, () => router.back())}

        <Card style={{ paddingVertical: SPACE.lg, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Left for today</Text>
            <Text style={{ fontSize: SIZE.xxl, ...BOLD, color: k.white, letterSpacing: -0.8 }} maxFontSizeMultiplier={TEXT_SCALE_CAP}>
              {r0(left.cal).toLocaleString()}
              <Text style={{ fontSize: SIZE.sm, color: A.muted, fontFamily: fonts.regular }}> cal</Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {MACROS.map((x) => (
              <View key={x.k} style={{ flex: 1, gap: 2, paddingVertical: 10 /* own geometry: three-up tile */, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                <Text style={{ fontSize: 16 /* own geometry: three-up tile, macro grams never shrink */, ...MONO, color: x.color }}>
                  {r0(left[x.k])}
                  <Text style={{ fontSize: 10.5 /* own geometry: three-up tile */, color: A.muted, fontFamily: fonts.regular }}> g</Text>
                </Text>
                <Text style={{ fontSize: 10.5 /* own geometry: three-up tile */, ...BOLD, color: A.muted }}>{x.l.toLowerCase()}</Text>
              </View>
            ))}
          </View>
          <View style={{ gap: SPACE.sm }}>
            {open.length === 0 && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Every meal is covered. Nothing left to fill today.</Text>}
            {open.map((m) => {
              const inc = isOn(m);
              return (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: inc ? colorOf(m) : k.line, opacity: inc ? 1 : 0.55 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.kind === 'snack' ? A.white : colorOf(m) }} />
                  <Text style={{ flex: 1, fontSize: SIZE.md, ...BOLD, color: k.white }}>{m.label}</Text>
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
                    {m.kind === 'snack' ? 'optional' : timeLabel(m.time)} · {r0(m.target.cal - m.eaten.cal)}
                  </Text>
                  <Toggle on={inc} onToggle={() => setOn((o) => ({ ...o, [m.id]: !inc }))} />
                </View>
              );
            })}
          </View>
        </Card>

        <View style={{ gap: SPACE.md }}>
          <Label text="Build it from" />
          <Chips style={{ gap: SPACE.sm }}>
            {FROM.map((f) => (
              <Chip key={f.id} label={f.l} on={from === f.id} onPress={() => setFrom(f.id)} />
            ))}
          </Chips>
          <Label text="Keep in mind" />
          <Chips style={{ gap: SPACE.sm }}>
            {KEEP.map((x) => (
              <Chip key={x.id} label={x.l} color={x.color} on={keep.includes(x.id)} onPress={() => setKeep((ks) => (ks.includes(x.id) ? ks.filter((y) => y !== x.id) : [...ks, x.id]))} />
            ))}
          </Chips>
          <NoteBox minHeight={64} corner={voice.available ? <CornerBtn name="msg" label={voice.listening ? 'Stop listening' : 'Say it'} onPress={() => (voice.listening ? voice.stop() : void voice.start(notes))} /> : undefined}>
            <AppTextInput
              maxLength={1000}
              value={notes}
              onChangeText={setNotes}
              multiline
              placeholder={'Anything else? "I have leftover rice" · "eating out, just plan post-workout"'}
              placeholderTextColor={A.dim}
              style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 20, minHeight: 40, textAlignVertical: 'top', padding: 0 }}
            />
          </NoteBox>
          <VoiceStatus listening={voice.listening} error={voice.error} />
        </View>
        {errorBlock}
      </ScrollView>
      <Footer>
        {state === 'busy' ? (
          <BusyRow color={A.muted} lines={['Building your plates…', 'Matching your targets…', 'Using foods you keep…']} />
        ) : (
          <Btn
            label={!isPro && foodAi.available ? 'Unlock with Pro' : `Fill ${chosen.length} meal${chosen.length === 1 ? '' : 's'}`}
            onPress={() => run()}
            kind="primary"
            size="xl"
            disabled={(isPro || !foodAi.available) && !chosen.length}
            left={<SparkIcon color={k.onAccent} />}
          />
        )}
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>
          {from === 'pantry' ? 'Uses only what you have in stock' : 'Uses foods you eat and keep'} · estimates, you approve every plate
        </Text>
      </Footer>
    </SafeAreaView>
    <FoodAiAskSheet ask={foodAi} />
    </View>
  );
}

function SparkIcon({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill={color}>
      <Path d="M12 2l2.2 6.3L21 10.5l-6.8 2.2L12 19l-2.2-6.3L3 10.5l6.8-2.2z" />
    </Svg>
  );
}

function RefreshIcon({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4" />
    </Svg>
  );
}

