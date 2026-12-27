// First-open panda tips (his 11-28 call, lab To8kv2LXAML2kUFnW1gkEh): the tour is three steps on
// Home now, so every other main screen says one line the first time it opens, in the corner
// panda's bubble. Once per screen per account (scopedKey, like the other first-run flags), only
// in the first week (day 8 on the app is as it always was), never during the tour, a Pro sheet
// (open or on its way) or a live workout. Renders nothing; mounted once at the root.
import { useEffect } from 'react';
import { usePathname } from 'expo-router';
import { useMascot } from './Mascot';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useSession } from '../lib/SessionContext';
import { useLiftSessions } from '../lib/AppDataContext';
import { useProfile } from '../lib/profile';
import { weekDay } from '../lib/firstWeek';
import { useTourFlags } from '../lib/tourFlags';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { useGymBusy } from '../lib/gymSession';
import { useOnboardingPaywall } from '../lib/useOnboardingPaywall';
import { useSheetComing } from '../lib/sheetComing';

// One line each, max ~90 characters, says what the screen is for and the one thing to do there.
const TIPS: Record<string, string> = {
  '/library': 'Every compound’s profile lives here. Tap one to read it or add it to a stack.',
  '/social': 'Short lessons in plain words. Today’s takes a few minutes.',
  '/progress': 'This is where your results add up. It fills in as you log.',
  '/more/food': 'Snap it, scan it or type it like a text. I do the math.',
  '/more/training': 'Your next lift up top, then your best lifts and the days you trained.',
  '/more/stacks': 'Every compound you run, your next dose up top and your last pins under it.',
  '/more/calc': 'Tell me about your vial and your dose, and I show the units on your syringe.',
};

// Snap it needs an account (D8), so nobody without one reads about it.
const FOOD_SIGNED_OUT = 'Scan it or type it like a text. I do the math.';

// Before the first lift, the page is the card and its day.
const LIFTS_NEW = 'Tap the card to log a lift. Your best lifts show up here after that.';

// Lets the screen land (and its own first sheet open) before the bubble.
const SAY_AFTER_MS = 900;

export function FirstOpenTips() {
  const pathname = usePathname();
  const { say } = useMascot();
  const { userId } = useLocalUserId();
  const { liftSessions } = useLiftSessions();
  const signedIn = !!useSession().session?.user?.id;
  const [seen, setSeen, seenHydrated] = usePersistentState<string[]>(scopedKey('firstOpenTips', userId), []);
  const [profile] = useProfile();
  const { active: touring } = useTourFlags();
  const { paywallVisible } = useRevenueCat();
  const gymBusy = useGymBusy();
  // A Pro sheet on its way (the food builder's after_food_plan one lands on Food) would cover the
  // bubble and lose the tip: wait it out there, the tip says itself once the sheet has gone.
  const { pending: proPending } = useOnboardingPaywall();
  const sheetComing = useSheetComing();
  const firstWeek = weekDay(profile.openedAt) != null;
  const line = pathname === '/more/food' && !signedIn ? FOOD_SIGNED_OUT : pathname === '/more/training' && !liftSessions.length ? LIFTS_NEW : TIPS[pathname];
  const due = !!line && seenHydrated && firstWeek && !seen.includes(pathname) && !touring && !paywallVisible && !gymBusy && !(proPending && pathname === '/more/food') && !sheetComing;

  useEffect(() => {
    if (!due) return;
    const t = setTimeout(() => {
      setSeen((prev) => (prev.includes(pathname) ? prev : [...prev, pathname]));
      say(line, { urgent: true, pose: 'explaining', duration: 5000 });
    }, SAY_AFTER_MS);
    return () => clearTimeout(t);
  }, [due, pathname, line, say, setSeen]);

  return null;
}
