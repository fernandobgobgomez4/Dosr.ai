// Quick log, lite — app/more/quick-log.tsx in a sheet, on the current meal:
// the meal chips, the "say it how you'd say it" box (same matcher,
// lib/quickParse), Snap · Say · Scan, the "We heard" rows with their stickers,
// sizes and − / +, the guessed-size tag, and "<meal> after this" with the
// tilted plate filling by macro. Snap and Scan hand off to the full tools
// (camera + AI on Quick log, the barcode panel), since they need their screens.
import React, { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Pressable } from '../../Pressable';
import { Icon } from '../../Icon';
import { A, BOLD, Chip, MONO, NoteBox, Tag, round, useKit } from '../../nutrition/kit';
import { PlateCard, Sticker, stickerFor } from '../../nutrition/plate';
import { amountLabel, stepOf } from '../../nutrition/amount';
import { LiteSheet } from '../LiteSheet';
import { currentMeal } from '../HandSheets';
import { useWinFeedback } from '../../winFeedback';
import { haptic } from '../../../lib/haptics';
import { useAppData } from '../../../lib/AppDataContext';
import { parseQuickLog, type Parsed } from '../../../lib/quickParse';
import { MACROS, ZERO, addTotals, dominantMacro, timeLabel, totalsOf, useNutrition } from '../../../lib/nutritionPlan';
import { fonts } from '../../../lib/theme';

const clock = (hhmm: string) => timeLabel(hhmm).replace(/[ap]$/, '');
type Item = Parsed & { i: number };

export function QuickLogLite({ onClose, onScan, above }: { onClose: () => void; onScan: () => void; above?: React.ReactNode }) {
  const k = useKit();
  const router = useRouter();
  const win = useWinFeedback();
  const n = useNutrition();
  const { nutritionCustomFoods } = useAppData();
  const [meal, setMeal] = useState(currentMeal(n.meals)?.id);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [edits, setEdits] = useState<Record<number, Partial<Parsed> | null>>({});
  const [voiceHint, setVoiceHint] = useState(false);

  const parsed = useMemo(() => parseQuickLog(text, nutritionCustomFoods), [text, nutritionCustomFoods]);
  const items: Item[] = parsed
    .map((p, i) => (edits[i] === null ? null : { ...p, ...(edits[i] ?? {}), i }))
    .filter((x): x is Item => !!x);
  const matched = items.filter((x) => x.food && x.servings > 0);
  const target = n.meals.find((m) => m.id === meal);
  const after = matched.reduce((s, x) => addTotals(s, totalsOf(x.food!, x.servings)), target?.eaten ?? ZERO);
  const fit = target && target.target.cal > 0 ? after.cal / target.target.cal : 1;
  const verdict = fit > 1.1 ? { text: 'Over', color: A.amber } : fit < 0.9 ? { text: 'Under', color: A.gray } : { text: 'On target', color: k.accent };
  const stickers = matched.slice(0, 2).map((x, j) => ({ id: stickerFor(x.food!), macro: dominantMacro(x.food!), key: `${x.i}-${j}` }));

  const step = (x: Item, dir: 1 | -1) => {
    const s = stepOf(x.food!);
    const next = x.servings + dir * s;
    if (next < s * 0.5) setEdits((e) => ({ ...e, [x.i]: null }));
    else setEdits((e) => ({ ...e, [x.i]: { ...(e[x.i] ?? {}), servings: next, guessedSize: false } }));
  };
  const logAll = () => {
    if (!meal || !matched.length) return;
    for (const x of matched) n.addFood(x.food!, meal, x.servings);
    win.small({ title: `${matched.length} logged`, body: target ? `on ${target.label.toLowerCase()}` : undefined, icon: 'flame' });
    onClose();
  };

  return (
    <LiteSheet
      look="kit"
      title="Quick log"
      sub={target ? `${target.label} · ${round(target.target.cal).toLocaleString()} kcal planned` : undefined}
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
            style={{ height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: matched.length ? k.accent : k.tile, borderWidth: matched.length ? 0 : 2, borderColor: k.line, borderBottomWidth: 5, borderBottomColor: matched.length ? k.accentEdge : k.line }}
          >
            <Text style={{ fontSize: 17, ...BOLD, color: matched.length ? k.onAccent : A.dim }}>
              {matched.length ? `Log ${matched.length} item${matched.length === 1 ? '' : 's'}` : 'Type what you ate'}
            </Text>
          </Pressable>
        </>
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {n.meals.map((m) => (
          <Chip
            key={m.id}
            label={`${m.label} ${clock(m.time)}`}
            on={m.id === meal}
            color="white"
            height={38}
            onPress={() => setMeal(m.id)}
            right={m.status === 'done' ? <Icon name="check" size={11} color={m.id === meal ? A.ink : A.muted} strokeWidth={3} /> : undefined}
          />
        ))}
      </View>

      <NoteBox minHeight={92} style={{ borderRadius: 16, borderColor: focused || text ? k.white : k.line }}>
        <TextInput
          maxLength={1000}
          value={text}
          onChangeText={(v) => {
            setText(v);
            setEdits({});
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline
          placeholder="“two scoops of rice, a banana and a scoop of whey”"
          placeholderTextColor={A.muted}
          style={{ fontSize: 15, ...BOLD, color: k.white, lineHeight: 22, padding: 0, minHeight: 66, textAlignVertical: 'top' }}
        />
      </NoteBox>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Mode label="Snap it: take a photo of your food" onPress={() => { onClose(); setTimeout(() => router.push({ pathname: '/more/quick-log', params: { snap: '1' } } as never), 300); }}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.4} strokeLinecap="round">
            <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2" />
            <Circle cx={12} cy={12} r={3.5} />
          </Svg>
        </Mode>
        <Pressable
          onPress={() => { haptic('light'); setVoiceHint(true); }}
          accessibilityRole="button"
          accessibilityLabel="Say it (voice is coming)"
          style={{ width: 74, height: 74, borderRadius: 37, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={k.onAccent} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <Rect x={9} y={3} width={6} height={11} rx={3} />
            <Path d="M5 11a7 7 0 0014 0M12 18v3" />
          </Svg>
        </Pressable>
        <Mode label="Scan a barcode" onPress={onScan}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.4} strokeLinecap="round">
            <Path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 9v6M12 9v6M16 9v6" />
          </Svg>
        </Mode>
      </View>
      {voiceHint && <Text style={{ fontSize: 12, ...BOLD, color: A.muted, textAlign: 'center' }}>Voice is coming</Text>}

      {items.length > 0 && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>We heard · use − / + to fix the size</Text>
            <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>{items.length} item{items.length === 1 ? '' : 's'}</Text>
          </View>
          {items.map((x) => {
            const food = x.food;
            const t = food ? totalsOf(food, x.servings) : null;
            return (
              <View key={x.i} style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
                {food && x.guessedSize && (
                  <Tag text="guessed size" color={A.amber} textColor={A.ink} style={{ position: 'absolute', top: -12, right: 12, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 7 }} />
                )}
                {food ? <Sticker id={stickerFor(food)} size={40} /> : <View style={{ width: 40, height: 40 }} />}
                <View style={{ flex: 1, gap: 3 }}>
                  {food && t ? (
                    <>
                      <Text style={{ fontSize: 14, ...BOLD, color: k.white }} numberOfLines={1}>{food.name}</Text>
                      <Text style={{ fontSize: 11.5, ...MONO, color: A.muted }}>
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
                      <Text style={{ fontSize: 14, ...BOLD, color: k.white }} numberOfLines={1}>“{x.text}”</Text>
                      <Text style={{ fontSize: 11.5, ...MONO, color: k.accent }}>No match · try other words</Text>
                    </>
                  )}
                </View>
                {food ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {([-1, 1] as const).map((dir) => (
                      <Pressable
                        key={dir}
                        onPress={() => { haptic('light'); step(x, dir); }}
                        accessibilityRole="button"
                        accessibilityLabel={dir === 1 ? 'More' : 'Less'}
                        hitSlop={4}
                        style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text style={{ fontSize: 16, ...BOLD, color: k.white }}>{dir === 1 ? '+' : '−'}</Text>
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

          {target && matched.length > 0 && (
            <View style={{ gap: 8, paddingVertical: 14, paddingHorizontal: 14, borderRadius: 16, backgroundColor: k.tile }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 13, ...BOLD, color: k.white }}>{target.label} after this</Text>
                <Tag text={verdict.text} color={verdict.color} textColor={A.ink} style={{ borderRadius: 8 }} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <PlateCard target={target.target} eaten={after} width={128} stickers={stickers} />
                <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
                  {[{ k: 'cal' as const, l: 'calories', c: k.white }, ...MACROS.map((m) => ({ k: m.k, l: m.l.toLowerCase(), c: m.color }))].map((x) => (
                    <View key={x.k} style={{ width: '50%', gap: 1 }}>
                      <Text style={{ fontSize: 15, ...MONO, color: x.c }}>
                        {round(after[x.k])}
                        <Text style={{ fontSize: 11, color: A.muted, fontFamily: fonts.regular }}> / {round(target.target[x.k])}</Text>
                      </Text>
                      <Text style={{ fontSize: 10.5, ...BOLD, color: A.muted }}>{x.l}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          )}
        </>
      )}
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
      style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' }}
    >
      {children}
    </Pressable>
  );
}
