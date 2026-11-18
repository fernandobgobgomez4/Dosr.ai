// Nutrition onboarding, as Alex drew it (canvas row "Onboarding"): Start →
// (Voice) → Goal → Body → Training → Meals → Pantry → Water → Anything else →
// Your plan. One answers object lives here for the whole walk, so Back never
// loses anything. Where this lives in the app is undecided (Food vs Learn), so
// it's self-contained: everything else is in components/nutrition/onboarding/.
// "Looks right. Start" writes the plan, profile, water settings and pantry, and
// marks the walkthrough done.
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAppData } from '../../lib/AppDataContext';
import { dayTargets, useNutrition } from '../../lib/nutritionPlan';
import { useWater } from '../../lib/water';
import { useKitchen } from '../../lib/kitchen';
import { parseQuickLog } from '../../lib/quickParse';
import { useWinFeedback } from '../../components/winFeedback';
import { useProfile } from '../../lib/profile';
import { useOnboardingPaywall } from '../../lib/useOnboardingPaywall';
import { SHUTTER_LIFETIME } from '../../components/ShutterToast';
import { initialAnswers, demographicsOf, planOf, redoAnswers, useNutritionOnboarded, useSavedAnswers, type Answers } from '../../components/nutrition/onboarding/state';
import { BodyStep, GoalStep, Start, Voice } from '../../components/nutrition/onboarding/StepsAbout';
import { AnythingStep, MealsStep, PantryStep, TrainingStep, WaterStep, YourPlan } from '../../components/nutrition/onboarding/StepsLife';

type Step = 'start' | 'voice' | 'goal' | 'body' | 'training' | 'meals' | 'pantry' | 'water' | 'anything' | 'plan';
const ORDER: Step[] = ['goal', 'body', 'training', 'meals', 'pantry', 'water', 'anything', 'plan'];

export default function NutritionOnboarding() {
  const router = useRouter();
  const win = useWinFeedback();
  const { demographics, setDemographics, unitSystem, setUnitSystem, nutritionGoals } = useAppData();
  const n = useNutrition();
  const water = useWater();
  const kitchen = useKitchen();
  const [, setDone] = useNutritionOnboarded();
  const proOffer = useOnboardingPaywall();
  const [saved, setSaved] = useSavedAnswers();
  const [profile] = useProfile();
  // A redo starts from today's settings plus the earlier answers the settings don't hold, so it
  // never walks Goals or Water changes back.
  const startingAnswers = () => {
    const fresh = initialAnswers({ demo: demographics, metric: unitSystem === 'metric', plan: n.plan, water: water.plan, profile });
    return saved ? redoAnswers(saved, fresh, n.plan) : fresh;
  };
  const [a, setA] = useState<Answers>(startingAnswers);
  // Saved data loads a beat after the first render. Until the user touches an answer,
  // keep re-filling from what the app knows (profile, plan, water), or the last answers.
  const touched = useRef(false);
  useEffect(() => {
    if (touched.current) return;
    setA(startingAnswers());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, demographics, unitSystem, n.plan, water.plan, profile]);
  const [history, setHistory] = useState<Step[]>(['start']);
  const step = history[history.length - 1];

  const go = (s: Step) => setHistory((h) => [...h, s]);
  const back = () => {
    if (history.length <= 1) return router.back();
    setHistory((h) => h.slice(0, -1));
  };
  const next = () => {
    const i = ORDER.indexOf(step);
    go(step === 'voice' ? 'goal' : ORDER[Math.min(ORDER.length - 1, i + 1)]);
  };
  const set = (fn: (x: Answers) => Answers) => {
    touched.current = true;
    setA((x) => fn(x));
  };

  // Android back walks the steps instead of leaving.
  useFocusEffect(
    React.useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => sub.remove();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [history]),
  );

  const start = () => {
    const demo = demographicsOf(a, demographics);
    if (demo) setDemographics(demo);
    setUnitSystem(a.units === 'metric' ? 'metric' : 'imperial');
    // Targets from the NEW body stats: savePlan's own fallback would read the profile from before
    // this tap, and the synced goals would keep the old weight.
    const plan = planOf(a, n.plan);
    n.savePlan(plan, dayTargets(plan, demo ?? demographics, nutritionGoals));
    water.setPlan((p) => ({
      ...p,
      buttons: a.water.buttons,
      wake: a.water.wake,
      wakeTo: a.water.wakeTo,
      bed: a.water.bed,
      bedTo: a.water.bedTo,
      weekend: a.water.weekend,
      units: a.water.units,
      coffee: a.water.coffee,
      nudge: a.water.nudge,
    }));
    for (const label of a.pantry) {
      const food = parseQuickLog(label)[0]?.food;
      // Already on a shelf: leave it, so a "low" or "out" isn't flipped back to "have".
      if (food && !kitchen.pantry.some((i) => i.foodId === food.id)) kitchen.addToPantry(food);
    }
    setSaved(a);
    setDone(true);
    win.small({ title: 'Your plan is set', icon: 'check' });
    // Back to Today, closing anything stacked on it (Goals, when the walkthrough was opened from there).
    router.dismissTo('/more/food');
    // Came here from onboarding's "Build my food plan": the Pro sheet once the toast has left
    // (same beat as the first-dose sheet after its ring toast).
    if (proOffer.pending) proOffer.offer(SHUTTER_LIFETIME.shutter + 400);
  };

  const props = { a, set, next, back };
  switch (step) {
    case 'start':
      return <Start onTalk={() => go('voice')} onQuestions={() => go('goal')} onClose={() => router.back()} />;
    case 'voice':
      return <Voice {...props} />;
    case 'goal':
      return <GoalStep {...props} />;
    case 'body':
      return <BodyStep {...props} />;
    case 'training':
      return <TrainingStep {...props} />;
    case 'meals':
      return <MealsStep {...props} />;
    case 'pantry':
      return <PantryStep {...props} />;
    case 'water':
      return <WaterStep {...props} />;
    case 'anything':
      return <AnythingStep {...props} />;
    case 'plan':
      return <YourPlan {...props} onStart={start} onAdjust={() => setHistory(['start', 'goal'])} />;
  }
}
