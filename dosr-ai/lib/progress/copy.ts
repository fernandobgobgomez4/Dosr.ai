// Words for the Progress tab v2: what each blade means, the focus tips, and the
// signal explainers. Kept apart from the screens so copy edits never touch layout.
import type { BladeId, Goal } from './score';

export const BLADE_BLURB: Record<BladeId, string> = {
  body: 'Is your weight moving at the right pace for your goal, and is your waist following?',
  strength: 'Are your main lifts holding or climbing, and are you training as often as you planned?',
  fuel: 'Are you hitting protein and landing near your calories on the days you log?',
  recovery: 'How your weeks have felt, and whether you take real rest days.',
  consistency: 'Doses on time, days logged, and weekly check-ins done.',
  health: 'Your latest blood work and blood pressure against typical ranges.',
};

/** One concrete move for the focus card, per blade. */
export const FOCUS_TIP: Record<BladeId, string> = {
  body: 'Weigh in most mornings, same time, after the bathroom. The trend line does the rest.',
  strength: 'Repeat the same main lifts each week so the trend has something to compare.',
  fuel: 'Get protein in early: a protein-first breakfast makes the daily target much easier.',
  recovery: 'Plan one full rest day this week and do your Sunday check-in honestly.',
  consistency: 'Turn on reminders for your dose windows so nothing slips past its window.',
  health: 'Anything flagged is worth a conversation with your doctor, not a guess.',
};

/** What the "Missing something?" row offers on each page. */
export const FIX_LABEL: Record<BladeId, string> = {
  body: 'Add a past weigh-in',
  strength: 'Add a past session',
  fuel: 'Add a past meal',
  recovery: 'Redo a check-in',
  consistency: 'Add a missed dose',
  health: 'Add blood work or blood pressure',
};

export type SignalId = 'rate' | 'whtr' | 'protein' | 'muscle';
export const SIGNAL_INFO: Record<SignalId, { title: string; what: string; zone: string; source: string; unlock: string }> = {
  rate: {
    title: 'Rate of change',
    what: 'How fast your trend weight is moving each week, as a share of your body weight. Slower than the zone wastes time; faster tends to cost muscle.',
    zone: 'Fat loss 0.5–1.0% a week · muscle gain 0.25–0.5% a week',
    source: 'Helms, Aragon & Fitschen 2014 (fat loss); Iraki et al. 2019 (gain)',
    unlock: 'Weigh in 6 times over 2 weeks to unlock',
  },
  whtr: {
    title: 'Waist ÷ height',
    what: 'Your waist divided by your height. It tracks belly fat better than weight or BMI, and it needs only a tape measure.',
    zone: 'Under 0.50',
    source: 'NICE guideline NG246 (2022)',
    unlock: 'Add your waist at a check-in to unlock',
  },
  protein: {
    title: 'Protein per weight',
    what: 'Your 7-day protein average divided by your goal weight, or by your trend weight if you have no goal weight. For a bigger body it uses a reference weight for your height instead (the same one your plan uses for protein), so the number matches the plan. Enough protein keeps muscle while you lose and builds it while you gain.',
    zone: '0.7–1.0 g per lb (1.6–2.2 g per kg)',
    source: 'Morton et al., British Journal of Sports Medicine 2018',
    unlock: 'Log meals on 4 of the last 7 days and weigh in once to unlock',
  },
  muscle: {
    title: 'Muscle check',
    what: 'Your most-logged lift over 90 days next to your weight over the same 90 days. Strength holding while weight drops is the sign you are losing fat, not muscle.',
    zone: 'Strength holding or rising',
    source: 'A DOSR-AI pattern, not a clinical measure',
    unlock: 'Log the same lift for 3 months to unlock',
  },
};

/** The Rate signal's zone for the person's own goal (maintain and recomp hold weight). */
export const RATE_ZONE: Record<Goal, string> = {
  fat: 'Fat loss 0.5–1.0% a week',
  muscle: 'Muscle gain 0.25–0.5% a week',
  maintain: 'Holding steady: within 0.15% a week either way',
  recomp: 'Holding steady: within 0.15% a week either way, while your waist comes down',
};

export const FEEL_LABEL = ['Drained', 'Low', 'OK', 'Good', 'Great'] as const;
