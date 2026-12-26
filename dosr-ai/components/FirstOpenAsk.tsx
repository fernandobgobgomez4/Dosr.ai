// First-open questions (E6, onboarding v2, 12-17). Setup stopped asking things only one page needs:
// the page asks them itself, once, the first time it's opened. One card at the top, one tap per answer.
//   food → "How much have you tracked food?" (Food)          → profile.level.food
//   lift → lifting level, then gym or home (+ home gear)       → profile.level.lift / trainsAt / homeGear
//          (Lifts and Gym Mode). A plan nobody has touched yet is rebuilt from the answers.
//   cmpd → "How far in are you?" (Learn's compounds shelf)    → profile.level.cmpd (Learn's order)
// "Later" hides it for good on this phone: the answers stay editable where they always were.
// Shows only to people who onboarded on v2 (profile.firstOpenAsks), only while the answer is missing,
// and only once both the profile and the Later flag have loaded (no flash).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Card, OptionCard } from './nutrition/kit';
import { useTheme } from '../lib/ThemeContext';
import { useProfile, type Pillar } from '../lib/profile';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useGymSetup } from '../lib/AppDataContext';
import { isStarter, isUntouched, planFromAnswers, type HomeGear } from '../lib/gymPlan';
import { track } from '../lib/analytics';
import { haptic } from '../lib/haptics';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';

type Ask = 'food' | 'lift' | 'cmpd';
type Lvl = 0 | 1 | 2;

const LEVEL: Record<Pillar, { q: string; why: string; opts: [string, string][] }> = {
  food: {
    q: 'How much have you tracked food?',
    why: 'So Food starts at your pace.',
    opts: [['Never tracked', 'Starting fresh'], ['Tried it', 'Logged before, fell off'], ['Track daily', 'Already a habit']],
  },
  lift: {
    q: 'How long have you been lifting?',
    why: 'So your first weights and lifts fit you.',
    opts: [['New', 'Learning the lifts'], ['1–3 years', 'Know the basics'], ['3+ years', 'Run your own program']],
  },
  cmpd: {
    q: 'How far in are you with compounds?',
    why: 'So this shelf starts at your level.',
    opts: [['Starting', 'First cycle'], ['A cycle or two', 'Know the basics'], ['Advanced', 'Run your own protocols']],
  },
};
const WHERE: { id: 'gym' | 'home' | 'both'; l: string; sub: string }[] = [
  { id: 'gym', l: 'At a gym', sub: 'Machines, racks, the works' },
  { id: 'home', l: 'At home', sub: 'Built from what you own' },
  { id: 'both', l: 'Both', sub: 'Gym lifts, home on off days' },
];
const GEAR: { id: string; l: string; gear: HomeGear[] }[] = [
  { id: 'none', l: 'Nothing', gear: [] },
  { id: 'bar', l: 'Pull-up bar', gear: ['bar'] },
  { id: 'weights', l: 'Dumbbells or kettlebells', gear: ['weights'] },
  { id: 'all', l: 'Both', gear: ['bar', 'weights'] },
];

export function FirstOpenAsk({ ask }: { ask: Ask }) {
  const { colors } = useTheme();
  const [profile, setProfile, profileHydrated] = useProfile();
  const { userId } = useLocalUserId();
  const { gymPlan, setGymPlan } = useGymSetup();
  const [later, setLater, laterHydrated] = usePersistentState<Partial<Record<Ask, boolean>>>(scopedKey('firstOpenLater', userId), {});
  const [gearStep, setGearStep] = useState(false);
  const lvl: Lvl | null = profile.level[ask] ?? null;
  // Derived, not frozen at mount: a profile that loads late (or a level answered earlier) lands on the right question.
  const stage: 'level' | 'where' | 'gear' = lvl == null ? 'level' : ask === 'lift' && profile.trainsAt == null ? (gearStep ? 'gear' : 'where') : 'level';
  const [at, setAt] = useState<'gym' | 'home' | 'both' | null>(null);

  const missing = ask === 'lift' ? profile.level.lift == null || profile.trainsAt == null : profile.level[ask] == null;
  if (!profileHydrated || !laterHydrated || !profile.firstOpenAsks || !missing || later[ask]) return null;

  const finishLift = (level: Lvl | null, where: 'gym' | 'home' | 'both', gear: HomeGear[]) => {
    setProfile((p) => ({ ...p, level: level != null ? { ...p.level, lift: level } : p.level, trainsAt: where, homeGear: gear }));
    // A plan nobody has chosen yet (onboarding's seed) is rebuilt for where they lift; a chosen one only learns the level.
    const days = gymPlan.days.map((on, i) => (on ? i : -1)).filter((d) => d >= 0);
    // Days they never picked stay unpicked: the default six are not saved as their choice (E2).
    // The starter stays a starter, made from what they own at home, even once trained. One they edited is left alone.
    if ((isUntouched(gymPlan) || (isStarter(gymPlan) && !Object.keys(gymPlan.lifts).length)) && where === 'home')
      setGymPlan((g) => {
        const home = planFromAnswers(days, 'home', gear, level ?? undefined);
        if (isStarter(g)) return { ...g, split: home.split, lifts: home.lifts, level: level ?? g.level, lastDone: null, starter: true, updatedAt: new Date().toISOString() };
        return g.daysChosen ? home : { ...home, daysChosen: g.daysChosen, updatedAt: new Date().toISOString() }; // stamped now, so a new phone's default never replaces it
      });
    else if (level != null && gymPlan.level == null) setGymPlan((g) => ({ ...g, level }));
    track('first_open_ask', { ask: 'where', result: 'answered' });
  };

  const pickLevel = (i: Lvl) => {
    haptic('light');
    track('first_open_ask', { ask, result: 'answered' });
    // Saved at once, so Later on the next question never throws it away.
    setProfile((p) => ({ ...p, level: { ...p.level, [ask]: i } }));
    if (ask === 'lift') {
      if (gymPlan.level == null) setGymPlan((g) => ({ ...g, level: i }));
      if (profile.trainsAt != null) finishLift(i, profile.trainsAt, profile.homeGear ?? []);
    }
  };
  const pickWhere = (w: 'gym' | 'home' | 'both') => {
    setAt(w);
    if (w === 'home') setGearStep(true);
    else finishLift(lvl, w, []);
  };

  const q = stage === 'level' ? LEVEL[ask].q : stage === 'where' ? 'Where do you lift?' : 'What do you have at home?';
  const why = stage === 'level' ? LEVEL[ask].why : stage === 'where' ? 'Gym Mode builds your days from it.' : 'Your home day uses only what you own.';

  return (
    <Card pad={SPACE.lg} style={{ gap: SPACE.md }}>
      <View style={{ gap: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.bold, color: colors.ink }}>{q}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>{why}</Text>
      </View>
      <View style={{ gap: SPACE.sm }}>
        {stage === 'level' &&
          LEVEL[ask].opts.map(([l, s], i) => <OptionCard key={l} title={l} sub={s} on={lvl === i} onPress={() => pickLevel(i as Lvl)} />)}
        {stage === 'where' && WHERE.map((w) => <OptionCard key={w.id} title={w.l} sub={w.sub} on={at === w.id} onPress={() => pickWhere(w.id)} />)}
        {stage === 'gear' && GEAR.map((g) => <OptionCard key={g.id} title={g.l} on={false} onPress={() => finishLift(lvl, 'home', g.gear)} />)}
      </View>
      <Pressable
        onPress={() => {
          haptic('light');
          track('first_open_ask', { ask: stage === 'level' ? ask : 'where', result: 'later' });
          setLater((m) => ({ ...m, [ask]: true }));
        }}
        accessibilityRole="button"
        accessibilityHint="Hides this question."
        style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.mutedHi }}>Later</Text>
      </Pressable>
    </Card>
  );
}
