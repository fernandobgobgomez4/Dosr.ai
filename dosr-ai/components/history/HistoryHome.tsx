// History, every log (E27, his picks 12-10: the binder, HA). Free for everyone.
// The page: four wide cards, one per Hand part (A dose · K lift and cardio · Q food · J water). Each has a
// spine in its colour with the rank, its 30-day number, what that adds up to, a 5-week grid of the days
// logged, and the last entry. Tap a card: its window opens, drawn as the INSIDE of that card (his note on
// round 2): the same spine down the whole sheet, the card's header repeated, then the days as dated tabs.
// Edits stay where each log is made (Pins for doses, Lifts, Food, Water); this is the record.
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Pip } from '../home/TodayHand';
import { A, BOLD, Sheet, useKit, useSheetHandle } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import { fmt as fmtWater } from '../../lib/water';
import { fmtLiftSet } from '../../lib/lifts';
import { cardioLine, cardioName } from '../../lib/cardio';
import { INJECTION_SITES } from '../../lib/sites';
import { useHistory } from '../../lib/useHistory';
import { compoundsOf, foodTotals, HISTORY_PARTS, liftTotals, mealsOf, PART_RANK, type HistoryDay, type HistoryPart } from '../../lib/history';

type H = ReturnType<typeof useHistory>;
const LB = 2.20462;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const PART_NAME: Record<HistoryPart, string> = { dose: 'Doses', lift: 'Training', food: 'Food', water: 'Water' };
const SPINE = 46;

const shortDay = (date: string) => {
  if (date === localDateStr()) return 'Today';
  if (date === shiftDays(-1)) return 'Yesterday';
  return parseLocalDate(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

// ── What a part adds up to ───────────────────────────────────────────────────
type Stat = { days: Set<string>; n: number; unit: string; sum: string; last: { date: string; main: string } | null };

/** One part's headline for a day: the main point and its number. */
function headline(p: HistoryPart, d: HistoryDay, h: H): { main: string; num: string } {
  if (p === 'dose') return { main: compoundsOf(d.dose).join(' · '), num: `${d.dose.length} ${d.dose.length === 1 ? 'dose' : 'doses'}` };
  if (p === 'lift') {
    const t = liftTotals(d.lift);
    const names = d.lift.map((s) => (s.cardio ? cardioName(s.cardio.kind) : h.exerciseName(s.exerciseId)));
    return { main: names.join(' · '), num: t.lifts ? `${t.sets} sets` : `${t.cardioMin} min` };
  }
  if (p === 'food') {
    const t = foodTotals(d.food);
    return { main: `${Math.round(t.p)} g protein · ${mealsOf(d.food).map(cap).join(', ')}`, num: `${t.kcal.toLocaleString()} kcal` };
  }
  const goal = h.waterGoalFor(d.date);
  return { main: goal ? `${Math.round((d.water!.oz / goal) * 100)}% of the day's goal` : 'Water', num: fmtWater(d.water!.oz, h.waterUnits) };
}

function partStats(h: H): Record<HistoryPart, Stat> {
  const from = shiftDays(-29);
  const out = {} as Record<HistoryPart, Stat>;
  for (const p of HISTORY_PARTS) {
    const all = h.days.filter((d) => d.parts.includes(p));
    const ds = all.filter((d) => d.date >= from);
    let n = 0, unit = '', sum = 'Nothing in the last 30 days';
    if (p === 'dose') {
      n = ds.reduce((s, d) => s + d.dose.length, 0); unit = n === 1 ? 'dose' : 'doses';
      const c = new Set(ds.flatMap((d) => d.dose.map((x) => x.compound)));
      if (ds.length) sum = `${c.size} ${c.size === 1 ? 'compound' : 'compounds'} · ${ds.length} ${ds.length === 1 ? 'day' : 'days'}`;
    }
    if (p === 'lift') {
      n = ds.length; unit = n === 1 ? 'session' : 'sessions';
      const t = ds.reduce((s, d) => { const x = liftTotals(d.lift); return { sets: s.sets + x.sets, min: s.min + x.cardioMin }; }, { sets: 0, min: 0 });
      if (ds.length) sum = [t.sets ? `${t.sets} sets` : null, t.min ? `${t.min} min cardio` : null].filter(Boolean).join(' · ');
    }
    if (p === 'food') {
      n = ds.reduce((s, d) => s + mealsOf(d.food).length, 0); unit = n === 1 ? 'meal' : 'meals';
      if (ds.length) sum = `${Math.round(ds.reduce((s, d) => s + foodTotals(d.food).p, 0) / ds.length)} g protein a day · ${ds.length} ${ds.length === 1 ? 'day' : 'days'}`;
    }
    if (p === 'water') {
      n = ds.length; unit = n === 1 ? 'day' : 'days';
      const hit = ds.filter((d) => { const g = h.waterGoalFor(d.date); return !!g && d.water!.oz >= g; }).length;
      if (ds.length) sum = `Goal hit on ${hit} of ${ds.length} ${ds.length === 1 ? 'day' : 'days'}`;
    }
    const top = all[0];
    out[p] = { days: new Set(all.map((d) => d.date)), n, unit, sum, last: top ? { date: top.date, main: headline(p, top, h).main } : null };
  }
  return out;
}

// ── The 5-week grid: Monday-first columns, oldest week on top ───────────────
function weeksGrid(today: string): string[][] {
  const t = parseLocalDate(today);
  const start = new Date(t);
  start.setDate(t.getDate() - ((t.getDay() + 6) % 7) - 28);
  return Array.from({ length: 5 }, (_, w) => Array.from({ length: 7 }, (_, d) => { const x = new Date(start); x.setDate(start.getDate() + w * 7 + d); return localDateStr(x); }));
}

function DotGrid({ days, color, size = 9 }: { days: Set<string>; color: string; size?: number }) {
  const kit = useKit();
  const today = localDateStr();
  const grid = useMemo(() => weeksGrid(today), [today]);
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`${[...days].filter((d) => d >= grid[0][0]).length} days logged in the last 5 weeks`}>
      {grid.map((wk) => (
        <View key={wk[0]} style={{ flexDirection: 'row', gap: 4 }}>
          {wk.map((d) => (
            <View key={d} style={{ width: size, height: size, borderRadius: 2.5, backgroundColor: days.has(d) ? color : d > today ? 'transparent' : kit.line2, borderWidth: d === today ? 1.5 : 0, borderColor: kit.white }} />
          ))}
        </View>
      ))}
    </View>
  );
}

// The card's own header (outside and inside): kicker, the 30-day number, what it adds up to.
function CardHead({ p, s, big }: { p: HistoryPart; s: Stat; big?: boolean }) {
  const kit = useKit();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, color: A.muted }}>{PART_NAME[p].toUpperCase()} · 30 DAYS</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm, marginTop: 2 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: big ? SIZE.display : SIZE.xxl, lineHeight: big ? 44 : 32, ...BOLD, color: kit.white, letterSpacing: -1 }}>{s.n}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{s.unit}</Text>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: kit.text, fontFamily: fonts.regular, marginTop: 2 }} numberOfLines={1}>{s.sum}</Text>
    </View>
  );
}

function Spine({ p, color, children }: { p: HistoryPart; color: string; children?: React.ReactNode }) {
  return (
    <View style={{ width: SPINE, alignItems: 'center', paddingTop: SPACE.md, gap: SPACE.sm, backgroundColor: `${color}1a`, borderRightWidth: 1, borderRightColor: `${color}33` }}>
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: fonts.extrabold, fontSize: 26 /* own geometry: card rank */, lineHeight: 28, color }}>{PART_RANK[p]}</Text>
      <Pip k={p} size={14} filled color={color} />
      {children}
    </View>
  );
}

// ── The page: one binder card per part ───────────────────────────────────────
function BinderCard({ p, s, onPress }: { p: HistoryPart; s: Stat; onPress: () => void }) {
  const kit = useKit();
  const { accentKey } = useTheme();
  const color = partColors(accentKey)[p];
  return (
    <Pressable
      onPress={() => { haptic('light'); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={`${PART_NAME[p]}: ${s.n} ${s.unit} in 30 days, ${s.sum}. Open`}
      style={{ flexDirection: 'row', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: `${color}59`, backgroundColor: kit.card, overflow: 'hidden' }}
    >
      <Spine p={p} color={color} />
      <View style={{ flex: 1, padding: SPACE.md, gap: SPACE.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md }}>
          <CardHead p={p} s={s} />
          <DotGrid days={s.days} color={color} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderTopWidth: 1, borderTopColor: kit.line2, paddingTop: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color }}>{s.last ? shortDay(s.last.date).toUpperCase() : 'NOTHING YET'}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, color: kit.text, fontFamily: fonts.regular }} numberOfLines={1}>{s.last?.main ?? `Log ${PART_NAME[p].toLowerCase()} and it shows here`}</Text>
          <Icon name="chevR" size={14} color={A.muted} strokeWidth={2.2} />
        </View>
      </View>
    </Pressable>
  );
}

// ── The window: the inside of the card ───────────────────────────────────────
// One entry line: name, a right-hand figure, an optional mono sub-line.
function Entry({ left, right, sub, children }: { left: string; right?: string; sub?: string; children?: React.ReactNode }) {
  const kit = useKit();
  return (
    <View style={{ paddingVertical: SPACE.sm, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.md }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: kit.white }} numberOfLines={2}>{left}</Text>
        {!!right && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }}>{right}</Text>}
      </View>
      {!!sub && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }} numberOfLines={2}>{sub}</Text>}
      {children}
    </View>
  );
}

const time12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  if (Number.isNaN(h)) return t;
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

function DayEntries({ p, d, h, color }: { p: HistoryPart; d: HistoryDay; h: H; color: string }) {
  const kit = useKit();
  if (p === 'dose')
    return (
      <>
        {d.dose.map((x) => (
          <Entry
            key={x.id}
            left={x.compound}
            right={x.time ? time12(x.time) : undefined}
            sub={[x.amount ? `${x.amount} ${x.unit ?? ''}`.trim() : null, x.route, x.site ? INJECTION_SITES.find((s) => s.id === x.site)?.name : null].filter(Boolean).join(' · ')}
          />
        ))}
      </>
    );
  if (p === 'lift')
    return (
      <>
        {d.lift.map((s) =>
          s.cardio ? (
            <Entry key={s.id} left={cardioName(s.cardio.kind)} right="cardio" sub={cardioLine(s.cardio, h.imperial)} />
          ) : (
            <Entry key={s.id} left={h.exerciseName(s.exerciseId)} right={`${s.sets.length} ${s.sets.length === 1 ? 'set' : 'sets'}`}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, marginTop: SPACE.xs }}>
                {s.sets.map((x, i) => ( // index key: sets have no id, and their order is the record
                  <View key={i} style={{ borderRadius: RADIUS.sm, borderWidth: 1, borderColor: `${color}55`, backgroundColor: `${color}0f`, paddingHorizontal: SPACE.sm, paddingVertical: 2 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: kit.text }}>{fmtLiftSet(x, (kg) => Math.round(h.imperial ? kg * LB : kg))}</Text>
                  </View>
                ))}
              </View>
            </Entry>
          ),
        )}
      </>
    );
  if (p === 'food')
    return (
      <>
        {mealsOf(d.food).map((m) => {
          const items = d.food.filter((f) => f.meal === m);
          const t = foodTotals(items);
          return <Entry key={m} left={cap(m)} right={`${t.kcal} kcal · ${Math.round(t.p)} g P`} sub={items.map((f) => f.name.replace(/\s*\(.*?\)/g, '')).join(', ')} />;
        })}
      </>
    );
  const w = d.water!;
  return w.entries.length ? (
    <>
      {w.entries.map((e) => (
        <Entry key={String(e.t)} left={e.kind === 'coffee' ? 'Coffee' : 'Water'} right={new Date(e.t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} sub={fmtWater(e.oz, h.waterUnits)} />
      ))}
    </>
  ) : (
    <Entry left="Day total" right={fmtWater(w.oz, h.waterUnits)} />
  );
}

const PAGE = 14; // days a window shows before "Show more"

function PartWindow({ p, s, h, onClose }: { p: HistoryPart; s: Stat; h: H; onClose: () => void }) {
  const kit = useKit();
  const sheetH = useSheetHandle(); // its own X falls the sheet away like the kit title's (E5)
  const { accentKey } = useTheme();
  const color = partColors(accentKey)[p];
  const all = useMemo(() => h.days.filter((d) => d.parts.includes(p)), [h.days, p]);
  const [shown, setShown] = useState(PAGE);
  return (
    <Sheet onClose={onClose} top="full" handle={sheetH}>
      {/* The opened card: its spine runs the whole height, bleeding through the sheet's gutter (SPACE.lg since D6). */}
      <View style={{ flexDirection: 'row', marginHorizontal: -SPACE.lg /* the kit Sheet's gutter */, marginTop: -SPACE.sm, borderTopWidth: 1, borderTopColor: `${color}33` }}>
        <Spine p={p} color={color} />
        <View style={{ flex: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, gap: SPACE.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md }}>
            <CardHead p={p} s={s} big />
            <Pressable onPress={() => sheetH.drop(onClose)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} style={{ width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: kit.tile, borderWidth: 1, borderColor: kit.line, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14} color={kit.white} strokeWidth={3} />
            </Pressable>
          </View>
          <View style={{ alignSelf: 'flex-start', borderRadius: RADIUS.md, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.bg, padding: SPACE.md }}>
            <DotGrid days={s.days} color={color} size={11} />
          </View>
          {!all.length && <Text style={{ fontSize: SIZE.sm, color: A.muted, fontFamily: fonts.regular }}>Nothing here yet. Log {PART_NAME[p].toLowerCase()} and it lands on this card.</Text>}
          {all.slice(0, shown).map((d) => {
            const hl = headline(p, d, h);
            return (
              <View key={d.date} style={{ gap: SPACE.xs }}>
                {/* The day's tab: a dated index tab in the card's colour, the day's figure on the right. */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                  <View style={{ borderRadius: RADIUS.sm, backgroundColor: `${color}24`, borderWidth: 1, borderColor: `${color}4d`, paddingHorizontal: SPACE.sm, paddingVertical: 3 /* own geometry: the day tab */ }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.6, color }}>{shortDay(d.date).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1, height: 1, backgroundColor: kit.line2 }} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, ...BOLD, color: kit.white }}>{hl.num}</Text>
                </View>
                <View style={{ borderLeftWidth: 2, borderLeftColor: `${color}66`, paddingLeft: SPACE.md, marginLeft: 2 }}>
                  <DayEntries p={p} d={d} h={h} color={color} />
                </View>
              </View>
            );
          })}
          {all.length > shown && (
            <Pressable onPress={() => { haptic('tick'); setShown((n) => n + PAGE); }} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color }}>Show {Math.min(PAGE, all.length - shown)} more days</Text>
            </Pressable>
          )}
          <View style={{ height: SPACE.lg }} />
        </View>
      </View>
    </Sheet>
  );
}

export function HistoryHome() {
  const h = useHistory();
  // useHistory hands back a fresh object each render; its parts are stable.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => partStats(h), [h.days, h.exerciseName, h.waterGoalFor, h.waterUnits]);
  const [win, setWin] = useState<HistoryPart | null>(null);
  return (
    <View style={{ gap: SPACE.md }}>
      {HISTORY_PARTS.map((p) => <BinderCard key={p} p={p} s={stats[p]} onPress={() => setWin(p)} />)}
      {win && <PartWindow p={win} s={stats[win]} h={h} onClose={() => setWin(null)} />}
    </View>
  );
}
