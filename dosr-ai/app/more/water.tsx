// Water v2 — the water screen (canvas "Water"), with the custom amount (canvas
// "Custom amount") and Alex's full settings (canvas "Water settings") as sheets
// over it. Water is always cyan, whatever the accent.
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Toggle } from '../../components/Toggle';
import { TimePickerField, nowHHMM } from '../../components/TimePickerField';
import { Backdrop } from '../../components/Backdrop';
import { Vessel } from '../../components/water/parts';
import { PourBar, PourCount, useDrinkPress, usePour } from '../../components/water/pour';
import { WaterSettingsBody } from '../../components/water/WaterSettings';
import { A, BOLD, Btn, Card, IconBtn, MONO, Rule, Seg, Sheet, SheetTitle, Tag, useKit } from '../../components/nutrition/kit';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { localDateStr, shiftDays } from '../../lib/dates';
import { requestNotificationPermission } from '../../lib/notifications';
import {
  DEFAULT_BED,
  DEFAULT_WAKE,
  MAX_BUTTONS,
  TRAINING_BONUS_OZ,
  cupsLabel,
  dayFraction,
  entryOz,
  everyLabel,
  fmt,
  foodWaterOz,
  fromUnit,
  quietAfterLabel,
  shapeFor,
  shortClock,
  toUnit,
  useWater,
  wakingDay,
  type WaterEntryKind,
} from '../../lib/water';
import { RADIUS, SIZE, SPACE, fonts } from '../../lib/theme';
import { parseNum } from '../../lib/numericField';

const timeOf = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export default function WaterScreen() {
  const router = useRouter();
  const k = useKit();
  const w = useWater();
  const { plan, setPlan, totalOz, goalOz, behindOz, entries, goalFor } = w;
  const [sheet, setSheet] = useState<'custom' | 'settings' | null>(null);
  const u = plan.units;

  const now = new Date();
  const pace = dayFraction(now, plan);
  const done = totalOz >= goalOz;
  const behind = !done && behindOz >= 8;
  const cover = [...plan.buttons].sort((a, b) => a.oz - b.oz).find((b) => b.oz >= behindOz);
  const shape = shapeFor(plan, now);
  const day = wakingDay(plan, now);
  const hoursAwake = Math.max(1, day.end - day.start);

  const { log } = w;
  const logDrink = useCallback(
    (oz: number) => {
      haptic('medium');
      log(oz);
    },
    [log],
  );
  // M2 "pour and settle" (12-03): the level leaves as the finger lands, the number counts up with it.
  const pour = usePour(totalOz);
  const pressFor = useDrinkPress(pour, logDrink);
  const toggleNudge = async () => {
    if (!plan.nudge && !(await requestNotificationPermission())) return;
    setPlan((p) => ({ ...p, nudge: !p.nudge }));
  };

  // Last seven days, oldest first; today from the live total.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = shiftDays(i - 6);
    const oz = d === w.today ? totalOz : w.history[d];
    return { d, letter: new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' }), oz, isToday: d === w.today };
  });
  const logged = week.filter((x) => x.oz !== undefined && x.oz > 0);
  const hits = logged.filter((x) => (x.oz ?? 0) >= goalFor(x.d)).length; // each day by its own goal (C3 #17)

  // Full history (queue #11): every earlier week that has a drink in it, newest first,
  // as the same 7 bars in a compact row. Up to 12 weeks on screen; "Show more" for the rest.
  const [weeksShown, setWeeksShown] = React.useState(4);
  const pastWeeks = React.useMemo(() => {
    const days = Object.keys(w.history).filter((d) => d < shiftDays(-6)).sort();
    if (!days.length) return [] as { start: string; days: { d: string; oz?: number }[]; hit: number; logged: number; avg: number }[];
    const out = [];
    for (let back = 1; ; back++) {
      const start = shiftDays(-6 - back * 7);
      if (start < days[0] && shiftDays(-back * 7) < days[0]) break;
      const ds = Array.from({ length: 7 }, (_, i) => { const d = shiftDays(-6 - back * 7 + i); return { d, oz: w.history[d] }; });
      const lg = ds.filter((x) => (x.oz ?? 0) > 0);
      if (lg.length) out.push({ start, days: ds, hit: lg.filter((x) => (x.oz ?? 0) >= goalFor(x.d)).length, logged: lg.length, avg: lg.reduce((a, x) => a + (x.oz ?? 0), 0) / lg.length });
      if (back > 104) break;
    }
    return out;
  }, [w.history, goalFor]);

  const food = foodWaterOz(w.auto.base);
  const manual = plan.goalMode === 'manual';

  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.sm, paddingBottom: 60 /* own geometry: scroll-end clearance */, gap: SPACE.lg }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
          <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6 }}>Water</Text>
          <IconBtn label="Water settings" onPress={() => setSheet('settings')}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.4} strokeLinecap="round">
              <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <Circle cx={16} cy={7} r={2.5} />
              <Circle cx={9} cy={17} r={2.5} />
            </Svg>
          </IconBtn>
        </View>

        {/* HERO */}
        <Card style={{ gap: SPACE.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Today</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
                {/* own geometry: the hero numeral, tuned with its 46 lineHeight */}
                <PourCount level={pour.level} initialOz={totalOz} units={u} style={{ fontSize: 44, ...BOLD, color: A.water, letterSpacing: -2, lineHeight: 46 }} />
                <Text style={{ fontSize: SIZE.md, ...BOLD, color: A.muted }}>/ {fmt(goalOz, u)}</Text>
              </View>
            </View>
            <View style={{ paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: behind ? A.red : k.accent }}>
              {/* own geometry: the status word in its badge */}
              <Text style={{ fontSize: 14, ...BOLD, color: behind ? '#ffffff' : k.onAccent }}>{done ? 'Goal hit' : behind ? `${fmt(behindOz, u)} behind` : 'On pace'}</Text>
            </View>
          </View>
          <View style={{ gap: SPACE.sm }}>
            <PourBar pour={pour} goalOz={goalOz} color={A.water} height={26} pace={done ? null : pace} done={done} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {/* own geometry: two small labels share this row */}
              <Text style={{ fontSize: 12, ...BOLD, color: k.accent, flexShrink: 1 }}>
                {done ? 'Goal hit · nice' : behind ? (cover ? `One ${cover.label.toLowerCase()} puts you back on pace` : `${fmt(behindOz, u)} to catch up`) : 'On pace'}
              </Text>
              <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>
                Awake {shortClock(shape.wake, DEFAULT_WAKE)} → {shortClock(shape.bed, DEFAULT_BED)}
              </Text>
            </View>
          </View>
          <Rule />
          <View style={{ gap: SPACE.md }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Log a drink</Text>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              {plan.buttons.slice(0, 3).map((b) => (
                <Pressable
                  key={b.id}
                  {...pressFor(b.oz)}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${b.label}, ${fmt(b.oz, u)}`}
                  style={{ flex: 1, height: 72, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', gap: SPACE.xs }}
                >
                  <Vessel kind={b.kind} size={26} />
                  {/* own geometry: labels inside the fixed 72 px four-up buttons */}
                  <Text style={{ fontSize: 12, ...BOLD, color: k.white }}>{b.label}</Text>
                  <Text style={{ fontSize: 10.5, ...MONO, color: A.water }}>{fmt(b.oz, u)}</Text>
                </Pressable>
              ))}
              <Pressable
                onPress={() => setSheet('custom')}
                accessibilityRole="button"
                accessibilityLabel="Log a custom amount"
                style={{ flex: 1, height: 72, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', gap: SPACE.xs }}
              >
                <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, lineHeight: 24 }}>+</Text>
                {/* own geometry: labels inside the fixed 72 px four-up buttons */}
                <Text style={{ fontSize: 12, ...BOLD, color: k.white }}>Custom</Text>
                <Text style={{ fontSize: 10.5, ...MONO, color: A.muted }}>oz · ml</Text>
              </Pressable>
            </View>
          </View>
        </Card>

        {/* TODAY'S PACE */}
        <Card style={{ paddingTop: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Today&apos;s pace</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, flexShrink: 1, textAlign: 'right' }}>~{toUnit(goalOz / hoursAwake, u)} {u} an hour while awake</Text>
          </View>
          <PaceChart entries={entries.map((e) => ({ t: e.t, oz: entryOz(e, plan) }))} goalOz={goalOz} start={day.start} end={day.end} now={now} units={u} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            {/* own geometry: three labels share this row */}
            <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>Wake {shortClock(shape.wake, DEFAULT_WAKE)}</Text>
            <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>{w.lastDrink ? `Last drink ${timeOf(w.lastDrink.t)} · ${fmt(w.lastDrink.oz, u)}` : 'No drinks yet'}</Text>
            <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>Bed {shortClock(shape.bed, DEFAULT_BED)}</Text>
          </View>
          {entries.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
              {entries.map((e) => (
                <Pressable
                  key={e.t}
                  onPress={() => {
                    haptic('light');
                    w.remove(e.t);
                    // One tap removes it, so it gets the app's Undo (C3 #16): same time, size and kind back.
                    // Past midnight the drink belongs to a day already closed: don't put it in today's total.
                    undoable({ label: `${fmt(e.oz, u)} removed`, restore: () => { if (localDateStr(new Date(e.t)) === localDateStr()) w.log(e.oz, e.t, e.kind); } });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Undo ${fmt(e.oz, u)} at ${timeOf(e.t)}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, height: 30, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile }}
                >
                  {/* own geometry: the fixed 30 px undo chip */}
                  <Text style={{ fontSize: 11.5, ...MONO, color: e.kind === 'coffee' ? A.amber : A.water }}>{fmt(e.oz, u)}</Text>
                  <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{timeOf(e.t)}</Text>
                  <Icon name="x" size={11} color={A.dim} strokeWidth={2.6} />
                </Pressable>
              ))}
            </View>
          )}
        </Card>

        {/* GOAL */}
        <Card onPress={() => setSheet('settings')} accessibilityLabel="Your goal. Open water settings" style={{ paddingVertical: SPACE.lg, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Your goal · {fmt(goalOz, u)}</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, flexShrink: 1, textAlign: 'right' }}>{manual ? 'set by you' : 'recalculates daily'}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {(manual
              ? [
                  [toUnit(w.goalTraining, u), 'training days', k.white],
                  [toUnit(w.goalRest, u), 'rest days', k.white],
                  ['—', 'from food · est.', A.muted],
                ]
              : [
                  [toUnit(w.auto.base, u), w.auto.weightLb ? `${w.auto.weightLb} lb × ½ oz` : 'starting point', k.white],
                  [`+${toUnit(TRAINING_BONUS_OZ, u)}`, 'workout day', w.trainingToday ? k.accent : A.muted],
                  [`≈${toUnit(food, u)}`, 'from food · est.', A.muted],
                ]
            ).map(([v, l, c]) => (
              <View key={String(l)} style={{ flex: 1, gap: 2, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                <Text style={{ fontSize: SIZE.md, ...MONO, color: c as string }}>{v}</Text>
                {/* own geometry: the label in a three-up tile */}
                <Text style={{ fontSize: 10.5, ...BOLD, color: A.muted }}>{l}</Text>
              </View>
            ))}
          </View>
        </Card>

        {/* REMINDERS */}
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg }}>
          <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: A.water, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bell" size={18} color={A.ink} strokeWidth={2.6} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Nudge me only when I&apos;m behind</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              At most every {everyLabel(plan.nudgeEveryMin)} · quiet after {quietAfterLabel(plan)}
            </Text>
          </View>
          <Toggle on={plan.nudge} onToggle={toggleNudge} />
        </Card>

        {/* WEEK */}
        <Card style={{ paddingVertical: SPACE.lg, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>This week</Text>
            {logged.length > 0 && <Tag text={`${hits} of ${logged.length} days hit`} style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md }} />}
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm, alignItems: 'flex-end', height: 86 }}>
            {week.map((x) => {
              const frac = x.oz ? Math.min(1, x.oz / goalFor(x.d)) : 0;
              const hit = frac >= 1;
              return (
                <View key={x.d} style={{ flex: 1, alignItems: 'center', gap: SPACE.sm, height: '100%', justifyContent: 'flex-end' }}>
                  <View style={{ width: '100%', flex: 1, borderRadius: RADIUS.md, backgroundColor: k.tile, overflow: 'hidden', borderWidth: x.isToday ? 2 : 0, borderColor: k.white }}>
                    {frac > 0 && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${frac * 100}%`, borderRadius: x.isToday ? RADIUS.md - 2 : RADIUS.md, backgroundColor: hit || x.isToday ? A.water : A.amber }} />}
                  </View>
                  <Text style={{ fontSize: SIZE.xs, ...BOLD, color: x.isToday ? k.white : A.muted }}>{x.letter}</Text>
                </View>
              );
            })}
          </View>
        </Card>

        {/* PAST WEEKS — full history */}
        {pastWeeks.length > 0 && (
          <Card style={{ paddingVertical: SPACE.lg, gap: SPACE.lg }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Past weeks</Text>
            {pastWeeks.slice(0, weeksShown).map((wk) => (
              <View key={wk.start} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                <View style={{ width: 92 }}>
                  {/* own geometry: the fixed 92 px week column */}
                  <Text style={{ fontSize: 12, ...BOLD, color: k.white }}>
                    {new Date(wk.start + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </Text>
                  <Text style={{ fontSize: 10.5, color: A.muted, marginTop: 2, fontFamily: fonts.regular }}>
                    {wk.hit}/{wk.logged} hit · avg {toUnit(wk.avg, u)}
                  </Text>
                </View>
                <View style={{ flex: 1, flexDirection: 'row', gap: SPACE.xs, alignItems: 'flex-end', height: 30 }}>
                  {wk.days.map((x) => {
                    const frac = x.oz ? Math.min(1, x.oz / goalFor(x.d)) : 0;
                    return (
                      <View key={x.d} style={{ flex: 1, height: '100%', borderRadius: 5, backgroundColor: k.tile, overflow: 'hidden' }}>
                        {frac > 0 && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${frac * 100}%`, backgroundColor: frac >= 1 ? A.water : A.amber }} />}
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
            {pastWeeks.length > weeksShown && (
              <Pressable onPress={() => setWeeksShown((n) => n + 8)} hitSlop={8} style={{ alignSelf: 'center' }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.water }}>Show more</Text>
              </Pressable>
            )}
          </Card>
        )}
      </ScrollView>

      {sheet === 'custom' && <CustomSheet onClose={() => setSheet(null)} />}
      {sheet === 'settings' && (
        <Sheet onClose={() => setSheet(null)} top="full">
          <SheetTitle title="Water settings" sub="goal · units · buttons · reminders" onClose={() => setSheet(null)} />
          <WaterSettingsBody onDone={() => setSheet(null)} />
        </Sheet>
      )}
    </SafeAreaView>
    </View>
  );
}

/** The day's pace (canvas "Today's pace"): the target staircase, drinks per hour, the running total, now. */
function PaceChart({ entries, goalOz, start, end, now, units }: { entries: { t: number; oz: number }[]; goalOz: number; start: number; end: number; now: Date; units: 'oz' | 'ml' }) {
  const k = useKit();
  const W = 326, H = 110, top = 4, base = 100;
  const n = Math.max(1, Math.ceil(end - start));
  const xAt = (h: number) => Math.max(0, Math.min(W, ((h - start) / (end - start)) * W));
  const yAt = (oz: number) => base - Math.min(1, oz / Math.max(1, goalOz)) * (base - top);
  const nowH = now.getHours() + now.getMinutes() / 60 + (now.getHours() < start && end > 24 ? 24 : 0);
  const hourOf = (t: number) => {
    const d = new Date(t);
    const h = d.getHours() + d.getMinutes() / 60;
    return h < start && end > 24 ? h + 24 : h;
  };

  // Target staircase: an even share per waking hour.
  let stairs = `M0 ${base}`;
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) * W, x1 = ((i + 1) / n) * W;
    const y = yAt(((i + 1) / n) * goalOz);
    stairs += ` L${x0.toFixed(1)} ${y.toFixed(1)} L${x1.toFixed(1)} ${y.toFixed(1)}`;
  }
  // Drinks per waking hour, and the running total at the end of each hour so far.
  const buckets = Array.from({ length: n }, () => 0);
  for (const e of entries) {
    const i = Math.floor(hourOf(e.t) - start);
    if (i >= 0 && i < n) buckets[i] += e.oz;
  }
  const barW = Math.max(6, Math.min(14, W / n - 6));
  const pts: string[] = [];
  let run = entries.filter((e) => hourOf(e.t) < start).reduce((s, e) => s + e.oz, 0);
  const lastI = Math.min(n - 1, Math.floor(nowH - start));
  for (let i = 0; i <= lastI; i++) {
    run += buckets[i];
    pts.push(`${(((i + 0.5) / n) * W).toFixed(1)} ${yAt(run).toFixed(1)}`);
  }
  const total = run;
  const expected = goalOz * Math.min(1, Math.max(0, (nowH - start) / (end - start)));
  const short = expected - total;
  const nx = xAt(nowH);
  const endPt = pts.length ? pts[pts.length - 1].split(' ').map(Number) : null;
  const tagX = Math.min(W - 60, nx + 8);
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <Path d={stairs} fill="none" stroke={k.line} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      {buckets.map((oz, i) => // index key: chart marks, read-only
        oz > 0 ? <Rect key={i} x={((i + 0.5) / n) * W - barW / 2} y={yAt(oz)} width={barW} height={base - yAt(oz)} rx={4} fill={A.water} /> : null,
      )}
      {pts.length > 1 && <Path d={`M${pts.join(' L')}`} fill="none" stroke={A.white} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
      {endPt && <Circle cx={endPt[0]} cy={endPt[1]} r={5} fill={A.white} stroke={A.ink} strokeWidth={2.5} />}
      {nowH > start && nowH < end && (
        <>
          <Line x1={nx} y1={14} x2={nx} y2={104} stroke={A.white} strokeWidth={2} strokeDasharray="3 4" opacity={0.6} />
          <Rect x={nx - 16} y={0} width={32} height={14} rx={7} fill={A.white} />
          {/* own geometry: SVG viewBox text */}
          <SvgText x={nx} y={10.5} textAnchor="middle" fontSize={9.5} fontWeight="800" fill={A.ink}>
            now
          </SvgText>
          {short >= 2 && endPt && (
            <>
              <Line x1={endPt[0]} y1={endPt[1]} x2={endPt[0]} y2={yAt(expected)} stroke={A.water} strokeWidth={3} strokeLinecap="round" strokeDasharray="2 4" />
              <Rect x={tagX} y={yAt(expected) - 9} width={58} height={18} rx={9} fill={k.tile} stroke={k.line} strokeWidth={2} />
              <SvgText x={tagX + 29} y={yAt(expected) + 3.5} textAnchor="middle" fontSize={10} fontWeight="800" fill={A.white}>
                {toUnit(short, units)} {units} short
              </SvgText>
            </>
          )}
        </>
      )}
    </Svg>
  );
}

const PICKS = { oz: [4, 8, 16, 20, 32], ml: [100, 250, 500, 600, 1000] } as const;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

/** Log any amount (canvas "Custom amount"). */
function CustomSheet({ onClose }: { onClose: () => void }) {
  const k = useKit();
  const w = useWater();
  const { plan, setPlan, totalOz, goalOz, expected } = w;
  const [units, setUnits] = useState(plan.units);
  const last = plan.lastCustomOz ?? 16;
  const [text, setTextRaw] = useState(String(toUnit(last, plan.units)));
  // An amount the app filled in (last custom, a pick, the unit switch, ±) is replaced by the first key typed,
  // not appended to: '16' then 1, 2 used to read 1612 and log 1,612 oz (bug bash 12-05 W1).
  const filled = useRef(true);
  const setText = (t: string) => {
    filled.current = true;
    setTextRaw(t);
  };
  const [when, setWhen] = useState<'now' | 'earlier'>('now');
  const [at, setAt] = useState(nowHHMM());
  const [save, setSave] = useState(false);
  const [kind, setKind] = useState<WaterEntryKind>('water');

  const value = parseNum(text) || 0;
  const oz = fromUnit(value, units);
  const other = units === 'oz' ? `${toUnit(oz, 'ml').toLocaleString()} ml` : `${toUnit(oz, 'oz')} oz`;
  const after = totalOz + (kind === 'coffee' ? oz * (plan.coffee === 'full' ? 1 : plan.coffee === 'no' ? 0 : 0.5) : oz);
  const ahead = after - expected;
  const pace = dayFraction(new Date(), plan);
  const step = units === 'oz' ? 1 : 10;

  const press = (key: string) => {
    haptic('light');
    const fresh = filled.current && key !== '⌫';
    filled.current = false;
    setTextRaw((prev) => {
      const t = fresh ? (key === '.' ? '0' : '') : prev;
      return key === '⌫' ? t.slice(0, -1) : key === '.' && t.includes('.') ? t : (t === '0' && key !== '.' ? key : t + key).slice(0, 6);
    });
  };
  const log = () => {
    if (!(oz > 0)) return;
    haptic('success');
    let t: number | undefined;
    if (when === 'earlier') {
      const [h, m] = at.split(':').map((x) => parseInt(x, 10));
      const d = new Date();
      d.setHours(h || 0, m || 0, 0, 0);
      t = Math.min(Date.now(), d.getTime());
    }
    // One decimal, like the log itself: whole ounces turned a 250 ml custom into 240 ml next time (C3 #32).
    const oz1 = Math.round(oz * 10) / 10;
    w.log(oz1, t, kind);
    setPlan((p) => ({
      ...p,
      lastCustomOz: oz1,
      buttons: save && p.buttons.length < MAX_BUTTONS && !p.buttons.some((b) => Math.round(b.oz) === Math.round(oz)) ? [...p.buttons, { id: `c${Date.now()}`, label: 'Custom', kind: 'custom', oz: oz1 }] : p.buttons,
    }));
    onClose();
  };

  return (
    <Sheet
      onClose={onClose}
      top="full"
      footer={<Btn label={oz > 0 ? `Log ${value} ${units}` : 'Type an amount'} onPress={log} kind="water" size="xl" disabled={!(oz > 0)} />}
    >
      <SheetTitle title="Custom amount" sub={`logs to today · last custom: ${fmt(last, plan.units)}`} onClose={onClose} />

      <View style={{ alignItems: 'center', gap: SPACE.md, paddingTop: SPACE.xl, paddingBottom: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
          {/* own geometry: the hero numeral, tuned with its 66 lineHeight */}
          <Text style={{ fontSize: 64, ...MONO, color: A.water, letterSpacing: -3, lineHeight: 66 }}>{text || '0'}</Text>
          <Text style={{ fontSize: SIZE.lg, ...BOLD, color: A.muted }}>{units}</Text>
        </View>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
          = {other}
          {cupsLabel(oz) ? ` · ${cupsLabel(oz)}` : ''}
        </Text>
        <View style={{ width: '100%', height: 36, justifyContent: 'center' }}>
          <View style={{ height: 24, borderRadius: RADIUS.pill, backgroundColor: k.card, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(1, after / Math.max(1, goalOz)) * 100}%`, height: '100%', borderRadius: RADIUS.pill, backgroundColor: A.water }}>
              <View style={{ position: 'absolute', left: 7, right: 7, top: 6, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)' }} />
            </View>
          </View>
          {pace > 0 && pace < 1 && <View style={{ position: 'absolute', left: `${pace * 100}%`, top: 0, bottom: 0, width: 3, marginLeft: -1.5, borderRadius: 2, backgroundColor: A.white }} />}
        </View>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: ahead >= 0 ? k.accent : A.muted }}>
          {after >= goalOz ? 'This hits today’s goal' : ahead >= 0 ? `This puts you ${fmt(ahead, plan.units)} ahead of pace` : `Still ${fmt(-ahead, plan.units)} behind pace after this`}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {PICKS[units].map((p) => {
          const on = value === p;
          return (
            <Pressable
              key={p}
              onPress={() => {
                haptic('light');
                setText(String(p));
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 54, borderRadius: RADIUS.lg, backgroundColor: on ? A.white : k.card, borderWidth: on ? 0 : 2, borderColor: k.line, borderBottomWidth: 4, borderBottomColor: on ? A.whiteEdge : k.line, alignItems: 'center', justifyContent: 'center', gap: 1 }}
            >
              {/* own geometry: labels inside the fixed 54 px five-up picks */}
              <Text style={{ fontSize: 16, ...MONO, color: on ? A.ink : k.white }}>{p}</Text>
              <Text style={{ fontSize: 10, ...BOLD, color: on ? A.ink : A.muted }}>{units}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Seg
          options={[{ id: 'oz', label: 'oz' }, { id: 'ml', label: 'ml' }]}
          value={units}
          color="white"
          onChange={(v) => {
            setText(String(toUnit(oz, v)));
            setUnits(v);
          }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          <IconBtn label={`Less, ${step} ${units}`} onPress={() => setText(String(Math.max(0, value - step)))} size={46}>
            {/* own geometry: the glyph inside the 46 px button */}
            <Text style={{ fontSize: 20, ...BOLD, color: k.white }}>−</Text>
          </IconBtn>
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>±{step}</Text>
          <IconBtn label={`More, ${step} ${units}`} onPress={() => setText(String(value + step))} size={46}>
            <Text style={{ fontSize: 20, ...BOLD, color: k.white }}>+</Text>
          </IconBtn>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
        {KEYS.map((key) => (
          <Pressable
            key={key}
            onPress={() => press(key)}
            accessibilityRole="button"
            accessibilityLabel={key === '⌫' ? 'Delete' : key}
            style={{ width: '31.5%', flexGrow: 1, height: 52, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center' }}
          >
            {/* own geometry: the key inside the fixed 52 px keypad cell */}
            <Text style={{ fontSize: 20, ...MONO, color: k.white }}>{key}</Text>
          </Pressable>
        ))}
      </View>

      <View style={{ gap: SPACE.sm, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>When</Text>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {(['now', 'earlier'] as const).map((x) => (
              <Pressable
                key={x}
                onPress={() => setWhen(x)}
                accessibilityRole="button"
                accessibilityState={{ selected: when === x }}
                style={{ height: 38, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, backgroundColor: when === x ? A.white : k.card, borderWidth: when === x ? 0 : 2, borderColor: k.line, borderBottomWidth: 4, borderBottomColor: when === x ? 'rgba(0,0,0,0.35)' : k.line, justifyContent: 'center' }}
              >
                {/* own geometry: the label inside the fixed 38 px two-up buttons */}
                <Text style={{ fontSize: 12.5, ...BOLD, color: when === x ? A.ink : k.white }}>{x === 'now' ? 'Now' : 'Earlier…'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {when === 'earlier' && <TimePickerField value={at} onChange={setAt} notAfterNow />}
      </View>

      {plan.coffee !== 'no' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
          <View style={{ gap: 1 }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>What</Text>
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>coffee & tea count as {plan.coffee === 'full' ? 'full' : 'half'}</Text>
          </View>
          <Seg options={[{ id: 'water', label: 'Water' }, { id: 'coffee', label: 'Coffee / tea' }]} value={kind} onChange={setKind} color="white" />
        </View>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Save as a button</Text>
          <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>
            adds a {value || 0} {units} quick-log next to {plan.buttons.map((b) => b.label).join(' / ')}
          </Text>
        </View>
        <Toggle on={save} onToggle={() => setSave((s) => !s)} />
      </View>
    </Sheet>
  );
}
