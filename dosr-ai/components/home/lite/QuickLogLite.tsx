// Quick log, lite — app/more/quick-log.tsx in a sheet, on the current meal:
// the meal chips, the "say it how you'd say it" box (same matcher,
// lib/quickParse), Snap · Say · Scan, the "We heard" rows with their stickers,
// sizes and − / +, the guessed-size tag, and "<meal> after this" with the
// tilted plate filling by macro. Snap and Scan hand off to the full tools
// (camera + AI on Quick log, the barcode panel), since they need their screens.
import React, { useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { Pressable } from '../../Pressable';
import { Icon } from '../../Icon';
import { A, BOLD, Chip, MONO, NoteBox, Tag, round, useKit } from '../../nutrition/kit';
import { PlateCard, Sticker, stickerFor } from '../../nutrition/plate';
import { amountLabel, stepOf } from '../../nutrition/amount';
import { LiteSheet } from '../LiteSheet';
import { FamilyLessonRow } from '../../learn/FamilyLessonRow';
import { currentMeal } from '../HandSheets';
import { useWinFeedback } from '../../winFeedback';
import { haptic } from '../../../lib/haptics';
import { useAppData } from '../../../lib/AppDataContext';
import { parseQuickLog, type Parsed } from '../../../lib/quickParse';
import { useDictation } from '../../../lib/voice';
import { VoiceButton, VoiceStatus } from '../../nutrition/VoiceButton';
import { MACROS, ZERO, addTotals, dominantMacro, timeLabel, totalsOf, useNutrition, mealLogged } from '../../../lib/nutritionPlan';
import { fonts, RADIUS, SIZE, SPACE } from '../../../lib/theme';

import { AppTextInput } from '../../Input';
const clock = (hhmm: string) => timeLabel(hhmm).replace(/[ap]$/, '');
type Item = Parsed & { i: number };
// Foods picked from the Recent row sit in the same list as typed ones; their
// indexes start here so they never collide with the parsed lines' edits.
const PICK = 1000;
const RECENT_CHIPS = 12;

export function QuickLogLite({ onClose, onScan, above }: { onClose: () => void; onScan: (mealId?: string) => void; above?: React.ReactNode }) {
  const k = useKit();
  const router = useRouter();
  const win = useWinFeedback();
  const n = useNutrition();
  const { nutritionCustomFoods, nutritionLogs } = useAppData();
  const [meal, setMeal] = useState(currentMeal(n.meals)?.id);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [edits, setEdits] = useState<Record<number, Partial<Parsed> | null>>({});
  // Recent row (11-11): favorites first, then what you logged last, each at the
  // amount you had last time. Tapping one adds it to the list below; Log saves.
  const [picked, setPicked] = useState<Parsed[]>([]);
  const recentRow = useMemo(() => {
    const lastServings = new Map<string, number>();
    for (const l of nutritionLogs) if (l.servings > 0) lastServings.set(l.foodId, l.servings);
    const byId = new Map(n.recentFoods.map((f) => [f.id, f]));
    const favs = n.favorites.map((id) => byId.get(id)).filter((f): f is NonNullable<typeof f> => !!f);
    const seen = new Set<string>();
    return [...favs, ...n.recentFoods]
      .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)))
      .slice(0, RECENT_CHIPS)
      .map((food) => ({ food, servings: lastServings.get(food.id) ?? 1, fav: n.favorites.includes(food.id) }));
  }, [nutritionLogs, n.recentFoods, n.favorites]);
  const pickedIds = new Set(picked.map((p) => p.food?.id));
  // Say it (11-10): dictates into the box, parsed like typing (lib/voice.ts).
  const voice = useDictation((t) => setTextKeep(t.slice(0, 1000)));

  // New text keeps each − / + fix on the same item (the full Quick log's rule, audit 11-18; C1 #13):
  // picks carry over by the chunk's own words, so typing ", banana" no longer resets the rice.
  // The same textNow ref + parseOnce as app/more/quick-log.tsx: `before` is the text as last typed,
  // not as last rendered, and a keystroke parses once.
  const textNow = useRef(text);
  const lastParse = useRef<{ text: string; foods: typeof nutritionCustomFoods; out: Parsed[] } | null>(null);
  const parseOnce = (t: string) => {
    const c = lastParse.current;
    if (c && c.text === t && c.foods === nutritionCustomFoods) return c.out;
    const out = parseQuickLog(t, nutritionCustomFoods);
    lastParse.current = { text: t, foods: nutritionCustomFoods, out };
    return out;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- parseOnce reads the same two inputs
  const parsed = useMemo(() => parseOnce(text), [text, nutritionCustomFoods]);
  const setTextKeep = (next: string) => {
    const before = parseOnce(textNow.current).map((p) => p.text.toLowerCase());
    const after = parseOnce(next).map((p) => p.text.toLowerCase());
    textNow.current = next;
    setText(next);
    setEdits((prev) => {
      const out: Record<number, Partial<Parsed> | null> = {};
      const used = new Set<number>();
      for (const [key, v] of Object.entries(prev)) {
        const words = before[Number(key)];
        if (words == null) continue;
        const j = after.findIndex((w, idx) => w === words && !used.has(idx));
        if (j >= 0) {
          used.add(j);
          out[j] = v;
        }
      }
      return out;
    });
  };
  const items: Item[] = [
    ...picked.map((p, j) => ({ ...p, i: PICK + j })),
    ...parsed.map((p, i) => (edits[i] === null ? null : { ...p, ...(edits[i] ?? {}), i })).filter((x): x is Item => !!x),
  ];
  const matched = items.filter((x) => x.food && x.servings > 0);
  const target = n.meals.find((m) => m.id === meal);
  const after = matched.reduce((s, x) => addTotals(s, totalsOf(x.food!, x.servings)), target?.eaten ?? ZERO);
  const fit = target && target.target.cal > 0 ? after.cal / target.target.cal : 1;
  const verdict = fit > 1.1 ? { text: 'Over', color: A.amber } : fit < 0.9 ? { text: 'Under', color: A.gray } : { text: 'On target', color: k.accent };
  const stickers = matched.slice(0, 2).map((x, j) => ({ id: stickerFor(x.food!), macro: dominantMacro(x.food!), key: `${x.i}-${j}` }));

  const step = (x: Item, dir: 1 | -1) => {
    const s = stepOf(x.food!);
    const next = x.servings + dir * s;
    if (x.i >= PICK) {
      const j = x.i - PICK;
      setPicked((all) => (next < s * 0.5 ? all.filter((_, q) => q !== j) : all.map((p, q) => (q === j ? { ...p, servings: next } : p))));
    } else if (next < s * 0.5) setEdits((e) => ({ ...e, [x.i]: null }));
    else setEdits((e) => ({ ...e, [x.i]: { ...(e[x.i] ?? {}), servings: next, guessedSize: false } }));
  };
  const logged = useRef(false);
  const logAll = () => {
    if (!meal || !matched.length || logged.current) return;
    logged.current = true;
    for (const x of matched) n.addFood(x.food!, meal, x.servings);
    win.small({ title: `${matched.length} logged`, body: target ? `on ${target.label.toLowerCase()}` : undefined, icon: 'flame' });
    onClose();
  };

  return (
    <LiteSheet
      look="kit"
      title="Quick log"
      sub={target ? (n.hasTargets ? `${target.label} · ${round(target.target.cal).toLocaleString()} kcal planned` : target.label) : undefined}
      onClose={onClose}
      above={above}
      // No button until there's something to log: an empty "Type what you ate"
      // button read as tappable and did nothing (11-09). The box above is the input.
      footer={
        matched.length === 0 ? undefined : <>
          <Pressable
            onPress={logAll}
            disabled={!matched.length}
            accessibilityRole="button"
            style={{ height: 58, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: matched.length ? k.accent : k.tile, borderWidth: matched.length ? 0 : 2, borderColor: k.line, borderBottomWidth: 5, borderBottomColor: matched.length ? k.accentEdge : k.line }}
          >
            <Text style={{ fontSize: SIZE.lg, ...BOLD, color: matched.length ? k.onAccent : A.dim }}>
              {matched.length ? `Log ${matched.length} item${matched.length === 1 ? '' : 's'}` : 'Type what you ate'}
            </Text>
          </Pressable>
        </>
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
        {n.meals.map((m) => (
          <Chip
            key={m.id}
            label={`${m.label} ${clock(m.time)}`}
            on={m.id === meal}
            color="white"
            height={38}
            onPress={() => setMeal(m.id)}
            right={mealLogged(m) ? <Icon name="check" size={11} color={m.id === meal ? A.ink : A.muted} strokeWidth={3} /> : undefined}
          />
        ))}
      </View>

      <NoteBox minHeight={92} style={{ borderRadius: RADIUS.lg, borderColor: focused || text ? k.white : k.line }}>
        <AppTextInput
          maxLength={1000}
          value={text}
          onChangeText={setTextKeep}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline
          placeholder="“two scoops of rice, a banana and a scoop of whey”"
          placeholderTextColor={A.muted}
          style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 22, padding: 0, minHeight: 66, textAlignVertical: 'top' }}
        />
      </NoteBox>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.lg }}>
        <Mode label="Snap it: take a photo of your food" onPress={() => { onClose(); setTimeout(() => router.push({ pathname: '/more/quick-log', params: { snap: '1', ...(meal ? { meal } : {}), ...(text.trim() ? { text } : {}) } } as never), 300); }}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.4} strokeLinecap="round">
            <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2" />
            <Circle cx={12} cy={12} r={3.5} />
          </Svg>
        </Mode>
        {voice.available && <VoiceButton listening={voice.listening} onPress={() => (voice.listening ? voice.stop() : void voice.start(text))} />}
        <Mode label="Scan a barcode" onPress={() => onScan(meal)}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.4} strokeLinecap="round">
            <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 9v6M12 9v6M16 9v6" />
          </Svg>
        </Mode>
      </View>
      <VoiceStatus listening={voice.listening} error={voice.error} />

      {recentRow.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Recent · tap to add</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: SPACE.sm, paddingRight: SPACE.sm }}>
            {recentRow.map(({ food, servings, fav }) => {
              const on = pickedIds.has(food.id);
              return (
                <Chip
                  key={food.id}
                  label={food.name.length > 24 ? `${food.name.slice(0, 23).trimEnd()}…` : food.name}
                  on={on}
                  color="white"
                  height={38}
                  accessibilityLabel={on ? `${food.name}, added` : `Add ${food.name}, ${amountLabel(food, servings)}`}
                  left={<Sticker id={stickerFor(food)} size={22} />}
                  right={fav ? <Icon name="star" size={10} color={on ? A.ink : A.amber} strokeWidth={2.6} /> : undefined}
                  onPress={() => {
                    if (on) setPicked((all) => all.filter((p) => p.food?.id !== food.id));
                    else setPicked((all) => [...all, { text: food.name, food, servings, guessedSize: false }]);
                  }}
                />
              );
            })}
          </ScrollView>
        </View>
      )}

      {items.length > 0 && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{text.trim() ? 'We heard' : 'Adding'} · use − / + to fix the size</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{items.length} item{items.length === 1 ? '' : 's'}</Text>
          </View>
          {items.map((x) => {
            const food = x.food;
            const t = food ? totalsOf(food, x.servings) : null;
            return (
              <View key={x.i} style={{ marginTop: SPACE.xs, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
                {food && (x.guessedSize || x.unsure) && (
                  <Tag text={x.unsure ? 'check this' : 'guessed size'} color={A.amber} textColor={A.ink} style={{ position: 'absolute', top: -12, right: 12, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm }} />
                )}
                {food ? <Sticker id={stickerFor(food)} size={40} /> : <View style={{ width: 40, height: 40 }} />}
                <View style={{ flex: 1, gap: SPACE.xs }}>
                  {food && t ? (
                    <>
                      <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>{food.name}</Text>
                      <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }}>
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
                      <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>“{x.text}”</Text>
                      <Text style={{ fontSize: SIZE.xs, ...MONO, color: k.accent }}>No match · try other words</Text>
                    </>
                  )}
                </View>
                {food ? (
                  <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                    {([-1, 1] as const).map((dir) => (
                      <Pressable
                        key={dir}
                        onPress={() => { haptic('light'); step(x, dir); }}
                        accessibilityRole="button"
                        accessibilityLabel={dir === 1 ? 'More' : 'Less'}
                        hitSlop={4}
                        style={{ width: 34, height: 34, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{dir === 1 ? '+' : '−'}</Text>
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

          {/* "Lunch after this" compares with targets: only when they have real ones. */}
          {target && n.hasTargets && matched.length > 0 && (
            <View style={{ gap: SPACE.sm, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>{target.label} after this</Text>
                <Tag text={verdict.text} color={verdict.color} textColor={A.ink} style={{ borderRadius: RADIUS.sm }} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                <PlateCard target={target.target} eaten={after} width={128} stickers={stickers} />
                <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: SPACE.sm }}>
                  {[{ k: 'cal' as const, l: 'calories', c: k.white }, ...MACROS.map((m) => ({ k: m.k, l: m.l.toLowerCase(), c: m.color }))].map((x) => (
                    <View key={x.k} style={{ width: '50%', gap: 1 }}>
                      <Text style={{ fontSize: SIZE.md, ...MONO, color: x.c }}>
                        {round(after[x.k])}
                        <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}> / {round(target.target[x.k])}</Text>
                      </Text>
                      <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{x.l}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          )}
        </>
      )}
      {/* The Eat home's next lesson, last and quiet (Learn families B, 12-05) */}
      <FamilyLessonRow family="food" onLeave={onClose} />
    </LiteSheet>
  );
}

function Mode({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => { haptic('light'); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 54, height: 54, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' }}
    >
      {children}
    </Pressable>
  );
}
