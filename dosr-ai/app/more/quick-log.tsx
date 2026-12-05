// Nutrition v2 — Quick log, rebuilt to Alex's "Quick log" artboard (QuickLog.dc.html):
// a sheet-shaped screen — the meal chips, the big text box, the three input
// modes (snap · say · scan), the parsed items with their stickers and tags, the
// "after this" tile, Log / Open on the plate. Matching runs on the phone
// (lib/quickParse.ts). Snap it sends a photo to the AI, which only NAMES the
// foods and guesses grams; that comes back as a line of text and goes through
// the same matcher, so the user sees and fixes it like anything typed. Scan
// opens the food panel's barcode scanner and appends the food as an item.
// Say it (11-10): the mic dictates into the same text box (lib/voice.ts), so voice goes through the
// same matcher as typing and nothing extra goes to the AI.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { currentMeal } from '../../components/home/HandSheets';
import {
  Linking,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { ShutterLoader } from '../../components/ShutterLoader';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { A, BOLD, Btn, Chip, Footer, MONO, NoteBox, SheetTitle, Tag, round, useKit } from '../../components/nutrition/kit';
import { Sticker, stickerFor } from '../../components/nutrition/plate';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { amountLabel, stepOf } from '../../components/nutrition/amount';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { aiFail, photoToText } from '../../lib/nutritionAi';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { useAppData } from '../../lib/AppDataContext';
import { useKitchen } from '../../lib/kitchen';
import type { Food } from '../../lib/foods';
import { parseQuickLog, type Parsed } from '../../lib/quickParse';
import { useDictation } from '../../lib/voice';
import { VoiceButton, VoiceStatus } from '../../components/nutrition/VoiceButton';
import { MACROS, ZERO, addTotals, dominantMacro, timeLabel, totalsOf, useNutrition, type MealState, mealLogged } from '../../lib/nutritionPlan';
import { fonts, RADIUS, SPACE, SIZE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { FamilyLessonRow } from '../../components/learn/FamilyLessonRow';

import { AppTextInput } from '../../components/Input';
/** "4:30" — the artboard's chip time, without the a/p suffix timeLabel adds. */
const clock = (hhmm: string) => timeLabel(hhmm).replace(/[ap]$/, '');

// Items the scanner adds sit after the parsed chunks, keyed from 1000 up so
// the per-index edits apply to both the same way.
const EXTRA_BASE = 1000;

type Item = Parsed & { i: number };

// ── The artboard's own icons (Icon has none of these shapes) ─────────────────
function SnapIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round">
      <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2" />
      <Circle cx={12} cy={12} r={3.5} />
    </Svg>
  );
}
function ScanIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round">
      <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 9v6M12 9v6M16 9v6" />
    </Svg>
  );
}
function Dumbbell({ color }: { color: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round">
      <Path d="M7 12h10" />
      <Rect x={3} y={8.5} width={4} height={7} rx={1.5} fill={color} />
      <Rect x={17} y={8.5} width={4} height={7} rx={1.5} fill={color} />
    </Svg>
  );
}

/** The 54 px square mode button (snap, scan): card fill, 2 px border, 5 px bottom edge, 18 px radius. */
function ModeSquare({ label, onPress, children, dimmed }: { label: string; onPress: () => void; children: React.ReactNode; dimmed?: boolean }) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 54, height: 54, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center', opacity: dimmed ? 0.55 : 1 }}
    >
      {children}
    </Pressable>
  );
}

export default function QuickLogScreen() {
  const router = useRouter();
  const k = useKit();
  const win = useWinFeedback();
  const params = useLocalSearchParams<{ date?: string; snap?: string; meal?: string; text?: string }>();
  const n = useNutrition(params.date || undefined);
  const { nutritionCustomFoods } = useAppData();
  const kitchen = useKitchen();
  const { isPaid, presentPaywall } = useRevenueCat();

  const [text, setText] = useState(params.text ?? '');
  const [focused, setFocused] = useState(false);
  // The meal you picked, else the one that's up now (follows the plan once it loads).
  const [picked, setMeal] = useState<string | undefined>(params.meal);
  const meal = picked && n.meals.some((m) => m.id === picked) ? picked : currentMeal(n.meals, n.isToday)?.id;
  // Edits on top of the parse, keyed by the chunk's position (null = removed).
  const [edits, setEdits] = useState<Record<number, Partial<Parsed> | null>>({});
  // New text: carry each pick over to the same item in the new parse (audit 11-18), matched by
  // the chunk's own words (first unused copy, in order), instead of wiping every swap and serving on
  // each keystroke. A chunk whose words changed starts fresh; scanner extras are kept as is.
  const textNow = useRef(text);
  // The last parse, reused: a keystroke parses the new text once, not three times (C3 #14).
  const lastParse = useRef<{ text: string; foods: typeof nutritionCustomFoods; out: Parsed[] } | null>(null);
  const parseOnce = (t: string) => {
    const c = lastParse.current;
    if (c && c.text === t && c.foods === nutritionCustomFoods) return c.out;
    const out = parseQuickLog(t, nutritionCustomFoods);
    lastParse.current = { text: t, foods: nutritionCustomFoods, out };
    return out;
  };
  const setTextKeep = (next: string) => {
    const before = parseOnce(textNow.current).map((p) => p.text.toLowerCase());
    const after = parseOnce(next).map((p) => p.text.toLowerCase());
    textNow.current = next;
    setText(next);
    setEdits((prev) => {
      const out: Record<number, Partial<Parsed> | null> = {};
      const used = new Set<number>();
      for (const [k, v] of Object.entries(prev)) {
        const i = Number(k);
        if (i >= EXTRA_BASE) {
          out[i] = v;
          continue;
        }
        const words = before[i];
        if (words == null) continue;
        // Edits come in index order, so the first unused copy keeps "egg, egg" picks in order.
        const j = after.findIndex((w, idx) => w === words && !used.has(idx));
        if (j >= 0) {
          used.add(j);
          out[j] = v;
        }
      }
      return out;
    });
  };
  // Foods the barcode scanner added, appended after the typed ones.
  const [extras, setExtras] = useState<{ food: Food; servings: number }[]>([]);
  const [swap, setSwap] = useState<number | null>(null);
  const [scan, setScan] = useState(false);
  const [snap, setSnap] = useState<'idle' | 'busy' | { error: string; paywall?: boolean; settings?: boolean } | 'done'>('idle');
  // Say it: what you say lands in the box after anything already typed, live, and parses like typing.
  const voice = useDictation((t) => {
    setTextKeep(t.slice(0, 1000));
  });

  // Camera first; no camera permission falls back to the photo library.
  const snapIt = async () => {
    // A new try starts clean: an old "can't reach your camera" goes once access is back.
    setSnap((s) => (typeof s === 'object' ? 'idle' : s));
    try {
      const cam = await ImagePicker.requestCameraPermissionsAsync();
      const res = cam.granted
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] })
        : (await ImagePicker.requestMediaLibraryPermissionsAsync()).granted
          ? await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] })
          : null;
      // No camera and no photo access: say so (it used to do nothing, a dead button).
      if (!res) {
        setSnap({ error: "DOSR-AI can't reach your camera or photos. Turn access on in Settings, or type it.", settings: true });
        return;
      }
      if (res.canceled || !res.assets?.[0]) return;
      setSnap('busy');
      // 1024 px wide is plenty to tell rice from quinoa, and keeps the upload small.
      const small = await ImageManipulator.manipulateAsync(res.assets[0].uri, [{ resize: { width: 1024 } }], {
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });
      const r = await photoToText(small.base64 ?? '', 'image/jpeg');
      if (!r.ok) {
        const f = aiFail(r.reason, isPaid);
        setSnap({ error: f.text, paywall: f.paywall });
        return;
      }
      if (!r.data) {
        setSnap({ error: "Couldn't spot any food in that photo. Try again closer up, or type it." });
        return;
      }
      haptic('success');
      setTextKeep(textNow.current.trim() ? `${textNow.current.trim()}, ${r.data}` : r.data);
      setSnap('done');
    } catch {
      setSnap({ error: 'Something went wrong with that photo. Try again, or type it.' });
    }
  };

  // Opened from a Snap it button: straight to the camera, once.
  const snapped = useRef(false);
  useEffect(() => {
    if (params.snap !== '1' || snapped.current) return;
    snapped.current = true;
    snapIt();
  }, [params.snap]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- parseOnce reads the same two inputs
  const parsed = useMemo(() => parseOnce(text), [text, nutritionCustomFoods]);
  const items: Item[] = [
    ...parsed.map((p, i) => ({ p, i })),
    ...extras.map((e, j) => ({ p: { text: e.food.name, food: e.food, servings: e.servings, guessedSize: false } as Parsed, i: EXTRA_BASE + j })),
  ]
    .map(({ p, i }) => (edits[i] === null ? null : { ...p, ...(edits[i] ?? {}), i }))
    .filter((x): x is Item => !!x);
  const matched = items.filter((x) => x.food && x.servings > 0);
  const target: MealState | undefined = n.meals.find((m) => m.id === meal);
  const after = matched.reduce((s, x) => addTotals(s, totalsOf(x.food!, x.servings)), target?.eaten ?? ZERO);
  const fit = target && target.target.cal > 0 ? after.cal / target.target.cal : 1;
  const verdict = fit > 1.1 ? { text: 'Over', color: A.amber } : fit < 0.9 ? { text: 'Under', color: A.gray } : { text: 'On target', color: k.accent };

  const step = (x: Item, dir: 1 | -1) => {
    const s = stepOf(x.food!);
    const next = x.servings + dir * s;
    // Stepping below half a portion takes the item off the list (the plate does the same).
    if (next < s * 0.5) setEdits((e) => ({ ...e, [x.i]: null }));
    else setEdits((e) => ({ ...e, [x.i]: { ...(e[x.i] ?? {}), servings: next, guessedSize: false } }));
  };

  const logged = useRef(false);
  const logAll = () => {
    if (!meal || logged.current) return;
    logged.current = true;
    for (const x of matched) n.addFood(x.food!, meal, x.servings);
    win.small({ title: `${matched.length} logged`, icon: 'flame' });
    router.back();
  };
  const openPlate = () => {
    const q = [meal ? `meal=${meal}` : '', params.date ? `date=${params.date}` : ''].filter(Boolean).join('&');
    router.push(`/more/plate${q ? `?${q}` : ''}` as never);
  };

  const swapItem = swap === null ? undefined : items.find((x) => x.i === swap);
  const itemCount = `${items.length} item${items.length === 1 ? '' : 's'}`;
  const logLabel = matched.length ? `Log ${matched.length} item${matched.length === 1 ? '' : 's'}` : 'Type what you ate';

  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop shows in the strip above the sheet.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      {/* The dim page behind the sheet */}
      <View style={{ height: 70 }} />
      {/* SHEET */}
      <View style={{ flex: 1, backgroundColor: k.card, borderWidth: 2, borderBottomWidth: 0, borderColor: k.line, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, paddingTop: SPACE.md, gap: SPACE.md }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: k.line, alignSelf: 'center' }} />
        <View style={{ paddingHorizontal: 20 /* own geometry: screen gutter 20 */ }}>
          <SheetTitle title="Quick log" sub="Say it, type it, snap it. We sort it out." onClose={() => router.back()} />
        </View>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 170 /* own geometry: scroll-end clearance */, gap: SPACE.md }} keyboardShouldPersistTaps="handled">
          {/* which meal */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginRight: -20 /* own geometry: edge bleed, pairs with paddingRight 20 */ }} contentContainerStyle={{ gap: SPACE.sm, paddingRight: 20 /* own geometry: pairs with the -20 edge bleed */ }}>
            {n.meals.map((m) => {
              const on = m.id === meal;
              const label =
                m.status === 'now' && !mealLogged(m) ? `${m.label} · now` : mealLogged(m) ? `${m.label} ✓` : m.kind === 'snack' ? m.label : `${m.label} · ${clock(m.time)}`;
              const lifts = m.kind === 'pre' || m.kind === 'post';
              if (!on && m.status === 'done')
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      haptic('light');
                      setMeal(m.id);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: false }}
                    style={{ height: 38, paddingHorizontal: 14 /* own geometry: matches the kit Chip at 38 */, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line2, justifyContent: 'center' }}
                  >
                    <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.dim }}>{label}</Text>
                  </Pressable>
                );
              return (
                <Chip
                  key={m.id}
                  label={label}
                  on={on}
                  color="white"
                  height={38}
                  onPress={() => setMeal(m.id)}
                  left={lifts ? <Dumbbell color={on ? A.ink : k.white} /> : undefined}
                  style={{ gap: SPACE.sm }}
                />
              );
            })}
            <Chip label="+ New" height={38} onPress={() => router.push('/more/nutrition-goals' as never)} accessibilityLabel="Add a meal in Goals" />
          </ScrollView>

          {/* input */}
          <NoteBox minHeight={92} style={{ borderRadius: RADIUS.lg, borderColor: focused || text ? k.white : k.line }}>
            <AppTextInput
              maxLength={1000}
              value={text}
              onChangeText={setTextKeep}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              multiline
              autoFocus
              placeholder="“two scoops of rice, a banana and a scoop of whey”"
              placeholderTextColor={A.muted}
              style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 22, padding: 0, minHeight: 66, textAlignVertical: 'top' }}
            />
          </NoteBox>

          {/* input modes: snap · say · scan */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md }}>
            <ModeSquare label="Snap it: take a photo of your food" onPress={() => void snapIt()}>
              {snap === 'busy' ? <ShutterLoader size={16} /> : <SnapIcon color={k.white} />}
            </ModeSquare>
            {voice.available && <VoiceButton listening={voice.listening} onPress={() => (voice.listening ? voice.stop() : void voice.start(text))} />}
            <ModeSquare label="Scan a barcode" onPress={() => setScan(true)}>
              <ScanIcon color={k.white} />
            </ModeSquare>
          </View>
          <VoiceStatus listening={voice.listening} error={voice.error} />
          {snap === 'busy' && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Looking…</Text>}
          {snap === 'done' && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>From your photo. Sizes are estimates, so check them.</Text>}
          {typeof snap === 'object' && (
            <View style={{ alignItems: 'center', gap: SPACE.sm }}>
              <Text style={{ fontSize: SIZE.sm, lineHeight: 16, ...BOLD, color: k.text, textAlign: 'center' }}>{snap.error}</Text>
              {snap.paywall && <Btn label="See Pro" kind="primary" size="md" onPress={() => void presentPaywall()} style={{ alignSelf: 'stretch' }} />}
              {snap.settings && <Btn label="Open Settings" size="md" onPress={() => void Linking.openSettings()} style={{ alignSelf: 'stretch' }} />}
            </View>
          )}

          {/* parsed */}
          {items.length > 0 && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>We heard · tap anything to fix</Text>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{itemCount}</Text>
              </View>
              {items.map((x) => {
                const food = x.food;
                const pantry = food ? !!kitchen.inPantry(food) : false;
                const t = food ? totalsOf(food, x.servings) : null;
                return (
                  <View key={x.i} style={{ marginTop: SPACE.xs, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
                    {food && (pantry || x.guessedSize || x.unsure) && (
                      <Tag
                        text={x.unsure ? 'check this · tap' : x.guessedSize ? 'guessed size · tap' : 'from pantry'}
                        color={x.unsure || x.guessedSize ? A.amber : k.accent}
                        textColor={A.ink}
                        style={{ position: 'absolute', top: -12, right: 12, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm }}
                      />
                    )}
                    <Pressable onPress={() => setSwap(x.i)} accessibilityRole="button" accessibilityLabel={food ? `Change ${food.name}` : `Pick a food for ${x.text}`} feel="dim" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                      {food ? <Sticker id={stickerFor(food)} size={40} /> : <View style={{ width: 40, height: 40 }} />}
                      <View style={{ flex: 1, gap: SPACE.xs }}>
                        {food && t ? (
                          <>
                            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
                              {food.name}
                            </Text>
                            <Text style={{ fontSize: 11.5 /* own geometry: one-line amount beside steppers, the cal number must not truncate */, ...MONO, color: A.muted }} numberOfLines={1}>
                              {amountLabel(food, x.servings)} · {round(t.cal)} cal ·{' '}
                              {MACROS.map((m) => (
                                <Text key={m.k} style={{ color: m.color }}>
                                  {m.letter} {round(t[m.k])}
                                  {m.k === 'f' ? '' : ' '}
                                </Text>
                              ))}
                            </Text>
                          </>
                        ) : (
                          <>
                            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
                              “{x.text}”
                            </Text>
                            <Text style={{ fontSize: SIZE.xs, ...MONO, color: k.accent }}>No match · tap to pick it</Text>
                          </>
                        )}
                      </View>
                    </Pressable>
                    {food ? (
                      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                        {([-1, 1] as const).map((dir) => (
                          <Pressable
                            key={dir}
                            onPress={() => {
                              haptic('light');
                              step(x, dir);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={dir === 1 ? 'More' : 'Less'}
                            hitSlop={4}
                            style={{ width: 34, height: 34, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Text style={{ fontSize: 16 /* own geometry: glyph in the 34 px stepper */, ...BOLD, color: k.white }}>{dir === 1 ? '+' : '−'}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : (
                      <Pressable onPress={() => setEdits((e) => ({ ...e, [x.i]: null }))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove" style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="x" size={14} color={A.muted} strokeWidth={2.6} />
                      </Pressable>
                    )}
                  </View>
                );
              })}

              {/* effect on the meal */}
              {/* "after this" compares with targets: only when they're real (11-18). */}
              {target && n.hasTargets && matched.length > 0 && (
                <View style={{ gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>{target.label} after this</Text>
                    <Tag text={verdict.text} color={verdict.color} textColor={A.ink} style={{ borderRadius: RADIUS.sm }} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                    <View style={{ flex: 1.1, gap: 1 }}>
                      <Text style={{ fontSize: 16 /* own geometry: four-up columns, calories never shrink */, ...MONO, color: k.white }}>
                        {round(after.cal)}
                        <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}> / {round(target.target.cal)}</Text>
                      </Text>
                      <Text style={{ fontSize: 10.5 /* own geometry: four-up columns */, ...BOLD, color: A.muted }}>calories</Text>
                    </View>
                    {MACROS.map((m) => (
                      <View key={m.k} style={{ flex: 1, gap: 1 }}>
                        <Text style={{ fontSize: 16 /* own geometry: four-up columns, macro grams never shrink */, ...MONO, color: m.color }}>
                          {round(after[m.k])}
                          <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}> / {round(target.target[m.k])}</Text>
                        </Text>
                        <Text style={{ fontSize: 10.5 /* own geometry: four-up columns */, ...BOLD, color: A.muted }}>{m.l.toLowerCase()}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </>
          )}
          {/* The Eat home's next lesson, last and quiet (Learn families B, 12-05) */}
          <FamilyLessonRow family="food" />
        </ScrollView>
        <Footer style={{ backgroundColor: k.card, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}>
          {matched.length > 0 && <Btn label={logLabel} kind="primary" size="xl" onPress={logAll} />}
          <Btn label="Open on the plate instead" kind="secondary" size="lg" onPress={openPlate} />
        </Footer>
      </View>

      {swap !== null && (
        <FoodSheet
          mealLabel={target?.label ?? 'Meal'}
          macro={swapItem?.food ? dominantMacro(swapItem.food) : 'p'}
          target={n.hasTargets ? target?.target ?? ZERO : ZERO}
          eaten={target?.eaten ?? ZERO}
          recent={n.recentFoods}
          favorites={n.favorites}
          addLabel="Use this"
          onClose={() => setSwap(null)}
          onAdd={(food, servings) => {
            setEdits((e) => ({ ...e, [swap]: { food, servings, guessedSize: false, unsure: false } }));
            setSwap(null);
          }}
        />
      )}
      {scan && (
        <FoodSheet
          mealLabel={target?.label ?? 'Meal'}
          macro="p"
          target={n.hasTargets ? target?.target ?? ZERO : ZERO}
          eaten={target?.eaten ?? ZERO}
          recent={n.recentFoods}
          favorites={n.favorites}
          startOnScan
          addLabel="Add to the list"
          onClose={() => setScan(false)}
          onAdd={(food, servings) => {
            haptic('success');
            setExtras((xs) => [...xs, { food, servings }]);
            setScan(false);
          }}
        />
      )}
    </SafeAreaView>
    </View>
  );
}
