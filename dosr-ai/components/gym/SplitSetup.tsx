// Set up your split (lab round 7): how many days a week → which days → your week → save.
// Opens on the split you have. Saved mid-workout, it waits for the next workout (today's sets and
// today's name stay). Used from the Lifts page (a LiteSheet) and from Gym Mode's Plan (inline).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Btn, Chip, inkOn } from '../nutrition/kit';
import { Toggle } from '../Toggle';
import { LiteSheet } from '../home/LiteSheet';
import { InSheet } from './InSheet';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { track } from '../../lib/analytics';
import { useGymSetup } from '../../lib/AppDataContext';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { BEST_FIT, DAY_NAME, DEFAULT_DAYS, SPLITS, liftsFor, splitWhy, type GymPlan, type SplitKey } from '../../lib/gymPlan';
import { gymState, useGymLive } from '../../lib/gymSession';

const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
type Fixed = Exclude<SplitKey, 'custom'>;

function weekOf(split: SplitKey, days: boolean[]) {
  const seq = split === 'custom' ? [] : SPLITS[split].seq;
  let n = 0;
  return days.map((on) => (on && seq.length ? seq[n++ % seq.length] : null));
}

export function SplitSetupSheet({ inline, enter, onClose }: { inline?: boolean; enter?: boolean; onClose: () => void }) {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift; // the lift domain's colour, never the accent (C47 A)
  const { gymPlan, setGymPlan } = useGymSetup();
  const gymLive = useGymLive();
  const startSplit: Fixed = gymPlan.pending?.split && gymPlan.pending.split !== 'custom' ? gymPlan.pending.split : gymPlan.split === 'custom' ? 'ppl' : gymPlan.split;
  const startDays = gymPlan.pending?.days ?? gymPlan.days;
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(Math.min(6, Math.max(2, startDays.filter(Boolean).length)));
  const [split, setSplit] = useState<Fixed>(startSplit);
  // A plan seeded from onboarding can have 1 or 7 days; the sheet's count is 2-6, so start
  // from that count's default days rather than open on "Pick 2 (1 picked)" with Next blocked.
  const [days, setDays] = useState<boolean[]>(() =>
    startDays.filter(Boolean).length === count ? startDays.slice() : DEFAULT_DAYS[count].slice(),
  );
  const ok = step !== 1 || days.filter(Boolean).length === count;

  const save = () => {
    haptic('success');
    // Saved while a workout is live: it waits for the next workout (today keeps its day and its sets).
    const live = !!gymState().workout;
    setGymPlan((p: GymPlan) =>
      live
        ? { ...p, pending: { split, days }, updatedAt: new Date().toISOString() }
        : { ...p, split, days, daysChosen: true, lastDone: p.split === split ? p.lastDone : null, pending: null, updatedAt: new Date().toISOString() },
    );
    track('gym_mode', { action: 'split_saved' });
    onClose();
  };

  const body = (
    <>
      <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
        {[0, 1, 2].map((k) => (
          <View key={k} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k <= step ? lift : colors.border }} />
        ))}
      </View>
      {/* Kuma in Gym Mode (C45): moved here from the Lifts page card. Saves on its own, like any switch. */}
      {step === 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.text }}>Kuma in Gym Mode</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 1 }}>One line at rest, PRs and the next lift</Text>
          </View>
          <Toggle on={gymPlan.coach !== false} onToggle={() => setGymPlan((p) => ({ ...p, coach: p.coach === false, updatedAt: new Date().toISOString() }))} />
        </View>
      )}
      {step === 0 && <StepCount count={count} split={split} onCount={(n) => { setCount(n); setSplit(BEST_FIT[n]); setDays(DEFAULT_DAYS[n].slice()); }} onSplit={setSplit} />}
      {step === 1 && <StepDays count={count} days={days} onToggle={(k) => setDays((d) => d.map((v, j) => (j === k ? !v : v)))} />}
      {step === 2 && <StepReview split={split} days={days} live={gymLive} />}
    </>
  );
  const footer = (
    <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
      {step > 0 && <Btn label="Back" size="xl" flex={1} onPress={() => setStep((s) => s - 1)} />}
      <Btn
        kind="primary"
        size="xl"
        flex={2}
        disabled={!ok}
        label={step === 2 ? 'Save my split' : 'Next'}
        onPress={() => (step === 2 ? save() : ok && setStep((s) => s + 1))}
      />
    </View>
  );
  // "Edit" once they have a split: a chosen one, or the starter split they already see on the card (E26:
  // a seeded split isn't daysChosen and read "Set up your split · Step 1 of 3"). Steps only for a first setup.
  const hasSplit = !!gymPlan.daysChosen || gymPlan.days.some(Boolean);
  const title = hasSplit ? 'Edit your split' : 'Set up your split';
  const sub = hasSplit ? 'Saved to your account' : `Step ${step + 1} of 3 · saved to your account`;
  if (inline) return <InSheet title={title} sub={sub} enter={enter} onClose={onClose} footer={footer}>{body}</InSheet>;
  return <LiteSheet title={title} sub={sub} onClose={onClose} footer={footer}>{body}</LiteSheet>;
}

function StepCount({ count, split, onCount, onSplit }: { count: number; split: Fixed; onCount: (n: number) => void; onSplit: (s: Fixed) => void }) {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const best = BEST_FIT[count];
  const order = [best, ...(Object.keys(SPLITS) as Fixed[]).filter((s) => s !== best)];
  return (
    <>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.4 }}>How many days a week can you lift?</Text>
      <View style={{ flexDirection: 'row', gap: 6 /* own geometry: tight chip row */ }}>
        {[2, 3, 4, 5, 6].map((n) => (
          <Chip key={n} label={String(n)} on={count === n} color="white" onPress={() => onCount(n)} style={{ flex: 1, justifyContent: 'center' }} />
        ))}
      </View>
      {order.map((s) => {
        const on = s === split;
        return (
          <Pressable
            key={s}
            onPress={() => { haptic('tick'); onSplit(s); }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ gap: SPACE.xs, borderRadius: RADIUS.lg, borderWidth: 2, borderBottomWidth: 4, borderColor: on ? lift : colors.border, borderBottomColor: on ? lift : colors.border, backgroundColor: colors.card, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{SPLITS[s].name}</Text>
              {s === best && (
                <View style={{ backgroundColor: lift, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: inkOn(lift), letterSpacing: 0.6 }}>BEST FIT</Text>
                </View>
              )}
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, color: colors.text }}>{splitWhy(s, count)}</Text>
          </Pressable>
        );
      })}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, lineHeight: 16, fontFamily: fonts.mono, color: colors.muted }}>
        Any of these builds muscle when the weekly sets add up. With the same total sets, how often you train a muscle matters less (Schoenfeld, Grgic &amp; Krieger, J Sports Sci 2019). Pick the one you&apos;ll stick to.
      </Text>
    </>
  );
}

function StepDays({ count, days, onToggle }: { count: number; days: boolean[]; onToggle: (k: number) => void }) {
  const { colors } = useTheme();
  return (
    <>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.4 }}>Which days?</Text>
      <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
        {DN.map((d, k) => (
          <Chip key={d} label={d} on={days[k]} color="white" height={46} onPress={() => onToggle(k)} style={{ flex: 1, paddingHorizontal: 0, justifyContent: 'center' }} />
        ))}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, color: colors.mutedHi }}>
        Pick {count} ({days.filter(Boolean).length} picked). Missed one? Gym Mode just serves the next workout in order, so nothing gets skipped.
      </Text>
    </>
  );
}

function StepReview({ split, days, live }: { split: Fixed; days: boolean[]; live: boolean }) {
  const { colors } = useTheme();
  const { gymPlan } = useGymSetup();
  const week = weekOf(split, days);
  const name = (id: string) => LIFT_EXERCISES.find((e) => e.id === id)?.l ?? id;
  return (
    <>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.4 }}>Your week</Text>
      <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: colors.card }}>
        {week.map((d, k) =>
          !d ? null : (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 /* own geometry: tight list row */, paddingVertical: 10 /* own geometry: tight list row */, paddingHorizontal: SPACE.md, borderTopWidth: k === week.findIndex(Boolean) ? 0 : 1, borderTopColor: colors.border }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 32, fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.muted }}>{DN[k]}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{DAY_NAME[d]} day</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{liftsFor(gymPlan, d).map((p) => name(p.exerciseId)).join(' · ')}</Text>
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, fontWeight: '700', color: colors.text }}>{liftsFor(gymPlan, d).length} lifts</Text>
            </View>
          ),
        )}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, color: colors.mutedHi }}>
        {live ? "You're mid-workout: today's sets stay, and this split starts with your next one. " : ''}Weights start from your history; new lifts start light and fill in after your first set. Edit any day later.
      </Text>
    </>
  );
}
