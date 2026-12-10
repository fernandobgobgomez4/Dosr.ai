// A logged meal, the full picture (C3 "Grouped list", food lab round 3, Fernando's pick 12-08).
// Opens from a logged meal row on the Food page. Top to bottom: the meal's foods with − / +,
// one strip with calories and P / C / F, then Fats · Carbs · Minerals · Vitamins (· Other) as
// sunken tiles, term left and amount right. Amounts only: no %DV, no targets, nothing that
// judges. A nutrient no food reported shows "—", never 0; one only some foods reported shows
// "≥ sum" (a partial total). Any term opens a short fact.
// The last line says where the numbers came from (lib/nutrientFacts.ts nutSourceLine).
// The whole day (E5, 12-08: tap the Q card on the Food page) is the same sheet, read-only: every
// log of the day, no food rows or steppers (those stay per meal), no Add button.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { A, BOLD, MONO, Btn, Sheet, SheetTitle, useKit } from './kit';
import { Sticker, stickerFor } from './plate';
import { amountLabel, stepOf } from './amount';
import { NUTRIENTS, NUTRIENT_KEYS, itemsNut, logNut, type NutrientKey } from '../../lib/foodNutrients';
import { FACT_SOURCE, NUTRIENT_FACTS, NUTRIENT_GROUPS, nutSourceLine } from '../../lib/nutrientFacts';
import { MACROS, type LoggedItem, type Totals } from '../../lib/nutritionPlan';
import { useTheme } from '../../lib/ThemeContext';
import { partColors, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { FOOD_DB, type Food, type FoodLog } from '../../lib/foods';
import { alternatesFor } from '../../lib/alternates';
import { swapServings } from '../../lib/quickParse';
import { useFoodSetup } from '../../lib/AppDataContext';
import { RowAlternates } from './RowAlternates';

/** An amount in its own unit: one decimal under 10, whole above. */
function fmt(v: number) {
  if (v === 0) return '0';
  if (v < 0.1) return v < 0.01 ? '<0.01' : v.toFixed(2);
  return v < 10 ? String(Math.round(v * 10) / 10) : Math.round(v).toLocaleString();
}

type Props = {
  /** A meal (MealState fits), or the whole day: its title, its logs and their totals. */
  meal: { label: string; items: LoggedItem[]; eaten: Totals };
  onClose: () => void;
  /** "Add to <meal>": the page closes this and opens Quick log on the meal. Left out = no footer (the day). */
  onAdd?: () => void;
  /** The food rows with − / +. Left out = read-only totals (the day). */
  setServings?: (logId: string, servings: number) => void;
  restoreLog?: (log: FoodLog) => void;
  /** E11 (his D7 pick C1): tap a food → the same alternates as Quick log; one tap swaps it, amount kept. */
  swapFood?: (log: FoodLog, food: Food, servings: number) => void;
  putLog?: (log: FoodLog) => void;
  /** "Search every food" under a food: the page closes this and opens search to swap that entry. */
  onSearchSwap?: (item: LoggedItem) => void;
};

export function MealSheet({ meal, onClose, onAdd, setServings, restoreLog, swapFood, putLog, onSearchSwap }: Props) {
  const k = useKit();
  const { accentKey } = useTheme();
  const food = partColors(accentKey).food;
  const [open, setOpen] = useState<NutrientKey | null>(null);
  // The one food row showing its alternates (one at a time, like Quick log).
  const [openRow, setOpenRow] = useState<string | null>(null);
  const totals = itemsNut(meal.items);
  // A key some foods reported and some didn't is a partial sum: marked on its row and in the source line.
  const gaps = NUTRIENT_KEYS.some((key) => totals.lacking[key] > 0 && totals.lacking[key] < totals.entries);
  const source = nutSourceLine(meal.items.map((i) => ({ food: i.food, has: !!logNut(i.log, i.food) })), gaps);
  const n = meal.items.length;
  const r0 = (v: number) => Math.round(v);
  return (
    <Sheet
      onClose={onClose}
      top="full"
      footer={onAdd ? <Btn label={`Add to ${meal.label.toLowerCase()}`} size="lg" onPress={onAdd} /> : undefined}
    >
      <SheetTitle
        title={meal.label}
        sub={n ? `${n} ${n === 1 ? 'food' : 'foods'} · ${r0(meal.eaten.cal).toLocaleString()} cal · tap any word to learn it` : 'Nothing logged'}
        onClose={onClose}
      />

      {setServings && restoreLog && meal.items.map((i) => (
        <FoodRow
          key={i.log.id}
          item={i}
          setServings={setServings}
          restoreLog={restoreLog}
          open={openRow === i.log.id}
          onToggle={swapFood && putLog ? () => setOpenRow((o) => (o === i.log.id ? null : i.log.id)) : undefined}
          onSwap={
            swapFood && putLog
              ? (food, servings) => {
                  const was = i.log;
                  swapFood(was, food, servings);
                  setOpenRow(null);
                  undoable({ label: `Swapped to ${food.name}`, restore: () => putLog(was) });
                }
              : undefined
          }
          onSearch={
            onSearchSwap
              ? () => {
                  setOpenRow(null);
                  onSearchSwap(i);
                }
              : undefined
          }
        />
      ))}

      {/* Calories + P / C / F in one strip */}
      <View style={{ flexDirection: 'row', borderRadius: RADIUS.lg, backgroundColor: k.tile, paddingVertical: SPACE.md }}>
        {[
          { v: r0(meal.eaten.cal).toLocaleString(), u: '', l: 'Calories', c: food },
          ...MACROS.map((m) => ({ v: String(r0(meal.eaten[m.k])), u: ' g', l: m.l, c: m.color })),
        ].map((s, idx) => (
          <View key={s.l} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: idx ? 1 : 0, borderColor: k.line2 }}>
            <Text style={{ fontSize: SIZE.lg, ...MONO, color: s.c }} numberOfLines={1} adjustsFontSizeToFit>
              {s.v}
              {s.u}
            </Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{s.l}</Text>
          </View>
        ))}
      </View>

      {NUTRIENT_GROUPS.map((g) => {
        const keys = NUTRIENT_KEYS.filter((key) => NUTRIENT_FACTS[key].group === g);
        return (
          <View key={g} style={{ gap: SPACE.sm }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{g}</Text>
            <View style={{ borderRadius: RADIUS.lg, backgroundColor: k.tile, paddingHorizontal: SPACE.lg }}>
              {keys.map((key, idx) => (
                <NutrientRow
                  key={key}
                  k={key}
                  value={totals.total[key]}
                  partial={totals.lacking[key] > 0 && totals.lacking[key] < totals.entries}
                  first={idx === 0}
                  open={open === key}
                  color={food}
                  onPress={() => {
                    haptic('light');
                    setOpen((o) => (o === key ? null : key));
                  }}
                />
              ))}
            </View>
          </View>
        );
      })}

      {source && (
        <Text style={{ fontSize: SIZE.xs, lineHeight: 16, ...BOLD, color: A.muted }}>
          {source}. Calories and P / C / F are the foods&apos; own numbers.
        </Text>
      )}
    </Sheet>
  );
}

function FoodRow({
  item: i,
  setServings,
  restoreLog,
  open,
  onToggle,
  onSwap,
  onSearch,
}: {
  item: LoggedItem;
  setServings: NonNullable<Props['setServings']>;
  restoreLog: NonNullable<Props['restoreLog']>;
  open: boolean;
  onToggle?: () => void;
  onSwap?: (food: Food, servings: number) => void;
  onSearch?: () => void;
}) {
  const k = useKit();
  const { nutritionCustomFoods } = useFoodSetup();
  // Same kind of food as Quick log's row alternates, each sized to what was eaten (swapServings).
  const alts = open ? alternatesFor(i.food, i.food.name, [...nutritionCustomFoods, ...FOOD_DB]).map((food) => ({ food, servings: swapServings(i.food, i.log.servings, food) })) : [];
  const step = (dir: 1 | -1) => {
    haptic('light');
    const next = Math.max(0, Math.round((i.log.servings + dir * stepOf(i.food)) * 1000) / 1000);
    setServings(i.log.id, next);
    if (next <= 0) {
      const log = i.log;
      undoable({ label: `${i.food.name} removed`, restore: () => restoreLog(log) });
    }
  };
  const row = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 48 }}>
      <Sticker id={stickerFor(i.food, i.macro)} size={36} />
      <Pressable
        disabled={!onToggle}
        onPress={onToggle}
        feel="dim"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${i.food.name}, ${open ? 'hide' : 'show'} swaps`}
        style={{ flex: 1, gap: 1, minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
          {i.food.name}
        </Text>
        <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>
          {amountLabel(i.food, i.log.servings)} · {Math.round(i.t.cal)} cal
          {!!onToggle && <Text style={{ color: open ? k.accent : A.muted }}>{open ? '  ▴' : '  ▾'}</Text>}
        </Text>
      </Pressable>
      {([-1, 1] as const).map((d) => (
        <Pressable
          key={d}
          onPress={() => step(d)}
          accessibilityRole="button"
          accessibilityLabel={d > 0 ? `More ${i.food.name}` : `Less ${i.food.name}`}
          hitSlop={4}
          style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: SIZE.lg, ...BOLD, color: k.white }}>{d > 0 ? '+' : '−'}</Text>
        </Pressable>
      ))}
    </View>
  );
  if (!onToggle) return row;
  return (
    <View style={{ gap: SPACE.sm, ...(open ? { backgroundColor: k.tile, borderRadius: RADIUS.lg, marginHorizontal: -SPACE.sm, paddingHorizontal: SPACE.sm, paddingTop: SPACE.xs } : {}) }}>
      {row}
      {open && <RowAlternates alts={alts} onPick={(a) => onSwap?.(a.food, a.servings)} onSearch={() => onSearch?.()} />}
    </View>
  );
}

function NutrientRow({ k: key, value, partial, first, open, color, onPress }: { k: NutrientKey; value: number | undefined; partial: boolean; first: boolean; open: boolean; color: string; onPress: () => void }) {
  const kit = useKit();
  const f = NUTRIENT_FACTS[key];
  const unit = NUTRIENTS[key].unit;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${f.label}, ${value === undefined ? 'not reported' : `${partial ? 'at least ' : ''}${fmt(value)} ${unit}`}`}
      accessibilityHint={open ? 'Hides what it is' : 'Says what it is'}
      accessibilityState={{ expanded: open }}
      feel="dim"
      style={{ paddingVertical: SPACE.md, gap: SPACE.xs, borderTopWidth: first ? 0 : 1, borderColor: kit.line2 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, minHeight: 24 }}>
        <Text style={{ fontSize: SIZE.md, ...BOLD, color: open ? color : kit.white, textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: open ? color : A.muted, flexShrink: 1 }}>
          {f.label}
        </Text>
        <Text style={{ fontSize: SIZE.md, ...MONO, color: value === undefined ? A.muted : kit.white }}>
          {value === undefined ? '—' : `${partial ? '≥ ' : ''}${fmt(value)} ${unit}`}
        </Text>
      </View>
      {open && (
        <Text style={{ fontSize: SIZE.sm, lineHeight: 19, ...BOLD, color: kit.text }}>
          {f.fact} <Text style={{ color: A.muted }}>Source: {FACT_SOURCE[f.source]}.</Text>
        </Text>
      )}
    </Pressable>
  );
}
