// Today's plan, "the scoreline" (Home lab G6E2evRHENbqe6hJxn4nLL round 3, his T2 pick 12-03).
// One row of mono figures between two hairlines, under Next up: what today asks, read back from
// what's already set across the app (the doses due, the gym day, calories and protein, the water
// goal). No times, no button. Each part checks off quietly as it's hit.
//
// The Hand is where you log (counts, taps, flips); this is a readout of the plan, so its big
// number is a target or what's left, never the Hand's own count.
//
// Rules (his calls, 12-03):
// - Only the pillars they run. A pillar they didn't come for isn't a column and isn't a footnote;
//   the row spreads its columns evenly over the full width.
// - A pillar they run with nothing set (no stack, no schedule, no food targets, no weight-based
//   water goal) drops out of the row and becomes a footnote with a link. Never a made-up number.
// - A link that would repeat an ask already on screen is shown as text only (Home decides).
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { handColors, type HandKey } from './TodayHand';
import type { ScheduledItem } from '../../lib/streak';
import { freqLabel } from '../../lib/stackStats';

type ColState = 'todo' | 'part' | 'hit' | 'rest';
export type PlanCol = {
  key: HandKey;
  /** Unique within the row (one column per compound when Dose is the only pillar). */
  id: string;
  label: string;
  figure: string;
  unit: string;
  sub: string;
  state: ColState;
  /** The single ruled line's name and small line, when this is the row's only ask. */
  name?: string;
  lineSub?: string;
};
export type PlanLink = { label: string; onPress: () => void };
export type PlanNote = { key: HandKey; text: string; link?: PlanLink | null };

export type TodayPlanInput = {
  dose: {
    runs: boolean;
    noStack: boolean;
    due: ScheduledItem[];
    /** The due doses not logged yet (all of a 2x daily's doses count). */
    pending: ScheduledItem[];
    /** Doses of a compound logged today (matched the way reminders match names). */
    loggedOf: (compound: string) => number;
    /** A compound on the stack with no "how often" yet. */
    unscheduled: string | null;
    stackLink: PlanLink | null;
    howOftenLink: PlanLink | null;
  };
  lift: {
    runs: boolean;
    /** Today is one of the plan's off weekdays (useGymToday's rest rule). */
    rest: boolean;
    /** The next lifting day, "Legs Mon", for the rest-day column. */
    restNext: string | null;
    day: string | null;
    lifts: number;
    done: number;
    sets: number;
    ended: boolean;
    planLink: PlanLink | null;
  };
  food: {
    runs: boolean;
    hasTargets: boolean;
    cal: number;
    p: number;
    eatenCal: number;
    eatenP: number;
    link: PlanLink | null;
  };
  water: {
    /** Water rides with Nutrition: onboarding's "here for" pick says "Macros, water" (no own pick). */
    runs: boolean;
    /** A goal of their own: from their weight, or one they typed. The 64 oz starter isn't. */
    set: boolean;
    goalOz: number;
    totalOz: number;
    units: 'oz' | 'ml';
    why: string;
    link: PlanLink | null;
  };
};

const n0 = (v: number) => Math.max(0, Math.round(v)).toLocaleString();
const ML_PER_OZ = 29.5735;
const water = (oz: number, units: 'oz' | 'ml') => (units === 'ml' ? Math.round((Math.max(0, oz) * ML_PER_OZ) / 10) * 10 : Math.round(Math.max(0, oz))).toLocaleString();

/** "250mcg" → 250 · mcg. Null when the stack has no amount yet (onboarding never invents one). */
function amountOf(dose: string): { v: string; u: string } | null {
  const m = (dose || '').match(/(\d+(?:\.\d+)?)\s*([a-zA-Z]+)/);
  return m ? { v: m[1], u: m[2] } : null;
}

/** The columns and footnotes, in the Hand's order (A K Q J). Pure, so Home stays the one reader. */
export function todayPlan({ dose, lift, food, water: wt }: TodayPlanInput): { cols: PlanCol[]; notes: PlanNote[] } {
  const cols: PlanCol[] = [];
  const notes: PlanNote[] = [];

  if (dose.runs) {
    if (dose.noStack) notes.push({ key: 'dose', text: 'No stack yet', link: dose.stackLink });
    else if (dose.due.length > 0) {
      const state: ColState = dose.pending.length === 0 ? 'hit' : dose.pending.length < dose.due.length ? 'part' : 'todo';
      const total = dose.due.reduce((s, d) => s + (d.perDay ?? 1), 0);
      const one = dose.due.length === 1 ? dose.due[0] : null;
      const amt = one ? amountOf(one.dose) : null;
      if (one && amt) {
        const times = (one.perDay ?? 1) > 1 ? ` × ${one.perDay}` : '';
        cols.push({ key: 'dose', id: 'dose', label: 'Dose', figure: amt.v, unit: `${amt.u}${times}`, sub: one.compound, state, name: one.compound, lineSub: freqLabel(one.freq) });
      } else {
        cols.push({
          key: 'dose', id: 'dose', label: 'Dose', figure: String(total), unit: total === 1 ? 'dose' : 'doses',
          sub: one ? one.compound : `${dose.due[0].compound} +${dose.due.length - 1}`, state,
          name: one ? one.compound : undefined, lineSub: one ? freqLabel(one.freq) : undefined,
        });
      }
    } else if (dose.unscheduled) {
      notes.push({ key: 'dose', text: `${dose.unscheduled} has no schedule`, link: dose.howOftenLink });
    }
    // Nothing due today and everything scheduled: no column (a dose rest day isn't an ask).
  }

  if (lift.runs) {
    if (lift.rest) {
      cols.push({ key: 'lift', id: 'lift', label: 'Rest', figure: '—', unit: '', sub: lift.restNext ?? 'rest day', state: 'rest', name: 'Rest day' });
    } else if (lift.day && lift.lifts > 0) {
      const hit = lift.ended || lift.done >= lift.lifts;
      const left = lift.lifts - lift.done;
      cols.push(
        hit
          ? { key: 'lift', id: 'lift', name: `${lift.day} day`, label: lift.day, figure: String(lift.lifts), unit: 'lifts', sub: 'all logged', state: 'hit' }
          : lift.done > 0
            ? { key: 'lift', id: 'lift', name: `${lift.day} day`, label: lift.day, figure: String(left), unit: 'lifts left', sub: `of ${lift.lifts}`, state: 'part' }
            : { key: 'lift', id: 'lift', name: `${lift.day} day`, label: lift.day, figure: String(lift.lifts), unit: 'lifts', sub: `${lift.sets} sets`, state: 'todo' },
      );
    } else {
      notes.push({ key: 'lift', text: 'No lift plan yet', link: lift.planLink });
    }
  }

  if (food.runs) {
    if (!food.hasTargets || !(food.cal > 0)) notes.push({ key: 'food', text: 'Calories and protein not set', link: food.link });
    else if (food.eatenCal >= food.cal)
      cols.push({ key: 'food', id: 'food', name: 'Calories', label: 'Food', figure: n0(food.cal), unit: 'kcal', sub: `${n0(food.eatenP)} g protein`, state: 'hit' });
    else if (food.eatenCal > 0)
      cols.push({ key: 'food', id: 'food', name: 'Calories', label: 'Food', figure: n0(food.cal - food.eatenCal), unit: 'kcal left', sub: `${n0(food.p - food.eatenP)} g protein`, state: 'part' });
    else cols.push({ key: 'food', id: 'food', name: 'Calories', label: 'Food', figure: n0(food.cal), unit: 'kcal', sub: `${n0(food.p)} g protein`, state: 'todo' });
  }

  if (wt.runs) {
    if (!wt.set || !(wt.goalOz > 0)) notes.push({ key: 'water', text: 'No water goal yet', link: wt.link });
    else if (wt.totalOz >= wt.goalOz)
      cols.push({ key: 'water', id: 'water', name: 'Water goal', label: 'Water', figure: water(wt.goalOz, wt.units), unit: wt.units, sub: 'goal hit', state: 'hit' });
    else if (wt.totalOz > 0)
      cols.push({ key: 'water', id: 'water', name: 'Water goal', label: 'Water', figure: water(wt.goalOz - wt.totalOz, wt.units), unit: `${wt.units} left`, sub: `of ${water(wt.goalOz, wt.units)}`, state: 'part' });
    else cols.push({ key: 'water', id: 'water', name: 'Water goal', label: 'Water', figure: water(wt.goalOz, wt.units), unit: wt.units, sub: wt.why, state: 'todo' });
  }

  // One pillar in the row (lab "T2 for fewer pillars", proposal (c), pending his OK): a lone
  // scoreline column reads as a row missing its others, so Dose alone gets one column per compound
  // due today. Still one ask = the row becomes one ruled line (TodayPlan renders it).
  if (cols.length === 1 && cols[0].key === 'dose' && dose.due.length > 1) {
    // A 2x daily with one of two in is part-way, as on the main Dose column.
    const stateOf = (d: ScheduledItem): ColState => {
      const n = dose.loggedOf(d.compound);
      return n >= (d.perDay ?? 1) ? 'hit' : n > 0 ? 'part' : 'todo';
    };
    // Three columns at most, so names stay readable: past that, the rest share a "+N" column.
    const shown = dose.due.length > 3 ? dose.due.slice(0, 2) : dose.due;
    const rest = dose.due.slice(shown.length);
    const perCompound = shown.map((d, i): PlanCol => {
      const amt = amountOf(d.dose);
      const times = (d.perDay ?? 1) > 1 ? ` × ${d.perDay}` : '';
      return {
        key: 'dose', id: `dose${i}`, label: d.compound, state: stateOf(d),
        figure: amt ? amt.v : String(d.perDay ?? 1), unit: amt ? `${amt.u}${times}` : (d.perDay ?? 1) > 1 ? 'doses' : 'dose',
        sub: freqLabel(d.freq),
      };
    });
    if (rest.length) {
      const n = rest.reduce((t, d) => t + (d.perDay ?? 1), 0);
      const states = rest.map(stateOf);
      perCompound.push({
        key: 'dose', id: 'doseMore', label: `+${rest.length} more`, figure: String(n), unit: n === 1 ? 'dose' : 'doses',
        sub: rest.map((d) => d.compound).join(', '),
        state: states.every((x) => x === 'hit') ? 'hit' : states.some((x) => x !== 'todo') ? 'part' : 'todo',
      });
    }
    return { cols: perCompound, notes };
  }
  return { cols, notes };
}

export function TodayPlan({ cols, notes }: { cols: PlanCol[]; notes: PlanNote[] }) {
  const { colors, accentKey } = useTheme();
  const part = handColors(accentKey);
  if (!cols.length && !notes.length) return null;
  const asks = cols.filter((c) => c.state !== 'rest');
  const hit = asks.filter((c) => c.state === 'hit').length;
  const allMet = asks.length > 0 && hit === asks.length && !notes.length;
  return (
    <View>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>Today asks</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.rowSub, { color: colors.mutedHi }]}>
          {hit > 0 ? `${hit} of ${asks.length} in` : 'from your setup'}
        </Text>
      </View>
      {cols.length === 1 ? (
        <SingleLine c={cols[0]} color={part[cols[0].key]} />
      ) : cols.length > 1 && (
        <View style={[styles.row, { borderColor: colors.borderHi }]}>
          {cols.map((c, i) => {
            const lit = c.state === 'hit' || c.state === 'part';
            return (
              <View
                key={c.id}
                accessible
                accessibilityLabel={`${c.label}: ${c.figure === '—' ? '' : `${c.figure} ${c.unit}, `}${c.sub}${c.state === 'hit' ? ', done' : ''}`}
                style={[styles.col, i > 0 ? { borderLeftWidth: 1, borderLeftColor: colors.border, paddingLeft: SPACE.sm } : null]}
              >
                <View style={styles.kick}>
                  {c.state === 'hit' ? <Icon name="check" size={11} color={part[c.key]} strokeWidth={3.2} /> : null}
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.kicker, { color: lit ? part[c.key] : colors.mutedHi, flexShrink: 1 }]}>
                    {c.label}
                  </Text>
                </View>
                <Text
                  maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  style={[styles.figure, { color: c.state === 'hit' ? colors.mutedHi : c.state === 'rest' ? colors.muted : colors.white }]}
                >
                  {c.figure}
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowSub, { color: colors.text }]}>{c.unit || ' '}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={[TYPE.rowSub, { color: colors.mutedHi }]}>{c.sub}</Text>
              </View>
            );
          })}
        </View>
      )}
      {notes.map((nt) => (
        <View key={nt.key} style={styles.note}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowSub, { color: colors.mutedHi, flexShrink: 1 }]}>{nt.text}</Text>
          {nt.link ? (
            <Pressable
              onPress={() => {
                haptic('light');
                nt.link?.onPress();
              }}
              accessibilityRole="link"
              style={styles.link}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.linkText, { color: part[nt.key] }]}>{nt.link.label}</Text>
              <Icon name="chevR" size={12} color={part[nt.key]} strokeWidth={2.6} />
            </Pressable>
          ) : null}
        </View>
      ))}
      {allMet ? (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.met, { color: colors.white }]}>Every ask met.</Text>
      ) : null}
    </View>
  );
}

/** One ask in the row: a single ruled line between the same hairlines, name left, figure right. */
function SingleLine({ c, color }: { c: PlanCol; color: string }) {
  const { colors } = useTheme();
  const lit = c.state === 'hit' || c.state === 'part';
  const sub = c.lineSub ?? c.sub;
  return (
    <View
      accessible
      accessibilityLabel={`${c.name ?? c.label}: ${c.figure === '—' ? '' : `${c.figure} ${c.unit}, `}${sub}${c.state === 'hit' ? ', done' : ''}`}
      style={[styles.row, styles.line, { borderColor: colors.borderHi }]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.kick}>
          {c.state === 'hit' ? <Icon name="check" size={11} color={color} strokeWidth={3.2} /> : null}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.kicker, { color: lit ? color : colors.mutedHi, flexShrink: 1 }]}>{c.label}</Text>
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowTitle, { color: c.state === 'hit' ? colors.mutedHi : colors.white, marginTop: SPACE.xs }]}>
          {c.name ?? c.label}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <View style={styles.lineFig}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.figure, { marginTop: 0, color: c.state === 'hit' ? colors.mutedHi : c.state === 'rest' ? colors.muted : colors.white }]}>{c.figure}</Text>
          {c.unit ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.rowSub, { color: colors.text }]}>{c.unit}</Text> : null}
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowSub, { color: colors.mutedHi }]}>{sub}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.sm },
  // Two hairlines, no box: the rules group the row without enclosing it.
  row: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, marginTop: SPACE.sm },
  col: { flex: 1, minWidth: 0, paddingVertical: SPACE.md, paddingRight: SPACE.sm, gap: 2 /* own geometry: the box-score stack */ },
  kick: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  // Own geometry: the box-score figure, tabular mono, tightened like the Hand's numbers.
  figure: { fontSize: SIZE.xl, lineHeight: 28, fontFamily: fonts.mono, letterSpacing: -0.8, marginTop: SPACE.xs },
  // The one-ask line: about 64 pt between the hairlines.
  line: { alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md },
  lineFig: { flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs },
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm, minHeight: 32 },
  // A quiet text link, 44 pt tall so it's an honest tap target, pulled in so the rows stay close.
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 /* own geometry: chevron hugs its word */, minHeight: 44, marginVertical: -SPACE.sm, paddingLeft: SPACE.sm },
  linkText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  met: { fontSize: SIZE.sm, fontFamily: fonts.bold, paddingTop: SPACE.sm },
});
